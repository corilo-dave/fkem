// monitoring.bicep — Log Analytics workspace + Application Insights
// Deployed first; other modules reference workspaceId and the App Insights connection string.

@description('Short environment name: dev | staging | prod')
param environmentName string

@description('Azure region for all resources in this module')
param location string

@description('Log Analytics data retention in days (30 for dev/staging, 90 for prod)')
@minValue(30)
@maxValue(730)
param retentionDays int

@description('Resource tags applied to every resource in this module')
param tags object

// ---------------------------------------------------------------------------
// Log Analytics workspace
// ---------------------------------------------------------------------------

resource workspace 'Microsoft.OperationalInsights/workspaces@2023-09-01' = {
  name: 'log-fkem-${environmentName}'
  location: location
  tags: tags
  properties: {
    sku: {
      name: 'PerGB2018' // pay-per-ingestion; cheapest for low-volume projects
    }
    retentionInDays: retentionDays
    features: {
      enableLogAccessUsingOnlyResourcePermissions: true
    }
    publicNetworkAccessForIngestion: 'Enabled'
    publicNetworkAccessForQuery: 'Enabled'
  }
}

// ---------------------------------------------------------------------------
// Application Insights (workspace-based — classic mode is retired)
// ---------------------------------------------------------------------------

resource appInsights 'Microsoft.Insights/components@2020-02-02' = {
  name: 'appi-fkem-${environmentName}'
  location: location
  tags: tags
  kind: 'web'
  properties: {
    Application_Type: 'web'
    WorkspaceResourceId: workspace.id
    IngestionMode: 'LogAnalytics'
    publicNetworkAccessForIngestion: 'Enabled'
    publicNetworkAccessForQuery: 'Enabled'
  }
}

// ---------------------------------------------------------------------------
// Outputs
// ---------------------------------------------------------------------------

@description('Log Analytics workspace resource ID — pass to other modules for diagnostics settings')
output workspaceId string = workspace.id

@description('App Insights connection string — injected into the Container App as an env var')
output appInsightsConnectionString string = appInsights.properties.ConnectionString

@description('App Insights instrumentation key — retained for SDK compatibility')
output appInsightsInstrumentationKey string = appInsights.properties.InstrumentationKey

@description('App Insights resource ID')
output appInsightsId string = appInsights.id

@description('Log Analytics workspace customer ID (GUID) — required by the Container Apps Environment')
output workspaceCustomerId string = workspace.properties.customerId

@description('Log Analytics workspace name — used by main.bicep to call listKeys()')
output workspaceName string = workspace.name
