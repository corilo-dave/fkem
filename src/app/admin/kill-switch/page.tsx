'use client'

import { useEffect, useState } from 'react'

export default function KillSwitch() {
  const [enabled, setEnabled] = useState(false)
  const [loading, setLoading] = useState(true)
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    fetch('/api/admin/kill-switch')
      .then((r) => r.json())
      .then((d) => setEnabled(d.enabled))
      .finally(() => setLoading(false))
  }, [])

  async function toggle() {
    const next = !enabled
    const label = next ? 'BLOCK all new submissions' : 'RESUME submissions'
    if (!confirm(`This will ${label}. Continue?`)) return

    setBusy(true)
    const res = await fetch('/api/admin/kill-switch', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ enabled: next }),
    })
    if (res.ok) setEnabled(next)
    else alert('Failed to update kill switch')
    setBusy(false)
  }

  if (loading) return <p>Loading…</p>

  return (
    <div>
      <h1>Kill switch</h1>
      <p>
        Status: <strong>{enabled ? 'SUBMISSIONS BLOCKED' : 'Accepting submissions'}</strong>
      </p>
      <button onClick={toggle} disabled={busy} style={{ background: enabled ? '#c00' : undefined }}>
        {enabled ? 'Resume submissions' : 'Block all submissions'}
      </button>
      <p style={{ fontSize: '0.85em', opacity: 0.6 }}>
        When engaged, new submissions return a 503. Existing posts, removal, restore, and
        renewal continue to function normally.
      </p>
    </div>
  )
}
