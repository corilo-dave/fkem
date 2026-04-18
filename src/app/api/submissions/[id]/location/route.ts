/**
 * PATCH /api/submissions/:id/location
 * Adds opt-in location to an existing live submission.
 * Authorised by the removal_token (the submitter's private token).
 * Called after the confirmation screen when the user taps "Add to map".
 */
import { eq } from 'drizzle-orm'
import { NextResponse } from 'next/server'
import { z } from 'zod'
import { env } from '@/env'
import { getDb } from '@/db/client'
import { submissions } from '@/db/schema'
import { fuzzLocation, reverseGeocode } from '@/lib/location'

const bodySchema = z.object({
  removalToken: z.string().uuid(),
  lat: z.number().min(-90).max(90),
  lon: z.number().min(-180).max(180),
})

export async function PATCH(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params

  let body: z.infer<typeof bodySchema>
  try {
    body = bodySchema.parse(await request.json())
  } catch {
    return NextResponse.json({ error: 'Invalid request', code: 'bad_request' }, { status: 400 })
  }

  const db = await getDb()
  const [row] = await db
    .select({ state: submissions.state, removalToken: submissions.removalToken })
    .from(submissions)
    .where(eq(submissions.id, id))

  if (!row) {
    return NextResponse.json({ error: 'Not found', code: 'not_found' }, { status: 404 })
  }

  if (row.removalToken !== body.removalToken) {
    return NextResponse.json({ error: 'Invalid token', code: 'unauthorized' }, { status: 403 })
  }

  if (row.state !== 'live') {
    return NextResponse.json(
      { error: 'Submission is not live', code: 'not_live' },
      { status: 409 }
    )
  }

  const { latFuzzed, lonFuzzed } = fuzzLocation(
    body.lat,
    body.lon,
    env.LOCATION_FUZZ_RADIUS_M,
    env.LOCATION_FUZZ_ALGORITHM
  )

  // Reverse geocode in the background — don't block the response
  const geoPromise = reverseGeocode(latFuzzed, lonFuzzed)

  await db
    .update(submissions)
    .set({
      locationOptedIn: true,
      latTrue: body.lat,
      lonTrue: body.lon,
      latFuzzed,
      lonFuzzed,
    })
    .where(eq(submissions.id, id))

  // Update neighbourhood once geocoding resolves (best-effort)
  geoPromise.then(({ neighbourhood }) => {
    if (neighbourhood) {
      db.update(submissions)
        .set({ neighbourhood })
        .where(eq(submissions.id, id))
        .catch(() => {/* ignore */})
    }
  })

  return NextResponse.json({ ok: true })
}
