-- FKEM v0.1 — initial schema
-- All column names, state strings, and reason codes are canonical per §3.3

-- ── submissions ───────────────────────────────────────────────────────────────

CREATE TABLE submissions (
  id                    UNIQUEIDENTIFIER NOT NULL PRIMARY KEY DEFAULT NEWID(),
  created_at            DATETIME2(7)     NOT NULL DEFAULT SYSUTCDATETIME(),
  caption               NVARCHAR(280)    NULL,
  caption_source        NVARCHAR(20)     NULL,
  caption_accepted_at   DATETIME2(7)     NULL,
  caption_attempt_count INT              NOT NULL DEFAULT 0,
  user_hint             NVARCHAR(50)     NULL,
  image_blob_path       NVARCHAR(500)    NOT NULL,
  image_thumb_path      NVARCHAR(500)    NOT NULL,
  image_blurhash        NVARCHAR(100)    NULL,
  alt_text              NVARCHAR(280)    NULL,
  location_opted_in     BIT              NOT NULL DEFAULT 0,
  lat_true              FLOAT            NULL,
  lon_true              FLOAT            NULL,
  lat_fuzzed            FLOAT            NULL,
  lon_fuzzed            FLOAT            NULL,
  neighbourhood         NVARCHAR(200)    NULL,
  removal_token         UNIQUEIDENTIFIER NOT NULL DEFAULT NEWID(),
  state                 NVARCHAR(30)     NOT NULL,
  removed_at            DATETIME2(7)     NULL,
  removed_reason        NVARCHAR(30)     NULL,
  recovery_expires_at   DATETIME2(7)     NULL,
  restored_count        INT              NOT NULL DEFAULT 0,
  renewed_count         INT              NOT NULL DEFAULT 0,
  expires_at            DATETIME2(7)     NOT NULL,
  ip_hash               CHAR(64)         NOT NULL,
  user_agent            NVARCHAR(500)    NULL,

  CONSTRAINT chk_state CHECK (state IN (
    'draft', 'caption_offered', 'live',
    'removed_recoverable', 'removed_final', 'abandoned'
  )),
  CONSTRAINT chk_caption_source CHECK (
    caption_source IS NULL OR caption_source IN ('self', 'ai', 'other_user', 'unknown')
  ),
  CONSTRAINT chk_removed_reason CHECK (
    removed_reason IS NULL OR removed_reason IN (
      'harmful', 'not_theirs', 'shouldnt_exist', 'admin', 'author', 'expired'
    )
  )
);
GO

-- Indexes per §3.3.6
CREATE INDEX ix_submissions_state_created     ON submissions (state, created_at DESC);
CREATE INDEX ix_submissions_map               ON submissions (state, location_opted_in, lat_fuzzed, lon_fuzzed);
CREATE INDEX ix_submissions_recovery          ON submissions (state, recovery_expires_at);
CREATE INDEX ix_submissions_decay             ON submissions (state, expires_at);
CREATE INDEX ix_submissions_ip_created        ON submissions (ip_hash, created_at);
GO

-- ── caption_attempts ──────────────────────────────────────────────────────────

CREATE TABLE caption_attempts (
  id            UNIQUEIDENTIFIER NOT NULL PRIMARY KEY DEFAULT NEWID(),
  submission_id UNIQUEIDENTIFIER NOT NULL REFERENCES submissions(id),
  attempt_number INT             NOT NULL,
  source        NVARCHAR(20)     NOT NULL,
  source_detail NVARCHAR(100)    NULL,
  caption       NVARCHAR(280)    NOT NULL,
  accepted      BIT              NOT NULL,
  offered_at    DATETIME2(7)     NOT NULL DEFAULT SYSUTCDATETIME(),
  responded_at  DATETIME2(7)     NULL,

  CONSTRAINT chk_attempt_source CHECK (source IN ('self', 'ai', 'other_user'))
);
GO

CREATE INDEX ix_caption_attempts_submission ON caption_attempts (submission_id);
GO

-- ── renewals ──────────────────────────────────────────────────────────────────
-- Composite PK enforces one-renewal-per-ip-per-submission (§4.3)

CREATE TABLE renewals (
  submission_id UNIQUEIDENTIFIER NOT NULL REFERENCES submissions(id),
  ip_hash       CHAR(64)         NOT NULL,
  renewed_at    DATETIME2(7)     NOT NULL DEFAULT SYSUTCDATETIME(),

  CONSTRAINT pk_renewals PRIMARY KEY (submission_id, ip_hash)
);
GO

-- ── removals (audit log) ──────────────────────────────────────────────────────

CREATE TABLE removals (
  id            UNIQUEIDENTIFIER NOT NULL PRIMARY KEY DEFAULT NEWID(),
  submission_id UNIQUEIDENTIFIER NOT NULL REFERENCES submissions(id),
  action        NVARCHAR(20)     NOT NULL,
  reason        NVARCHAR(30)     NULL,
  actor_ip_hash CHAR(64)         NULL,
  occurred_at   DATETIME2(7)     NOT NULL DEFAULT SYSUTCDATETIME(),

  CONSTRAINT chk_removal_action CHECK (action IN (
    'remove', 'restore', 'author_remove', 'admin_remove', 'expired'
  ))
);
GO

CREATE INDEX ix_removals_submission ON removals (submission_id);
GO

-- ── admin_settings ────────────────────────────────────────────────────────────

CREATE TABLE admin_settings (
  [key]      NVARCHAR(100) NOT NULL PRIMARY KEY,
  [value]    NVARCHAR(500) NOT NULL,
  updated_at DATETIME2(7)  NOT NULL DEFAULT SYSUTCDATETIME()
);
GO

INSERT INTO admin_settings ([key], [value], updated_at)
VALUES ('kill_switch', 'false', SYSUTCDATETIME());
GO

-- ── admin_actions (audit log) ─────────────────────────────────────────────────

CREATE TABLE admin_actions (
  id          UNIQUEIDENTIFIER NOT NULL PRIMARY KEY DEFAULT NEWID(),
  action      NVARCHAR(100)    NOT NULL,
  detail      NVARCHAR(500)    NULL,
  actor       NVARCHAR(200)    NOT NULL,
  occurred_at DATETIME2(7)     NOT NULL DEFAULT SYSUTCDATETIME()
);
GO
