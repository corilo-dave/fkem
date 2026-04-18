import { describe, expect, it } from 'vitest'
import { fuzzLocation } from '../location'

const LAT = 37.7749   // San Francisco
const LON = -122.4194
const RADIUS_M = 500

function distance(lat1: number, lon1: number, lat2: number, lon2: number): number {
  const R = 6_371_000
  const dLat = ((lat2 - lat1) * Math.PI) / 180
  const dLon = ((lon2 - lon1) * Math.PI) / 180
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos((lat1 * Math.PI) / 180) *
      Math.cos((lat2 * Math.PI) / 180) *
      Math.sin(dLon / 2) ** 2
  return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a))
}

describe('fuzzLocation — uniform_disk', () => {
  it('returns different coordinates from the input', () => {
    const { latFuzzed, lonFuzzed } = fuzzLocation(LAT, LON, RADIUS_M, 'uniform_disk')
    // Vanishingly unlikely to be exactly equal
    expect(latFuzzed !== LAT || lonFuzzed !== LON).toBe(true)
  })

  it('stays within 2× the requested radius (99.9% of random seeds)', () => {
    for (let i = 0; i < 100; i++) {
      const { latFuzzed, lonFuzzed } = fuzzLocation(LAT, LON, RADIUS_M, 'uniform_disk')
      const d = distance(LAT, LON, latFuzzed, lonFuzzed)
      expect(d).toBeLessThan(RADIUS_M * 2)
    }
  })
})

describe('fuzzLocation — gaussian', () => {
  it('returns different coordinates', () => {
    const { latFuzzed, lonFuzzed } = fuzzLocation(LAT, LON, RADIUS_M, 'gaussian')
    expect(latFuzzed !== LAT || lonFuzzed !== LON).toBe(true)
  })

  it('stays within 5× radius for virtually all samples', () => {
    let failures = 0
    for (let i = 0; i < 100; i++) {
      const { latFuzzed, lonFuzzed } = fuzzLocation(LAT, LON, RADIUS_M, 'gaussian')
      const d = distance(LAT, LON, latFuzzed, lonFuzzed)
      if (d > RADIUS_M * 5) failures++
    }
    expect(failures).toBe(0)
  })
})
