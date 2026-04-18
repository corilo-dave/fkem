using '../main.bicep'

param environmentName = 'prod'
param location = 'westus2'
param sqlAdminLogin = 'fkemadmin'
param sqlAdminPassword = readEnvironmentVariable('SQL_ADMIN_PASSWORD', '')

// SQL — Basic per spec; upgrade to Standard S1 when SLA matters
param sqlSkuName = 'Basic'
param sqlSkuTier = 'Basic'
param sqlCapacity = 5

// Container Registry — Standard for webhook and geo-replication support
param acrSku = 'Standard'

// Front Door WAF — Prevention mode in prod; blocks matched requests rather than logging them
param wafMode = 'Prevention'

// Log Analytics — 90-day retention (§5.6: "default Azure SKU behaviour")
param logRetentionDays = 90

// Blob Storage — GRS for regional failover durability (§5.6)
param storageRedundancy = 'GRS'

// SQL backup storage — Geo aligns with GRS blob posture for prod (§5.6)
param sqlBackupStorageRedundancy = 'Geo'

// Key Vault — purge protection ON in prod; guards against accidental permanent secret loss
param kvPurgeProtection = true

param tags = {
  environment: 'prod'
  iteration: 'v0.0'
  project: 'fkem'
  managedBy: 'bicep'
}
