// storage.bicep — Blob Storage for submission images
//
// Three containers:
//   submissions — permanent home for accepted images
//   staging     — transient images awaiting caption acceptance (v0.2+)
//   thumbnails  — resized copies for map popups and gallery (v0.1+)
//
// Fine-grained TTL enforcement (e.g. STAGING_IMAGE_TTL_MINUTES=10) is handled
// by application code. The lifecycle policy here is a safety-net backstop only.
//
// Role assignments (Storage Blob Data Contributor for the Container App managed
// identity) live in main.bicep, not here, to avoid circular dependency.

@description('Short environment name: dev | staging | prod')
param environmentName string

@description('Azure region for all resources in this module')
param location string

@description('Storage redundancy: LRS for dev/staging, GRS for prod (§5.6)')
@allowed(['LRS', 'GRS', 'ZRS', 'GZRS'])
param redundancy string

@description('Log Analytics workspace resource ID for diagnostic settings')
param workspaceId string

@description('Resource tags applied to every resource in this module')
param tags object

// ---------------------------------------------------------------------------
// Naming — storage account names: lowercase alphanumeric, 3–24 chars, globally unique
// ---------------------------------------------------------------------------

var envShort = environmentName == 'staging' ? 'stg' : environmentName == 'production' ? 'prd' : environmentName
var uniqueSuffix = take(uniqueString(subscription().subscriptionId, environmentName), 8)
var storageAccountName = 'fkem${envShort}${uniqueSuffix}'

// ---------------------------------------------------------------------------
// Storage account
// ---------------------------------------------------------------------------

resource storageAccount 'Microsoft.Storage/storageAccounts@2023-05-01' = {
  name: storageAccountName
  location: location
  tags: tags
  sku: {
    name: redundancy == 'GRS' ? 'Standard_GRS' : redundancy == 'ZRS' ? 'Standard_ZRS' : 'Standard_LRS'
  }
  kind: 'StorageV2'
  properties: {
    accessTier: 'Hot'
    allowBlobPublicAccess: false      // images are served via Front Door, never directly
    allowSharedKeyAccess: true        // TODO v0.1+: disable once managed-identity path is validated
    minimumTlsVersion: 'TLS1_2'
    supportsHttpsTrafficOnly: true
    networkAcls: {
      defaultAction: 'Allow'          // TODO v0.1+: restrict to Container Apps + Front Door
      bypass: 'AzureServices'
    }
    encryption: {
      services: {
        blob: { enabled: true }
        file: { enabled: true }
      }
      keySource: 'Microsoft.Storage'  // Microsoft-managed keys sufficient for v0.0
    }
  }
}

// ---------------------------------------------------------------------------
// Blob service — enable soft-delete (§5.6: 14-day retention on containers)
// ---------------------------------------------------------------------------

resource blobService 'Microsoft.Storage/storageAccounts/blobServices@2023-05-01' = {
  parent: storageAccount
  name: 'default'
  properties: {
    // Blob-level soft-delete: 14 days to recover accidentally purged images
    deleteRetentionPolicy: {
      enabled: true
      days: 14
    }
    // Container-level soft-delete: recover an accidentally deleted container
    containerDeleteRetentionPolicy: {
      enabled: true
      days: 14
    }
    // Versioning not enabled — submissions are immutable once written; versioning adds cost
    isVersioningEnabled: false
  }
}

// ---------------------------------------------------------------------------
// Containers
// ---------------------------------------------------------------------------

resource containerSubmissions 'Microsoft.Storage/storageAccounts/blobServices/containers@2023-05-01' = {
  parent: blobService
  name: 'submissions'
  properties: {
    publicAccess: 'None'
  }
}

resource containerStaging 'Microsoft.Storage/storageAccounts/blobServices/containers@2023-05-01' = {
  parent: blobService
  name: 'staging'
  properties: {
    publicAccess: 'None'
  }
}

resource containerThumbnails 'Microsoft.Storage/storageAccounts/blobServices/containers@2023-05-01' = {
  parent: blobService
  name: 'thumbnails'
  properties: {
    publicAccess: 'None'
  }
}

// ---------------------------------------------------------------------------
// Lifecycle management policy
// Lifecycle rules work at day granularity — fine-grained TTLs (minutes) are
// enforced by application code. These rules are backstop cleanup only.
// ---------------------------------------------------------------------------

resource lifecyclePolicy 'Microsoft.Storage/storageAccounts/managementPolicies@2023-05-01' = {
  parent: storageAccount
  name: 'default'
  properties: {
    policy: {
      rules: [
        {
          // Backstop: delete any blob in staging older than 1 day.
          // App enforces STAGING_IMAGE_TTL_MINUTES at runtime; this catches orphans.
          name: 'expire-staging-blobs'
          enabled: true
          type: 'Lifecycle'
          definition: {
            filters: {
              blobTypes: ['blockBlob']
              prefixMatch: ['staging/']
            }
            actions: {
              baseBlob: {
                delete: {
                  daysAfterModificationGreaterThan: 1
                }
              }
            }
          }
        }
        // Note: soft-deleted blobs are automatically purged by Azure after the
        // deleteRetentionPolicy.days window — no lifecycle rule is required for that.
      ]
    }
  }
  dependsOn: [containerSubmissions, containerStaging, containerThumbnails]
}

// ---------------------------------------------------------------------------
// Diagnostic settings
// ---------------------------------------------------------------------------

resource storageDiagnostics 'Microsoft.Insights/diagnosticSettings@2021-05-01-preview' = {
  name: 'diag-${storageAccountName}'
  scope: storageAccount
  properties: {
    workspaceId: workspaceId
    metrics: [
      {
        category: 'Transaction'
        enabled: true
      }
    ]
  }
}

resource blobDiagnostics 'Microsoft.Insights/diagnosticSettings@2021-05-01-preview' = {
  name: 'diag-${storageAccountName}-blob'
  scope: blobService
  properties: {
    workspaceId: workspaceId
    logs: [
      {
        categoryGroup: 'audit'
        enabled: true
      }
    ]
    metrics: [
      {
        category: 'Transaction'
        enabled: true
      }
    ]
  }
}

// ---------------------------------------------------------------------------
// Outputs
// ---------------------------------------------------------------------------

@description('Storage account name — used by the app to construct blob URIs')
output storageAccountName string = storageAccount.name

@description('Storage account resource ID — used by main.bicep for RBAC role assignments')
output storageAccountId string = storageAccount.id

@description('Primary blob endpoint — used by Front Door as the static-asset origin (v0.1+)')
output blobEndpoint string = storageAccount.properties.primaryEndpoints.blob
