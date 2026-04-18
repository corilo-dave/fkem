/**
 * POST /api/submissions/:id/renew
 * Extend a live post's life by DECAY_LIFETIME_DAYS.
 *
 * Constraints (§4.3):
 *   - One renewal per ip_hash per submission (enforced by PK on renewals table)
 *   - Absolute lifetime ceiling: DECAY_LIFETIME_MAX_DAYS from created_at
 *   - Rate limited per RENEW_RATE_PER_HOUR
 */
import { and, eq, sql } from 'drizzle-orm'
import { NextResponse } from 'next/server'
import { env } from '@/env'
import { getDb } from '@/db/client'
import { renewals, submissions } from '@/db/schema'
import { extractIp, hashIp } from '@/lib/ip-hash'
import { checkRenewRate } from '@/lib/rate-limit'

export async function POST(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params
  const ip = extractIp(request)
  const ipHash = await hashIp(ip)

  const rl = await checkRenewRate(ipHash)
  if (!rl.allowed) {
    return NextResponse.json(
      { error: 'Easy. Come back in a bit.', code: 'rate_limited' },
      { status: 429, headers: { 'Retry-After': String(rl.retryAfterSeconds ?? 3600) } }
    )
  }

  const db = await getDb()

  const [row] = await db
    .select({
      state: submissions.state,
      createdAt: submissions.createdAt,
      expiresAt: submissions.expiresAt,
    })
    .from(submissions)
    .where(eq(submissions.id, id))

  if (!row || row.state !== 'live') {
    return NextResponse.json({ error: 'Not found', code: 'not_found' }, { status: 404 })
  }

  // Check one-per-ip constraint (the renewals PK will also catch this, but
  // a pre-check gives a friendlier error message)
  const [existing] = await db
    .select({ submissionId: renewals.submissionId })
    .from(renewals)
    .where(and(eq(renewals.submissionId, id), eq(renewals.ipHash, ipHash)))

  if (existing) {
    return NextResponse.json({ error: 'Already renewed.', code: 'already_renewed' }, { status: 409 })
  }

  // Absolute ceiling: created_at + DECAY_LIFETIME_MAX_DAYS
  const maxExpiresAt = new Date(
    row.createdAt.getTime() + env.DECAY_LIFETIME_MAX_DAYS * 24 * 60 * 60 * 1000
  )
  const proposedExpiresAt = new Date(
    row.expiresAt.getTime() + env.DECAY_LIFETIME_DAYS * 24 * 60 * 60 * 1000
  )
  const newExpiresAt = proposedExpiresAt > maxExpiresAt ? maxExpiresAt : proposedExpiresAt

  const now = new Date()

  await db.transaction(async (tx) => {
    await tx
      .update(submissions)
      .set({
        expiresAt: newExpiresAt,
        renewedCount: sql`renewed_count + 1`,
      })
      .where(eq(submissions.id, id))

    await tx.insert(renewals).values({
      submissionId: id,
      ipHash,
      renewedAt: now,
    })
  })

  return NextResponse.json({ expiresAt: newExpiresAt.toISOString() })
}
