/**
 * POST /api/submissions/:id/author-remove
 * Submitter self-removal via their removal_token. Always final.
 * Works from any current state (live or removed_recoverable).
 */
import { eq } from 'drizzle-orm'
import { NextResponse } from 'next/server'
import { z } from 'zod'
import { getDb } from '@/db/client'
import { removals, submissions } from '@/db/schema'
import { extractIp, hashIp } from '@/lib/ip-hash'

const bodySchema = z.object({
  removalToken: z.string().uuid(),
})

export async function POST(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params

  let body: z.infer<typeof bodySchema>
  try {
    body = bodySchema.parse(await request.json())
  } catch {
    return NextResponse.json({ error: 'Invalid request', code: 'bad_request' }, { status: 400 })
  }

  const db = await getDb()
  const [row] = await db
    .select({ state: submissions.state, removalToken: submissions.removalToken })
    .from(submissions)
    .where(eq(submissions.id, id))

  if (!row) {
    return NextResponse.json({ error: 'Not found', code: 'not_found' }, { status: 404 })
  }

  if (row.removalToken !== body.removalToken) {
    return NextResponse.json({ error: 'Invalid token', code: 'unauthorized' }, { status: 403 })
  }

  if (row.state === 'removed_final') {
    return NextResponse.json({ state: 'removed_final' }) // already done — idempotent
  }

  if (row.state === 'abandoned') {
    return NextResponse.json({ error: 'Not found', code: 'not_found' }, { status: 404 })
  }

  const ip = extractIp(request)
  const ipHash = await hashIp(ip)
  const now = new Date()

  await db.transaction(async (tx) => {
    await tx
      .update(submissions)
      .set({
        state: 'removed_final',
        removedAt: now,
        removedReason: 'author',
        recoveryExpiresAt: null,
      })
      .where(eq(submissions.id, id))

    await tx.insert(removals).values({
      submissionId: id,
      action: 'author_remove',
      reason: 'author',
      actorIpHash: ipHash,
      occurredAt: now,
    })
  })

  return NextResponse.json({ state: 'removed_final' })
}
