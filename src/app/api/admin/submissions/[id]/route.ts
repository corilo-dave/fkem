import { eq } from 'drizzle-orm'
import { NextResponse } from 'next/server'
import { auth } from '@/lib/auth'
import { getDb } from '@/db/client'
import { adminActions, removals, submissions } from '@/db/schema'
import { deleteBlob } from '@/lib/storage'
import { getConfig } from '@/lib/config'

export async function GET(
  _request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const session = await auth()
  if (!session) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

  const { id } = await params
  const db = await getDb()
  const config = await getConfig()

  const [row] = await db.select().from(submissions).where(eq(submissions.id, id))
  if (!row) return NextResponse.json({ error: 'Not found' }, { status: 404 })

  const attemptHistory = await db
    .select()
    .from(removals)
    .where(eq(removals.submissionId, id))

  const base = `https://${config.storageAccountName}.blob.core.windows.net`

  return NextResponse.json({
    ...row,
    imageUrl: `${base}/submissions/${row.imageBlobPath}`,
    thumbUrl: `${base}/thumbnails/${row.imageThumbPath}`,
    removalHistory: attemptHistory,
  })
}

// Force remove (soft-delete to removed_final)
export async function PATCH(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const session = await auth()
  if (!session) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

  const { id } = await params
  const db = await getDb()
  const now = new Date()

  await db.transaction(async (tx) => {
    await tx
      .update(submissions)
      .set({ state: 'removed_final', removedAt: now, removedReason: 'admin' })
      .where(eq(submissions.id, id))

    await tx.insert(removals).values({
      submissionId: id,
      action: 'admin_remove',
      reason: 'admin',
      actorIpHash: null,
      occurredAt: now,
    })

    await tx.insert(adminActions).values({
      action: 'force_remove',
      detail: id,
      actor: session.user?.email ?? 'unknown',
      occurredAt: now,
    })
  })

  return NextResponse.json({ state: 'removed_final' })
}

// Hard delete (purge row + blobs)
export async function DELETE(
  _request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const session = await auth()
  if (!session) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

  const { id } = await params
  const db = await getDb()

  const [row] = await db
    .select({ imageBlobPath: submissions.imageBlobPath, imageThumbPath: submissions.imageThumbPath })
    .from(submissions)
    .where(eq(submissions.id, id))

  if (!row) return NextResponse.json({ error: 'Not found' }, { status: 404 })

  // Delete blobs (best-effort — don't fail the whole operation if blob is missing)
  await Promise.allSettled([
    deleteBlob('submissions', row.imageBlobPath),
    deleteBlob('thumbnails', row.imageThumbPath),
  ])

  await db.transaction(async (tx) => {
    // Remove child rows first (FK constraints)
    await tx.delete(removals).where(eq(removals.submissionId, id))
    await tx.delete(submissions).where(eq(submissions.id, id))

    await tx.insert(adminActions).values({
      action: 'hard_delete',
      detail: id,
      actor: session.user?.email ?? 'unknown',
      occurredAt: new Date(),
    })
  })

  return NextResponse.json({ deleted: true })
}
