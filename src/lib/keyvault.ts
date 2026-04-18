import { SecretClient } from '@azure/keyvault-secrets'
import { DefaultAzureCredential } from '@azure/identity'

let _client: SecretClient | null = null

function getClient(): SecretClient {
  if (_client) return _client

  const uri = process.env.AZURE_KEYVAULT_URI
  if (!uri) throw new Error('AZURE_KEYVAULT_URI is not set')

  _client = new SecretClient(uri, new DefaultAzureCredential())
  return _client
}

export async function getSecret(name: string): Promise<string> {
  const secret = await getClient().getSecret(name)
  if (!secret.value) throw new Error(`Key Vault secret '${name}' has no value`)
  return secret.value
}
