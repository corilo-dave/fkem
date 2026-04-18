// ai-services.bicep — Azure OpenAI resource for AI captioning (v0.2+)
//
// THIS MODULE DEPLOYS NO RESOURCES IN v0.0.
// It is scaffolded here so main.bicep can reference it and the call site is
// already wired when v0.2 work begins. Uncomment the resource block below and
// add the output values to main.bicep at that point.
//
// Non-goal for v0.0 per the iteration plan (§7): "No Azure OpenAI resource (v0.2)".

// Parameters are intentionally unused in v0.0 — they activate when the resource
// block is uncommented in v0.2. Suppress linter warnings explicitly.
#disable-next-line no-unused-params
param environmentName string
#disable-next-line no-unused-params
param location string
#disable-next-line no-unused-params
param tags object

// ---------------------------------------------------------------------------
// v0.2+ — uncomment when AI captioning iteration begins
// ---------------------------------------------------------------------------

// Azure OpenAI requires explicit capacity registration in the target region.
// Before enabling, confirm canadacentral has quota for the chosen model
// (GPT-4o or equivalent vision model per §3.1 and §3.5 CAPTION_MODEL).
//
// resource openAiAccount 'Microsoft.CognitiveServices/accounts@2024-04-01-preview' = {
//   name: 'oai-fkem-${environmentName}'
//   location: location
//   tags: tags
//   kind: 'OpenAI'
//   sku: {
//     name: 'S0'
//   }
//   properties: {
//     customSubDomainName: 'oai-fkem-${environmentName}'
//     publicNetworkAccess: 'Enabled'
//     disableLocalAuth: false // app reads the key via Key Vault; managed identity path is v0.2+ TODO
//   }
// }
//
// // GPT-4o deployment — name must match CAPTION_MODEL env var on the Container App
// resource gpt4oDeployment 'Microsoft.CognitiveServices/accounts/deployments@2024-04-01-preview' = {
//   parent: openAiAccount
//   name: 'gpt-4o'
//   sku: {
//     name: 'Standard'
//     capacity: 10 // tokens-per-minute in thousands; tune per actual usage
//   }
//   properties: {
//     model: {
//       format: 'OpenAI'
//       name: 'gpt-4o'
//     }
//   }
// }
//
// output openAiEndpoint string = openAiAccount.properties.endpoint
// output openAiAccountName string = openAiAccount.name
// output openAiAccountId string = openAiAccount.id

// ---------------------------------------------------------------------------
// Placeholder outputs — keeps the main.bicep call site valid in v0.0
// Remove these and replace with real outputs when the resource block is enabled.
// ---------------------------------------------------------------------------

@description('Placeholder — empty until v0.2 enables the OpenAI resource')
output openAiEndpoint string = ''

@description('Placeholder — empty until v0.2 enables the OpenAI resource')
output openAiAccountName string = ''

