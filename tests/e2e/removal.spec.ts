/**
 * E2E: removal and restore flows — §6.3
 */
import { test, expect } from '@playwright/test'

// Helper: create a submission via API and return its ID and removal URL
async function createSubmission(request: import('@playwright/test').APIRequestContext) {
  const res = await request.post('/api/submissions', {
    multipart: {
      caption: 'FK YOU E2E TEST',
      image: {
        name: 'test.jpg',
        mimeType: 'image/jpeg',
        // Minimal 1×1 JPEG from the safety-filter test fixture
        buffer: Buffer.from(
          '/9j/4AAQSkZJRgABAQEASABIAAD/wgARCAABAAEDASIAAhEBAxEB/8QAFAABAAAAAAAAAAAAAAAAAAAACf/EABQBAQAAAAAAAAAAAAAAAAAAAAD/2gAMAwEAAhADEAAAAH8P/8QAFBABAAAAAAAAAAAAAAAAAAAAAP/aAAgBAQABBQJ//8QAFBEBAAAAAAAAAAAAAAAAAAAAAP/aAAgBAwEBPwF//8QAFBEBAAAAAAAAAAAAAAAAAAAAAP/aAAgBAgEBPwF//8QAFBABAAAAAAAAAAAAAAAAAAAAAP/aAAgBAQAGPwJn/8QAFhABAQEAAAAAAAAAAAAAAAAAABFB/9oACAEBAAE/IaIp/9k=',
          'base64'
        ),
      },
    },
  })
  expect(res.ok()).toBe(true)
  return await res.json()
}

test.describe('removal flows', () => {
  test('harmful removal is immediate and final', async ({ request }) => {
    const sub = await createSubmission(request)

    const removeRes = await request.post(`/api/submissions/${sub.id}/remove`, {
      data: { reason: 'harmful' },
    })
    expect(removeRes.ok()).toBe(true)
    const removeData = await removeRes.json()
    expect(removeData.state).toBe('removed_final')

    // Attempting to restore should fail
    const restoreRes = await request.post(`/api/submissions/${sub.id}/restore`)
    expect(restoreRes.status()).toBe(409)
  })

  test('not_theirs removal enters recovery window', async ({ request }) => {
    const sub = await createSubmission(request)

    const removeRes = await request.post(`/api/submissions/${sub.id}/remove`, {
      data: { reason: 'not_theirs' },
    })
    expect(removeRes.ok()).toBe(true)
    expect((await removeRes.json()).state).toBe('removed_recoverable')
  })

  test('restore returns post to live', async ({ request }) => {
    const sub = await createSubmission(request)

    await request.post(`/api/submissions/${sub.id}/remove`, {
      data: { reason: 'shouldnt_exist' },
    })

    const restoreRes = await request.post(`/api/submissions/${sub.id}/restore`)
    expect(restoreRes.ok()).toBe(true)
    expect((await restoreRes.json()).state).toBe('live')
  })

  test('author-remove with correct token is final', async ({ request }) => {
    const sub = await createSubmission(request)

    const res = await request.post(`/api/submissions/${sub.id}/author-remove`, {
      data: { removalToken: sub.removalToken },
    })
    expect(res.ok()).toBe(true)
    expect((await res.json()).state).toBe('removed_final')
  })

  test('author-remove with wrong token is rejected', async ({ request }) => {
    const sub = await createSubmission(request)

    const res = await request.post(`/api/submissions/${sub.id}/author-remove`, {
      data: { removalToken: '00000000-0000-0000-0000-000000000000' },
    })
    expect(res.status()).toBe(403)
  })
})
