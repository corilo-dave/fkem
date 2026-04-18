/**
 * GET /api/config
 * Returns client-safe runtime configuration.
 * The Azure Maps key is fetched server-side and returned here; it never
 * appears in the Next.js build bundle.
 */
import { NextResponse } from 'next/server'
import { getMapsKey } from '@/lib/config'

export async function GET() {
  const mapsKey = await getMapsKey()
  return NextResponse.json(
    { mapsKey },
    { headers: { 'Cache-Control': 'private, max-age=3600' } }
  )
}
