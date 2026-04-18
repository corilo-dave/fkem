/**
 * GET /api/submissions/map
 * Returns a GeoJSON FeatureCollection of live, opted-in submissions.
 * Used by the MapLibre GL JS map component.
 */
import { and, eq, isNotNull } from 'drizzle-orm'
import { NextResponse } from 'next/server'
import { getDb } from '@/db/client'
import { submissions } from '@/db/schema'
import { getConfig } from '@/lib/config'

export async function GET() {
  const db = await getDb()
  const config = await getConfig()

  const rows = await db
    .select({
      id: submissions.id,
      caption: submissions.caption,
      imageThumbPath: submissions.imageThumbPath,
      imageBlurhash: submissions.imageBlurhash,
      altText: submissions.altText,
      latFuzzed: submissions.latFuzzed,
      lonFuzzed: submissions.lonFuzzed,
      neighbourhood: submissions.neighbourhood,
      createdAt: submissions.createdAt,
      expiresAt: submissions.expiresAt,
    })
    .from(submissions)
    .where(
      and(
        eq(submissions.state, 'live'),
        eq(submissions.locationOptedIn, true),
        isNotNull(submissions.latFuzzed),
        isNotNull(submissions.lonFuzzed)
      )
    )

  const features = rows.map((r) => ({
    type: 'Feature' as const,
    geometry: {
      type: 'Point' as const,
      coordinates: [r.lonFuzzed!, r.latFuzzed!],
    },
    properties: {
      id: r.id,
      caption: r.caption,
      thumbUrl: `https://${config.storageAccountName}.blob.core.windows.net/thumbnails/${r.imageThumbPath}`,
      imageBlurhash: r.imageBlurhash,
      altText: r.altText,
      neighbourhood: r.neighbourhood,
      createdAt: r.createdAt.toISOString(),
      expiresAt: r.expiresAt.toISOString(),
    },
  }))

  return NextResponse.json(
    { type: 'FeatureCollection', features },
    {
      headers: {
        // Allow CDN caching for 60 s — map refreshes are not latency-critical
        'Cache-Control': 'public, max-age=60, stale-while-revalidate=30',
      },
    }
  )
}
