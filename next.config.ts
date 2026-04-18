import type { NextConfig } from 'next'

const config: NextConfig = {
  output: 'standalone',
  // Keep heavy server-only packages out of the Next.js bundle
  serverExternalPackages: ['sharp', 'mssql', 'applicationinsights', 'blurhash', 'node-cron'],
}

export default config
