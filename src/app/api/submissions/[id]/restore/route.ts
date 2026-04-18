/**
 * POST /api/submissions/:id/restore
 * Restore a post in removed_recoverable state back to live.
 * Any visitor can restore; only the recovery window limits this.
 */
import { and, eq, gt, sql } from 'drizzle-orm'
import { NextResponse } from 'next/server'
import { getDb } from '@/db/client'
import { removals, submissions } from '@/db/schema'
import { extractIp, hashIp } from '@/lib/ip-hash'
import { checkRestoreRate } from '@/lib/rate-limit'

export async function POST(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params
  const ip = extractIp(request)
  const ipHash = await hashIp(ip)

  const rl = await checkRestoreRate(ipHash)
  if (!rl.allowed) {
    return NextResponse.json(
      { error: 'Easy. Come back in a bit.', code: 'rate_limited' },
      { status: 429, headers: { 'Retry-After': String(rl.retryAfterSeconds ?? 3600) } }
    )
  }

  const db = await getDb()
  const now = new Date()

  const [row] = await db
    .select({ state: submissions.state, recoveryExpiresAt: submissions.recoveryExpiresAt })
    .from(submissions)
    .where(eq(submissions.id, id))

  if (!row) {
    return NextResponse.json({ error: 'Not found', code: 'not_found' }, { status: 404 })
  }

  if (row.state !== 'removed_recoverable') {
    return NextResponse.json(
      { error: 'Not in recovery window', code: 'not_recoverable' },
      { status: 409 }
    )
  }

  if (!row.recoveryExpiresAt || row.recoveryExpiresAt < now) {
    return NextResponse.json(
      { error: "Gone. That's that.", code: 'recovery_expired' },
      { status: 410 }
    )
  }

  await db.transaction(async (tx) => {
    await tx
      .update(submissions)
      .set({
        state: 'live',
        removedAt: null,
        removedReason: null,
        recoveryExpiresAt: null,
        // Atomic increment — no read required
        restoredCount: sql`restored_count + 1`,
      })
      .where(eq(submissions.id, id))

    await tx.insert(removals).values({
      submissionId: id,
      action: 'restore',
      reason: null,
      actorIpHash: ipHash,
      occurredAt: now,
    })
  })

  return NextResponse.json({ state: 'live' })
}
