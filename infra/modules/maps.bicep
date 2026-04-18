// maps.bicep — Azure Maps account
// Used for geocoding (reverse-geocode to neighbourhood label) and as the
// tile provider for MapLibre in v0.1+. The account key is stored in Key Vault
// at deploy time (see main.bicep); the app reads it via managed identity.

@description('Short environment name: dev | staging | prod')
param environmentName string

@description('Azure region for all resources in this module')
param location string

@description('Log Analytics workspace resource ID for diagnostic settings')
param workspaceId string

@description('Resource tags applied to every resource in this module')
param tags object

// ---------------------------------------------------------------------------
// Azure Maps account — Gen2 S0 (pay-per-use, no minimum commitment)
// ---------------------------------------------------------------------------

resource mapsAccount 'Microsoft.Maps/accounts@2023-06-01' = {
  name: 'maps-fkem-${environmentName}'
  location: location
  tags: tags
  sku: {
    name: 'G2' // Gen2 S0 — current generation, pay-per-transaction
  }
  kind: 'Gen2'
  properties: {
    disableLocalAuth: false // local auth (shared key) enabled; app uses the key via Key Vault
  }
}

// ---------------------------------------------------------------------------
// Diagnostic settings
// ---------------------------------------------------------------------------

resource mapsDiagnostics 'Microsoft.Insights/diagnosticSettings@2021-05-01-preview' = {
  name: 'diag-maps-fkem-${environmentName}'
  scope: mapsAccount
  properties: {
    workspaceId: workspaceId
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

@description('Maps account name — used by main.bicep to retrieve the primary key into Key Vault')
output mapsAccountName string = mapsAccount.name

@description('Maps account resource ID')
output mapsAccountId string = mapsAccount.id
