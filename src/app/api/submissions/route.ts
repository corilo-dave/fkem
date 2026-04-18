import { and, desc, eq, gt, sql } from 'drizzle-orm'
import { NextResponse } from 'next/server'
import { v4 as uuid } from 'uuid'
import { env } from '@/env'
import { getDb } from '@/db/client'
import { captionAttempts, adminSettings, submissions } from '@/db/schema'
import { extractIp, hashIp } from '@/lib/ip-hash'
import { ImageValidationError, processImage } from '@/lib/image'
import { fuzzLocation, reverseGeocode } from '@/lib/location'
import { checkSubmissionRate } from '@/lib/rate-limit'
import { filterCaption } from '@/lib/safety-filter'
import { uploadBlob } from '@/lib/storage'
import { getConfig } from '@/lib/config'

// ── POST /api/submissions ─────────────────────────────────────────────────────

export async function POST(request: Request) {
  const ip = extractIp(request)
  const ipHash = await hashIp(ip)

  // ── Kill switch ────────────────────────────────────────────────────────────
  const db = await getDb()
  const [setting] = await db
    .select({ value: adminSettings.value })
    .from(adminSettings)
    .where(eq(adminSettings.key, 'kill_switch'))

  if (setting?.value === 'true') {
    return NextResponse.json(
      { error: 'Submissions paused. Try again later.', code: 'kill_switch' },
      { status: 503 }
    )
  }

  // ── Rate limit ─────────────────────────────────────────────────────────────
  const rl = await checkSubmissionRate(ipHash)
  if (!rl.allowed) {
    return NextResponse.json(
      { error: 'Easy. Come back in a bit.', code: 'rate_limited' },
      {
        status: 429,
        headers: { 'Retry-After': String(rl.retryAfterSeconds ?? 3600) },
      }
    )
  }

  // ── Parse multipart body ───────────────────────────────────────────────────
  let formData: FormData
  try {
    formData = await request.formData()
  } catch {
    return NextResponse.json({ error: 'Invalid request body', code: 'bad_request' }, { status: 400 })
  }

  const imageFile = formData.get('image')
  const caption = (formData.get('caption') as string | null)?.trim() ?? ''
  const altText = (formData.get('alt_text') as string | null)?.trim() ?? null

  // ── Validate ───────────────────────────────────────────────────────────────
  if (!imageFile || !(imageFile instanceof File)) {
    return NextResponse.json({ error: 'Image is required', code: 'missing_image' }, { status: 400 })
  }

  if (!caption) {
    return NextResponse.json(
      { error: 'Caption is required', code: 'missing_caption' },
      { status: 400 }
    )
  }

  if (caption.length > env.CAPTION_MAX_LENGTH) {
    return NextResponse.json(
      { error: `Caption must be ≤${env.CAPTION_MAX_LENGTH} characters`, code: 'caption_too_long' },
      { status: 400 }
    )
  }

  if (altText && altText.length > env.CAPTION_MAX_LENGTH) {
    return NextResponse.json(
      { error: `Alt text must be ≤${env.CAPTION_MAX_LENGTH} characters`, code: 'alt_text_too_long' },
      { status: 400 }
    )
  }

  // ── Safety filter ──────────────────────────────────────────────────────────
  const filterResult = filterCaption(caption)
  if (!filterResult.ok) {
    return NextResponse.json(
      { error: "That one won't fly. Try again.", code: `filter_${filterResult.reason}` },
      { status: 422 }
    )
  }

  // ── Image processing ───────────────────────────────────────────────────────
  const imageBuffer = Buffer.from(await imageFile.arrayBuffer())
  let processed: Awaited<ReturnType<typeof processImage>>
  try {
    processed = await processImage(imageBuffer, env.IMAGE_MAX_BYTES)
  } catch (err) {
    if (err instanceof ImageValidationError) {
      const status = err.code === 'too_large' ? 413 : 400
      return NextResponse.json({ error: err.message, code: err.code }, { status })
    }
    throw err
  }

  // ── Upload to Blob Storage ─────────────────────────────────────────────────
  const id = uuid()
  const config = await getConfig()
  const imageBlobPath = `${id}/image`
  const imageThumbPath = `${id}/thumb.webp`

  await Promise.all([
    uploadBlob('submissions', imageBlobPath, processed.full, processed.fullContentType),
    uploadBlob('thumbnails', imageThumbPath, processed.thumbnail, 'image/webp'),
  ])

  // ── Calculate dates ────────────────────────────────────────────────────────
  const now = new Date()
  const expiresAt = new Date(now.getTime() + env.DECAY_LIFETIME_DAYS * 24 * 60 * 60 * 1000)

  // ── Write to DB (draft → caption_offered → live in one transaction) ────────
  const removalToken = uuid()

  await db.transaction(async (tx) => {
    await tx.insert(submissions).values({
      id,
      caption,
      captionSource: 'self',
      captionAcceptedAt: now,
      captionAttemptCount: 1,
      imageBlobPath,
      imageThumbPath,
      imageBlurhash: processed.blurhash,
      altText,
      locationOptedIn: false,
      removalToken,
      state: 'live',
      expiresAt,
      ipHash,
      userAgent: request.headers.get('user-agent')?.slice(0, 500) ?? null,
    })

    await tx.insert(captionAttempts).values({
      submissionId: id,
      attemptNumber: 1,
      source: 'self',
      caption,
      accepted: true,
      offeredAt: now,
      respondedAt: now,
    })
  })

  const removalUrl = `/submissions/${id}?token=${removalToken}`

  return NextResponse.json(
    {
      id,
      removalToken,
      removalUrl,
      expiresAt: expiresAt.toISOString(),
    },
    { status: 201 }
  )
}

// ── GET /api/submissions ──────────────────────────────────────────────────────

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url)
  const cursor = searchParams.get('cursor') // ISO datetime of last item
  const limit = Math.min(Number(searchParams.get('limit') ?? 20), 50)

  const db = await getDb()
  const config = await getConfig()

  const rows = await db
    .select({
      id: submissions.id,
      createdAt: submissions.createdAt,
      caption: submissions.caption,
      imageThumbPath: submissions.imageThumbPath,
      imageBlurhash: submissions.imageBlurhash,
      altText: submissions.altText,
      locationOptedIn: submissions.locationOptedIn,
      latFuzzed: submissions.latFuzzed,
      lonFuzzed: submissions.lonFuzzed,
      neighbourhood: submissions.neighbourhood,
      expiresAt: submissions.expiresAt,
      restoredCount: submissions.restoredCount,
      renewedCount: submissions.renewedCount,
    })
    .from(submissions)
    .where(
      cursor
        ? and(eq(submissions.state, 'live'), sql`created_at < ${new Date(cursor)}`)
        : eq(submissions.state, 'live')
    )
    .orderBy(desc(submissions.createdAt))
    .limit(limit + 1) // fetch one extra to determine if there's a next page

  const hasMore = rows.length > limit
  const items = rows.slice(0, limit).map((r) => ({
    ...r,
    thumbUrl: `https://${config.storageAccountName}.blob.core.windows.net/thumbnails/${r.imageThumbPath}`,
    createdAt: r.createdAt.toISOString(),
    expiresAt: r.expiresAt.toISOString(),
  }))

  return NextResponse.json({
    items,
    nextCursor: hasMore ? items[items.length - 1]?.createdAt : null,
  })
}
