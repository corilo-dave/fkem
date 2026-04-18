// app.bicep — Container Apps Environment + Container App (Next.js host)
//
// The Container App runs with a system-assigned managed identity. main.bicep
// uses that identity's principalId to assign:
//   - AcrPull on the Container Registry
//   - Key Vault Secrets User on the Key Vault
//   - Storage Blob Data Contributor on the Storage Account
//
// In v0.0 the image is a public Microsoft hello-world placeholder. The real
// Next.js image is pushed in v0.1 and the image reference updated in the
// Container App via the deploy pipeline.

@description('Short environment name: dev | staging | prod')
param environmentName string

@description('Azure region for all resources in this module')
param location string

@description('ACR login server (e.g. fkemdev12345678.azurecr.io)')
param acrLoginServer string

@description('Application Insights connection string — injected as APPLICATIONINSIGHTS_CONNECTION_STRING')
@secure()
param appInsightsConnectionString string

@description('Log Analytics workspace customer ID (GUID) — required by the environment')
param workspaceCustomerId string

@description('Log Analytics workspace primary shared key — required by the environment')
@secure()
param workspaceKey string

@description('Key Vault URI — injected so the app can construct secret references at runtime')
param keyVaultUri string

@description('Resource tags applied to every resource in this module')
param tags object

// ---------------------------------------------------------------------------
// Placeholder image used until v0.1 pushes a real Next.js image to ACR.
// The image is public so no auth is needed at this stage.
// ---------------------------------------------------------------------------

var placeholderImage = 'mcr.microsoft.com/azuredocs/containerapps-helloworld:latest'

// ---------------------------------------------------------------------------
// Container Apps Environment
// Consumption workload profile: scale-to-zero, no dedicated workers (§3.1).
// ---------------------------------------------------------------------------

resource environment 'Microsoft.App/managedEnvironments@2024-03-01' = {
  name: 'cae-fkem-${environmentName}'
  location: location
  tags: tags
  properties: {
    appLogsConfiguration: {
      destination: 'log-analytics'
      logAnalyticsConfiguration: {
        customerId: workspaceCustomerId
        sharedKey: workspaceKey
      }
    }
    zoneRedundant: false // zone redundancy requires Dedicated workload profile
    workloadProfiles: [
      {
        name: 'Consumption'
        workloadProfileType: 'Consumption'
      }
    ]
  }
}

// ---------------------------------------------------------------------------
// Container App
// ---------------------------------------------------------------------------

resource containerApp 'Microsoft.App/containerApps@2024-03-01' = {
  name: 'ca-fkem-${environmentName}'
  location: location
  tags: tags
  identity: {
    type: 'SystemAssigned' // principalId exposed as output for role assignments in main.bicep
  }
  properties: {
    managedEnvironmentId: environment.id
    workloadProfileName: 'Consumption'

    configuration: {
      ingress: {
        external: true
        targetPort: 3000        // Next.js default; update if the app listens on a different port
        transport: 'http'
        allowInsecure: false
      }

      // ACR is referenced here so the managed identity pull path is pre-wired.
      // The AcrPull role assignment in main.bicep must exist before the app can
      // pull from ACR. In v0.0 the placeholder image is public so this has no
      // immediate effect, but the registry entry is required once ACR images are used.
      registries: [
        {
          server: acrLoginServer
          identity: 'system' // use the system-assigned managed identity for pulls
        }
      ]

      secrets: [
        {
          name: 'appinsights-connection-string'
          value: appInsightsConnectionString
        }
      ]
    }

    template: {
      containers: [
        {
          name: 'fkem'
          image: placeholderImage
          resources: {
            cpu: json('0.25')
            memory: '0.5Gi'
          }
          env: [
            {
              name: 'APPLICATIONINSIGHTS_CONNECTION_STRING'
              secretRef: 'appinsights-connection-string'
            }
            {
              name: 'AZURE_KEYVAULT_URI'
              value: keyVaultUri
            }
            {
              name: 'NODE_ENV'
              value: environmentName == 'prod' ? 'production' : 'development'
            }
          ]
        }
      ]

      scale: {
        minReplicas: environmentName == 'prod' ? 1 : 0 // prod keeps one warm; dev/staging scale to zero
        maxReplicas: environmentName == 'prod' ? 10 : 3
        rules: [
          {
            name: 'http-scaling'
            http: {
              metadata: {
                concurrentRequests: '30'
              }
            }
          }
        ]
      }
    }
  }
}

// ---------------------------------------------------------------------------
// Outputs
// ---------------------------------------------------------------------------

@description('System-assigned managed identity principal ID — used by main.bicep for RBAC role assignments')
output principalId string = containerApp.identity.principalId

@description('Container App ingress FQDN — used by network.bicep as the Front Door origin')
output ingressFqdn string = containerApp.properties.configuration.ingress.fqdn

@description('Container App resource ID')
output containerAppId string = containerApp.id

@description('Container App name — used by the deploy pipeline to update the image reference')
output containerAppName string = containerApp.name

@description('Container Apps Environment resource ID')
output environmentId string = environment.id
