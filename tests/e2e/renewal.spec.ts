/**
 * E2E: renewal + decay — §4.3, §6.3
 */
import { test, expect } from '@playwright/test'

async function createSubmission(request: import('@playwright/test').APIRequestContext) {
  const res = await request.post('/api/submissions', {
    multipart: {
      caption: 'FK YOU RENEWAL TEST',
      image: {
        name: 'test.jpg',
        mimeType: 'image/jpeg',
        buffer: Buffer.from('/9j/4AAQSkZJRgABAQEASABIAAD/wgARCAABAAEDASIAAhEBAxEB/8QAFAABAAAAAAAAAAAAAAAAAAAACf/EABQBAQAAAAAAAAAAAAAAAAAAAAD/2gAMAwEAAhADEAAAAH8P/8QAFBABAAAAAAAAAAAAAAAAAAAAAP/aAAgBAQABBQJ//8QAFBEBAAAAAAAAAAAAAAAAAAAAAP/aAAgBAwEBPwF//8QAFBEBAAAAAAAAAAAAAAAAAAAAAP/aAAgBAgEBPwF//8QAFBABAAAAAAAAAAAAAAAAAAAAAP/aAAgBAQAGPwJn/8QAFhABAQEAAAAAAAAAAAAAAAAAABFB/9oACAEBAAE/IaIp/9k=', 'base64'),
      },
    },
  })
  return await res.json()
}

test('renewal extends expires_at', async ({ request }) => {
  const sub = await createSubmission(request)

  const detailBefore = await (await request.get(`/api/submissions/${sub.id}`)).json()

  const renewRes = await request.post(`/api/submissions/${sub.id}/renew`)
  expect(renewRes.ok()).toBe(true)
  const renewData = await renewRes.json()

  expect(new Date(renewData.expiresAt).getTime()).toBeGreaterThan(
    new Date(detailBefore.expiresAt).getTime()
  )
})

test('cannot renew the same post twice from the same IP', async ({ request }) => {
  const sub = await createSubmission(request)

  await request.post(`/api/submissions/${sub.id}/renew`)
  const second = await request.post(`/api/submissions/${sub.id}/renew`)

  expect(second.status()).toBe(409)
  expect((await second.json()).code).toBe('already_renewed')
})
