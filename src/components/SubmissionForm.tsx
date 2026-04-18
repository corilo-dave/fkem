'use client'

/**
 * Submission form — §2.1.1
 * Camera-first on mobile, caption + optional alt text, FKEM submit button.
 * Draft (text + photo preview) persisted in component state; localStorage
 * used only for the "always add to map" preference.
 */
import { useRef, useState } from 'react'
import { useRouter } from 'next/navigation'
import { env } from '@/env'

interface SubmitResult {
  id: string
  removalToken: string
  removalUrl: string
  expiresAt: string
}

interface Props {
  onSuccess: (result: SubmitResult) => void
}

const CAPTION_MAX = 280
const IMAGE_MAX_BYTES = 10_485_760

export default function SubmissionForm({ onSuccess }: Props) {
  const [image, setImage] = useState<File | null>(null)
  const [preview, setPreview] = useState<string | null>(null)
  const [caption, setCaption] = useState('')
  const [altText, setAltText] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [submitting, setSubmitting] = useState(false)
  const fileRef = useRef<HTMLInputElement>(null)

  function handleFile(file: File | undefined) {
    if (!file) return
    if (file.size > IMAGE_MAX_BYTES) {
      setError('Image must be under 10 MB.')
      return
    }
    setImage(file)
    setError(null)
    const reader = new FileReader()
    reader.onload = (e) => setPreview(e.target?.result as string)
    reader.readAsDataURL(file)
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    if (!image || !caption.trim()) return

    setSubmitting(true)
    setError(null)

    const body = new FormData()
    body.append('image', image)
    body.append('caption', caption.trim())
    if (altText.trim()) body.append('alt_text', altText.trim())

    try {
      const res = await fetch('/api/submissions', { method: 'POST', body })
      const data = await res.json()

      if (!res.ok) {
        setError(data.error ?? 'Something went wrong. Try again.')
        return
      }

      onSuccess(data as SubmitResult)
    } catch {
      setError('Could not reach the server. Check your connection.')
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <form onSubmit={handleSubmit} noValidate>
      {/* Image picker — capture=camera opens camera directly on mobile */}
      <div className="form-field">
        <input
          ref={fileRef}
          type="file"
          accept="image/*"
          capture="environment"
          aria-label="Photo"
          className="sr-only"
          onChange={(e) => handleFile(e.target.files?.[0])}
        />
        <button
          type="button"
          className="btn-ghost photo-btn"
          onClick={() => fileRef.current?.click()}
          aria-label="Choose or take a photo"
          style={{ width: '100%', minHeight: 120, fontSize: '1.2rem' }}
        >
          {preview ? (
            <img src={preview} alt="Preview" style={{ maxHeight: 240, borderRadius: 2 }} />
          ) : (
            <span>Photo</span>
          )}
        </button>
      </div>

      {/* Caption */}
      <div className="form-field">
        <label htmlFor="caption" className="sr-only">
          Caption
        </label>
        <textarea
          id="caption"
          value={caption}
          onChange={(e) => setCaption(e.target.value)}
          placeholder="FK YOU ..."
          maxLength={CAPTION_MAX}
          rows={3}
          required
          aria-describedby="caption-count"
          style={{ fontSize: '1.1rem', fontWeight: 600, textTransform: 'uppercase' }}
        />
        <span id="caption-count" aria-live="polite" style={{ fontSize: '0.8rem', color: 'var(--color-text-muted)' }}>
          {CAPTION_MAX - caption.length} left
        </span>
      </div>

      {/* Alt text — optional but encouraged */}
      <div className="form-field">
        <label htmlFor="alt-text" style={{ fontSize: '0.85rem', color: 'var(--color-text-muted)' }}>
          Describe this for people who can&apos;t see it{' '}
          <span aria-hidden="true">(optional)</span>
        </label>
        <textarea
          id="alt-text"
          value={altText}
          onChange={(e) => setAltText(e.target.value)}
          placeholder="A red BMW parked on the pavement outside a coffee shop."
          maxLength={CAPTION_MAX}
          rows={2}
          style={{ fontSize: '0.9rem' }}
        />
      </div>

      {error && (
        <p role="alert" style={{ color: 'var(--color-accent)', fontSize: '0.9rem' }}>
          {error}
        </p>
      )}

      <button
        type="submit"
        className="btn-primary"
        disabled={submitting || !image || !caption.trim()}
        aria-busy={submitting}
        style={{ width: '100%', fontSize: '1.4rem', letterSpacing: '0.08em' }}
      >
        {submitting ? 'Releasing…' : 'FKEM'}
      </button>
    </form>
  )
}
