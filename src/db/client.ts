import { drizzle } from 'drizzle-orm/mssql'
import mssql from 'mssql'
import * as schema from './schema'

let _db: ReturnType<typeof drizzle<typeof schema>> | null = null
let _pool: mssql.ConnectionPool | null = null

export async function getDb() {
  if (_db) return _db

  const { getConfig } = await import('@/lib/config')
  const config = await getConfig()

  _pool = await mssql.connect(config.databaseUrl)
  _db = drizzle(_pool, { schema })
  return _db
}

export async function closeDb() {
  if (_pool) {
    await _pool.close()
    _pool = null
    _db = null
  }
}
