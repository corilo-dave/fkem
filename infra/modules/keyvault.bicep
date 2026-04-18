// keyvault.bicep — Key Vault for runtime secrets
// All application secrets are stored here and read via managed identity at runtime.
// No secrets are hardcoded; the app module receives the vault URI and resolves values itself.
//
// Role assignments are NOT done here — they live in main.bicep after both this module
// and the app module have run, avoiding a circular dependency on the managed identity ID.

@description('Short environment name: dev | staging | prod')
param environmentName string

@description('Azure region for all resources in this module')
param location string

@description('Enable purge protection (required for prod; blocks force-deletion of the vault)')
param purgeProtectionEnabled bool

@description('Log Analytics workspace resource ID for diagnostic settings')
param workspaceId string

@description('Resource tags applied to every resource in this module')
param tags object

// ---------------------------------------------------------------------------
// Naming — Key Vault names must be globally unique, 3–24 chars
// ---------------------------------------------------------------------------

var uniqueSuffix = take(uniqueString(subscription().subscriptionId, environmentName), 6)
var kvName = 'kv-fkem-${environmentName}-${uniqueSuffix}'

// ---------------------------------------------------------------------------
// Key Vault
// ---------------------------------------------------------------------------

resource keyVault 'Microsoft.KeyVault/vaults@2023-07-01' = {
  name: kvName
  location: location
  tags: tags
  properties: {
    sku: {
      family: 'A'
      name: 'standard'
    }
    tenantId: subscription().tenantId

    // RBAC authorization model — access policies are the legacy path
    enableRbacAuthorization: true

    // Soft-delete is mandatory on all new vaults; retention window is 90 days (§5.6)
    enableSoftDelete: true
    softDeleteRetentionInDays: 90

    // Purge protection is on for prod only — dev/staging vaults must be cleanly deletable
    enablePurgeProtection: purgeProtectionEnabled ? true : null

    enabledForDeployment: false          // ARM VMs don't need cert access
    enabledForDiskEncryption: false      // Not encrypting managed disks via KV
    enabledForTemplateDeployment: false  // Bicep reads secrets through managed identity, not ARM

    networkAcls: {
      defaultAction: 'Allow' // TODO v0.1+: lock to Container Apps outbound IPs or VNet
      bypass: 'AzureServices'
    }
  }
}

// ---------------------------------------------------------------------------
// Diagnostic settings — send audit and metric logs to Log Analytics
// ---------------------------------------------------------------------------

resource kvDiagnostics 'Microsoft.Insights/diagnosticSettings@2021-05-01-preview' = {
  name: 'diag-${kvName}'
  scope: keyVault
  properties: {
    workspaceId: workspaceId
    logs: [
      {
        categoryGroup: 'audit'
        enabled: true
      }
      {
        categoryGroup: 'allLogs'
        enabled: false // audit is sufficient; allLogs includes verbose data-plane noise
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

@description('Key Vault URI — injected into the Container App so it can resolve secret references')
output keyVaultUri string = keyVault.properties.vaultUri

@description('Key Vault resource ID — used by main.bicep to assign RBAC roles')
output keyVaultId string = keyVault.id

@description('Key Vault name — used when constructing Key Vault secret references')
output keyVaultName string = keyVault.name
