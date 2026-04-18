'use client'

/**
 * Client-side action buttons for a submission detail page.
 * State-aware: shows different actions for live vs removed_recoverable.
 * The submitter's removal_token allows author-remove.
 */
import { useState } from 'react'
import { useRouter } from 'next/navigation'

interface SubmissionData {
  id: string
  state: string
  recoveryExpiresAt: string | null
}

interface Props {
  submission: SubmissionData
  removalToken?: string
}

type RemovalReason = 'harmful' | 'not_theirs' | 'shouldnt_exist'

export default function SubmissionActions({ submission, removalToken }: Props) {
  const router = useRouter()
  const [busy, setBusy] = useState(false)
  const [showReasons, setShowReasons] = useState(false)
  const [localState, setLocalState] = useState(submission.state)
  const [announcement, setAnnouncement] = useState<string | null>(null)

  async function post(path: string, body?: object) {
    setBusy(true)
    try {
      const res = await fetch(`/api/submissions/${submission.id}${path}`, {
        method: 'POST',
        headers: body ? { 'Content-Type': 'application/json' } : undefined,
        body: body ? JSON.stringify(body) : undefined,
      })
      return await res.json()
    } finally {
      setBusy(false)
    }
  }

  async function handleRemove(reason: RemovalReason) {
    const data = await post('/remove', { reason })
    setLocalState(data.state)
    setShowReasons(false)
    setAnnouncement(reason === 'harmful' ? 'Gone. That\'s that.' : 'Removed. Can be restored within 24 hours.')
  }

  async function handleRestore() {
    const data = await post('/restore')
    setLocalState(data.state)
    setAnnouncement('Back.')
    router.refresh()
  }

  async function handleRenew() {
    const data = await post('/renew')
    if (data.error) {
      setAnnouncement(data.error)
    } else {
      setAnnouncement('Kept alive.')
    }
  }

  async function handleAuthorRemove() {
    if (!removalToken) return
    const data = await post('/author-remove', { removalToken })
    setLocalState(data.state)
    setAnnouncement('Gone. That\'s that.')
  }

  return (
    <div style={{ marginTop: 24, display: 'flex', flexDirection: 'column', gap: 12 }}>
      {announcement && (
        <p role="status" aria-live="polite" style={{ fontSize: '0.9rem', color: 'var(--color-text-muted)' }}>
          {announcement}
        </p>
      )}

      {localState === 'live' && !showReasons && (
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
          <button
            type="button"
            className="btn-ghost"
            onClick={() => setShowReasons(true)}
            disabled={busy}
            aria-label="Remove this post"
          >
            Remove
          </button>
          <button
            type="button"
            className="btn-ghost"
            onClick={handleRenew}
            disabled={busy}
            aria-label="Still relevant — extend this post's life"
          >
            Still relevant
          </button>
          {removalToken && (
            <button
              type="button"
              className="btn-ghost"
              onClick={handleAuthorRemove}
              disabled={busy}
              aria-label="Remove your own post"
            >
              This is mine — remove it
            </button>
          )}
        </div>
      )}

      {localState === 'live' && showReasons && (
        <div>
          <p style={{ fontSize: '0.9rem', marginBottom: 8 }}>
            Why are you removing this?
          </p>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
            <button
              type="button"
              className="btn-ghost"
              onClick={() => handleRemove('harmful')}
              disabled={busy}
            >
              Harmful
            </button>
            <button
              type="button"
              className="btn-ghost"
              onClick={() => handleRemove('not_theirs')}
              disabled={busy}
            >
              Not theirs to share
            </button>
            <button
              type="button"
              className="btn-ghost"
              onClick={() => handleRemove('shouldnt_exist')}
              disabled={busy}
            >
              Just shouldn&apos;t exist
            </button>
            <button
              type="button"
              className="btn-ghost"
              onClick={() => setShowReasons(false)}
              disabled={busy}
            >
              Cancel
            </button>
          </div>
        </div>
      )}

      {localState === 'removed_recoverable' && (
        <button
          type="button"
          className="btn-primary"
          onClick={handleRestore}
          disabled={busy}
          aria-label="Restore this post"
        >
          Restore
        </button>
      )}

      {(localState === 'removed_final') && (
        <p style={{ color: 'var(--color-text-muted)', fontSize: '0.9rem' }}>Gone. That&apos;s that.</p>
      )}
    </div>
  )
}
