import { eq } from 'drizzle-orm'
import { NextResponse } from 'next/server'
import { z } from 'zod'
import { auth } from '@/lib/auth'
import { getDb } from '@/db/client'
import { adminActions, adminSettings } from '@/db/schema'

const bodySchema = z.object({ enabled: z.boolean() })

export async function POST(request: Request) {
  const session = await auth()
  if (!session) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }

  let body: z.infer<typeof bodySchema>
  try {
    body = bodySchema.parse(await request.json())
  } catch {
    return NextResponse.json({ error: 'Invalid request' }, { status: 400 })
  }

  const db = await getDb()
  const now = new Date()

  await db.transaction(async (tx) => {
    await tx
      .update(adminSettings)
      .set({ value: body.enabled ? 'true' : 'false', updatedAt: now })
      .where(eq(adminSettings.key, 'kill_switch'))

    await tx.insert(adminActions).values({
      action: 'kill_switch_toggle',
      detail: body.enabled ? 'enabled' : 'disabled',
      actor: session.user?.email ?? 'unknown',
      occurredAt: now,
    })
  })

  return NextResponse.json({ enabled: body.enabled })
}

export async function GET() {
  const session = await auth()
  if (!session) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }

  const db = await getDb()
  const [setting] = await db
    .select({ value: adminSettings.value })
    .from(adminSettings)
    .where(eq(adminSettings.key, 'kill_switch'))

  return NextResponse.json({ enabled: setting?.value === 'true' })
}
