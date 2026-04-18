// network.bicep — Azure Front Door (Standard) + WAF policy
//
// Front Door Standard is used (not Premium) — it supports custom WAF rules
// and managed rule sets at roughly one-third the cost of Premium.
// The WAF policy is in Detection mode for dev/staging (logs, never blocks)
// and Prevention mode for prod (blocks matched requests).
//
// WAF policies for Standard/Premium Front Door must be deployed in the
// 'global' location regardless of where other resources live — this is
// an Azure platform constraint, not an oversight.

@description('Short environment name: dev | staging | prod')
param environmentName string

@description('Container App ingress FQDN — used as the Front Door origin host')
param originHostName string

@description('WAF policy mode: Detection for dev/staging, Prevention for prod')
@allowed(['Detection', 'Prevention'])
param wafMode string

@description('Log Analytics workspace resource ID for diagnostic settings')
param workspaceId string

@description('Resource tags applied to every resource in this module')
param tags object

// ---------------------------------------------------------------------------
// Naming
// Endpoint names must be globally unique — they form the azurefd.net FQDN.
// ---------------------------------------------------------------------------

var uniqueSuffix = take(uniqueString(subscription().subscriptionId, environmentName), 8)
var endpointName = 'fkem-${environmentName}-${uniqueSuffix}'

// ---------------------------------------------------------------------------
// WAF Policy
// Must be in 'global' location — Azure platform requirement for Standard/Premium AFD.
// The Microsoft_DefaultRuleSet 2.1 covers OWASP Top 10 and common attack patterns.
// ---------------------------------------------------------------------------

resource wafPolicy 'Microsoft.Network/FrontDoorWebApplicationFirewallPolicies@2022-05-01' = {
  name: 'wafFkem${environmentName}'  // alphanumeric only, max 128 chars
  location: 'global'
  tags: tags
  sku: {
    name: 'Standard_AzureFrontDoor'
  }
  properties: {
    policySettings: {
      enabledState: 'Enabled'
      mode: wafMode
      requestBodyCheck: 'Enabled'
    }
    managedRules: {
      managedRuleSets: [
        {
          ruleSetType: 'Microsoft_DefaultRuleSet'
          ruleSetVersion: '2.1'
          ruleSetAction: wafMode == 'Prevention' ? 'Block' : 'Log'
        }
        {
          ruleSetType: 'Microsoft_BotManagerRuleSet'
          ruleSetVersion: '1.0'
          ruleSetAction: wafMode == 'Prevention' ? 'Block' : 'Log'
        }
      ]
    }
    customRules: {
      rules: []  // placeholder — custom rules (rate limiting, geo-blocking) added in v0.1+
    }
  }
}

// ---------------------------------------------------------------------------
// Front Door profile
// ---------------------------------------------------------------------------

resource frontDoor 'Microsoft.Cdn/profiles@2023-05-01' = {
  name: 'afd-fkem-${environmentName}'
  location: 'global'
  tags: tags
  sku: {
    name: 'Standard_AzureFrontDoor'
  }
}

// ---------------------------------------------------------------------------
// Endpoint — generates the public azurefd.net FQDN
// ---------------------------------------------------------------------------

resource endpoint 'Microsoft.Cdn/profiles/afdEndpoints@2023-05-01' = {
  parent: frontDoor
  name: endpointName
  location: 'global'
  properties: {
    enabledState: 'Enabled'
  }
}

// ---------------------------------------------------------------------------
// Origin group — health probe + load balancing config for the Container App
// ---------------------------------------------------------------------------

resource originGroup 'Microsoft.Cdn/profiles/originGroups@2023-05-01' = {
  parent: frontDoor
  name: 'og-fkem-${environmentName}'
  properties: {
    loadBalancingSettings: {
      sampleSize: 4
      successfulSamplesRequired: 3
      additionalLatencyInMilliseconds: 50
    }
    healthProbeSettings: {
      probePath: '/'          // Next.js root responds 200; update to /api/health in v0.1+
      probeRequestType: 'HEAD'
      probeProtocol: 'Https'
      probeIntervalInSeconds: 60
    }
    sessionAffinityState: 'Disabled' // Container Apps are stateless
  }
}

// ---------------------------------------------------------------------------
// Origin — points to the Container App ingress FQDN
// ---------------------------------------------------------------------------

resource origin 'Microsoft.Cdn/profiles/originGroups/origins@2023-05-01' = {
  parent: originGroup
  name: 'ca-fkem-${environmentName}'
  properties: {
    hostName: originHostName
    httpPort: 80
    httpsPort: 443
    originHostHeader: originHostName
    priority: 1
    weight: 1000
    enabledState: 'Enabled'
    enforceCertificateNameCheck: true
  }
}

// ---------------------------------------------------------------------------
// Route — connects the endpoint to the origin group
// HTTP → HTTPS redirect enforced; all paths forwarded
// ---------------------------------------------------------------------------

resource route 'Microsoft.Cdn/profiles/afdEndpoints/routes@2023-05-01' = {
  parent: endpoint
  name: 'route-fkem-${environmentName}'
  dependsOn: [origin] // explicit — route must see the origin registered in the group
  properties: {
    originGroup: {
      id: originGroup.id
    }
    supportedProtocols: ['Http', 'Https']
    patternsToMatch: ['/*']
    forwardingProtocol: 'HttpsOnly'
    linkToDefaultDomain: 'Enabled'
    httpsRedirect: 'Enabled'
    enabledState: 'Enabled'
  }
}

// ---------------------------------------------------------------------------
// Security policy — links the WAF policy to the Front Door endpoint
// ---------------------------------------------------------------------------

resource securityPolicy 'Microsoft.Cdn/profiles/securityPolicies@2023-05-01' = {
  parent: frontDoor
  name: 'sp-fkem-${environmentName}'
  properties: {
    parameters: {
      type: 'WebApplicationFirewall'
      wafPolicy: {
        id: wafPolicy.id
      }
      associations: [
        {
          domains: [
            {
              id: endpoint.id
            }
          ]
          patternsToMatch: ['/*']
        }
      ]
    }
  }
}

// ---------------------------------------------------------------------------
// Diagnostic settings
// ---------------------------------------------------------------------------

resource frontDoorDiagnostics 'Microsoft.Insights/diagnosticSettings@2021-05-01-preview' = {
  name: 'diag-afd-fkem-${environmentName}'
  scope: frontDoor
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

@description('Front Door endpoint hostname (e.g. fkem-prod-abc123.z01.azurefd.net)')
output frontDoorHostname string = endpoint.properties.hostName

@description('Front Door profile resource ID')
output frontDoorId string = frontDoor.id

@description('WAF policy resource ID')
output wafPolicyId string = wafPolicy.id
