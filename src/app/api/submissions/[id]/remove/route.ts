/**
 * POST /api/submissions/:id/remove
 * Community takedown. Body: { reason: 'harmful' | 'not_theirs' | 'shouldnt_exist' }
 *
 * harmful       → removed_final immediately (no recovery window)
 * not_theirs    → removed_recoverable for RECOVERY_WINDOW_HOURS
 * shouldnt_exist→ removed_recoverable for RECOVERY_WINDOW_HOURS
 */
import { eq } from 'drizzle-orm'
import { NextResponse } from 'next/server'
import { z } from 'zod'
import { env } from '@/env'
import { getDb } from '@/db/client'
import { removals, submissions } from '@/db/schema'
import { extractIp, hashIp } from '@/lib/ip-hash'
import { checkRemovalRate } from '@/lib/rate-limit'

const bodySchema = z.object({
  reason: z.enum(['harmful', 'not_theirs', 'shouldnt_exist']),
})

export async function POST(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params
  const ip = extractIp(request)
  const ipHash = await hashIp(ip)

  const rl = await checkRemovalRate(ipHash)
  if (!rl.allowed) {
    return NextResponse.json(
      { error: 'Easy. Come back in a bit.', code: 'rate_limited' },
      { status: 429, headers: { 'Retry-After': String(rl.retryAfterSeconds ?? 3600) } }
    )
  }

  let body: z.infer<typeof bodySchema>
  try {
    body = bodySchema.parse(await request.json())
  } catch {
    return NextResponse.json({ error: 'Invalid reason', code: 'bad_request' }, { status: 400 })
  }

  const db = await getDb()
  const [row] = await db
    .select({ state: submissions.state })
    .from(submissions)
    .where(eq(submissions.id, id))

  if (!row) {
    return NextResponse.json({ error: 'Not found', code: 'not_found' }, { status: 404 })
  }

  if (row.state !== 'live') {
    return NextResponse.json(
      { error: 'Submission is not live', code: 'not_live' },
      { status: 409 }
    )
  }

  const now = new Date()
  const isFinal = body.reason === 'harmful'
  const newState = isFinal ? 'removed_final' : 'removed_recoverable'
  const recoveryExpiresAt = isFinal
    ? null
    : new Date(now.getTime() + env.RECOVERY_WINDOW_HOURS * 60 * 60 * 1000)

  await db.transaction(async (tx) => {
    await tx
      .update(submissions)
      .set({ state: newState, removedAt: now, removedReason: body.reason, recoveryExpiresAt })
      .where(eq(submissions.id, id))

    await tx.insert(removals).values({
      submissionId: id,
      action: 'remove',
      reason: body.reason,
      actorIpHash: ipHash,
      occurredAt: now,
    })
  })

  return NextResponse.json({ state: newState })
}
