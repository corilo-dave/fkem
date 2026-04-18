/**
 * Admin analytics — aggregate product metrics (§4.5, §6.9)
 * All values are aggregate counts — no PII, no per-user data.
 */
import { and, count, eq, gt, sql } from 'drizzle-orm'
import { getDb } from '@/db/client'
import { removals, submissions } from '@/db/schema'

async function getAnalytics() {
  const db = await getDb()
  const weekAgo = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000)

  const [totalLive] = await db
    .select({ n: count() })
    .from(submissions)
    .where(eq(submissions.state, 'live'))

  const [totalFinal] = await db
    .select({ n: count() })
    .from(submissions)
    .where(eq(submissions.state, 'removed_final'))

  const [submissionsWeek] = await db
    .select({ n: count() })
    .from(submissions)
    .where(gt(submissions.createdAt, weekAgo))

  const [locationOptIn] = await db
    .select({ n: count() })
    .from(submissions)
    .where(and(eq(submissions.state, 'live'), eq(submissions.locationOptedIn, true)))

  const removalReasons = await db
    .select({ reason: removals.reason, n: count() })
    .from(removals)
    .where(and(eq(removals.action, 'remove'), gt(removals.occurredAt, weekAgo)))
    .groupBy(removals.reason)

  const [restoreCount] = await db
    .select({ n: count() })
    .from(removals)
    .where(and(eq(removals.action, 'restore'), gt(removals.occurredAt, weekAgo)))

  return {
    totalLive: totalLive?.n ?? 0,
    totalFinal: totalFinal?.n ?? 0,
    submissionsWeek: submissionsWeek?.n ?? 0,
    locationOptIn: locationOptIn?.n ?? 0,
    removalReasons,
    restoresWeek: restoreCount?.n ?? 0,
  }
}

export default async function Analytics() {
  const data = await getAnalytics()

  return (
    <div>
      <h1>Analytics</h1>
      <p style={{ fontSize: '0.85em', opacity: 0.6 }}>Aggregate only — no per-user data.</p>

      <h2>Submissions</h2>
      <dl>
        <dt>Live posts</dt><dd>{data.totalLive}</dd>
        <dt>Removed (final)</dt><dd>{data.totalFinal}</dd>
        <dt>New this week</dt><dd>{data.submissionsWeek}</dd>
        <dt>Location opted-in (live)</dt><dd>{data.locationOptIn}</dd>
      </dl>

      <h2>Removals this week</h2>
      <table>
        <thead>
          <tr><th>Reason</th><th>Count</th></tr>
        </thead>
        <tbody>
          {data.removalReasons.map((r) => (
            <tr key={r.reason}><td>{r.reason ?? '—'}</td><td>{r.n}</td></tr>
          ))}
        </tbody>
      </table>

      <h2>Restores this week</h2>
      <p>{data.restoresWeek}</p>
    </div>
  )
}
