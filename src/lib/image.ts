/**
 * Image processing — §3.5, §4.1, §10.4
 *
 * strip EXIF  → sharp's .withoutMetadata() removes GPS and all other metadata
 * thumbnail   → 400px wide WebP at quality 80
 * blurhash    → 4×4 component hash for progressive loading
 */
import { encode as encodeBlurhash } from 'blurhash'
import sharp from 'sharp'

const ALLOWED_FORMATS = new Set(['jpeg', 'jpg', 'png', 'webp', 'gif', 'heic', 'heif', 'avif'])
const THUMBNAIL_WIDTH = 400
const THUMBNAIL_QUALITY = 80

export interface ProcessedImage {
  full: Buffer
  fullContentType: string
  thumbnail: Buffer
  blurhash: string
  width: number
  height: number
}

export class ImageValidationError extends Error {
  constructor(
    message: string,
    public readonly code: 'unsupported_format' | 'too_large' | 'corrupt'
  ) {
    super(message)
    this.name = 'ImageValidationError'
  }
}

export async function processImage(
  input: Buffer,
  maxBytes: number
): Promise<ProcessedImage> {
  if (input.byteLength > maxBytes) {
    throw new ImageValidationError('Image exceeds size limit', 'too_large')
  }

  let meta: sharp.Metadata
  try {
    meta = await sharp(input).metadata()
  } catch {
    throw new ImageValidationError('Could not read image', 'corrupt')
  }

  if (!meta.format || !ALLOWED_FORMATS.has(meta.format)) {
    throw new ImageValidationError(`Unsupported format: ${meta.format}`, 'unsupported_format')
  }

  // Strip EXIF and keep the original format (JPEG → JPEG, PNG → PNG, etc.)
  const full = await sharp(input).withoutMetadata().toBuffer()
  const fullContentType = `image/${meta.format === 'jpg' ? 'jpeg' : meta.format}`

  // Thumbnail as WebP — better compression, widely supported
  const thumbnail = await sharp(input)
    .withoutMetadata()
    .resize(THUMBNAIL_WIDTH, undefined, { fit: 'inside', withoutEnlargement: true })
    .webp({ quality: THUMBNAIL_QUALITY })
    .toBuffer()

  // Blurhash from a tiny 32×32 RGBA raster
  const { data, info } = await sharp(input)
    .resize(32, 32, { fit: 'inside' })
    .ensureAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true })

  const bh = encodeBlurhash(new Uint8ClampedArray(data), info.width, info.height, 4, 4)

  return {
    full,
    fullContentType,
    thumbnail,
    blurhash: bh,
    width: meta.width ?? 0,
    height: meta.height ?? 0,
  }
}
