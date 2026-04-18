// registry.bicep — Azure Container Registry
//
// Admin credentials are disabled; the Container App pulls images using its
// system-assigned managed identity with the AcrPull role (assigned in main.bicep).
// Anonymous pull is off — all pulls require authentication.

@description('Short environment name: dev | staging | prod')
param environmentName string

@description('Azure region for all resources in this module')
param location string

@description('ACR SKU: Basic for dev, Standard for staging/prod')
@allowed(['Basic', 'Standard', 'Premium'])
param sku string

@description('Log Analytics workspace resource ID for diagnostic settings')
param workspaceId string

@description('Resource tags applied to every resource in this module')
param tags object

// ---------------------------------------------------------------------------
// Naming — ACR names: alphanumeric only, 5–50 chars, globally unique
// ---------------------------------------------------------------------------

var uniqueSuffix = take(uniqueString(subscription().subscriptionId, environmentName), 8)
var envShort = environmentName == 'staging' ? 'stg' : environmentName == 'production' ? 'prd' : environmentName
var registryName = 'fkem${envShort}${uniqueSuffix}'

// ---------------------------------------------------------------------------
// Container Registry
// ---------------------------------------------------------------------------

resource registry 'Microsoft.ContainerRegistry/registries@2023-11-01-preview' = {
  name: registryName
  location: location
  tags: tags
  sku: {
    name: sku
  }
  properties: {
    adminUserEnabled: false      // managed identity pull only — no shared credentials
    anonymousPullEnabled: false  // all pulls require AcrPull role
    publicNetworkAccess: 'Enabled' // TODO v0.1+: restrict to Container Apps + pipeline runners
    zoneRedundancy: 'Disabled'     // only available on Premium
    policies: {
      retentionPolicy: {
        // Retain untagged manifests for 7 days before purging (keeps registry tidy)
        status: 'enabled'
        days: 7
      }
      softDeletePolicy: {
        status: 'enabled'
        retentionDays: 7
      }
    }
  }
}

// ---------------------------------------------------------------------------
// Diagnostic settings
// ---------------------------------------------------------------------------

resource registryDiagnostics 'Microsoft.Insights/diagnosticSettings@2021-05-01-preview' = {
  name: 'diag-${registryName}'
  scope: registry
  properties: {
    workspaceId: workspaceId
    logs: [
      {
        categoryGroup: 'allLogs'
        enabled: true
      }
    ]
    metrics: [
      {
        category: 'AllMetrics'
        enabled: true
      }
    ]
  }
}

// ---------------------------------------------------------------------------
// Outputs
// ---------------------------------------------------------------------------

@description('Registry login server (e.g. fkemdev12345678.azurecr.io) — used in the Container App image reference')
output loginServer string = registry.properties.loginServer

@description('Registry resource ID — used by main.bicep to assign AcrPull to the Container App managed identity')
output registryId string = registry.id

@description('Registry name')
output registryName string = registry.name
