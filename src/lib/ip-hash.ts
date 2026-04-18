import { createHash, createHmac } from 'node:crypto'

/**
 * Daily-rotating salt derived from the base secret + UTC date.
 * No KV write needed — the rotation is deterministic.
 * Adjacent-day overlap window: ≤48 hours per §4.1.
 */
function getDailySalt(baseSecret: string): string {
  const date = new Date().toISOString().slice(0, 10) // 'YYYY-MM-DD' UTC
  return createHmac('sha256', baseSecret).update(date).digest('hex')
}

/**
 * Hash an IP address with today's rotating salt.
 * The result is a 64-char hex string stored in `ip_hash`.
 * The raw IP is never stored or logged.
 */
export async function hashIp(ip: string): Promise<string> {
  const { getConfig } = await import('./config')
  const { ipHashSecret } = await getConfig()
  const salt = getDailySalt(ipHashSecret)
  return createHash('sha256').update(salt + ip).digest('hex')
}

/**
 * Extract the client IP from the request, preferring the X-Forwarded-For
 * header set by Azure Front Door.
 */
export function extractIp(request: Request): string {
  const xff = request.headers.get('x-forwarded-for')
  if (xff) return xff.split(',')[0].trim()
  return '127.0.0.1'
}
