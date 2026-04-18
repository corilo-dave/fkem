/**
 * Recovery finaliser — transitions removed_recoverable posts whose
 * recovery_expires_at has passed to removed_final.
 * §4.2: "after 24h without restoration, the submission is permanently soft-deleted"
 */
import { and, eq, lt } from 'drizzle-orm'
import { getDb } from '@/db/client'
import { removals, submissions } from '@/db/schema'

export async function runRecoveryFinaliser(): Promise<void> {
  const db = await getDb()
  const now = new Date()

  const expired = await db
    .select({ id: submissions.id })
    .from(submissions)
    .where(
      and(
        eq(submissions.state, 'removed_recoverable'),
        lt(submissions.recoveryExpiresAt, now)
      )
    )

  if (expired.length === 0) return

  for (const { id } of expired) {
    await db
      .update(submissions)
      .set({ state: 'removed_final' })
      .where(eq(submissions.id, id))
  }

  console.log(`[recovery-finaliser] Finalised ${expired.length} recoverable removal(s)`)
}
