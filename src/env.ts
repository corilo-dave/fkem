import { z } from 'zod'

const schema = z.object({
  NODE_ENV: z.enum(['development', 'production', 'test']).default('development'),

  // Key Vault URI — required in production; optional in dev (falls back to direct env vars)
  AZURE_KEYVAULT_URI: z.string().url().optional(),

  // Direct secret overrides for local development (bypasses KV)
  DATABASE_URL: z.string().optional(),
  AZURE_MAPS_KEY: z.string().optional(),
  AZURE_STORAGE_ACCOUNT_NAME: z.string().optional(),
  AZURE_STORAGE_CONNECTION_STRING: z.string().optional(),
  IP_HASH_SECRET: z.string().optional(),

  // App Insights
  APPLICATIONINSIGHTS_CONNECTION_STRING: z.string().optional(),

  // Auth.js
  AUTH_SECRET: z.string().optional(),
  AUTH_MICROSOFT_ENTRA_ID_ID: z.string().optional(),
  AUTH_MICROSOFT_ENTRA_ID_SECRET: z.string().optional(),
  AUTH_MICROSOFT_ENTRA_ID_ISSUER: z.string().url().optional(),

  // ── Behaviour config (all have defaults) ───────────────────────────────────
  LOCATION_FUZZ_RADIUS_M: z.coerce.number().default(500),
  LOCATION_FUZZ_ALGORITHM: z.enum(['uniform_disk', 'gaussian']).default('uniform_disk'),

  SUBMISSION_RATE_PER_HOUR: z.coerce.number().default(5),
  REMOVAL_RATE_PER_HOUR: z.coerce.number().default(10),
  RESTORE_RATE_PER_HOUR: z.coerce.number().default(10),
  RENEW_RATE_PER_HOUR: z.coerce.number().default(10),

  RECOVERY_WINDOW_HOURS: z.coerce.number().default(24),
  DECAY_LIFETIME_DAYS: z.coerce.number().default(90),
  DECAY_LIFETIME_MAX_DAYS: z.coerce.number().default(730),
  DECAY_VISUAL_CURVE: z.enum(['linear', 'exponential', 'none']).default('linear'),

  CAPTION_MAX_LENGTH: z.coerce.number().default(280),
  IMAGE_MAX_BYTES: z.coerce.number().default(10_485_760),
})

export const env = schema.parse(process.env)
export type Env = z.infer<typeof schema>
