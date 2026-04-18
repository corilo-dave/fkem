/**
 * Submission detail page — §3.4, §4.2, §4.3
 * Shows the submission with state-appropriate actions:
 *   live               → Remove (community), Renew (still relevant)
 *   removed_recoverable→ Restore
 * The ?token= query param is the submitter's removal token.
 */
import { notFound } from 'next/navigation'
import { headers } from 'next/headers'
import type { Metadata } from 'next'
import SubmissionActions from './SubmissionActions'
import { env } from '@/env'

interface SubmissionData {
  id: string
  state: string
  caption: string | null
  altText: string | null
  imageUrl: string
  thumbUrl: string
  imageBlurhash: string | null
  neighbourhood: string | null
  createdAt: string
  expiresAt: string
  recoveryExpiresAt: string | null
  removedReason: string | null
  restoredCount: number
  renewedCount: number
}

async function getSubmission(id: string): Promise<SubmissionData | null> {
  const headerList = await headers()
  const host = headerList.get('host') ?? 'localhost:3000'
  const proto = process.env.NODE_ENV === 'production' ? 'https' : 'http'

  const res = await fetch(`${proto}://${host}/api/submissions/${id}`, {
    next: { revalidate: 0 },
  })

  if (res.status === 404 || res.status === 410) return null
  if (!res.ok) return null
  return res.json()
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ id: string }>
}): Promise<Metadata> {
  const { id } = await params
  const data = await getSubmission(id)
  return {
    title: data?.caption ? `${data.caption} — FKEM` : 'FKEM',
    description: data?.caption ?? 'Something happened. Release it.',
    openGraph: {
      images: data?.thumbUrl ? [data.thumbUrl] : [],
    },
  }
}

export default async function SubmissionPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>
  searchParams: Promise<{ token?: string }>
}) {
  const { id } = await params
  const { token } = await searchParams
  const data = await getSubmission(id)

  if (!data) notFound()

  const decayRatio = (() => {
    const now = Date.now()
    const created = new Date(data.createdAt).getTime()
    const expires = new Date(data.expiresAt).getTime()
    return Math.min((now - created) / (expires - created), 1)
  })()

  const imageOpacity = Math.max(1 - decayRatio * 0.6, 0.4)

  return (
    <main style={{ maxWidth: 600, margin: '0 auto', padding: '24px' }}>
      <a
        href="/"
        style={{ fontSize: '0.85rem', color: 'var(--color-text-muted)', display: 'block', marginBottom: 24 }}
      >
        ← FKEM
      </a>

      {data.state === 'removed_recoverable' && (
        <p
          role="status"
          style={{
            padding: '8px 12px',
            background: 'var(--color-surface)',
            border: '1px solid var(--color-border)',
            marginBottom: 16,
            fontSize: '0.9rem',
          }}
        >
          This was removed. It can be restored until{' '}
          {data.recoveryExpiresAt
            ? new Date(data.recoveryExpiresAt).toLocaleString()
            : 'the window closes'}
          .
        </p>
      )}

      <figure style={{ margin: 0 }}>
        <img
          src={data.imageUrl}
          alt={data.altText ?? ''}
          style={{
            width: '100%',
            borderRadius: 2,
            display: 'block',
            opacity: imageOpacity,
            transition: 'opacity 0.3s',
          }}
        />
        {data.caption && (
          <figcaption
            className="caption-hero"
            style={{ marginTop: 16, textTransform: 'uppercase' }}
          >
            {data.caption}
          </figcaption>
        )}
      </figure>

      {data.neighbourhood && (
        <p style={{ marginTop: 8, color: 'var(--color-text-muted)', fontSize: '0.85rem' }}>
          {data.neighbourhood}
        </p>
      )}

      <SubmissionActions
        submission={data}
        removalToken={token}
      />

      <footer style={{ marginTop: 32, fontSize: '0.75rem', color: 'var(--color-text-muted)' }}>
        <p>Posted {new Date(data.createdAt).toLocaleDateString()}</p>
        <p>Fades {new Date(data.expiresAt).toLocaleDateString()}</p>
        {data.renewedCount > 0 && <p>Renewed {data.renewedCount} time{data.renewedCount !== 1 ? 's' : ''}</p>}
      </footer>
    </main>
  )
}
