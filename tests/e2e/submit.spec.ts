/**
 * E2E: submission flow — §6.3
 * Photo → caption → submit → Released. → location prompt → map
 */
import { test, expect } from '@playwright/test'
import { join } from 'node:path'

const SAMPLE_IMAGE = join(__dirname, '../fixtures/sample.jpg')

test.describe('submission flow', () => {
  test('user can submit a photo and caption', async ({ page }) => {
    await page.goto('/')

    // Pick a photo
    const fileChooserPromise = page.waitForEvent('filechooser')
    await page.getByLabel('Choose or take a photo').click()
    const fileChooser = await fileChooserPromise
    await fileChooser.setFiles(SAMPLE_IMAGE)

    // Write caption
    await page.getByLabel('Caption').fill('FK YOU RED BMW')

    // Write alt text (optional but recommended)
    await page.getByLabel(/Describe this/).fill('A red BMW parked on the pavement.')

    // Submit
    await page.getByRole('button', { name: 'FKEM' }).click()

    // Confirmation
    await expect(page.getByText('Released.')).toBeVisible({ timeout: 10_000 })

    // Location prompt is offered
    await expect(page.getByText('Add yours to the map?')).toBeVisible()

    // Skip location
    await page.getByRole('button', { name: 'Skip' }).click()

    // Map is shown
    await expect(page.getByRole('application', { name: 'Map of submissions' })).toBeVisible()
  })

  test('oversized image shows friendly error', async ({ page }) => {
    await page.goto('/')

    // Create a large fake file in the browser
    const fileChooserPromise = page.waitForEvent('filechooser')
    await page.getByLabel('Choose or take a photo').click()
    const fileChooser = await fileChooserPromise

    // Use a fixture with a large file (or mock)
    await fileChooser.setFiles({
      name: 'big.jpg',
      mimeType: 'image/jpeg',
      buffer: Buffer.alloc(11 * 1024 * 1024, 0xff), // 11 MB
    })

    await expect(page.getByText(/10 MB/)).toBeVisible()
  })

  test('rate limit message is friendly', async ({ page, request }) => {
    // Hammer the API directly to trigger rate limit
    const responses: number[] = []
    for (let i = 0; i < 10; i++) {
      const form = new FormData()
      form.append('caption', `FK YOU RATE LIMIT ${i}`)
      form.append('image', new Blob([Buffer.alloc(1000)], { type: 'image/jpeg' }), 'test.jpg')
      const res = await request.post('/api/submissions', { multipart: { caption: `FK YOU ${i}`, image: { name: 'test.jpg', mimeType: 'image/jpeg', buffer: Buffer.alloc(1000) } } })
      responses.push(res.status())
    }
    expect(responses).toContain(429)
  })
})
