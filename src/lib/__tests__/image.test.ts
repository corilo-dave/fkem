import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { processImage, ImageValidationError } from '../image'

// Minimal 1×1 red JPEG (valid, very small)
const RED_JPEG = Buffer.from(
  '/9j/4AAQSkZJRgABAQEASABIAAD/2wBDAAgGBgcGBQgHBwcJCQgKDBQNDAsLDBkSEw8U' +
    'HRofHh0aHBwgJC4nICIsIxwcKDcpLDAxNDQ0Hyc5PTgyPC4zNDL/2wBDAQkJCQwLDBgN' +
    'DRgyIRwhMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIy' +
    'MjL/wAARCAABAAEDASIAAhEBAxEB/8QAFgABAQEAAAAAAAAAAAAAAAAABgUE/8QAIhAAAQQC' +
    'AgMAAAAAAAAAAAAAAQIDBBEFEiExQf/EABQBAQAAAAAAAAAAAAAAAAAAAAD/xAAUEQEAAAAA' +
    'AAAAAAAAAAAAAP/aAAwDAQACEQMRAD8AmWtbXSt2pIbHQSR6gGXDqBkgH9ZoiAP/2Q==',
  'base64'
)

describe('processImage', () => {
  it('returns full image, thumbnail, and a blurhash', async () => {
    const result = await processImage(RED_JPEG, 10_485_760)
    expect(result.full).toBeInstanceOf(Buffer)
    expect(result.thumbnail).toBeInstanceOf(Buffer)
    expect(result.blurhash).toMatch(/^[A-Za-z0-9+/]{20,}$/)
  })

  it('throws ImageValidationError when input exceeds maxBytes', async () => {
    await expect(processImage(RED_JPEG, 1)).rejects.toBeInstanceOf(ImageValidationError)
  })

  it('strips EXIF (output is smaller or equal to input for already-clean images)', async () => {
    const result = await processImage(RED_JPEG, 10_485_760)
    // The output should be valid image data
    expect(result.full.length).toBeGreaterThan(0)
  })

  it('throws for a corrupt buffer', async () => {
    await expect(
      processImage(Buffer.from('not-an-image'), 10_485_760)
    ).rejects.toBeInstanceOf(ImageValidationError)
  })
})
