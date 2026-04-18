// Global test setup — runs before every test file
import { vi } from 'vitest'

// Prevent real KV / DB calls from test modules
vi.mock('@/lib/config', () => ({
  getConfig: vi.fn().mockResolvedValue({
    databaseUrl: 'mock',
    mapsKey: 'mock-maps-key',
    storageAccountName: 'mockaccount',
    ipHashSecret: 'test-secret-for-unit-tests-only',
  }),
  getMapsKey: vi.fn().mockResolvedValue('mock-maps-key'),
}))
