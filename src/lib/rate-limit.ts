import { and, count, eq, gt, sql } from 'drizzle-orm'
import { env } from '@/env'
import { getDb } from '@/db/client'
import { removals, renewals, submissions } from '@/db/schema'

export interface RateLimitResult {
  allowed: boolean
  retryAfterSeconds?: number
}

function hourAgo(): Date {
  return new Date(Date.now() - 60 * 60 * 1000)
}

export async function checkSubmissionRate(ipHash: string): Promise<RateLimitResult> {
  const db = await getDb()
  const [row] = await db
    .select({ n: count() })
    .from(submissions)
    .where(and(eq(submissions.ipHash, ipHash), gt(submissions.createdAt, hourAgo())))

  const allowed = (row?.n ?? 0) < env.SUBMISSION_RATE_PER_HOUR
  return allowed ? { allowed: true } : { allowed: false, retryAfterSeconds: 3600 }
}

export async function checkRemovalRate(ipHash: string): Promise<RateLimitResult> {
  const db = await getDb()
  const [row] = await db
    .select({ n: count() })
    .from(removals)
    .where(
      and(
        eq(removals.actorIpHash, ipHash),
        eq(removals.action, 'remove'),
        gt(removals.occurredAt, hourAgo())
      )
    )

  const allowed = (row?.n ?? 0) < env.REMOVAL_RATE_PER_HOUR
  return allowed ? { allowed: true } : { allowed: false, retryAfterSeconds: 3600 }
}

export async function checkRestoreRate(ipHash: string): Promise<RateLimitResult> {
  const db = await getDb()
  const [row] = await db
    .select({ n: count() })
    .from(removals)
    .where(
      and(
        eq(removals.actorIpHash, ipHash),
        eq(removals.action, 'restore'),
        gt(removals.occurredAt, hourAgo())
      )
    )

  const allowed = (row?.n ?? 0) < env.RESTORE_RATE_PER_HOUR
  return allowed ? { allowed: true } : { allowed: false, retryAfterSeconds: 3600 }
}

export async function checkRenewRate(ipHash: string): Promise<RateLimitResult> {
  const db = await getDb()
  const [row] = await db
    .select({ n: count() })
    .from(renewals)
    .where(and(eq(renewals.ipHash, ipHash), gt(renewals.renewedAt, hourAgo())))

  const allowed = (row?.n ?? 0) < env.RENEW_RATE_PER_HOUR
  return allowed ? { allowed: true } : { allowed: false, retryAfterSeconds: 3600 }
}
