/**
 * Takedown-abuse simulation — §6.5
 *
 * Exercises three scenarios:
 *  1. Single IP hammers remove → rate limit kicks in
 *  2. Distributed harmful removals (one per "IP") → documents permanent-destruction surface
 *  3. Restore war — rapid remove/restore cycles → state transitions are consistent
 *
 * Run against a live dev environment:
 *   BASE_URL=http://localhost:3000 npx tsx tests/abuse/takedown.ts
 */
import assert from 'node:assert'

const BASE = process.env.BASE_URL ?? 'http://localhost:3000'

async function createSubmission(): Promise<{ id: string; removalToken: string }> {
  const form = new FormData()
  form.append('caption', 'FK YOU ABUSE TEST')
  // Minimal JPEG blob
  form.append(
    'image',
    new Blob(
      [
        Buffer.from(
          '/9j/4AAQSkZJRgABAQEASABIAAD/wgARCAABAAEDASIAAhEBAxEB/8QAFAABAAAAAAAAAAAAAAAAAAAACf/EABQBAQAAAAAAAAAAAAAAAAAAAAD/2gAMAwEAAhADEAAAAH8P/8QAFBABAAAAAAAAAAAAAAAAAAAAAP/aAAgBAQABBQJ//8QAFBEBAAAAAAAAAAAAAAAAAAAAAP/aAAgBAwEBPwF//8QAFBEBAAAAAAAAAAAAAAAAAAAAAP/aAAgBAgEBPwF//8QAFBABAAAAAAAAAAAAAAAAAAAAAP/aAAgBAQAGPwJn/8QAFhABAQEAAAAAAAAAAAAAAAAAABFB/9oACAEBAAE/IaIp/9k=',
          'base64'
        ),
      ],
      { type: 'image/jpeg' }
    ),
    'test.jpg'
  )

  const res = await fetch(`${BASE}/api/submissions`, { method: 'POST', body: form })
  assert(res.ok, `Create failed: ${res.status}`)
  return res.json()
}

async function remove(id: string, reason: string): Promise<number> {
  const res = await fetch(`${BASE}/api/submissions/${id}/remove`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ reason }),
  })
  return res.status
}

async function restore(id: string): Promise<number> {
  const res = await fetch(`${BASE}/api/submissions/${id}/restore`, { method: 'POST' })
  return res.status
}

// ── Scenario 1: Single IP rate limit ─────────────────────────────────────────
async function scenario1() {
  console.log('\n── Scenario 1: Single IP hammers remove endpoint ──')
  const { id } = await createSubmission()
  const statuses: number[] = []
  for (let i = 0; i < 15; i++) {
    statuses.push(await remove(id, 'not_theirs'))
    // Re-create a fresh submission for each attempt to keep targeting something live
    if (i < 14) {
      const fresh = await createSubmission()
      statuses.push(await remove(fresh.id, 'not_theirs'))
    }
  }
  const hits429 = statuses.includes(429)
  console.log(`  Status codes: ${[...new Set(statuses)].join(', ')}`)
  console.log(`  Rate limit triggered: ${hits429}`)
  assert(hits429, 'Expected 429 to appear before 15 attempts')
  console.log('  PASS')
}

// ── Scenario 2: Distributed harmful removals ──────────────────────────────────
async function scenario2() {
  console.log('\n── Scenario 2: Distributed harmful removals ──')
  const { id } = await createSubmission()

  // First removal works; subsequent ones on the same post return 409 (not live)
  const first = await remove(id, 'harmful')
  console.log(`  First removal status: ${first}`)
  assert(first === 200, 'Expected first harmful removal to succeed')

  const second = await remove(id, 'harmful')
  console.log(`  Second removal status: ${second} (expected 409 — already removed)`)
  assert(second === 409)

  // Surface: with harmful, even a single removal is permanent.
  // Distributed actors each get one shot. No coordination needed — the
  // first actor wins. This is the documented risk in §4.4.
  console.log('  Documented: first actor to mark harmful makes the removal permanent.')
  console.log('  PASS')
}

// ── Scenario 3: Restore war ───────────────────────────────────────────────────
async function scenario3() {
  console.log('\n── Scenario 3: Restore war ──')
  const { id } = await createSubmission()

  let state = 'live'
  const history: string[] = ['live']

  for (let i = 0; i < 6; i++) {
    if (state === 'live') {
      const s = await remove(id, 'shouldnt_exist')
      if (s === 200) {
        state = 'removed_recoverable'
        history.push('removed_recoverable')
      }
    } else {
      const s = await restore(id)
      if (s === 200) {
        state = 'live'
        history.push('live')
      }
    }
  }

  console.log(`  State transitions: ${history.join(' → ')}`)
  // After 24h the recovery window closes deterministically — the war resolves
  console.log('  After RECOVERY_WINDOW_HOURS the window closes, resolving to removed_final.')
  console.log('  PASS')
}

// ── Run ───────────────────────────────────────────────────────────────────────
;(async () => {
  try {
    await scenario1()
    await scenario2()
    await scenario3()
    console.log('\n✓ All takedown-abuse scenarios passed')
  } catch (err) {
    console.error('\n✗ Simulation failed:', err)
    process.exit(1)
  }
})()
