'use client'

import { useState } from 'react'

interface SubmissionDetail {
  id: string
  state: string
  caption: string | null
  altText: string | null
  imageUrl: string
  thumbUrl: string
  createdAt: string
  removedReason: string | null
  ipHash: string
  removalHistory: Array<{ action: string; reason: string | null; occurredAt: string }>
}

export default function FindSubmission() {
  const [id, setId] = useState('')
  const [data, setData] = useState<SubmissionDetail | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  async function lookup(e: React.FormEvent) {
    e.preventDefault()
    setBusy(true)
    setError(null)
    setData(null)
    try {
      const res = await fetch(`/api/admin/submissions/${id.trim()}`)
      if (!res.ok) {
        setError((await res.json()).error ?? 'Not found')
      } else {
        setData(await res.json())
      }
    } catch {
      setError('Request failed')
    } finally {
      setBusy(false)
    }
  }

  async function action(method: string, path: string) {
    if (!confirm('Are you sure?')) return
    const res = await fetch(`/api/admin/submissions/${id}${path}`, { method })
    if (res.ok) {
      alert('Done.')
      setData(null)
    } else {
      alert('Error: ' + ((await res.json()).error ?? 'unknown'))
    }
  }

  return (
    <div>
      <h1>Find submission</h1>
      <form onSubmit={lookup}>
        <input
          type="text"
          value={id}
          onChange={(e) => setId(e.target.value)}
          placeholder="Submission UUID"
          required
        />
        <button type="submit" disabled={busy}>
          {busy ? 'Looking up…' : 'Look up'}
        </button>
      </form>

      {error && <p style={{ color: 'red' }}>{error}</p>}

      {data && (
        <article>
          <img src={data.thumbUrl} alt={data.altText ?? ''} style={{ maxWidth: 400 }} />
          <dl>
            <dt>ID</dt><dd>{data.id}</dd>
            <dt>State</dt><dd>{data.state}</dd>
            <dt>Caption</dt><dd>{data.caption}</dd>
            <dt>Created</dt><dd>{data.createdAt}</dd>
            <dt>Reason</dt><dd>{data.removedReason ?? '—'}</dd>
          </dl>

          <h2>Actions</h2>
          <button onClick={() => action('PATCH', '')}>Force remove</button>
          <button onClick={() => action('DELETE', '')}>Hard delete (purge blobs)</button>

          <h2>Removal history</h2>
          <ul>
            {data.removalHistory.map((r, i) => (
              <li key={i}>{r.action} — {r.reason ?? '—'} — {r.occurredAt}</li>
            ))}
          </ul>
        </article>
      )}
    </div>
  )
}
