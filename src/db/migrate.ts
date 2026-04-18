/**
 * Migration runner — execute the raw SQL files in /migrations against the
 * target database.  Run with:
 *   DATABASE_URL="..." node --import tsx/esm src/db/migrate.ts
 */
import { readdir, readFile } from 'node:fs/promises'
import { join } from 'node:path'
import mssql from 'mssql'

async function run() {
  const url = process.env.DATABASE_URL
  if (!url) throw new Error('DATABASE_URL is required')

  const pool = await mssql.connect(url)

  // Ensure migration tracking table exists
  await pool.request().query(`
    IF NOT EXISTS (
      SELECT 1 FROM sys.tables WHERE name = '_migrations'
    )
    CREATE TABLE _migrations (
      name NVARCHAR(255) PRIMARY KEY,
      applied_at DATETIME2 NOT NULL DEFAULT SYSUTCDATETIME()
    )
  `)

  const migrationsDir = join(process.cwd(), 'migrations')
  const files = (await readdir(migrationsDir))
    .filter((f) => f.endsWith('.sql'))
    .sort()

  for (const file of files) {
    const result = await pool
      .request()
      .input('name', mssql.NVarChar, file)
      .query('SELECT 1 FROM _migrations WHERE name = @name')

    if (result.recordset.length > 0) {
      console.log(`skip  ${file}`)
      continue
    }

    console.log(`apply ${file}`)
    const sql = await readFile(join(migrationsDir, file), 'utf8')

    // Split on GO statements (T-SQL batch separator) and run each batch
    const batches = sql.split(/^\s*GO\s*$/im).filter((b) => b.trim())
    for (const batch of batches) {
      await pool.request().query(batch)
    }

    await pool
      .request()
      .input('name', mssql.NVarChar, file)
      .query('INSERT INTO _migrations (name) VALUES (@name)')
  }

  await pool.close()
  console.log('migrations complete')
}

run().catch((err) => {
  console.error(err)
  process.exit(1)
})
