using '../main.bicep'

param environmentName = 'staging'
param location = 'westus2'
param sqlAdminLogin = 'fkemadmin'
param sqlAdminPassword = readEnvironmentVariable('SQL_ADMIN_PASSWORD', '')

// SQL — Basic matches dev; staging tests prod topology at dev cost
param sqlSkuName = 'Basic'
param sqlSkuTier = 'Basic'
param sqlCapacity = 5

// Container Registry — Standard enables geo-replication and content trust (not active yet)
param acrSku = 'Standard'

// Front Door WAF — Detection mode in staging so rule changes can be validated before prevention
param wafMode = 'Detection'

// Log Analytics — 30-day retention
param logRetentionDays = 30

// Blob Storage — LRS (same as dev; GRS reserved for prod)
param storageRedundancy = 'LRS'

// SQL backup storage — Local matches staging blob posture
param sqlBackupStorageRedundancy = 'Local'

// Key Vault — purge protection OFF; staging vaults can be torn down between RC cycles
param kvPurgeProtection = false

param tags = {
  environment: 'staging'
  iteration: 'v0.0'
  project: 'fkem'
  managedBy: 'bicep'
}
