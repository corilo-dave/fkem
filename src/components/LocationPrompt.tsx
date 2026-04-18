'use client'

/**
 * Post-submission location prompt — §2.1.1 step 6
 * "Add yours to the map?" — shown after a successful submission.
 */
import { useState } from 'react'

interface Props {
  submissionId: string
  removalToken: string
  onDone: () => void
}

const LS_KEY = 'fkem_always_add_to_map'

export default function LocationPrompt({ submissionId, removalToken, onDone }: Props) {
  const [loading, setLoading] = useState(false)
  const [alwaysAdd, setAlwaysAdd] = useState(
    typeof localStorage !== 'undefined' && localStorage.getItem(LS_KEY) === 'true'
  )

  async function addToMap() {
    setLoading(true)

    const requestLocation = (): Promise<GeolocationPosition> =>
      new Promise((resolve, reject) =>
        navigator.geolocation.getCurrentPosition(resolve, reject, {
          enableHighAccuracy: false,
          timeout: 10_000,
        })
      )

    try {
      const pos = await requestLocation()
      await fetch(`/api/submissions/${submissionId}/location`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          removalToken,
          lat: pos.coords.latitude,
          lon: pos.coords.longitude,
        }),
      })

      if (alwaysAdd) {
        localStorage.setItem(LS_KEY, 'true')
      }
    } catch {
      // Geolocation denied or unavailable — continue without location
    } finally {
      setLoading(false)
      onDone()
    }
  }

  return (
    <div role="dialog" aria-label="Add to map" style={{ padding: '16px 0' }}>
      <p style={{ marginBottom: 12 }}>Add yours to the map?</p>

      <div style={{ display: 'flex', gap: 8, marginBottom: 12 }}>
        <button
          type="button"
          className="btn-primary"
          onClick={addToMap}
          disabled={loading}
          aria-busy={loading}
        >
          {loading ? 'Getting location…' : 'Add to map'}
        </button>
        <button type="button" className="btn-ghost" onClick={onDone}>
          Skip
        </button>
      </div>

      <label style={{ fontSize: '0.85rem', display: 'flex', gap: 8, alignItems: 'center' }}>
        <input
          type="checkbox"
          checked={alwaysAdd}
          onChange={(e) => {
            setAlwaysAdd(e.target.checked)
            if (!e.target.checked) localStorage.removeItem(LS_KEY)
          }}
        />
        Always add to map
      </label>
    </div>
  )
}
