// main.bicep — subscription-scope orchestrator for FKEM infrastructure
//
// Deployment order (Bicep resolves this from the dependency graph):
//   1. Resource group
//   2. monitoring  — Log Analytics + App Insights (everything else references these)
//   3. keyvault    — Key Vault (app reads secrets from here at runtime)
//   4. storage     — Blob Storage (parallel with database, registry, maps)
//   5. database    — Azure SQL
//   6. registry    — Container Registry
//   7. maps        — Azure Maps
//   8. ai-services — scaffold only, no resources in v0.0
//   9. app         — Container Apps Environment + Container App (needs keyvault, registry, monitoring)
//  10. network     — Front Door + WAF (needs app FQDN)
//  11. Role assignments — RBAC wiring for the Container App managed identity
//  12. Key Vault secrets — runtime secrets stored after all resources exist

targetScope = 'subscription'

// ===========================================================================
// Parameters
// ===========================================================================

@description('Short environment name: dev | staging | prod')
@allowed(['dev', 'staging', 'prod'])
param environmentName string

@description('Azure region for all resources')
param location string

@description('SQL Server administrator login name')
param sqlAdminLogin string

@description('SQL Server administrator password — never stored in param files; passed from the pipeline')
@secure()
param sqlAdminPassword string

@description('SQL Database SKU name')
param sqlSkuName string

@description('SQL Database SKU tier')
param sqlSkuTier string

@description('SQL Database DTU capacity')
param sqlCapacity int

@description('SQL backup storage redundancy: Local for dev/staging, Geo for prod')
@allowed(['Local', 'Zone', 'Geo', 'GeoZone'])
param sqlBackupStorageRedundancy string

@description('Azure Container Registry SKU')
@allowed(['Basic', 'Standard', 'Premium'])
param acrSku string

@description('Front Door WAF mode: Detection for dev/staging, Prevention for prod')
@allowed(['Detection', 'Prevention'])
param wafMode string

@description('Log Analytics data retention in days')
param logRetentionDays int

@description('Blob Storage redundancy: LRS for dev/staging, GRS for prod')
@allowed(['LRS', 'GRS', 'ZRS', 'GZRS'])
param storageRedundancy string

@description('Enable Key Vault purge protection (prod only)')
param kvPurgeProtection bool

@description('Resource tags applied to every resource')
param tags object

// ===========================================================================
// Resource group
// ===========================================================================

resource rg 'Microsoft.Resources/resourceGroups@2023-07-01' = {
  name: 'rg-fkem-${environmentName}'
  location: location
  tags: tags
}

// ===========================================================================
// Module: monitoring (deployed first — workspaceId is referenced everywhere)
// ===========================================================================

module monitoring 'modules/monitoring.bicep' = {
  name: 'monitoring'
  scope: rg
  params: {
    environmentName: environmentName
    location: location
    retentionDays: logRetentionDays
    tags: tags
  }
}

// Workspace shared key — listKeys() requires the resource ID to be known at deployment
// start (before modules execute). The workspace name is deterministic (no random suffix),
// so we construct the full ID directly rather than using the module output.
var workspaceKey = listKeys(
  resourceId(subscription().subscriptionId, 'rg-fkem-${environmentName}', 'Microsoft.OperationalInsights/workspaces', 'log-fkem-${environmentName}'),
  '2023-09-01'
).primarySharedKey

// ===========================================================================
// Module: keyvault
// ===========================================================================

module keyvault 'modules/keyvault.bicep' = {
  name: 'keyvault'
  scope: rg
  params: {
    environmentName: environmentName
    location: location
    purgeProtectionEnabled: kvPurgeProtection
    workspaceId: monitoring.outputs.workspaceId
    tags: tags
  }
}

// ===========================================================================
// Modules: storage, database, registry, maps, ai-services
// These are independent of each other — Bicep deploys them in parallel.
// ===========================================================================

module storage 'modules/storage.bicep' = {
  name: 'storage'
  scope: rg
  params: {
    environmentName: environmentName
    location: location
    redundancy: storageRedundancy
    workspaceId: monitoring.outputs.workspaceId
    tags: tags
  }
}

module database 'modules/database.bicep' = {
  name: 'database'
  scope: rg
  params: {
    environmentName: environmentName
    location: location
    adminLogin: sqlAdminLogin
    adminPassword: sqlAdminPassword
    skuName: sqlSkuName
    skuTier: sqlSkuTier
    capacity: sqlCapacity
    backupStorageRedundancy: sqlBackupStorageRedundancy
    workspaceId: monitoring.outputs.workspaceId
    tags: tags
  }
}

