/**
 * Decay finaliser — transitions posts whose expires_at has passed to removed_final.
 * Runs on a schedule via node-cron (see scheduler.ts).
 * §4.3: "a background job auto-removes posts whose expires_at has passed"
 */
import { and, eq, lt, sql } from 'drizzle-orm'
import { getDb } from '@/db/client'
import { removals, submissions } from '@/db/schema'

export async function runDecayFinaliser(): Promise<void> {
  const db = await getDb()
  const now = new Date()

  const expired = await db
    .select({ id: submissions.id })
    .from(submissions)
    .where(and(eq(submissions.state, 'live'), lt(submissions.expiresAt, now)))

  if (expired.length === 0) return

  for (const { id } of expired) {
    await db.transaction(async (tx) => {
      await tx
        .update(submissions)
        .set({
          state: 'removed_final',
          removedAt: now,
          removedReason: 'expired',
        })
        .where(eq(submissions.id, id))

      await tx.insert(removals).values({
        submissionId: id,
        action: 'expired',
        reason: 'expired',
        actorIpHash: null,
        occurredAt: now,
      })
    })
  }

  console.log(`[decay-finaliser] Expired ${expired.length} submission(s)`)
}
