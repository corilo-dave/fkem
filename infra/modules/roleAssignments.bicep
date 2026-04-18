// roleAssignments.bicep — RBAC wiring for the Container App managed identity
// Deployed at resource group scope from main.bicep so role assignments can be
// scoped to specific resources (subscription-scope files cannot do this directly).

targetScope = 'resourceGroup'

@description('Principal ID of the Container App system-assigned managed identity')
param principalId string

@description('Container Registry name — managed identity gets AcrPull')
param registryName string

@description('Key Vault name — managed identity gets Key Vault Secrets User')
param keyVaultName string

@description('Storage account name — managed identity gets Storage Blob Data Contributor')
param storageAccountName string

// ---------------------------------------------------------------------------
// Built-in role definition IDs (stable across all Azure environments)
// ---------------------------------------------------------------------------

var acrPullRoleId        = '7f951dda-4ed3-4680-a7ca-43fe172d538d'
var kvSecretsUserRoleId  = '4633458b-17de-408a-b874-0445c86b69e0'
var storageBlobContribId = 'ba92f5b4-2d11-453d-a403-e96b0029c9fe'

// ---------------------------------------------------------------------------
// Existing resource references — scopes the role assignment to the resource,
// not to the whole resource group
// ---------------------------------------------------------------------------

resource existingRegistry 'Microsoft.ContainerRegistry/registries@2023-11-01-preview' existing = {
  name: registryName
}

resource existingKeyVault 'Microsoft.KeyVault/vaults@2023-07-01' existing = {
  name: keyVaultName
}

resource existingStorage 'Microsoft.Storage/storageAccounts@2023-05-01' existing = {
  name: storageAccountName
}

// ---------------------------------------------------------------------------
// Role assignments
// ---------------------------------------------------------------------------

resource acrPullAssignment 'Microsoft.Authorization/roleAssignments@2022-04-01' = {
  scope: existingRegistry
  name: guid(existingRegistry.id, principalId, acrPullRoleId)
  properties: {
    roleDefinitionId: subscriptionResourceId('Microsoft.Authorization/roleDefinitions', acrPullRoleId)
    principalId: principalId
    principalType: 'ServicePrincipal'
  }
}

resource kvSecretsUserAssignment 'Microsoft.Authorization/roleAssignments@2022-04-01' = {
  scope: existingKeyVault
  name: guid(existingKeyVault.id, principalId, kvSecretsUserRoleId)
  properties: {
    roleDefinitionId: subscriptionResourceId('Microsoft.Authorization/roleDefinitions', kvSecretsUserRoleId)
    principalId: principalId
    principalType: 'ServicePrincipal'
  }
}

resource storageBlobContribAssignment 'Microsoft.Authorization/roleAssignments@2022-04-01' = {
  scope: existingStorage
  name: guid(existingStorage.id, principalId, storageBlobContribId)
  properties: {
    roleDefinitionId: subscriptionResourceId('Microsoft.Authorization/roleDefinitions', storageBlobContribId)
    principalId: principalId
    principalType: 'ServicePrincipal'
  }
}