module registry 'modules/registry.bicep' = {
  name: 'registry'
  scope: rg
  params: {
    environmentName: environmentName
    location: location
    sku: acrSku
    workspaceId: monitoring.outputs.workspaceId
    tags: tags
  }
}

module maps 'modules/maps.bicep' = {
  name: 'maps'
  scope: rg
  params: {
    environmentName: environmentName
    location: location
    workspaceId: monitoring.outputs.workspaceId
    tags: tags
  }
}

module aiServices 'modules/ai-services.bicep' = {
  name: 'ai-services'
  scope: rg
  params: {
    environmentName: environmentName
    location: location
    tags: tags
  }
}

// ===========================================================================
// Module: app
// Depends on: keyvault (URI), registry (login server), monitoring (App Insights + workspace)
// ===========================================================================

module app 'modules/app.bicep' = {
  name: 'app'
  scope: rg
  params: {
    environmentName: environmentName
    location: location
    acrLoginServer: registry.outputs.loginServer
    appInsightsConnectionString: monitoring.outputs.appInsightsConnectionString
    workspaceCustomerId: monitoring.outputs.workspaceCustomerId
    workspaceKey: workspaceKey
    keyVaultUri: keyvault.outputs.keyVaultUri
    tags: tags
  }
}

// ===========================================================================
// Module: network
// Depends on: app (FQDN of the Container App ingress)
// ===========================================================================

module network 'modules/network.bicep' = {
  name: 'network'
  scope: rg
  params: {
    environmentName: environmentName
    originHostName: app.outputs.ingressFqdn
    wafMode: wafMode
    workspaceId: monitoring.outputs.workspaceId
    tags: tags
  }
}

// ===========================================================================
// Module: roleAssignments
// Deployed at RG scope — subscription-scope files cannot scope role assignments
// to RG-level resources directly (BCP139/BCP120).
// ===========================================================================

module roleAssignments 'modules/roleAssignments.bicep' = {
  name: 'roleAssignments'
  scope: rg
  params: {
    principalId: app.outputs.principalId
    registryName: registry.outputs.registryName
    keyVaultName: keyvault.outputs.keyVaultName
    storageAccountName: storage.outputs.storageAccountName
  }
}

// ===========================================================================
// Module: keyvaultSecrets
// Same scope constraint as roleAssignments — secrets are children of a
// RG-scoped Key Vault and cannot be parented from a subscription-scope file.
// ===========================================================================

// Maps primary key — listKeys() requires a deterministic ID known at deployment start.
// maps-fkem-{env} has no random suffix so the name is stable.
var mapsKey = listKeys(
  resourceId(subscription().subscriptionId, 'rg-fkem-${environmentName}', 'Microsoft.Maps/accounts', 'maps-fkem-${environmentName}'),
  '2023-06-01'
).primaryKey

var sqlConnectionString = 'Server=tcp:${database.outputs.serverFqdn},1433;Initial Catalog=${database.outputs.databaseName};User ID=${sqlAdminLogin};Password=${sqlAdminPassword};Encrypt=True;TrustServerCertificate=False;Connection Timeout=30;'

module keyvaultSecrets 'modules/keyvaultSecrets.bicep' = {
  name: 'keyvaultSecrets'
  scope: rg
  params: {
    keyVaultName: keyvault.outputs.keyVaultName
    mapsKey: mapsKey
    sqlConnectionString: sqlConnectionString
    sqlAdminPassword: sqlAdminPassword
    storageAccountName: storage.outputs.storageAccountName
  }
}

// ===========================================================================
// Outputs
// ===========================================================================

@description('Front Door public hostname — the entry point for all traffic')
output frontDoorHostname string = network.outputs.frontDoorHostname

@description('Container App name — used by the pipeline to update the image reference after a push')
output containerAppName string = app.outputs.containerAppName

@description('Container App ingress FQDN — direct hostname before Front Door (useful for health checks)')
output containerAppFqdn string = app.outputs.ingressFqdn

@description('Key Vault name — useful for manual secret inspection')
output keyVaultName string = keyvault.outputs.keyVaultName

@description('ACR login server — used by the pipeline docker push step')
output acrLoginServer string = registry.outputs.loginServer

@description('Resource group name')
output resourceGroupName string = rg.name
