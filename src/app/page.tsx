'use client'

/**
 * Landing page — §2.1.1
 * Large "FKEM" title, photo + caption form, post-submission confirmation + map.
 */
import { Suspense, useState } from 'react'
import dynamic from 'next/dynamic'
import SubmissionForm from '@/components/SubmissionForm'
import LocationPrompt from '@/components/LocationPrompt'

const MapView = dynamic(() => import('@/components/MapView'), { ssr: false })

interface SubmitResult {
  id: string
  removalToken: string
  removalUrl: string
  expiresAt: string
}

type Phase = 'form' | 'location' | 'done'

export default function Home() {
  const [result, setResult] = useState<SubmitResult | null>(null)
  const [phase, setPhase] = useState<Phase>('form')

  function handleSuccess(r: SubmitResult) {
    setResult(r)
    setPhase('location')
  }

  return (
    <div style={{ minHeight: '100dvh', display: 'flex', flexDirection: 'column' }}>
      {/* Header */}
      <header style={{ padding: '24px 24px 0' }}>
        <h1
          style={{
            fontSize: 'clamp(48px, 12vw, 96px)',
            fontWeight: 900,
            letterSpacing: '-0.03em',
            lineHeight: 1,
          }}
          aria-label="FKEM"
        >
          FKEM
        </h1>
        {phase === 'form' && (
          <p style={{ marginTop: 8, color: 'var(--color-text-muted)', fontSize: '0.95rem' }}>
            Something happened. Release it.
          </p>
        )}
      </header>

      <main
        style={{
          flex: 1,
          padding: '24px',
          maxWidth: 600,
          width: '100%',
          margin: '0 auto',
          display: 'flex',
          flexDirection: 'column',
          gap: 24,
        }}
      >
        {phase === 'form' && <SubmissionForm onSuccess={handleSuccess} />}

        {phase === 'location' && result && (
          <div>
            {/* Confirmation — §10.1 voice: "Released." */}
            <p
              style={{
                fontSize: 'clamp(28px, 6vw, 40px)',
                fontWeight: 700,
                marginBottom: 24,
              }}
              role="status"
              aria-live="polite"
            >
              Released.
            </p>

            <LocationPrompt
              submissionId={result.id}
              removalToken={result.removalToken}
              onDone={() => setPhase('done')}
            />

            {/* Removal link — show prominently, encourage saving */}
            <div
              style={{
                marginTop: 24,
                padding: 16,
                background: 'var(--color-surface)',
                border: '1px solid var(--color-border)',
                borderRadius: 2,
                fontSize: '0.85rem',
              }}
            >
              <p style={{ marginBottom: 8, color: 'var(--color-text-muted)' }}>
                Your removal link — save this if you want to take it down later:
              </p>
              <a
                href={result.removalUrl}
                style={{
                  wordBreak: 'break-all',
                  color: 'var(--color-text)',
                  textDecoration: 'underline',
                }}
              >
                {typeof window !== 'undefined'
                  ? `${window.location.origin}${result.removalUrl}`
                  : result.removalUrl}
              </a>
            </div>
          </div>
        )}

        {phase === 'done' && (
          <div>
            <p style={{ fontSize: '1rem', color: 'var(--color-text-muted)', marginBottom: 24 }}>
              It&apos;s out there.
            </p>

            {/* Map of recent submissions */}
            <div style={{ height: '60vh', borderRadius: 2, overflow: 'hidden' }}>
              <MapView />
            </div>

            <div style={{ marginTop: 16, display: 'flex', gap: 12 }}>
              <button
                type="button"
                className="btn-ghost"
                onClick={() => {
                  setResult(null)
                  setPhase('form')
                }}
              >
                Another one
              </button>
              <a href="/gallery" className="btn-ghost">
                Recent
              </a>
            </div>
          </div>
        )}
      </main>
    </div>
  )
}
