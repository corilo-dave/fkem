/**
 * Location fuzzing and reverse geocoding — §2.4, §3.3, §3.5
 *
 * Fuzzing algorithms:
 *   uniform_disk — uniform random point inside a disk of radius R (default)
 *   gaussian     — Gaussian displacement with σ = R/2 (~95% within R)
 *
 * True coordinates are stored alongside fuzzed ones so fuzzing can be re-run
 * if policy shifts (e.g. radius change) without re-collecting location data.
 */

export interface FuzzedLocation {
  latFuzzed: number
  lonFuzzed: number
}

// Approximate metres-per-degree at the equator (good enough for 500m fuzzing)
const METRES_PER_DEGREE_LAT = 111_320

function metersPerDegreeLon(lat: number): number {
  return METRES_PER_DEGREE_LAT * Math.cos((lat * Math.PI) / 180)
}

function gaussianRandom(): number {
  // Box-Muller transform — returns a standard normal deviate
  const u = Math.random() || Number.EPSILON
  const v = Math.random()
  return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v)
}

function fuzzUniformDisk(lat: number, lon: number, radiusM: number): FuzzedLocation {
  // Uniform sampling in a disk: r = R * sqrt(uniform) to avoid centre bias
  const r = radiusM * Math.sqrt(Math.random())
  const theta = Math.random() * 2 * Math.PI
  const dx = r * Math.cos(theta)
  const dy = r * Math.sin(theta)
  return {
    latFuzzed: lat + dy / METRES_PER_DEGREE_LAT,
    lonFuzzed: lon + dx / metersPerDegreeLon(lat),
  }
}

function fuzzGaussian(lat: number, lon: number, radiusM: number): FuzzedLocation {
  const sigma = radiusM / 2
  const dx = gaussianRandom() * sigma
  const dy = gaussianRandom() * sigma
  return {
    latFuzzed: lat + dy / METRES_PER_DEGREE_LAT,
    lonFuzzed: lon + dx / metersPerDegreeLon(lat),
  }
}

export function fuzzLocation(
  lat: number,
  lon: number,
  radiusM: number,
  algorithm: 'uniform_disk' | 'gaussian'
): FuzzedLocation {
  return algorithm === 'gaussian'
    ? fuzzGaussian(lat, lon, radiusM)
    : fuzzUniformDisk(lat, lon, radiusM)
}

// ── Reverse geocoding via Azure Maps REST API ─────────────────────────────────

export interface ReverseGeocodeResult {
  neighbourhood: string | null
}

export async function reverseGeocode(
  lat: number,
  lon: number
): Promise<ReverseGeocodeResult> {
  try {
    const { getMapsKey } = await import('./config')
    const key = await getMapsKey()

    const url =
      `https://atlas.microsoft.com/geocode/reverse?api-version=2025-01-01` +
      `&coordinates=${lon},${lat}` +
      `&subscription-key=${encodeURIComponent(key)}`

    const res = await fetch(url, { signal: AbortSignal.timeout(5000) })
    if (!res.ok) return { neighbourhood: null }

    const data = (await res.json()) as {
      features?: Array<{
        properties?: {
          address?: { neighborhood?: string; locality?: string; countrySubdivision?: string }
        }
      }>
    }

    const addr = data.features?.[0]?.properties?.address
    const label =
      addr?.neighborhood ?? addr?.locality ?? addr?.countrySubdivision ?? null

    return { neighbourhood: label }
  } catch {
    return { neighbourhood: null }
  }
}
