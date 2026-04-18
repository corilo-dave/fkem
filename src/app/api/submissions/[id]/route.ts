/**
 * GET /api/submissions/:id
 * Returns a single submission. Shows live and removed_recoverable posts.
 * removed_recoverable posts are accessible via direct link only (not browseable).
 */
import { eq } from 'drizzle-orm'
import { NextResponse } from 'next/server'
import { getDb } from '@/db/client'
import { submissions } from '@/db/schema'
import { getConfig } from '@/lib/config'

export async function GET(
  _request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params
  const db = await getDb()
  const config = await getConfig()

  const [row] = await db.select().from(submissions).where(eq(submissions.id, id))

  if (!row) {
    return NextResponse.json({ error: 'Not found', code: 'not_found' }, { status: 404 })
  }

  // Only live and recoverable-removed posts are visible to the public
  if (row.state !== 'live' && row.state !== 'removed_recoverable') {
    if (row.state === 'removed_final') {
      return NextResponse.json(
        { error: 'Gone. That\'s that.', code: 'removed_final' },
        { status: 410 }
      )
    }
    return NextResponse.json({ error: 'Not found', code: 'not_found' }, { status: 404 })
  }

  const base = `https://${config.storageAccountName}.blob.core.windows.net`

  return NextResponse.json({
    id: row.id,
    state: row.state,
    caption: row.caption,
    altText: row.altText,
    imageUrl: `${base}/submissions/${row.imageBlobPath}`,
    thumbUrl: `${base}/thumbnails/${row.imageThumbPath}`,
    imageBlurhash: row.imageBlurhash,
    locationOptedIn: row.locationOptedIn,
    latFuzzed: row.latFuzzed,
    lonFuzzed: row.lonFuzzed,
    neighbourhood: row.neighbourhood,
    createdAt: row.createdAt.toISOString(),
    expiresAt: row.expiresAt.toISOString(),
    recoveryExpiresAt: row.recoveryExpiresAt?.toISOString() ?? null,
    removedReason: row.removedReason,
    restoredCount: row.restoredCount,
    renewedCount: row.renewedCount,
  })
}
