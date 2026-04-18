// database.bicep — Azure SQL server + database
//
// SQL auth is used for v0.0 bootstrap simplicity. The admin password is a
// @secure() parameter — never stored in param files or source control.
// The pipeline passes it from a GitHub secret on first deploy, after which
// it should be stored in Key Vault and retrieved from there on subsequent runs.
//
// TODO v0.1+: migrate to Entra-only authentication and disable SQL auth.
// That eliminates the password entirely; the Container App uses its managed
// identity to connect via the Microsoft.Data.SqlClient ActiveDirectoryManagedIdentity
// authentication mode.

@description('Short environment name: dev | staging | prod')
param environmentName string

@description('Azure region for all resources in this module')
param location string

@description('SQL Server administrator login name (not a secret)')
param adminLogin string

@description('SQL Server administrator password — must be passed at deploy time, never stored in param files')
@secure()
param adminPassword string

@description('SQL Database SKU name (e.g. Basic)')
param skuName string

@description('SQL Database SKU tier (e.g. Basic)')
param skuTier string

@description('SQL Database DTU capacity (5 for Basic)')
param capacity int

@description('Backup storage redundancy: Local for dev/staging, Geo for prod')
@allowed(['Local', 'Zone', 'Geo', 'GeoZone'])
param backupStorageRedundancy string

@description('Log Analytics workspace resource ID for diagnostic settings')
param workspaceId string

@description('Resource tags applied to every resource in this module')
param tags object

// ---------------------------------------------------------------------------
// Naming — SQL server names must be globally unique, 1–63 chars, lowercase
// ---------------------------------------------------------------------------

var uniqueSuffix = take(uniqueString(subscription().subscriptionId, environmentName), 6)
var serverName = 'sql-fkem-${environmentName}-${uniqueSuffix}'
var databaseName = 'fkem-${environmentName}'

// ---------------------------------------------------------------------------
// SQL Server
// ---------------------------------------------------------------------------

resource sqlServer 'Microsoft.Sql/servers@2023-08-01-preview' = {
  name: serverName
  location: location
  tags: tags
  properties: {
    administratorLogin: adminLogin
    administratorLoginPassword: adminPassword
    minimalTlsVersion: '1.2'
    publicNetworkAccess: 'Enabled' // TODO v0.1+: switch to private endpoint + VNet integration
    version: '12.0'
  }
}

// ---------------------------------------------------------------------------
// Firewall — allow Azure-internal services (Container Apps, etc.)
// The 0.0.0.0 / 0.0.0.0 rule is Azure's special token for "Allow Azure services".
// ---------------------------------------------------------------------------

resource allowAzureServices 'Microsoft.Sql/servers/firewallRules@2023-08-01-preview' = {
  parent: sqlServer
  name: 'AllowAllWindowsAzureIps'
  properties: {
    startIpAddress: '0.0.0.0'
    endIpAddress: '0.0.0.0'
  }
}

// ---------------------------------------------------------------------------
// Database
// ---------------------------------------------------------------------------

resource database 'Microsoft.Sql/servers/databases@2023-08-01-preview' = {
  parent: sqlServer
  name: databaseName
  location: location
  tags: tags
  sku: {
    name: skuName
    tier: skuTier
    capacity: capacity
  }
  properties: {
    collation: 'SQL_Latin1_General_CP1_CI_AS'
    maxSizeBytes: 2147483648  // 2 GB — Basic tier ceiling
    zoneRedundant: false       // Not supported on Basic tier
    readScale: 'Disabled'      // Read replicas not available on Basic
    requestedBackupStorageRedundancy: backupStorageRedundancy
  }
}

// ---------------------------------------------------------------------------
// Short-term backup retention — 7 days (§5.6 RPO target: 5 minutes)
// Azure SQL automated backups run every 5–10 minutes for transaction log backups,
// satisfying the RPO. The 7-day window is the restore horizon.
// ---------------------------------------------------------------------------

resource backupRetention 'Microsoft.Sql/servers/databases/backupShortTermRetentionPolicies@2023-08-01-preview' = {
  parent: database
  name: 'default'
  properties: {
    retentionDays: 7
    // diffBackupIntervalInHours omitted — not supported on Basic DTU tier
  }
}

// ---------------------------------------------------------------------------
// Diagnostic settings — send SQL audit and metrics to Log Analytics
// ---------------------------------------------------------------------------

resource serverAudit 'Microsoft.Sql/servers/auditingSettings@2023-08-01-preview' = {
  parent: sqlServer
  name: 'default'
  properties: {
    state: 'Enabled'
    isAzureMonitorTargetEnabled: true
    auditActionsAndGroups: [
      'SUCCESSFUL_DATABASE_AUTHENTICATION_GROUP'
      'FAILED_DATABASE_AUTHENTICATION_GROUP'
      'BATCH_COMPLETED_GROUP'
    ]
  }
}

resource dbDiagnostics 'Microsoft.Insights/diagnosticSettings@2021-05-01-preview' = {
  name: 'diag-${databaseName}'
  scope: database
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
        category: 'Basic'
        enabled: true
      }
    ]
  }
}

// ---------------------------------------------------------------------------
// Outputs
// ---------------------------------------------------------------------------

@description('Fully-qualified SQL Server hostname — used to build the connection string')
output serverFqdn string = sqlServer.properties.fullyQualifiedDomainName

@description('SQL Server name')
output serverName string = sqlServer.name

@description('Database name')
output databaseName string = database.name

@description('SQL Server resource ID — used by main.bicep for role assignments')
output serverId string = sqlServer.id
