/**
 * Next.js instrumentation hook — runs once at server startup.
 * Used to initialise the DB connection and register background jobs.
 * https://nextjs.org/docs/app/building-your-application/optimizing/instrumentation
 */
export async function register() {
  // Only run in the Node.js runtime (not Edge)
  if (process.env.NEXT_RUNTIME !== 'nodejs') return

  // Warm up the config singleton so the first request doesn't pay KV latency
  try {
    const { getConfig } = await import('@/lib/config')
    await getConfig()
  } catch (err) {
    console.error('[instrumentation] Config init failed:', err)
  }

  // Initialise Application Insights
  if (process.env.APPLICATIONINSIGHTS_CONNECTION_STRING) {
    const ai = await import('applicationinsights')
    ai.setup(process.env.APPLICATIONINSIGHTS_CONNECTION_STRING)
      .setAutoCollectRequests(true)
      .setAutoCollectExceptions(true)
      .setAutoCollectPerformance(true)
      .setSendLiveMetrics(false)
      .start()
  }

  // Register cron jobs
  const { registerJobs } = await import('@/jobs/scheduler')
  registerJobs()
}
