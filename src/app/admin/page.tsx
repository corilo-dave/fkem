/**
 * Admin dashboard — at-a-glance health (§4.5 page 1)
 * Aggregate counts only, no PII.
 */
import { and, count, eq, gt, sql } from 'drizzle-orm'
import { getDb } from '@/db/client'
import { removals, submissions } from '@/db/schema'

async function getStats() {
  const db = await getDb()
  const dayAgo = new Date(Date.now() - 24 * 60 * 60 * 1000)

  const [submissionsToday] = await db
    .select({ n: count() })
    .from(submissions)
    .where(gt(submissions.createdAt, dayAgo))

  const [liveCount] = await db
    .select({ n: count() })
    .from(submissions)
    .where(eq(submissions.state, 'live'))

  const removalBreakdown = await db
    .select({ reason: removals.reason, n: count() })
    .from(removals)
    .where(and(eq(removals.action, 'remove'), gt(removals.occurredAt, dayAgo)))
    .groupBy(removals.reason)

  const [restoreCount] = await db
    .select({ n: count() })
    .from(removals)
    .where(and(eq(removals.action, 'restore'), gt(removals.occurredAt, dayAgo)))

  return {
    submissionsToday: submissionsToday?.n ?? 0,
    liveCount: liveCount?.n ?? 0,
    removalBreakdown,
    restoresToday: restoreCount?.n ?? 0,
  }
}

export default async function AdminDashboard() {
  const stats = await getStats()

  return (
    <div>
      <h1>Dashboard</h1>
      <dl>
        <dt>Submissions today</dt>
        <dd>{stats.submissionsToday}</dd>
        <dt>Live posts</dt>
        <dd>{stats.liveCount}</dd>
        <dt>Restores today</dt>
        <dd>{stats.restoresToday}</dd>
      </dl>

      <h2>Removals today by reason</h2>
      <table>
        <thead>
          <tr>
            <th>Reason</th>
            <th>Count</th>
          </tr>
        </thead>
        <tbody>
          {stats.removalBreakdown.map((r) => (
            <tr key={r.reason}>
              <td>{r.reason}</td>
              <td>{r.n}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}
