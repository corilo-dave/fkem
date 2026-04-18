// keyvaultSecrets.bicep — writes runtime secrets into Key Vault after all resources exist
// Deployed at resource group scope from main.bicep for the same reason as roleAssignments.bicep:
// subscription-scope files cannot parent resources into RG-scoped resources directly.

targetScope = 'resourceGroup'

@description('Name of the Key Vault to write secrets into')
param keyVaultName string

@description('Azure Maps primary key')
@secure()
param mapsKey string

@description('Full ADO.NET connection string for the Azure SQL database')
@secure()
param sqlConnectionString string

@description('SQL Server administrator password (stored for rotation reference)')
@secure()
param sqlAdminPassword string

@description('Storage account name — app builds blob URIs from this')
param storageAccountName string

// ---------------------------------------------------------------------------
// Existing Key Vault — secrets are children of this resource
// ---------------------------------------------------------------------------

resource keyVault 'Microsoft.KeyVault/vaults@2023-07-01' existing = {
  name: keyVaultName
}

// ---------------------------------------------------------------------------
// Secrets
// ---------------------------------------------------------------------------

resource secretMapsKey 'Microsoft.KeyVault/vaults/secrets@2023-07-01' = {
  parent: keyVault
  name: 'azure-maps-key'
  properties: {
    value: mapsKey
    attributes: { enabled: true }
  }
}

resource secretSqlConnectionString 'Microsoft.KeyVault/vaults/secrets@2023-07-01' = {
  parent: keyVault
  name: 'sql-connection-string'
  properties: {
    value: sqlConnectionString
    attributes: { enabled: true }
  }
}

resource secretSqlPassword 'Microsoft.KeyVault/vaults/secrets@2023-07-01' = {
  parent: keyVault
  name: 'sql-admin-password'
  properties: {
    value: sqlAdminPassword
    attributes: { enabled: true }
  }
}

resource secretStorageAccountName 'Microsoft.KeyVault/vaults/secrets@2023-07-01' = {
  parent: keyVault
  name: 'storage-account-name'
  properties: {
    value: storageAccountName
    attributes: { enabled: true }
  }
}
