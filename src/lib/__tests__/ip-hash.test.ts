import { describe, expect, it } from 'vitest'
import { extractIp } from '../ip-hash'

// hashIp requires the config mock (set up in test/setup.ts) — test via extractIp
// and the hash format separately.

describe('extractIp', () => {
  it('prefers x-forwarded-for header', () => {
    const req = new Request('http://localhost/', {
      headers: { 'x-forwarded-for': '203.0.113.1, 10.0.0.1' },
    })
    expect(extractIp(req)).toBe('203.0.113.1')
  })

  it('falls back to 127.0.0.1 when no header', () => {
    const req = new Request('http://localhost/')
    expect(extractIp(req)).toBe('127.0.0.1')
  })

  it('handles a single value in x-forwarded-for', () => {
    const req = new Request('http://localhost/', {
      headers: { 'x-forwarded-for': '1.2.3.4' },
    })
    expect(extractIp(req)).toBe('1.2.3.4')
  })
})

describe('hashIp (via config mock)', () => {
  it('returns a 64-char hex string', async () => {
    const { hashIp } = await import('../ip-hash')
    const hash = await hashIp('1.2.3.4')
    expect(hash).toMatch(/^[0-9a-f]{64}$/)
  })

  it('is deterministic within the same day', async () => {
    const { hashIp } = await import('../ip-hash')
    const h1 = await hashIp('1.2.3.4')
    const h2 = await hashIp('1.2.3.4')
    expect(h1).toBe(h2)
  })

  it('produces different hashes for different IPs', async () => {
    const { hashIp } = await import('../ip-hash')
    const h1 = await hashIp('1.2.3.4')
    const h2 = await hashIp('5.6.7.8')
    expect(h1).not.toBe(h2)
  })
})
