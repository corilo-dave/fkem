/**
 * Gallery — §2.5 (optional, minimal implementation)
 * Chronological grid of recent live submissions, no location.
 */
import { headers } from 'next/headers'
import type { Metadata } from 'next'

export const metadata: Metadata = {
  title: 'Recent — FKEM',
}

interface Item {
  id: string
  caption: string | null
  thumbUrl: string
  imageBlurhash: string | null
  altText: string | null
  createdAt: string
  expiresAt: string
  neighbourhood: string | null
}

async function fetchItems(): Promise<Item[]> {
  const headerList = await headers()
  const host = headerList.get('host') ?? 'localhost:3000'
  const proto = process.env.NODE_ENV === 'production' ? 'https' : 'http'
  const res = await fetch(`${proto}://${host}/api/submissions?limit=50`, {
    next: { revalidate: 30 },
  })
  if (!res.ok) return []
  const { items } = await res.json()
  return items ?? []
}

export default async function GalleryPage() {
  const items = await fetchItems()

  return (
    <main style={{ maxWidth: 900, margin: '0 auto', padding: 24 }}>
      <header style={{ marginBottom: 32 }}>
        <a href="/" style={{ fontSize: '0.85rem', color: 'var(--color-text-muted)' }}>
          ← FKEM
        </a>
        <h1 style={{ marginTop: 8, fontSize: '1.4rem', fontWeight: 700 }}>Recent</h1>
      </header>

      {items.length === 0 ? (
        <p style={{ color: 'var(--color-text-muted)' }}>Nothing here. Yet.</p>
      ) : (
        <div
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fill, minmax(260px, 1fr))',
            gap: 16,
          }}
        >
          {items.map((item) => {
            const decayRatio = Math.min(
              (Date.now() - new Date(item.createdAt).getTime()) /
                (new Date(item.expiresAt).getTime() - new Date(item.createdAt).getTime()),
              1
            )
            const opacity = Math.max(1 - decayRatio * 0.6, 0.4)

            return (
              <a
                key={item.id}
                href={`/submissions/${item.id}`}
                style={{ textDecoration: 'none', color: 'inherit', display: 'block', opacity }}
                aria-label={`${item.caption ?? 'Submission'}${item.neighbourhood ? `, ${item.neighbourhood}` : ''}`}
              >
                <img
                  src={item.thumbUrl}
                  alt={item.altText ?? ''}
                  loading="lazy"
                  style={{ width: '100%', borderRadius: 2, display: 'block' }}
                />
                {item.caption && (
                  <p
                    style={{
                      marginTop: 8,
                      fontWeight: 700,
                      textTransform: 'uppercase',
                      fontSize: '0.95rem',
                    }}
                  >
                    {item.caption}
                  </p>
                )}
                {item.neighbourhood && (
                  <p style={{ fontSize: '0.75rem', color: 'var(--color-text-muted)', marginTop: 2 }}>
                    {item.neighbourhood}
                  </p>
                )}
              </a>
            )
          })}
        </div>
      )}
    </main>
  )
}
