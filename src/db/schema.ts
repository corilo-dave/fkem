import { relations, sql } from 'drizzle-orm'
import {
  bit,
  char,
  datetime2,
  float,
  int,
  mssqlTable,
  nvarchar,
  uniqueidentifier,
} from 'drizzle-orm/mssql-core'

// ── submissions ───────────────────────────────────────────────────────────────

export const submissions = mssqlTable('submissions', {
  id: uniqueidentifier('id').primaryKey().default(sql`NEWID()`),
  createdAt: datetime2('created_at', { precision: 7 })
    .notNull()
    .default(sql`SYSUTCDATETIME()`),
  caption: nvarchar('caption', { length: 280 }),
  captionSource: nvarchar('caption_source', { length: 20 }),
  captionAcceptedAt: datetime2('caption_accepted_at', { precision: 7 }),
  captionAttemptCount: int('caption_attempt_count').notNull().default(0),
  userHint: nvarchar('user_hint', { length: 50 }),
  imageBlobPath: nvarchar('image_blob_path', { length: 500 }).notNull(),
  imageThumbPath: nvarchar('image_thumb_path', { length: 500 }).notNull(),
  imageBlurhash: nvarchar('image_blurhash', { length: 100 }),
  altText: nvarchar('alt_text', { length: 280 }),
  locationOptedIn: bit('location_opted_in').notNull().default(sql`0`),
  latTrue: float('lat_true'),
  lonTrue: float('lon_true'),
  latFuzzed: float('lat_fuzzed'),
  lonFuzzed: float('lon_fuzzed'),
  neighbourhood: nvarchar('neighbourhood', { length: 200 }),
  removalToken: uniqueidentifier('removal_token').notNull().default(sql`NEWID()`),
  state: nvarchar('state', { length: 30 }).notNull(),
  removedAt: datetime2('removed_at', { precision: 7 }),
  removedReason: nvarchar('removed_reason', { length: 30 }),
  recoveryExpiresAt: datetime2('recovery_expires_at', { precision: 7 }),
  restoredCount: int('restored_count').notNull().default(0),
  renewedCount: int('renewed_count').notNull().default(0),
  expiresAt: datetime2('expires_at', { precision: 7 }).notNull(),
  ipHash: char('ip_hash', { length: 64 }).notNull(),
  userAgent: nvarchar('user_agent', { length: 500 }),
})

// ── caption_attempts ──────────────────────────────────────────────────────────

export const captionAttempts = mssqlTable('caption_attempts', {
  id: uniqueidentifier('id').primaryKey().default(sql`NEWID()`),
  submissionId: uniqueidentifier('submission_id').notNull(),
  attemptNumber: int('attempt_number').notNull(),
  source: nvarchar('source', { length: 20 }).notNull(),
  sourceDetail: nvarchar('source_detail', { length: 100 }),
  caption: nvarchar('caption', { length: 280 }).notNull(),
  accepted: bit('accepted').notNull(),
  offeredAt: datetime2('offered_at', { precision: 7 })
    .notNull()
    .default(sql`SYSUTCDATETIME()`),
  respondedAt: datetime2('responded_at', { precision: 7 }),
})

// ── renewals ──────────────────────────────────────────────────────────────────

export const renewals = mssqlTable('renewals', {
  submissionId: uniqueidentifier('submission_id').notNull(),
  ipHash: char('ip_hash', { length: 64 }).notNull(),
  renewedAt: datetime2('renewed_at', { precision: 7 })
    .notNull()
    .default(sql`SYSUTCDATETIME()`),
})

// ── removals ──────────────────────────────────────────────────────────────────

export const removals = mssqlTable('removals', {
  id: uniqueidentifier('id').primaryKey().default(sql`NEWID()`),
  submissionId: uniqueidentifier('submission_id').notNull(),
  action: nvarchar('action', { length: 20 }).notNull(),
  reason: nvarchar('reason', { length: 30 }),
  actorIpHash: char('actor_ip_hash', { length: 64 }),
  occurredAt: datetime2('occurred_at', { precision: 7 })
    .notNull()
    .default(sql`SYSUTCDATETIME()`),
})

// ── admin_settings ────────────────────────────────────────────────────────────

export const adminSettings = mssqlTable('admin_settings', {
  key: nvarchar('key', { length: 100 }).primaryKey(),
  value: nvarchar('value', { length: 500 }).notNull(),
  updatedAt: datetime2('updated_at', { precision: 7 })
    .notNull()
    .default(sql`SYSUTCDATETIME()`),
})

// ── admin_actions ─────────────────────────────────────────────────────────────

export const adminActions = mssqlTable('admin_actions', {
  id: uniqueidentifier('id').primaryKey().default(sql`NEWID()`),
  action: nvarchar('action', { length: 100 }).notNull(),
  detail: nvarchar('detail', { length: 500 }),
  actor: nvarchar('actor', { length: 200 }).notNull(),
  occurredAt: datetime2('occurred_at', { precision: 7 })
    .notNull()
    .default(sql`SYSUTCDATETIME()`),
})

// ── Relations ─────────────────────────────────────────────────────────────────

export const submissionsRelations = relations(submissions, ({ many }) => ({
  captionAttempts: many(captionAttempts),
  renewals: many(renewals),
  removals: many(removals),
}))

export const captionAttemptsRelations = relations(captionAttempts, ({ one }) => ({
  submission: one(submissions, {
    fields: [captionAttempts.submissionId],
    references: [submissions.id],
  }),
}))

export const renewalsRelations = relations(renewals, ({ one }) => ({
  submission: one(submissions, {
    fields: [renewals.submissionId],
    references: [submissions.id],
  }),
}))

export const removalsRelations = relations(removals, ({ one }) => ({
  submission: one(submissions, {
    fields: [removals.submissionId],
    references: [submissions.id],
  }),
}))

// ── Type exports ──────────────────────────────────────────────────────────────

export type Submission = typeof submissions.$inferSelect
export type NewSubmission = typeof submissions.$inferInsert
export type CaptionAttempt = typeof captionAttempts.$inferSelect
export type Renewal = typeof renewals.$inferSelect
export type Removal = typeof removals.$inferSelect

export type SubmissionState =
  | 'draft'
  | 'caption_offered'
  | 'live'
  | 'removed_recoverable'
  | 'removed_final'
  | 'abandoned'

export type RemovalReason =
  | 'harmful'
  | 'not_theirs'
  | 'shouldnt_exist'
  | 'admin'
  | 'author'
  | 'expired'

export type CaptionSource = 'self' | 'ai' | 'other_user' | 'unknown'
