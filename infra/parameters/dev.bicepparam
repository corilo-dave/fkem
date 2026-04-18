using '../main.bicep'

param environmentName = 'dev'
param location = 'westus2'
param sqlAdminLogin = 'fkemadmin'
param sqlAdminPassword = readEnvironmentVariable('SQL_ADMIN_PASSWORD', '')

// SQL — Basic (5 DTU, no SLA, adequate for scratch)
param sqlSkuName = 'Basic'
param sqlSkuTier = 'Basic'
param sqlCapacity = 5

// Container Registry — Basic (lowest cost, not shared with prod)
param acrSku = 'Standard'

// Front Door WAF — Detection mode in dev so infra experiments don't block traffic
param wafMode = 'Detection'

// Log Analytics — 30-day retention
param logRetentionDays = 30

// Blob Storage — LRS (no geo-replication needed in scratch env)
param storageRedundancy = 'LRS'

// SQL backup storage — Local matches LRS blob posture for dev
param sqlBackupStorageRedundancy = 'Local'

// Key Vault — soft-delete on, purge protection OFF so dev vaults can be cleaned up
param kvPurgeProtection = false

param tags = {
  environment: 'dev'
  iteration: 'v0.0'
  project: 'fkem'
  managedBy: 'bicep'
}
