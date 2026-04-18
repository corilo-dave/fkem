/**
 * Runtime config singleton.
 *
 * In production, secrets are read from Azure Key Vault via managed identity.
 * In development, direct env vars are used so no KV access is required locally.
 */

interface RuntimeConfig {
  databaseUrl: string
  mapsKey: string
  storageAccountName: string
  ipHashSecret: string
}

let _config: RuntimeConfig | null = null

export async function getConfig(): Promise<RuntimeConfig> {
  if (_config) return _config

  const isDev = process.env.NODE_ENV !== 'production'

  if (isDev) {
    const missing: string[] = []
    const pick = (key: string) => {
      const v = process.env[key]
      if (!v) missing.push(key)
      return v ?? ''
    }

    _config = {
      databaseUrl: pick('DATABASE_URL'),
      mapsKey: pick('AZURE_MAPS_KEY'),
      storageAccountName: pick('AZURE_STORAGE_ACCOUNT_NAME'),
      ipHashSecret: pick('IP_HASH_SECRET'),
    }

    if (missing.length) {
      console.warn(`[config] Missing local env vars: ${missing.join(', ')}`)
    }
  } else {
    const { getSecret } = await import('./keyvault')
    const [databaseUrl, mapsKey, storageAccountName, ipHashSecret] = await Promise.all([
      getSecret('sql-connection-string'),
      getSecret('azure-maps-key'),
      getSecret('storage-account-name'),
      getSecret('ip-hash-secret'),
    ])
    _config = { databaseUrl, mapsKey, storageAccountName, ipHashSecret }
  }

  return _config
}

/** Expose the Azure Maps key for the client-side map — called by /api/config route. */
export async function getMapsKey(): Promise<string> {
  const config = await getConfig()
  return config.mapsKey
}
