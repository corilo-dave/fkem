/**
 * Azure Blob Storage client.
 *
 * In production: uses DefaultAzureCredential (managed identity).
 * In development: falls back to AZURE_STORAGE_CONNECTION_STRING (Azurite or real account).
 */
import { BlobServiceClient } from '@azure/storage-blob'
import { DefaultAzureCredential } from '@azure/identity'

let _client: BlobServiceClient | null = null

async function getClient(): Promise<BlobServiceClient> {
  if (_client) return _client

  if (process.env.AZURE_STORAGE_CONNECTION_STRING) {
    _client = BlobServiceClient.fromConnectionString(
      process.env.AZURE_STORAGE_CONNECTION_STRING
    )
  } else {
    const { getConfig } = await import('./config')
    const { storageAccountName } = await getConfig()
    _client = new BlobServiceClient(
      `https://${storageAccountName}.blob.core.windows.net`,
      new DefaultAzureCredential()
    )
  }

  return _client
}

export async function uploadBlob(
  container: string,
  blobName: string,
  data: Buffer,
  contentType: string
): Promise<void> {
  const client = await getClient()
  const containerClient = client.getContainerClient(container)
  const blobClient = containerClient.getBlockBlobClient(blobName)

  await blobClient.upload(data, data.length, {
    blobHTTPHeaders: { blobContentType: contentType },
  })
}

export async function deleteBlob(container: string, blobName: string): Promise<void> {
  const client = await getClient()
  const containerClient = client.getContainerClient(container)
  await containerClient.deleteBlob(blobName, { deleteSnapshots: 'include' })
}

export function blobUrl(accountName: string, container: string, blobName: string): string {
  return `https://${accountName}.blob.core.windows.net/${container}/${blobName}`
}
