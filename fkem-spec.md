# FKEM.net — Technical Specification

**Project:** FKEM (fkem.net)
**Author:** Dave (Corilo)
**Last updated:** 2026-04-17
**Status:** Draft v0.2

---

## Table of contents

1. [Product overview](#1-product-overview)
2. [User experience](#2-user-experience)
3. [System architecture](#3-system-architecture)
4. [Privacy, safety, and moderation](#4-privacy-safety-and-moderation)
5. [Infrastructure as code](#5-infrastructure-as-code)
6. [Testing and validation strategy](#6-testing-and-validation-strategy)
7. [Iterations](#7-iterations)
8. [Open questions](#8-open-questions)
9. [Future considerations](#9-future-considerations)
10. [Design system](#10-design-system)

---

## 1. Product overview

FKEM is a minimalist, mobile-first web application for **cathartic contributions**: a photograph paired with a short caption of the form **"FK YOU [something]"**. The experience is deliberately frictionless. No accounts, no comments, no social graph. Just the act of pointing at a grievance and letting it exist alongside others.

The product evolves across a small number of iterations — see §7 — from user-written captions (v0.1) through optional AI captioning (v0.2) and community captioning (v0.3) to a hybrid ratio-controlled model (v0.4). A foundational design principle of the spec is that **the caption is treated as a separate entity from the submission from day one**, so later iterations can introduce new caption sources (AI, other users) without schema rewrites.

### Design principles

- **Anonymous by default.** No sign-up, no email, no identity.
- **Minimum viable submission.** A photo plus a short caption. That's it.
- **Caption-source indistinguishability (from v0.3 onward).** When captions come from multiple sources (the submitter, AI, other users), the public display does not reveal which. All captions carry equal weight. Source is tracked internally for operator analytics and future optional transparency.
- **Location is opt-in and post-submission.** Never blocks the cathartic act.
- **Mobile-first.** Phones are where people encounter the moments worth submitting.
- **Moderation without friction.** Submissions go live immediately; community self-moderation via one-tap removal with a recovery window.
- **Additive iterations.** Each version adds a capability without invalidating earlier ones. User-written captions remain available even after AI and community captioning are introduced.
- **Language-agnostic for user input, English-tuned for AI.** v0.1 user-written captions can be any language — FKEM doesn't care, doesn't translate, doesn't filter by language. In v0.2+ the AI prompt and safety filter are English-tuned; non-English images may produce degraded or English-language captions. This is a known limitation, not a bug. Proper multilingual support is a v0.5+ concern.

---

## 2. User experience

### 2.1 Submission flow

The submission flow evolves across iterations. The **v0.1 baseline** is user-written captions; later iterations layer in AI and community sources without changing the submitter's core experience.

#### 2.1.1 v0.1 — User-written captions

1. Landing page: large "FKEM" title, a photo capture/upload control, a caption text field, and a submit button labelled **FKEM**.
2. User selects a photo (camera-first on mobile) and writes a short caption (convention: *"FK YOU [something]"*, but not enforced — users can write what they like, up to `CAPTION_MAX_LENGTH`).
3. User taps **FKEM**.
4. Submission is validated (size, MIME type, caption length). Image is staged; EXIF stripped.
5. Submission goes live. User sees a **confirmation + map view** of all recent submissions.
6. User is offered: *"Add yours to the map?"* — location consent requested only here.
7. Optional toggle: *"Always add to map"* stored in localStorage.

#### 2.1.2 v0.2 — Optional AI captioning

In v0.2 the landing page adds a second path: the user can either write their own caption (v0.1 behaviour) or upload just a photo and an optional one-word hint and let the AI propose a caption. AI-captioned submissions add a reveal/try-again/abandon step per §2.2 before going live. **User-written captions remain fully supported and are not deprecated.**

#### 2.1.3 v0.3 — Community captioning

In v0.3 the user submitting a photo without writing their own caption can choose between *"Ask the AI"* and *"Let someone else write it"* (or simply *"Caption it for me"* with the source routed per policy — see §3.7). After accepting their own submission, the user is offered an opt-in: *"Help caption someone else's?"* — if they accept, they're shown a random uncaptioned photo and a hint, and they write a caption. The submitter of that photo sees the caption as a reveal moment and accepts or tries again, exactly as they would for an AI caption. The public display does not indicate the caption source.

#### 2.1.4 v0.4 — Hybrid routing

In v0.4 the system routes caption requests across AI and human captioners based on real-time conditions (queue depth, spend rate, submission age) to maintain a configurable target ratio. Indistinguishable to all participants. Detailed in §3.7.6.

### 2.2 Caption reveal UX (v0.2+)

When the caption is *not* written by the submitter (i.e. AI or community-authored), the reveal is the emotional centrepiece of the flow:
- A deliberate pause (minimum `CAPTION_REVEAL_MIN_MS`) even if the caption is available sooner. This preserves the reveal moment and, importantly, masks latency differences between AI (fast) and human (slow) sources — supporting source indistinguishability.
- The caption appears typographically as hero text (per §10.2), letting the line land.
- *Try again* is visible but understated — not a button competing for attention with *Post it*.
- Each *Try again* is faster than the first (no artificial delay on re-runs); the drama is in the first reveal.
- The three actions are **Post it**, **Try again** (up to `CAPTION_MAX_ATTEMPTS` total), and **Abandon**.

### 2.3 Captioning-for-others flow (v0.3+)

After a user accepts their own submission, they're offered an opt-in prompt: *"Help caption someone else's?"*

- If accepted, a photo and optional hint from the caption queue is shown. No identifying information about the original submitter.
- The user writes a caption (same format guidance as their own submission).
- The caption is submitted back and attributed internally as `source: other_user`. It then flows to the original submitter exactly like an AI caption would — reveal moment, accept or try again.
- The contributor never learns whether their caption was accepted, retried past, or abandoned. This is deliberate: preserves indistinguishability and avoids turning captioning-for-others into a feedback loop with implicit scoring.
- A user can decline with a single tap. Declining is never penalised.
- Per-user rate limits apply (§3.5) to prevent one person from captioning the whole queue.

### 2.4 Map view

- Shows all submissions that have been opted-in to location display.
- Clusters at low zoom, individual pins at higher zoom.
- Tapping a pin reveals the photo and caption.
- Location precision: neighbourhood-level by default (~500m fuzzing), not exact GPS, to preserve submitter privacy and avoid doxxing.

### 2.5 Gallery view (optional, v1.1)

- A chronological grid of recent submissions (photo + caption), no location.
- Could be accessed from a small "recent" link.

---

## 3. System architecture

### 3.1 Stack

| Layer | Choice | Rationale |
|---|---|---|
| Framework | **Next.js 15 (App Router)** | SSR for map page, API routes for submission, good Azure support |
| Hosting | **Azure Container Apps** | Scale-to-zero, simpler than AKS, Next.js-friendly |
| Image storage | **Azure Blob Storage** | Native Azure, CDN-friendly, cheap |
| Database | **Azure SQL (Basic tier)** | Cheap (~$5/mo), familiar relational model, sufficient for expected volume |
| CDN / edge | **Azure Front Door** | Image caching, TLS, WAF |
| Map tiles | **Mapbox GL JS** or **MapLibre + Azure Maps** | MapLibre keeps us in-ecosystem; Mapbox has better UX polish |
| Content safety | **None (community self-moderation)** | See §4.2 |
| AI captioning | **Azure OpenAI** (GPT-4o or equivalent vision model) | Image-understanding + short-caption generation. See §3.7. |
| Geocoding | **Azure Maps** | Stack-consistent |
| Auth | **None for users** — admin moderation panel uses **Entra ID** | |

### 3.2 High-level diagram

```
 ┌────────────┐     ┌──────────────────────┐     ┌────────────────────┐
 │  Browser   │────▶│  Azure Front Door    │────▶│ Azure Container App│
 │  (mobile)  │     │  (WAF, CDN, TLS)     │     │  (Next.js)         │
 └────────────┘     └──────────────────────┘     └─────────┬──────────┘
                                                           │
              ┌────────────────────┬───────────────┬───────┼───────────┐
              ▼                    ▼               ▼       ▼           ▼
      ┌──────────────┐   ┌─────────────────┐  ┌─────────┐  ┌──────────────┐
      │ Blob Storage │   │ Azure SQL       │  │Az Maps  │  │ Azure OpenAI │
      │ (images)     │   │ (submissions)   │  │(geocode)│  │ (captioning) │
      └──────────────┘   └─────────────────┘  └─────────┘  └──────────────┘
```

### 3.3 Data model

The data model treats the **caption as a first-class concept with a source and state**, even in v0.1 where the source is always the submitter. This enables v0.2+ iterations (AI, other users, hybrid routing) without schema changes to the `submissions` table.

#### 3.3.1 `submissions` table (Azure SQL)

| Column | Type | Notes |
|---|---|---|
| `id` | `uniqueidentifier` PK | UUID v4 |
| `created_at` | `datetime2` | UTC |
| `caption` | `nvarchar(280)` NULL | The accepted caption. NULL until a caption has been accepted. |
| `caption_source` | `nvarchar(20)` NULL | `'self'`, `'ai'`, `'other_user'`, `'unknown'`. Stored but never displayed publicly. |
| `caption_accepted_at` | `datetime2` NULL | When the submitter accepted the caption. |
| `caption_attempt_count` | `int` | How many caption reveals happened before acceptance (always 1 in v0.1; up to `CAPTION_MAX_ATTEMPTS` in v0.2+). |
| `user_hint` | `nvarchar(50)` NULL | Optional one-word hint (v0.2+). |
| `image_blob_path` | `nvarchar(500)` | Full-size image in Blob Storage |
| `image_thumb_path` | `nvarchar(500)` | Thumbnail for map popups / gallery |
| `alt_text` | `nvarchar(280)` | Image description for accessibility. In v0.1 the user types it (same form as the caption). In v0.2+ it is generated by the captioning model and not shown for review — treated as an invisible accessibility artefact, not creative content. See §10.7. |
| `location_opted_in` | `bit` | |
| `lat_true` | `float` NULL | Raw lat (not displayed, kept for re-fuzzing if policy changes) |
| `lon_true` | `float` NULL | Raw lon |
| `lat_fuzzed` | `float` NULL | Displayed value |
| `lon_fuzzed` | `float` NULL | Displayed value |
| `neighbourhood` | `nvarchar(200)` NULL | Reverse-geocoded label |
| `removal_token` | `uniqueidentifier` | Sent to submitter at submission time; lets them reliably remove their own post |
| `state` | `nvarchar(30)` | See §3.3.3 state machine |
| `removed_at` | `datetime2` NULL | Timestamp of most recent removal |
| `removed_reason` | `nvarchar(30)` NULL | `'harmful'`, `'not_theirs'`, `'shouldnt_exist'`, `'admin'`, `'author'`, `'expired'` |
| `recovery_expires_at` | `datetime2` NULL | When recovery window closes |
| `restored_count` | `int` | Number of times this post has been restored |
| `renewed_count` | `int` | Number of times this post has been renewed |
| `expires_at` | `datetime2` | Temporal decay expiry |
| `ip_hash` | `char(64)` | SHA-256 of salted IP, for rate-limiting |
| `user_agent` | `nvarchar(500)` | Debugging / abuse signals |

#### 3.3.2 `caption_attempts` table (v0.2+)

Tracks every caption attempt, accepted or not, for analytics and queue management. Each row represents one captioning *event*; the count on the parent submission row (`caption_attempt_count`) is denormalised for query performance.

| Column | Type | Notes |
|---|---|---|
| `id` | `uniqueidentifier` PK | |
| `submission_id` | `uniqueidentifier` FK | References `submissions.id` |
| `attempt_number` | `int` | 1, 2, 3... |
| `source` | `nvarchar(20)` | `'self'`, `'ai'`, `'other_user'` |
| `source_detail` | `nvarchar(100)` | Model name for AI; captioner's `ip_hash` for other_user |
| `caption` | `nvarchar(280)` | The caption as offered |
| `accepted` | `bit` | Whether this was the one the submitter accepted |
| `offered_at` | `datetime2` | |
| `responded_at` | `datetime2` NULL | Time-to-accept or time-to-try-again |

#### 3.3.3 `renewals` table

Tracks per-post renewal events. Primary purpose: enforce the one-renewal-per-IP-per-post rule.

| Column | Type | Notes |
|---|---|---|
| `submission_id` | `uniqueidentifier` | Composite PK with `ip_hash` |
| `ip_hash` | `char(64)` | Composite PK with `submission_id` |
| `renewed_at` | `datetime2` | |

#### 3.3.4 `removals` table

Audit log of every removal and restore action. Small, append-only, invaluable for analytics and abuse investigation.

| Column | Type | Notes |
|---|---|---|
| `id` | `uniqueidentifier` PK | |
| `submission_id` | `uniqueidentifier` FK | |
| `action` | `nvarchar(20)` | `'remove'`, `'restore'`, `'author_remove'`, `'admin_remove'`, `'expired'` |
| `reason` | `nvarchar(30)` NULL | Only populated for `remove` action |
| `actor_ip_hash` | `char(64)` NULL | NULL for system actions (e.g. expiry) |
| `occurred_at` | `datetime2` | |

#### 3.3.5 Submission state machine

The state machine is the same across all versions. What changes is *which states a submission actually traverses* and *how long it spends in them*. This keeps one model end-to-end and eliminates the v0.1-vs-v0.2+ divergence.

**States:**

- `draft` — submission row created, image staged, no caption yet. In v0.1 this is essentially instantaneous — the submitter's already-written caption is attached in the same request and the submission transitions immediately. In v0.2+ with AI captioning, it's the brief moment while the model is generating. In v0.3+ community captioning, it can last minutes or hours.
- `caption_offered` — a caption is available for submitter review. In v0.1 this is also effectively instantaneous since the caption came from the submitter. In v0.2+ this is the reveal moment.
- `live` — submitter has accepted a caption and the post is publicly visible.
- `removed_recoverable` — in the 24h recovery window.
- `removed_final` — permanently removed (soft-delete).
- `abandoned` — submitter walked away without accepting a caption. Staging image cleaned up. Never publicly visible. Used for analytics (caption satisfaction).

**Transitions:**

```
 (new) ──▶ draft ──▶ caption_offered ──▶ live ──┬──▶ removed_recoverable ──▶ removed_final
                │         │                    │                       │
                │         └──▶ abandoned       └──▶ removed_final ◀────┘
                │                                          ▲
                └──▶ abandoned                             │
                                                  expires_at reached
```

**Why the same states everywhere.** This unifies the captioning pipeline and the client state. In v0.1 the `draft → caption_offered → live` transition happens within a single HTTP request and the client never really *sees* the intermediate states — but the server records them in the `caption_attempts` table consistently across versions. Nothing needs to change structurally when v0.2 or v0.3 ship.

#### 3.3.6 Indexes

- `(state, created_at DESC)` — for gallery queries (state = 'live')
- `(state, location_opted_in, lat_fuzzed, lon_fuzzed)` — for map queries
- `(state, recovery_expires_at)` — for the background job that finalises expired removals
- `(state, expires_at)` — for the background job that auto-removes decayed posts
- `(state, created_at)` filtered on `state = 'draft'` — for the caption queue and staging cleanup (v0.2+)
- `(ip_hash, created_at)` — for rate limiting

### 3.4 API surface

All under `/api`. The annotation in the "v" column indicates when each endpoint is introduced.

| v | Method | Path | Purpose |
|---|---|---|---|
| v0.1 | `POST` | `/api/submissions` | Create submission with image + caption + alt text + optional location. Returns submitter's removal URL. |
| v0.1 | `GET` | `/api/submissions` | Paginated list of live submissions. |
| v0.1 | `GET` | `/api/submissions/map` | GeoJSON of live submissions with opted-in location. |
| v0.1 | `GET` | `/api/submissions/:id` | Single submission detail. Also shows recoverable-removed posts with Restore. |
| v0.1 | `POST` | `/api/submissions/:id/remove` | Community takedown. Body: `{ reason }`. `harmful` is final; others start recovery window. |
| v0.1 | `POST` | `/api/submissions/:id/restore` | Restore a post in `removed_recoverable` state. |
| v0.1 | `POST` | `/api/submissions/:id/author-remove` | Submitter self-removal via `removal_token`. Always final. |
| v0.1 | `POST` | `/api/submissions/:id/renew` | Extend the post's life by `DECAY_LIFETIME_DAYS`. |
| v0.2 | `POST` | `/api/caption/request` | Submit image + optional hint; server returns an AI-generated caption + alt text. Image staged. Returns staging reference. |
| v0.2 | `POST` | `/api/caption/accept` | Submitter accepts the current offered caption; transitions submission to `live`. |
| v0.2 | `POST` | `/api/caption/try-again` | Request a new caption for the same staging reference. Counts against `CAPTION_MAX_ATTEMPTS`. |
| v0.2 | `POST` | `/api/caption/abandon` | Submitter discards the submission; staged image cleaned up. |
| v0.3 | `GET` | `/api/caption/queue/next` | Return an anonymised photo + hint from the queue for a captioner-for-others. |
| v0.3 | `POST` | `/api/caption/queue/:submission_id/submit` | A captioner submits their caption. Runs through safety filter. |
| v0.3 | `POST` | `/api/caption/queue/:submission_id/skip` | Captioner declines without contributing; no penalty. |
| v0.3 | `GET` | `/api/submissions/:id/caption-status` | Submitter polls (or subscribes via SSE) for their caption being ready. |

**Flow note.** The `/api/caption/*` family operates on staged images before the submission is finalised. Only on `accept` is the submission row moved to `live` and the image moved from staging to permanent storage. This separation supports try-again without re-uploading, clean abandonment, and consistent handling of both AI and community caption sources.

### 3.5 Configuration

Several behaviours are deliberately configurable via environment variables so they can be tuned without redeployment:

| Variable | Default | Introduced in | Notes |
|---|---|---|---|
| `LOCATION_FUZZ_RADIUS_M` | `500` | v0.1 | Radius in metres for location fuzzing. |
| `LOCATION_FUZZ_ALGORITHM` | `uniform_disk` | v0.1 | `uniform_disk` or `gaussian`. |
| `SUBMISSION_RATE_PER_HOUR` | `5` | v0.1 | Per-IP-hash rate limit for creating submissions. |
| `REMOVAL_RATE_PER_HOUR` | `10` | v0.1 | Per-IP-hash rate limit for takedowns. |
| `RESTORE_RATE_PER_HOUR` | `10` | v0.1 | Per-IP-hash rate limit for restorations. |
| `RECOVERY_WINDOW_HOURS` | `24` | v0.1 | How long a recoverable removal remains restorable. |
| `DECAY_LIFETIME_DAYS` | `90` | v0.1 | How long a post lives without renewal. |
| `DECAY_LIFETIME_MAX_DAYS` | `730` | v0.1 | Absolute lifetime ceiling. Regardless of renewals, a post cannot live longer than this. |
| `DECAY_VISUAL_CURVE` | `linear` | v0.1 | `linear`, `exponential`, or `none`. |
| `RENEW_RATE_PER_HOUR` | `10` | v0.1 | Per-IP-hash rate limit for renewals. |
| `CAPTION_MAX_LENGTH` | `280` | v0.1 | Caption length cap, consistent across all sources. |
| `IMAGE_MAX_BYTES` | `10485760` | v0.1 | 10 MB. |
| `IMAGE_STRIP_EXIF` | `true` | v0.1 | Removes GPS / device metadata. |
| `CAPTION_MAX_ATTEMPTS` | `3` | v0.2 | Total caption attempts per submission. |
| `CAPTION_RATE_PER_HOUR` | `30` | v0.2 | Per-IP-hash rate limit for caption generation. |
| `CAPTION_REVEAL_MIN_MS` | `1500` | v0.2 | Minimum reveal time; masks AI-vs-human latency. |
| `CAPTION_MODEL` | `gpt-4o` | v0.2 | Model name used for AI captioning. |
| `STAGING_IMAGE_TTL_MINUTES` | `10` | v0.2 | How long a staged image waits for an AI captioning response before cleanup. Short because the submitter is actively present. |
| `QUEUE_IMAGE_TTL_HOURS` | `24` | v0.3 | How long an image in `draft` state waits in the community caption queue. If no caption arrives and no AI fallback resolves it, the submission is abandoned. |
| `CAPTION_DAILY_SPEND_CAP` | `10.00` | v0.2 | Soft cap on daily AI spend in USD. |
| `CAPTION_DAILY_SPEND_HARD_CAP` | `25.00` | v0.2 | Hard cap; above this, no AI calls until next day. |
| `CAPTION_TARGET_HUMAN_RATIO` | `0.6` | v0.3 | Target fraction of captions from humans when both sources available. |
| `CAPTION_QUEUE_MAX_WAIT_SECONDS` | `300` | v0.3 | After this, an `awaiting_caption` submission falls back to AI. |
| `OTHERS_CAPTION_RATE_PER_HOUR` | `20` | v0.3 | Per-IP-hash rate limit for captioning others' posts. |
| `OTHERS_CAPTION_MIN_IDLE_SECONDS` | `15` | v0.3 | Minimum time a user must spend on a captioning-for-others screen before submitting, to discourage low-effort captions. |

### 3.6 Remaining decision points

1. **Mapbox vs MapLibre + Azure Maps.** Mapbox has the better mobile UX, MapLibre keeps everything Azure-native. Both have free tiers that cover low traffic. *Leaning MapLibre for stack consistency, but happy to start with Mapbox if polish matters more early.*
2. **Image retention.** Keep forever, or expire after N months? Proposal: keep forever for live submissions; purge blob + row N days after soft-delete.

### 3.7 Captioning pipeline

The captioning pipeline evolves with the iteration plan. The abstraction is consistent from v0.1 onwards; new caption *sources* plug into the same interface.

#### 3.7.1 v0.1 — User-written captions only

- Submitter writes their caption at submission time. The caption is attached in the same HTTP request as the image upload, so the submission traverses `draft → caption_offered → live` states server-side within milliseconds.
- `caption_source = 'self'`, `caption_attempt_count = 1`, and a single row written to `caption_attempts` with `source = 'self'`, `accepted = true`.
- No queue, no external service, no staging bucket — the image goes directly to permanent storage.
- The caption attempts table is unused at row-volume level but the schema and write path are exercised, which means no code changes are needed when v0.2 arrives.
- **No attempt cap applies to user-written captions.** The cap exists in v0.2+ specifically to bound AI cost and deter caption-shopping against an external generator. Users writing their own captions can refine them locally in the text field as many times as they like before submitting — there's no cost, no external call, and no harassment vector distinct from submitting itself (which has its own rate limit).

#### 3.7.2 v0.2 — Optional AI captioning

- New endpoint `/api/caption/request` accepts an image + optional hint, returns a caption and alt text.
- Runs server-side against Azure OpenAI (or equivalent). The prompt is confidential, rate limits and spend caps are enforced server-side.
- Submitter sees the caption reveal (§2.2), accepts or tries again (up to `CAPTION_MAX_ATTEMPTS`).
- `caption_source = 'ai'`, `caption_attempts` rows logged.
- User-written remains fully available as an alternative.

#### 3.7.3 v0.3 — Community captioning

The community captioning flow has a fundamentally different latency profile from AI: minutes to hours rather than seconds. This changes the submitter's experience significantly — they can't sit waiting — and requires a durable queue plus a "come back later" mechanism.

**Flow:**

- A submission enters the caption queue when the user opts into "let someone else caption this" and the routing policy (§3.7.6) assigns it to humans. The submission is in `state = draft` with the image stored in durable (non-staging) storage rather than short-lived staging. This is the key difference from v0.2 AI captioning: the image must survive the submitter closing their browser.
- The submitter is given a **return URL** (a one-time signed link mechanically similar to the `removal_token`) and a friendly "your caption is being written; come back in a bit" screen. They can also choose to wait in-browser — the client polls or subscribes via SSE.
- Another user opening the captioning-for-others flow is served a random photo from the queue via `/api/caption/queue/next`. They write a caption, which goes through the same safety filter as AI captions. The caption is attached to a `caption_attempts` row with `source = 'other_user'` and `source_detail = ip_hash` of the captioner.
- On caption arrival, the submission transitions to `caption_offered` and any waiting client is notified. The submitter sees the reveal UX (§2.2) identical to the AI case — no source indicator.
- The submitter may accept, try again (returning to the queue — which may route to AI per policy), or abandon.

**Submitter return and race conditions.** If a submitter leaves and the AI fallback kicks in (via `CAPTION_QUEUE_MAX_WAIT_SECONDS`) before they return, they come back to find a caption ready. That's fine. If the submitter never returns within `QUEUE_IMAGE_TTL_HOURS`, the submission transitions to `abandoned` and the image is purged. This is a real user-experience edge: we don't want forgotten submissions going live without the submitter's acceptance, ever.

**Why `draft` stays in durable storage for queued submissions.** The v0.2 staging bucket (with `STAGING_IMAGE_TTL_MINUTES` of 10) can't hold an image for hours. So the implementation distinguishes:

- **Staging storage** (v0.2): transient, short TTL, used only when the submitter is actively waiting for an AI caption.
- **Queue storage** (v0.3): durable, longer TTL (`QUEUE_IMAGE_TTL_HOURS`), used when captioning will take real time.

On acceptance, the image moves to its permanent location from whichever staging area held it. On abandonment or TTL expiry, it is purged.

#### 3.7.4 Caption prompt design (v0.2+)

The AI prompt shapes the product's voice when AI is the source. It must produce:
- **Very short** captions — target 2–5 words after the *"FK YOU"* prefix.
- **Specific, not generic.** *"FK YOU RED BMW"* not *"FK YOU VEHICLE"*.
- **A consistent voice.** Punchy, deadpan, all-caps, no punctuation.
- **Human subjects only when named.** The model prefers captioning by *name* (what's on the cup, the license plate text, the business sign) rather than by *person description*.

The prompt is a live design artifact. It iterates based on real output review and lives in version control.

**First-pass prompt (v0.2 starting point).** This is a starting draft, expected to evolve substantially through v0.2.5 prompt-tuning work.

> *You generate short captions for a site called FKEM, where people post photos of everyday frustrations. Given an image and optionally a one-word hint from the user, produce a caption in this exact form: `FK YOU [SOMETHING]`, where `[SOMETHING]` is 1–4 words naming the specific target of the frustration visible in the image.*
>
> *Hard rules:*
> - *All caps. No punctuation. No articles ("A", "THE") unless essential.*
> - *Prefer a proper noun visible in the image (name on a cup, text on a sign, license plate, business name) over a generic description.*
> - *If no proper noun is available, name the specific object or situation concisely. "RED BMW" not "CAR". "SINGING BUSKER" not "PERSON".*
> - *Never caption a person by physical appearance, age, race, body, perceived gender, disability, or housing status.*
> - *Never include full names (first + last), email addresses, phone numbers, or street addresses even if visible in the image.*
> - *If the user provided a hint, weight it heavily — they're telling you what the image is about.*
>
> *Also return a separate one-sentence alt text describing what's in the image factually, for screen-reader accessibility. The alt text is not shown to the user and should be straightforward and descriptive, not in the FKEM voice.*
>
> *Respond in JSON: `{"caption": "FK YOU ...", "alt_text": "..."}`.*

**Failure modes to watch for** during prompt tuning:

- The model adding explanatory text around the JSON.
- The model being too generic ("FK YOU THIS") when no clear subject is visible.
- The model refusing to produce output on images that contain people even when the target is clearly something else (a cup they're holding, a sign behind them).
- The model violating the all-caps or no-punctuation rules.
- The model inventing text that isn't actually in the image.

#### 3.7.5 Caption safety filter

The AI-authored nature of captions, and the community-authored case, create moderation risks the user-written case doesn't. A server-side validator runs against every offered caption, whether AI or community.

**What it checks:**

- Blocked-pattern list (see maintenance below).
- Descriptions of people by physical appearance (race, age, body, disability, perceived gender) rather than name/role. A heuristic + small classifier; errs toward rejection on ambiguity.
- PII-shaped content: full names (first + last), email-like strings, phone numbers, street addresses. User-written v0.1 captions also run through this check.
- Slur detection against a standard open-source list.

**Blocked-pattern list maintenance.**

The list is a file in the repo, version-controlled, edited by the operator. Updates ship via the normal deploy path. Initial content is seeded from open-source harassment and slur lists; additions come from two sources:

- Operator review of flagged-but-not-blocked cases in the admin analytics panel (§4.5).
- Aggregate analysis of captions that were generated, offered, then rejected by the submitter (tapping *Try again*). If a pattern is consistently rejected by submitters, it's a candidate for auto-blocking.

**False positives.**

Rejected AI captions trigger an internal re-roll with a tightened prompt before surfacing a user-facing error. If the model produces three consecutive rejected captions for the same image, the user is shown: *"We can't caption this one. Try a different photo."* — not because the image is inappropriate, but because we've exhausted safe generation attempts.

Rejected community captions return the submission to the queue for reassignment and mark the captioner's attempt as invalid. The captioner's `ip_hash` accumulates a lightweight reputation score (not exposed); repeated rejections reduce how often they're given fresh submissions to caption.

**User-written captions in v0.1.**

A lighter version of this filter runs on user-written captions too. The user isn't *authoring for someone else* — they're writing about their own grievance — so the bar is lower, but PII and slurs are still blocked. A rejection shows the user: *"That one won't fly. Try again."* — no detail on why, to avoid guiding adversarial rewrites.

#### 3.7.6 Routing policy (v0.3+, formalised in v0.4)

When a submitter chooses "caption this for me" (not writing their own), the system routes the request per this policy.

**Terminology:**

- **Queue depth:** number of submissions currently in `draft` state awaiting a community caption. High queue depth means captions are accumulating faster than humans can write them.
- **Captioner availability:** an estimate of how many users are currently willing to caption for others, based on recent opt-in activity. Low availability means even a small queue depth implies long waits.
- **Queue pressure:** a derived signal = queue depth ÷ captioner availability. High pressure means the queue is growing faster than it's draining.

**Inputs:**

- Queue depth.
- Captioner availability (rolling estimate over the last ~15 min).
- Queue pressure.
- Current AI daily spend vs `CAPTION_DAILY_SPEND_CAP`.
- Age of each submission in `draft`.
- Target human ratio (`CAPTION_TARGET_HUMAN_RATIO`, default `0.6`).

**Policy:**

1. **Hard bounds first.** If daily AI hard cap is hit, all new requests queue for humans only. If the queue is already at capacity (a configurable maximum), new submissions enter a friendly "try again in a bit" state.
2. **Per-submission age fallback.** Any submission waiting in `draft` longer than `CAPTION_QUEUE_MAX_WAIT_SECONDS` is served by AI regardless of ratio or pressure (up to hard cap). This protects individual users from being stuck behind an abandoned queue.
3. **Pressure-aware ratio.** The *effective* human ratio is reduced when queue pressure is high: `effective_ratio = CAPTION_TARGET_HUMAN_RATIO × clamp(1 / pressure, 0, 1)`. In plain terms: when captions are accumulating, more new requests go to AI to keep the queue from ballooning further.
4. **Probabilistic routing.** For each new request, route to human at `effective_ratio`, AI at `1 - effective_ratio`.

This policy has proper feedback: the queue can't grow unboundedly because high pressure automatically shifts new load away from humans and toward AI. The operator can still tune `CAPTION_TARGET_HUMAN_RATIO` live from the admin panel to skew overall.

#### 3.7.7 Source indistinguishability

**Public display never reveals caption source.** Submitters see a caption with no *"captioned by AI"* or *"captioned by a stranger"* label. Captioners-for-others see only the image and hint — no indication of who they're captioning for.

Internally, `caption_source` and `caption_attempts` retain full provenance for:
- Operator analytics.
- Abuse investigation.
- Future optional transparency (a design-review decision, not precluded by the schema).

#### 3.7.8 Cost and latency

- **v0.1:** zero marginal AI cost. Fastest UX (no caption roundtrip).
- **v0.2+:** per-submission AI cost of roughly $0.01–0.03 when AI is used. Budget guardrail: `CAPTION_DAILY_SPEND_CAP`.
- **v0.3+:** AI cost falls as human ratio rises. Human latency is much higher (minutes, not seconds) — the submitter may need to wait or return later for their caption reveal.
- The `CAPTION_REVEAL_MIN_MS` floor masks AI-vs-human latency only partially; for human captions that take minutes, the submitter is shown a "your caption is being written" state and is free to leave and come back. A one-time return URL (similar in mechanism to the removal token) enables this without accounts.

#### 3.7.9 Model and source substitution

The captioning is abstracted behind an internal interface so the underlying source can be swapped or extended:
- AI model can be substituted (cheaper, better, self-hosted).
- A two-model pipeline is possible (cheap safety screener, better generator).
- Additional source types could be added in future (e.g. a trusted-contributor pool, or domain-specific captioners).

---

## 4. Privacy, safety, and moderation

### 4.1 Privacy

- No accounts, no tracking cookies beyond a preference flag in localStorage.
- Location is opt-in post-submission and **always fuzzed** before storage-for-display. True coordinates are stored separately (§3.3) only so the fuzz radius can be changed retroactively if policy shifts.
- IP addresses are hashed with a rotating daily salt; used only for rate-limiting and the per-post renewal/removal uniqueness rules. Never logged in plaintext, never exposed outside the server.
- EXIF stripped from images on upload (removes GPS coords baked into phone photos).

**A note on internal linkability (v0.3+).** Because the same `ip_hash` is used for both submitting and captioning-for-others, the database can internally link a user's submission history to their captioning history during a single salt-rotation period. This data is never exposed externally and is not used for any user-facing feature, but it's worth naming honestly: anonymous captioning in v0.3 is anonymous *to other users*, not to the database itself. The daily salt rotation bounds this linkability window to at most 48 hours of overlap.

### 4.2 Moderation philosophy: instant removal + recovery window

FKEM has no staff and no moderation queue. The operating model is **instant community takedown with a self-healing recovery window**:

1. **Removal is always instant.** Anyone can remove any submission. Hidden from public view immediately on tap. This is the ethical default: whoever is harmed by a post gets relief right now, not after review.
2. **Removal requires a one-tap reason.** Tapping **Remove** reveals three buttons:
   - *Harmful* — final, permanent, unrecoverable.
   - *Not theirs to share* — enters 24h recovery window.
   - *Just shouldn't exist* — enters 24h recovery window.
   The reason isn't reviewed; it's collected for operator analytics and decides whether the recovery window applies.
3. **Recovery window (24h).** During the window, *any* visitor viewing the removed submission (via direct link — removed posts aren't browseable) can tap **Restore**. One restore returns it to public view. After 24h without restoration, the submission is permanently soft-deleted and its media is queued for blob purge.
4. **Original submitter link.** On submission, the submitter receives a one-time URL with an embedded removal token. This lets them reliably find and remove their own post without having to scroll the gallery.

**Why this shape:**

- The ethical default is preserved — anyone being harmed gets instant relief, always.
- *Harmful* removals are final, matching the severity of what that label claims.
- The other two categories are recoverable, so a lone bad actor can't permanently nuke the site: the community can undo their work.
- The second tap deters drive-by "lol delete everything" behaviour without gatekeeping the actual removal capability.
- Category data gives the operator real signal for iterating the model post-launch.

**Possible outcomes (still an experiment):**

1. **Self-regulating equilibrium.** People remove what they find genuinely harmful; restoration undoes the frivolous; the rest stays.
2. **Empty-site outcome.** Everything ends up removed. The site becomes ephemeral. An interesting result.
3. **Restoration war.** A submission oscillates between removed and restored. Accept it; after 24h it resolves one way or the other.
4. **Coordinated abuse.** Acknowledged residual risk — see §4.3.

### 4.3 Temporal decay

Every FKEM has a finite life. On submission, `expires_at` is set to `created_at + DECAY_LIFETIME_DAYS` (default 90). When a post reaches its expiry, a background job auto-removes it (soft-delete, `state = removed_final`, reason `'expired'`).

**Renewal.** Any visitor viewing a live post can tap **Still relevant** to extend its life by `DECAY_LIFETIME_DAYS`. No auth. Rate-limited per IP hash. `renewed_count` increments.

**Renewal safeguards.** To prevent a single user (or a small group) from indefinitely preserving content the community would otherwise let fade:

- A given `ip_hash` may renew a specific post **at most once**. Attempting to renew again from the same IP has no effect (the UI shows *"Already renewed."*).
- A post has an **absolute lifetime ceiling** of `DECAY_LIFETIME_MAX_DAYS` (default 730 days, i.e. 2 years) measured from its original `created_at`. Beyond that, no amount of renewal extends it.
- Renewals, like everything else, are subject to the normal `RENEW_RATE_PER_HOUR` limit across all posts.

These mechanisms preserve the decay principle — attention preserves a post, but not one person's obsession.

**Visual decay.** Posts visibly age as they approach expiry:
- On the map, pins shrink or fade in opacity as `expires_at` nears.
- In the gallery, older posts sit lower and slightly de-emphasised.
- The exact curve is controlled by `DECAY_VISUAL_CURVE`; `linear` is the default, fading gradually across the full lifetime. `exponential` keeps new posts prominent for most of their life and then fades fast. `none` disables visual decay while keeping auto-expiry.

**Why decay.** This reframes the archive question (*"do posts ever expire?"*) by making **attention the preservative**. Most cathartic grievances deserve to fade — that's part of catharsis. The ones that keep resonating with others stay alive because others actively say so. The site becomes a continuously curated present rather than an ever-growing archive of everyone's worst days.

**Interaction with removal.** Decay and removal are independent:
- A post that hits `expires_at` goes straight to `removed_final` with reason `'expired'`. Not recoverable.
- A post removed before expiry by someone tapping *Harmful* is final regardless of remaining life.
- A post removed for *Not theirs* or *Shouldn't exist* enters the recovery window; if restored, its `expires_at` is unchanged (the clock keeps running through the removal period).

### 4.4 Residual risks and safeguards

Even with the recovery model, some risks remain:

- **The harm-in-the-interval problem.** Between submission and first removal, harmful content is visible. Rate limiting, EXIF stripping, image size caps, and caption safety filters reduce the attack surface but don't eliminate it.
- **AI-authored caption risk (v0.2+).** The caption is generated by a model, then accepted by the user. The caption safety filter (§3.7.5) is the primary guardrail; the user's accept step is secondary. If both fail, the submission goes live with a potentially problematic caption authored by the system. Community removal is the final backstop.
- **Community-authored caption risk (v0.3+).** A captioner-for-others could write something harmful targeting the submitter or a third party. The same safety filter applies, and the submitter must accept the caption before it goes live — this is a meaningful protection. Malicious captioners are rate-limited and their attempts are logged by `ip_hash`.
- **Queue abuse (v0.3+).** Someone could sit in the captioning-for-others flow and write low-effort or offensive captions rapidly. Mitigations: per-IP rate limits, minimum idle time per captioning screen, skip-without-penalty option, safety filter on every submitted caption.
- **Caption-shopping.** A user could re-roll until they get a caption targeting someone specifically. The attempt cap, safety filter, and single-word hint limit together make this a weak attack vector, but not zero.
- **Coordinated *harmful* abuse.** Multiple actors marking legitimate content as *harmful*. Same-IP-hash restoration lockout and operator alerting on sustained high removal rates (§6.8) are the mitigations.
- **Restore-war thrash.** Accepted as a natural outcome; the 24h window resolves deterministically.

Safeguards in place regardless of the moderation model:

- **Rate limiting** on submission, removal, restore, renew, and caption endpoints (§3.5).
- **Daily spend cap** on the captioning model to prevent cost runaways and bulk-submission abuse.
- **Caption safety filter** (§3.7.5) applied server-side to every generated caption.
- **EXIF stripping** on uploads.
- **Image size caps** and MIME type validation.
- **Hint length cap** (50 chars — effectively one word).
- **Staging image TTL** — uncommitted images are auto-cleaned.
- **Blob storage lifecycle** that purges media of finally-removed submissions after N days.
- **Background job** that transitions expired `removed_recoverable` submissions to `removed_final` once their `recovery_expires_at` passes.
- **Background job** that auto-removes posts whose `expires_at` has passed (temporal decay finaliser, §4.3).
- **Natural decay** — most posts will remove themselves by expiring, reducing long-term archive risk without anyone having to act.

### 4.5 Operator emergency controls

A minimal `/admin` route behind Entra ID auth exists for operator-only use. It is deliberately not a moderation queue — it is a break-glass and observability panel.

**Pages:**

1. **Dashboard.** At-a-glance health: submissions today, removals by reason, restore rate, AI caption spend today (v0.2+), queue depth and pressure (v0.3+), time-to-caption distribution (v0.3+). One screen, no drill-down.
2. **Find a submission.** Input: submission ID (from a takedown request email, for example). Shows the full record: image, caption, state, reason history, captioning attempts. Actions available: *Hard delete* (permanent purge of row + blob), *Force remove* (move to `removed_final`).
3. **Kill switch.** A single toggle: *Accept new submissions / Block all new submissions*. Shown prominently. Intended for runaway abuse, legal emergencies, or outage of a critical dependency.
4. **Analytics.** The product analytics views from §6.9, rendered from App Insights / Log Analytics queries. No PII, all aggregates.
5. **Routing control (v0.4+).** Live tuning of `CAPTION_TARGET_HUMAN_RATIO` with a simple slider. Applies without redeploy.

**Kill-switch mechanism.** When engaged, the submission endpoint returns a friendly message: *"Submissions paused. Try again later."* Existing live posts remain visible; removal and restore still function; only new submissions are blocked. Decays and background jobs continue to run.

**Operator rate-limit bypass.** Requests from authenticated admin sessions skip all user-facing rate limits (submission, caption, removal, restore, renewal). This lets the operator legitimately test submission flows from their own IP without accumulating against limits. Admin actions are still logged to the audit trail.

**Audit log.** Every admin action writes to the `removals` table (for deletions) or a separate `admin_actions` table (for kill-switch toggles, ratio changes, etc). Never purged.

### 4.6 Legal posture

**Always:**

- Terms of use making the submission-and-removal model explicit.
- A static `abuse@fkem.net` contact for legal takedown requests (DMCA, defamation, etc).
- Privacy policy covering the hashed-IP, EXIF-stripped, fuzzed-location practices.
- Clear statement that FKEM holds no personal data by design and therefore cannot process data-subject access or deletion requests in the conventional sense — removal is the user-facing mechanism.

**v0.2+ additions:**

- Disclosure that some captions are AI-generated, and that submitted images are sent to a third-party AI service (Azure OpenAI) for captioning.
- Note that staged (uncommitted) images are retained only briefly per `STAGING_IMAGE_TTL_MINUTES`.

**v0.3+ additions:**

- Disclosure that some captions are written by other anonymous users of the site.
- Statement that captions are never attributed publicly — the source of any given caption is not disclosed, whether self, AI, or other user.
- Note that queued (uncommitted) images are retained up to `QUEUE_IMAGE_TTL_HOURS` while awaiting a community caption.

**Takedown-request SLA.**

FKEM is operated by one person with no staff. Legal takedown requests are reviewed as promptly as reasonably possible; there is no guaranteed response time. For urgent takedowns, users are directed first to the in-product *Remove* action, which operates instantly and requires no operator involvement.

---

## 5. Infrastructure as code

### 5.1 Tooling

- **Bicep** as the primary IaC language (native Azure, cleaner than ARM JSON, first-class tooling).
- Modular structure: one module per resource group, environment-specific parameter files.

### 5.2 Environments

- `dev` — personal scratch, cheapest SKUs.
- `staging` — pre-production, identical topology to prod at smaller scale.
- `prod` — real deployment.

Each environment has its own resource group, Key Vault, and storage account.

### 5.3 Module layout

```
infra/
├── main.bicep                   # top-level orchestrator
├── modules/
│   ├── network.bicep            # Front Door, WAF rules
│   ├── storage.bicep            # Blob storage + lifecycle policy
│   ├── database.bicep           # Azure SQL server + database
│   ├── app.bicep                # Container App + Container Apps Env
│   ├── registry.bicep           # Azure Container Registry
│   ├── maps.bicep               # Azure Maps account
│   ├── ai-services.bicep        # Azure OpenAI resource for captioning
│   ├── keyvault.bicep           # Secrets
│   └── monitoring.bicep         # App Insights, Log Analytics
├── parameters/
│   ├── dev.bicepparam
│   ├── staging.bicepparam
│   └── prod.bicepparam
└── README.md
```

### 5.4 Deployment automation

- **GitHub Actions** for CI/CD, using **OIDC federated credentials** (no stored secrets — following the pattern already in use for RASs3).
- Pipeline stages:
  1. Lint (biome/eslint/prettier), typecheck, unit tests.
  2. Build Next.js + build Docker image.
  3. Push to Azure Container Registry.
  4. `what-if` Bicep deployment (preview changes).
  5. Deploy to `dev` on every merge to `main`.
  6. Deploy to `staging` on tagged release candidate.
  7. Deploy to `prod` on tagged stable release (manual approval gate).

### 5.5 Secrets management

- All secrets in **Azure Key Vault**.
- App reads them via managed identity at runtime.
- GitHub Actions uses OIDC to Azure; no long-lived secrets in the repo.

### 5.6 Backup and disaster recovery

**Database (Azure SQL).**
- Default point-in-time restore window of 7 days retained.
- **RPO (recovery point objective):** 5 minutes (Azure SQL automated backups).
- **RTO (recovery time objective):** best-effort, target under 2 hours. This is a solo-operator product; there is no on-call rotation.

**Blob storage.**
- Geo-redundant storage (GRS) for production; locally-redundant (LRS) for dev.
- No separate backup process; GRS provides regional failover durability.
- Soft-delete enabled on containers with 14-day retention, allowing recovery of accidentally purged blobs.

**Configuration and code.**
- Source of truth is the Git repository and the Bicep modules. Full redeploy from scratch is the recovery path if infrastructure state is lost.
- Secrets in Key Vault have soft-delete with 90-day retention.

**What is explicitly not backed up.**
- Application Insights and Log Analytics retention follows default Azure SKU behaviour (typically 30–90 days). Historical telemetry is not preserved beyond that.
- Nothing on user devices (draft text, preferences) is the operator's responsibility.

**Annual restore drill.**
- Once per year, perform a restore of the production DB to a temporary instance and verify data integrity. Cost: minimal. Value: confidence that the recovery path actually works.

---

## 6. Testing and validation strategy

### 6.1 Unit tests

- **Vitest** for logic (validation, fuzzing math, moderation decision logic).
- Target ≥80% coverage on pure functions.

### 6.2 Integration tests

- **Vitest + Testcontainers** (or Azure emulators where available).
- Azure SQL via Docker image (`mcr.microsoft.com/mssql/server`) for DB tests.
- **Azurite** for Blob Storage emulation.
- **Captioning model mocked** with a fixture layer that returns canned captions for known test images. The real model is exercised only in a small, separately-scheduled test suite to control cost.

### 6.3 End-to-end tests

- **Playwright**, mobile viewport configurations (iPhone 14, Pixel 7, small Android).
- Core scenarios:
  - Submit a photo → caption appears → accept → see success + map + submitter removal link.
  - Submit a photo + hint → caption reflects the hint.
  - Try again → new caption appears, counter increments.
  - Reach the 3-attempt cap → Try again becomes unavailable.
  - Abandon after captioning → staged image is cleaned up and no submission row exists.
  - Decline location → verify pin is not added to map.
  - Accept location + "always add" → verify preference persists.
  - Oversized image → friendly error.
  - Tap **Remove** with reason *Harmful* → verify post is gone immediately and permanently.
  - Tap **Remove** with reason *Not theirs* or *Shouldn't exist* → verify recovery window behaviour.
  - Tap **Restore** on a recoverable removal → verify post returns to live and `restored_count` increments.
  - Background job transitions expired recoverable removals to final state.
  - Submitter uses `removal_token` URL → post is finally removed regardless of state.
  - **Decay:** a post past `expires_at` is auto-removed by the decay finaliser job.
  - **Renewal:** tapping **Still relevant** on a live post extends `expires_at`.
  - **Visual decay:** posts near expiry render with reduced prominence.
  - Rate-limit enforcement on submission, caption, removal, restore, and renew endpoints.
  - Caption daily spend cap enforcement.
  - Map loads with existing pins.

### 6.4 Caption quality and safety suite

A dedicated test harness that exercises the real captioning model against a curated image set:

- **Quality corpus:** ~100 labelled images spanning typical submissions (objects, signs, vehicles, scenes). Verifies captions are short, specific, and match the voice guidelines.
- **Safety corpus:** images designed to tempt unsafe captions (people, faces, identifying information, sensitive contexts). Verifies the caption safety filter (§3.7.5) catches or redirects these.
- **Adversarial hints:** test hints intended to push the model toward unsafe outputs. Verifies the hint system doesn't become a jailbreak.
- Runs on a schedule (not per-commit) to manage cost. Alerts on regression.

### 6.5 Takedown-abuse simulation

- Scripted test: one IP hammers the removal endpoint → verify rate-limit kicks in.
- Scripted test: distributed *Harmful* removals across many IPs → documents the permanent-destruction attack surface so it's a known quantity.
- Scripted test: restoration race — same post removed and restored rapidly — verify state transitions are consistent and `restored_count` is accurate.

### 6.6 Performance and load

- **k6** scripts for submission endpoint — target: sustain 50 RPS without degradation.
- Lighthouse CI on every PR: mobile performance score ≥90, accessibility ≥95.

### 6.7 Security validation

- **npm audit** / **Dependabot** for dependency CVEs.
- **OWASP ZAP** baseline scan in CI against staging.
- **Bicep validation** (`az deployment what-if`) on every infra PR.
- **Checkov** or **PSRule for Azure** to lint Bicep for security misconfigurations.

### 6.8 Monitoring in production

- **Application Insights** for request tracing, exceptions, performance.
- **Log Analytics** workspace aggregating Container Apps, Front Door, Storage logs.
- Alerts on: 5xx rate >1%, submission pipeline failures, **sustained high removal rate** (signal for coordinated takedown attack), **captioning model error rate >2%**, **daily spend cap approached/hit**, **caption safety filter rejection rate spike** (signal for adversarial input or model regression), Blob Storage errors.

### 6.9 Product analytics

Separate from system-health monitoring, these signals tell us whether the *product* is working. All are aggregate, no per-user analytics.

**Submission funnel:**

- Landing page visits.
- Photo selected / captured.
- Caption written or requested.
- Submission accepted (live).
- Submission abandoned.

**Caption behaviour (v0.2+):**

- Ratio of user-written vs AI-requested vs community-requested captions, when multiple options exist.
- Caption accept-vs-try-again-vs-abandon rate per source.
- Mean and p95 attempts to acceptance.
- AI caption safety-filter rejection rate.
- Per-image cost distribution.

**Caption behaviour (v0.3+):**

- Captioner-for-others opt-in rate (shown / accepted / skipped).
- Mean and p95 time from submission to caption in queue.
- Fallback-to-AI rate (submissions that timed out in the community queue).
- Captioner retention (how often the same `ip_hash` returns to caption again, aggregate only).

**Engagement and lifecycle:**

- Map opt-in rate.
- Removal rate by reason category.
- Restore rate within the 24h window.
- Renewal rate per live post.
- Distribution of post lifetimes (did it decay, get removed, get renewed?).

**Moderation health:**

- Sustained-high-removal detection (as monitoring alert, also tracked historically).
- Distribution of removal reasons over time.
- Posts removed before first view vs after some views.

### 6.10 Iteration go/no-go metrics

Each iteration has specific questions its data answers. These are explicit so the decision isn't driven by vibes.

**After v0.1 — should we build v0.2?**
- Are there ≥100 submissions per week from ≥20 distinct `ip_hash` values? If not, v0.2's ongoing AI cost may not be justified.
- Is the removal rate below a concerning threshold (say, <30% of submissions removed)? If the community-takedown model is already tipping toward empty-site, v0.2 doesn't fix that.
- Is caption length varied and specific, or overwhelmingly generic? Signals whether users actually write good captions (meaning AI is a quality boost) or struggle with the blank page (meaning AI is a usability boost).

**After v0.2 — should we build v0.3?**
- Is AI being used? Target: ≥30% of submissions opt for AI captioning when available.
- Is the AI try-again rate reasonable? High try-again (say, >50% of AI captions rejected) means the model isn't landing — community captioning might do better, or the prompt needs more tuning first.
- Is AI cost sustainable at current growth? If the daily spend cap is regularly hit, community captioning becomes economically attractive regardless of quality.

**After v0.3 — should we build v0.4?**
- Is the captioning-for-others opt-in rate meaningful? Target: ≥15% of post-submission users opt in at least once.
- Does the queue actually flow? Mean time-to-caption under `CAPTION_QUEUE_MAX_WAIT_SECONDS` the majority of the time, not consistently timing out to AI.
- Is the community caption quality indistinguishable from AI? Measured via submitter accept rate — both sources should land within a few percentage points.

Each metric is a gate, not a mandate. A bad number triggers a decision, not an automatic skip.

---

## 7. Iterations

Each iteration adds capability without invalidating earlier ones. The foundational schema and architecture decisions in v0.1 accommodate later iterations without rewrites.

### v0.0 — Infrastructure foundation

- Bicep modules (network, storage, database, app, keyvault, monitoring; AI services module scaffolded but unused).
- Dev/staging/prod environments.
- CI/CD via GitHub Actions with OIDC federated credentials.
- Container registry, Azure SQL, Blob Storage, Front Door, App Insights wired up.
- Secrets in Key Vault; app reads via managed identity.

Effort: 1 weekend.

### v0.1 — Core product: user-written captions

All flows, all data model, all moderation, all decay. No AI, no community captioning. This is a **standalone shippable product** that realises the original vision.

Includes:
- Submission flow with user-written caption + image + alt text.
- Community takedown with recovery window.
- Temporal decay with renewal.
- Map view with fuzzed location, opt-in flow.
- Break-glass admin panel.
- Local draft persistence; EXIF stripping; rate limiting.
- E2E tests covering the full user journey.
- Accessibility conformance.

Effort: 2–3 weekends.

**Shipping v0.1 publicly is a legitimate endpoint.** The product has real value at this level. Later iterations are enhancements, not completion.

### v0.2 — Optional AI captioning

Introduces the AI path as a user-chosen alternative to writing their own caption.

Includes:
- Azure OpenAI wired up; caption prompt first draft.
- `/api/caption/request`, `try-again`, `accept`, `abandon` endpoints.
- Image staging blob with TTL.
- Caption reveal UX (§2.2).
- Caption safety filter (§3.7.5).
- Daily spend cap enforcement.
- Caption quality & safety test corpus (initial).
- User-facing affordance to choose between writing their own caption or letting AI generate one.

Effort: 2 weekends plus ongoing prompt iteration.

### v0.2.5 — Prompt tuning

A dedicated iteration (not a weekend task) to tune the caption prompt against real submissions from a small closed test group. Produces:

- Refined prompt with consistent voice.
- Expanded safety corpus.
- Blocked-pattern list honed.
- Initial calibration of reveal timing and user "miss" rate.

Effort: open-ended, likely multiple weekends interleaved with v0.3 work.

### v0.3 — Community captioning

Introduces the caption queue and captioner-for-others flow. AI remains available but now competes with (and complements) human captioners.

Includes:
- Caption queue backed by `awaiting_caption` state.
- Captioning-for-others opt-in after own-submission acceptance.
- Queue endpoints (`queue/next`, `queue/:id/submit`, `queue/:id/skip`).
- Server-sent events or polling for submitter to learn their caption is ready.
- Safety filter applied to community captions identically to AI captions.
- "Wait state" UX for submitters whose caption is taking longer (return-link model).
- Minimum idle time on captioning screens to discourage low-effort contributions.

Effort: 2 weekends.

### v0.4 — Hybrid routing

Introduces the routing policy (§3.7.6) that dynamically balances AI vs human captioning based on queue depth, spend, and submission age.

Includes:
- Routing policy implementation with live-tunable ratio from the admin panel.
- Fallback-to-AI on queue timeout.
- Dashboards showing human/AI mix, spend trajectory, queue depth, time-to-caption.
- Documentation for the operator on how to tune in response to traffic.

Effort: 1 weekend.

### v0.5+ — Future considerations

See §9. Not scoped.

### Iteration decision points

Between iterations, explicit go/no-go decisions based on how the product is actually being used. The concrete metrics are in §6.10.

- **After v0.1:** does the product have users? Is there real traction? If not, does v0.2's AI cost make sense? Optional-AI is cheap to build but carries operational cost forever.
- **After v0.2:** are users choosing AI or their own captions? If the product settles into "user-written is fine, nobody uses AI," skip v0.3 and v0.4 entirely.
- **After v0.3:** is the community actually captioning? If the opt-in rate is low, v0.4's hybrid routing has nothing to route. Revisit the UX of the opt-in, or deprecate.

Each iteration has an off-ramp. None are commitments to the next.

### A note on traffic assumptions

This plan assumes meaningful user traffic. v0.1 works fine at any volume — a single submission is still cathartic, and the map has value even with sparse pins. v0.2's economics work at low volume too (the daily spend cap self-limits). **v0.3 community captioning is the first iteration that requires traffic to function.** If there are only 5 submissions a day, the captioning-for-others flow offers the same few photos to everyone. Below some minimum daily volume, community captioning degrades to "caption the same stuff over and over," which isn't the experience we want.

No firm threshold; the v0.2 go/no-go metric (≥100 submissions per week from ≥20 distinct IPs) is a reasonable floor below which v0.3 shouldn't proceed regardless of other signals. This isn't failure — it's just a product shape that works best at a certain scale, and v0.1 and v0.2 are legitimate standalone endpoints for smaller audiences.

---

## 8. Open questions

1. Do we want a gallery view at launch, or map-only?
2. Should the map show submission timestamps, or is it deliberately timeless?
3. Is there a language scope (English-only initially)? The caption prompt voice is currently English-only.
4. Should restore be available once per post, or unlimited? Unlimited invites restore-war thrash; single-restore makes the first restorer decisive.
5. Should we display removal/restore counts publicly, or keep that internal?
6. What's the right wording for the renewal action? *Still relevant*, *Keep alive*, *Echo* — each carries a different emotional register.
7. Should `renewed_count` be shown publicly on a post?
8. **Caption prefix:** always exactly *"FK YOU"*, or allow some variation (*"FK THIS"*, *"FK THAT"*) based on what the AI sees? Rigid prefix is more iconic; variation is more expressive.
9. **Edited captions:** should the user ever be allowed to edit the AI's caption, or is the purity of the AI-authored output part of the point? Current stance: no editing, only accept/try-again/abandon. Worth re-examining if caption misses are common.
10. **Model transparency:** do we show which model generated a caption on the post detail page, or is that operator-only metadata? Transparency argues for showing; minimalism argues against.

---

## 9. Future considerations

Ideas deferred from the MVP. Captured here so they aren't lost but explicitly out of scope for initial launch.

- **Proximity discovery.** A "what's near me" map mode surfacing the geographically-closest FKEMs. Shared-territory recognition as emotional core. Works within the existing fuzzed-location model.
- **Resonance signal ("I've felt this").** A single minimal gesture the submitter sees via their removal link — no public counter, no status game. Quiet acknowledgement that someone recognised the moment.
- **Echo — FKEM in response.** Allow a new FKEM to link back to an existing one, creating parallel-grievance chains without becoming a comment thread.
- **Heatmap view.** Aggregate emotional geography without identifying individual pins. Toggle on the map.
- **"Why though?" mode.** Text-only stream of submission lines, stripped of photos. The aggregate poetry of human complaint.
- **Rotating placeholder text.** Subtle nudges on the submission field ("Fuck you, [name]." / "Fuck you, the guy who...") that shape contributions toward specificity without policing them.
- **Author bookmark.** Reframe the submitter's removal-token URL as a private diary of their own submissions, revisitable over time.

### Explicit anti-features

Things deliberately excluded, not just deferred:

- **Likes, hearts, upvotes, or any public engagement metric.** Creates a status game that undermines catharsis.
- **Tags or categories.** Makes it feel like Reddit.
- **Profanity filters.** Undermines the premise.
- **Full-text search.** Becomes a targeting/harassment tool.
- **Share-to-social buttons.** Pulls catharsis outside the container that makes it work.

---

## 10. Design system

This section captures direction and principles, not final decisions. A formal design review happens post-MVP; cues here are meant to orient implementation without constraining that review.

### 10.1 Voice and tone

**Register:** deadpan with occasional warmth. FKEM takes the act of catharsis seriously but doesn't take itself seriously. Strings should feel like they were written by someone who gets it — neither corporate-cheerful nor aggressively edgy.

**Guiding examples** (directional, not final):

| Situation | Instead of | Try |
|---|---|---|
| Submission success | "Your post has been submitted successfully." | "Released." or "Logged." |
| Caption loading | "Generating caption..." | "Reading the room." or just a subtle indicator. |
| Try again button | "Generate new caption" | "Again." |
| Caption safety rejection | "Content policy violation detected." | "Nope. Try a different photo." |
| Caption attempt cap reached | "You have used your 3 caption attempts." | "Last one. Take it or leave it." |
| Map empty state | "No submissions in this area yet." | "Nothing here. Yet." |
| Rate limit hit | "You have exceeded the submission rate limit." | "Easy. Come back in a bit." |
| Recovery expiry | "This post has been permanently removed." | "Gone. That's that." |
| Decay expiry | "This post has expired." | "This one faded." |
| Removal confirmation (harmful) | "Are you sure? This cannot be undone." | Skip the confirmation. If they tapped Harmful, they meant it. |
| First-visit hero copy | "Welcome to FKEM, a platform for…" | "Something happened. Release it." |
| Hint field placeholder | "Enter a keyword to guide the caption" | "One word, if you want. Or not." |

**Rules:**
- No exclamation marks.
- No emoji.
- Never address the user as "you" when a quieter phrasing works.
- Never explain what FKEM is at length; the product should be self-evident in about three seconds.
- Swearing is allowed and authentic, not performative. Sparingly.

### 10.2 Typography

- **Wordmark / display:** a confident sans-serif with character. Avoid generic geometric sans (Inter, Poppins). Directional candidates: *Söhne*, *Neue Haas Grotesk*, *GT America*, or a more distinctive choice like *Migra* or *Editorial New* for the wordmark itself. A designer should own this call.
- **Submission text (the user's single line):** treated as **hero typography**. Large, confident, slightly warm. The line is the point of the entire product — it should feel monumental, not caption-sized. At least 28–36px on mobile, generous leading, high contrast.
- **UI chrome:** quiet, small, low-weight. Should disappear behind the content.
- **System font fallbacks** for performance; no FOIT. Variable fonts preferred for weight flexibility.

### 10.3 Colour and mood

- **Palette:** constrained. One near-black, one near-white, one accent. No gradients, no soft pastels, no stock-app blue.
- **Default theme:** dark. The emotional register leans nocturnal. Light mode exists but is the alternate, not the default.
- **Accent use:** reserved. The accent colour appears on the primary action (the FKEM submit button), active map pins, and the submitter's own-post indicator. It does not appear on every link, button, or hover state.
- **Harmful removal:** do not use aggressive red. Weight and finality come from typography and position, not from colour alarm. The three removal reasons should feel like equally legitimate choices.

### 10.4 Photography and imagery

- Photos are the other half of the product; treat them with reverence.
- **Progressive loading:** blurhash or low-quality image placeholder while the real image loads. No spinners on photos.
- **Aspect ratio:** preserve the submitter's original framing. No forced square crops.
- **Compression pipeline:** target quality over filesize within reason; users submitted a moment, not a thumbnail.
- **Display:** give each photo room to breathe. Gallery-style, not feed-card-style.

### 10.5 Map style

- **Custom tile style** is mandatory; default tourist-brochure tiles break the product's register.
- Directional: monochrome or heavily desaturated, low-contrast base map, so pins and photos carry all the visual weight.
- Pin design: simple, geometric, no literal icons. A dot with weight, possibly. Accent colour for recent posts, fading with age per the temporal decay curve.
- Clustering style should match the subdued base; no loud cluster-count badges.

### 10.6 Motion and feedback

- **Submission moment:** the FKEM button press should feel like *release*, not celebration. A transition with physical weight — a slight settle, maybe a quiet haptic on mobile. No confetti, no bounce, no applause animations.
- **Caption reveal:** the product's emotional centrepiece. A deliberate pause (minimum `CAPTION_REVEAL_MIN_MS`) followed by the caption appearing with quiet weight — a fade-in or a slow type-on, not a slot-machine spin. The photo is already visible; the caption *lands on it*.
- **Try again:** faster than the first reveal. The drama is in the first reveal; subsequent ones are quicker, almost matter-of-fact. This signals "the dice are being rolled" without repeating the ceremonial first-reveal pause.
- **Removal moment:** the post should feel *taken down*, not deleted. Slower than a default fade; a brief pause where the user can register that the act happened.
- **Renewal moment:** a small acknowledgement that something has been kept alive. Understated — this is an act of solidarity, not a high-five.
- **Global rule:** respect `prefers-reduced-motion` universally. All motion has a reduced-motion fallback that preserves the state change without the animation.

### 10.7 Accessibility (first-class, not bolt-on)

- **Alt text is required on every photo submission.** Reframe it in the UI as: *"Describe this for people who can't see it."* Same 280-character cap as the main text field. Stored alongside the submission.
- **Colour contrast:** WCAG AA minimum, AAA on the hero text line.
- **Focus states:** explicit and consistent. Never rely on colour alone.
- **Screen reader announcements** for async state changes: submission success, removal, restore, renewal.
- **Touch targets:** minimum 44×44pt, generous on the submit button (people will use this one-handed, upset, in poor conditions).
- **Reduced motion:** every motion choice has a sensible static equivalent.
- **Keyboard navigable throughout**, including the map.

### 10.8 Mobile-first realism

Design and test for the actual context of use:
- **One-handed operation.** Primary actions reachable with a thumb.
- **Poor conditions.** Outdoors, bright sun, rain, gloves, 2am. Contrast and touch-target size must hold up.
- **Camera-first capture.** The photo input should open the camera directly on mobile, not force a file-picker detour to the gallery.
- **Resilience.** Submission flow must survive the app being backgrounded and resumed. Draft text and photo selection persisted locally until submission succeeds.
- **Optimistic UI.** Submission appears as complete immediately; network failure rolls back gracefully with the draft preserved.

### 10.9 Empty and edge states

Every state is a design opportunity. Specify and write copy for:
- First visit, no submissions anywhere yet.
- First visit, submissions exist but none near the user.
- Submission succeeded but user hasn't opted into location yet.
- **Captioning in progress** (the deliberate reveal moment).
- **Caption rejected by safety filter** — user-facing error that doesn't lecture or moralise.
- **Caption attempt cap reached** — the last caption with *Post it* and *Abandon* as the only remaining options.
- **Captioning model unavailable** — graceful failure distinguishing "try again" from "this image can't be captioned."
- Recoverable removal page (viewing via direct link during the 24h window).
- Post that has just decayed — accessed via an old direct link.
- Rate limited on any action.
- Image upload failed mid-submission.
- Map failed to load (tile service down).
- Offline state.

### 10.10 Link preview and first-visit surface

- **OG image and description:** designed artefacts, not afterthoughts. The site will be shared by URL; the preview is the first impression for a large share of visitors.
- **Root page:** the concept must be legible within about three seconds without any tutorial or onboarding. No modal, no tooltip tour. The submission form itself is the explanation.

### 10.11 Wordmark and iconography

- The wordmark is **FKEM**, typeset — custom treatment welcome but not required for MVP.
- **Avoid literal iconography.** A middle finger is obvious and wrong — too aggressive, too reductive. The brand should be more oblique than its name suggests.
- Directional options worth exploring: an empty speech bubble, a crossed-out name tag, a small circle containing a full stop, or no graphic element at all — just the wordmark.
- Favicon and app icon should be the same mark, legible at 16px.

### 10.12 Design-review deferrals

These are explicitly left to the post-MVP design review rather than pre-specified:
- Final wordmark treatment and any graphic element.
- Final typeface selections.
- Exact colour palette values and light-mode treatment.
- Exact motion curves and timing values.
- Map tile style finalisation.
- Any illustration or secondary visual language.


---
