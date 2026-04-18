import cron from 'node-cron'
import { runDecayFinaliser } from './decay-finaliser'
import { runRecoveryFinaliser } from './recovery-finaliser'

export function registerJobs(): void {
  // Run both finalisers every 15 minutes
  cron.schedule('*/15 * * * *', async () => {
    await runDecayFinaliser().catch((err) =>
      console.error('[scheduler] decay-finaliser error:', err)
    )
    await runRecoveryFinaliser().catch((err) =>
      console.error('[scheduler] recovery-finaliser error:', err)
    )
  })

  console.log('[scheduler] Background jobs registered (15-minute interval)')
}
