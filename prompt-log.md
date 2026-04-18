# FKEM prompt log

## v0.0 — Infrastructure foundation

Completed. See `infra/README.md` for bootstrap steps.
Decisions: Bicep, OIDC federated credentials, westus2 region, Azure Maps Gen2 S0.

---

## v0.1 — Core product: user-written captions

## Prompt for v0.1

> You are a senior full-stack engineer building FKEM, a Next.js + Azure web application. Your task is to implement **v0.1 — Core product: user-written captions** as defined in the attached specification. This is the first iteration with application code.
>
> **Authoritative context:** the full spec is attached as `fkem-spec.md`. Treat it as the source of truth. Relevant sections for this iteration:
>
> - §1 (product overview and design principles)
> - §2.1.1 (v0.1 submission flow) and §2.2 is not applicable — there is no caption reveal in v0.1
> - §2.4 (map view), §2.5 (gallery view, optional)
> - §3.1 (stack), §3.2 (diagram), §3.3 (full data model — note that the schema accommodates future iterations and must be implemented in full even though most columns aren't populated by v0.1)
> - §3.4 (API surface — only the v0.1 rows matter)
> - §3.5 (configuration — only the v0.1 rows matter)
> - §3.7.1 (v0.1 captioning — specifically that the caption is attached synchronously and the state machine still traverses `draft → caption_offered → live`)
> - §4 (entirely applicable)
> - §6 (testing; v0.1 specifically in §6.10)
> - §10 (design system — directional, not constraining)
>
> Ignore: §2.1.2 through §2.1.4, §2.3, §3.7.2 through §3.7.9, everything marked v0.2+ or later.
>
> **Before you write any code:**
>
> 1. Read the sections listed above.
> 2. List every decision you'll need to make that isn't explicitly answered by the spec. For each, propose a default and flag which ones feel consequential. I expect this to include things like: ORM choice, form library, state management approach, image-processing library, map library (the spec left this open), thumbnail generation strategy, background-job mechanism for the decay and recovery-expiry finalisers, SSE vs polling for the future `caption-status` endpoint (not needed for v0.1 but the scaffold might affect choices), logging approach, error-reporting strategy.
> 3. List any ambiguities or contradictions you find in the spec. Do not paper over these.
> 4. Produce a file-by-file plan grouped into logical milestones. I expect roughly: (a) Next.js scaffold + database migrations, (b) submission creation endpoint + image pipeline, (c) listing/map/detail endpoints, (d) removal/restore/renewal flow + background jobs, (e) break-glass admin panel, (f) client UI, (g) tests. Propose your own grouping if something else makes more sense.
>
> **Wait for my approval on all four before writing any code.**
>
> **Deliverables for this iteration:**
>
> - A working Next.js 15 App Router application with all v0.1 functionality from the spec.
> - Full database schema as described in §3.3, including the tables and columns that v0.1 doesn't populate (`caption_attempts` table exists and is written to with a single `source = 'self'` row per submission; `renewals`, `removals`, and all columns for future use are present).
> - All v0.1 API endpoints from §3.4.
> - Background jobs for recovery-window finalisation and temporal-decay finalisation.
> - A minimal `/admin` panel with the five pages in §4.5, gated behind Entra ID.
> - Mobile-first UI implementing §2.1.1 and the design direction in §10.
> - Full test suite per §6: unit, integration against a local SQL container, end-to-end against a dev deployment, the takedown-abuse simulation in §6.5, and Lighthouse CI.
> - Product analytics instrumentation per §6.9 (aggregate counters and traces, no per-user tracking).
>
> **Non-goals — do not do these:**
>
> - No AI captioning. No `/api/caption/*` endpoints. No OpenAI integration. The `caption_source` column is hardcoded to `'self'`.
> - No community captioning, no caption queue, no `GET /api/caption/queue/*` endpoints, no captioning-for-others flow.
> - No captioning staging bucket. Images go directly to permanent storage.
> - No SSE or long-polling for caption status.
> - No proximity discovery, resonance signal, echo, heatmap, or other §9 ideas.
> - No custom map tile style yet — use the map library's default dark theme with the understanding that this is placeholder per §10.5 and will be revisited at design review.
> - No wordmark design beyond typesetting "FKEM" — per §10.11, custom treatment is deferred to design review.
>
> **Constraints:**
>
> - Use the stack in §3.1 exactly. Do not propose alternatives.
> - Use terminology from the spec verbatim in code: states are `draft`, `caption_offered`, `live`, `removed_recoverable`, `removed_final`, `abandoned`. Removal reasons are `harmful`, `not_theirs`, `shouldnt_exist`, `admin`, `author`, `expired`. Caption sources are `self`, `ai`, `other_user`, `unknown`. Follow these strings exactly — the spec uses them deliberately.
> - The caption safety filter from §3.7.5 applies in v0.1 for PII only. Implement it as a small, testable module so v0.2 can extend it for AI captions without rewrites.
> - Location fuzzing must use the algorithm specified by `LOCATION_FUZZ_ALGORITHM`. Store `lat_true` and `lon_true` alongside the fuzzed coordinates per §3.3 so fuzzing can be re-run if policy shifts.
> - EXIF must be stripped server-side before the image reaches permanent storage — never trust the client to have done it.
> - Rate limits use the hashed-IP scheme in §4.1. IP hashing uses a daily-rotating salt stored in Key Vault.
> - Renewal uniqueness (one per `ip_hash` per submission) is enforced at the database level via the composite PK on the `renewals` table.
> - The operator rate-limit bypass (§4.5) is implemented as middleware that inspects the Entra ID session.
> - Accessibility is a shipping requirement, not a follow-up. §10.7 is binding for v0.1.
> - No application secrets in code or environment files. All secrets via Key Vault + managed identity.
>
> **Protocol:**
>
> - Work through the milestones in the order agreed. Within each milestone, work one file at a time and pause after each to summarise what you did and any assumptions made.
> - If a decision arises that isn't covered by the spec or by my earlier answers, stop and ask. Do not guess.
> - If the spec and my earlier answers conflict, flag it — don't silently pick one.
> - Commit after each logical unit of work with conventional-commit-style messages. Tag commits with the relevant section of the spec where useful, e.g. `feat(removal): implement one-tap takedown per §4.2`.
> - After each milestone is complete, produce a short summary: what works, what's tested, what's deferred, what I should manually verify before we move on.
> - Update `prompt-log.md` at the root of the repo with: the prompt I gave you, the decisions we made together in response to your pre-flight questions, and anything you chose to flag for future iterations.
>
> **Done when:**
>
> - A user can submit a photo + caption and see it live immediately.
> - The submission appears on the map if location was opted in.
> - Tapping *Remove* with any of the three reasons produces the correct behaviour: `harmful` is immediate and final, the other two enter the 24h recovery window.
> - Tapping *Restore* within the window returns the post to live.
> - The decay finaliser job correctly transitions expired posts to `removed_final`.
> - The recovery finaliser job correctly transitions expired recoverable removals to `removed_final`.
> - The admin kill switch pauses new submissions and the UI reflects it gracefully.
> - All §6.3 end-to-end scenarios relevant to v0.1 pass (ignore the v0.2+ ones).
> - The takedown-abuse simulation (§6.5) completes and documents the rate-limit behaviour.
> - Lighthouse CI reports mobile performance ≥90 and accessibility ≥95.
> - `az deployment what-if` against staging shows no resource drift.
> - Nothing logs PII. No plaintext IPs in telemetry. No secrets in logs.

### Decisions made during v0.1 pre-flight

| Decision | Choice | Rationale |
|---|---|---|
| ORM | Drizzle ORM (`drizzle-orm/mssql`) | TypeScript-native, SQL-close, lightweight |
| Form library | React Hook Form + Zod | Standard for App Router |
| State management | React built-in + SWR | No complex shared client state in v0.1 |
| Image processing | `sharp` | Industry standard; handles EXIF strip, thumbnail, blurhash |
| Map library | MapLibre GL JS + Azure Maps tiles | Stack-consistent; Azure Maps dark basemap as placeholder per §10.12 |
| Thumbnail | 400px wide, quality 80, WebP | Reasonable default; not in spec |
| Background jobs | `node-cron` via `instrumentation.ts` | Self-contained, no extra infra; migrate to ACA Jobs if volume grows |
| IP salt rotation | `HMAC(baseSecret, UTCDate)` daily | Deterministic daily rotation without KV writes; base secret from KV at startup |
| Rate limiting | DB row count per ip_hash | Acceptable at v0.1 scale; indexed |
| Kill switch storage | `admin_settings` DB table | Simple, instant updates, durable |
| Admin auth | Auth.js v5 + Entra ID | Standard Next.js auth; requires separate Entra app registration |
| Azure Maps key exposure | `/api/config` route returns key at runtime | Never in build bundle; key is in browser memory but not the JS artifact |
| `blurhash` column | Added to `submissions` table | Required by §10.4 progressive loading; omission from §3.3 |
| `admin_settings`/`admin_actions` tables | Added | Required for kill switch + audit; omission from §3.3 |
| Location post-submission | `PATCH /api/submissions/:id/location` authorised by `removal_token` | Spec gap: no update endpoint defined; removal_token is the submitter's credential |
| Alt text | Optional field in form | User decision |
| Gallery | Minimal `/gallery` route | Minimal implementation of §2.5 |
| State machine in v0.1 | Single transaction: `draft → live` (no physical intermediate rows) | Per spec §3.7.1 "essentially instantaneous"; `caption_attempts` row still written |
| Restore | Unlimited restores (rate-limited) until recovery window closes | Per §4.2 "any visitor can restore"; §8.4 left open; resolved in favour of unlimited |

### Flags for future iterations

- **IP salt KV secret**: `ip-hash-secret` must be added to Key Vault manually before first deploy (`az keyvault secret set --vault-name <kv-name> --name ip-hash-secret --value <random-32-char-string>`).
- **Entra app registration for admin**: separate from the OIDC CI/CD app registration; `AUTH_MICROSOFT_ENTRA_ID_ID`, `AUTH_MICROSOFT_ENTRA_ID_SECRET`, `AUTH_MICROSOFT_ENTRA_ID_ISSUER`, `AUTH_SECRET` must be set as Container App environment variables.
- **Slur list**: `src/lib/slurs.txt` is empty — seed from a reputable open-source list before go-live.
- **Bicep not updated for v0.1**: the Container App environment variables (KV URI, App Insights connection string, auth vars) need to be added to `infra/modules/app.bicep`. Tracked for next infra pass.
- **MapLibre tile style**: using Azure Maps `microsoft.base.darkgrey` as placeholder per §10.12; custom tile style deferred to design review.
- **Test fixture `tests/fixtures/sample.jpg`**: must be added manually (any valid JPEG); used by E2E tests.
- **`DECAY_VISUAL_CURVE`**: implemented for the detail page image opacity; gallery and map pin opacity also respect the curve. The exact constants (0.4 floor, 0.6 slope) are provisional and should be tuned at design review.

## Prompt for v0.2

> You are a senior full-stack engineer continuing work on FKEM. Your task is to implement **v0.2 — Optional AI captioning** as defined in the attached specification. v0.1 is complete, deployed, and in production. This iteration adds AI as a caption source alongside — not replacing — user-written captions.
>
> **Authoritative context:** the full spec is attached as `fkem-spec.md`. The `prompt-log.md` file in the repo captures the decisions made during v0.0 and v0.1. Relevant sections for this iteration:
>
> - §2.1.2 (v0.2 submission flow addition)
> - §2.2 (caption reveal UX)
> - §3.3 (data model — already in place, but `caption_attempts` table becomes actively populated)
> - §3.4 (v0.2 API rows)
> - §3.5 (v0.2 configuration variables)
> - §3.7.2 (v0.2 captioning), §3.7.4 (caption prompt design — includes a first-pass prompt to implement), §3.7.5 (caption safety filter — already partially in place from v0.1, now extended), §3.7.8 (cost and latency)
> - §4.4 (residual risks — the v0.2+ ones now apply)
> - §4.6 (legal posture — v0.2+ additions need to be reflected in the Terms and Privacy Policy)
> - §6.4 (caption quality and safety test suite)
> - §6.9 (new caption analytics), §6.10 (v0.2 go/no-go metrics)
>
> Ignore v0.3 and v0.4 sections.
>
> **Before you write any code:**
>
> 1. Review the existing v0.1 codebase. Identify integration points for the new caption pipeline: where the submission endpoint currently writes `caption_source = 'self'` synchronously, where the state machine transitions happen, where the safety filter runs.
> 2. List every decision needed that isn't answered by spec or `prompt-log.md`. Expect items around: how to stream or return the caption response, where the staging bucket lives in Azure, how the `CAPTION_REVEAL_MIN_MS` floor is enforced (client-side delay vs server-held response), model response parsing and JSON validation strategy, prompt-versioning approach.
> 3. Identify any breaking changes to v0.1 behaviour. There should be none — v0.2 is additive. Flag anything that risks that.
> 4. Produce a milestone plan. I expect roughly: (a) staging bucket + `/api/caption/request` + OpenAI integration, (b) `accept` / `try-again` / `abandon` endpoints and state-machine handling, (c) safety filter extension for AI-authored captions, (d) client-side caption reveal UX, (e) quality + safety test corpus, (f) product analytics and admin-panel additions.
>
> **Wait for my approval on all four before writing any code.**
>
> **Deliverables for this iteration:**
>
> - Azure OpenAI resource provisioned via the Bicep module that was scaffolded but unused in v0.0.
> - Staging blob container with `STAGING_IMAGE_TTL_MINUTES` lifecycle policy.
> - All v0.2 API endpoints from §3.4.
> - Server-side implementation of the first-pass caption prompt in §3.7.4 as a versioned artefact (e.g. `prompts/caption-v1.txt`).
> - Extension of the caption safety filter for AI-authored captions, including the internal re-roll on rejection and the user-facing exhaust message.
> - Daily and per-request spend tracking against `CAPTION_DAILY_SPEND_CAP` and `CAPTION_DAILY_SPEND_HARD_CAP`.
> - Per-IP caption rate limiting via `CAPTION_RATE_PER_HOUR`.
> - Client-side caption reveal UX per §2.2, including the `CAPTION_REVEAL_MIN_MS` floor and the three-action decision point.
> - Caption quality and safety test corpus per §6.4 with an initial ~100-image set. Tests run on a schedule, not per-commit.
> - New product analytics per §6.9 (caption source mix, accept/try-again/abandon rates, attempt distribution, safety-filter rejection rate, cost per accepted submission).
> - Admin-panel additions: daily spend tracker, caption source mix widget.
> - Terms and Privacy Policy updated with the v0.2 disclosures from §4.6.
>
> **Non-goals — do not do these:**
>
> - No community captioning. No caption queue. No `/api/caption/queue/*` endpoints.
> - No routing policy between AI and humans. In v0.2, AI is the only non-self source.
> - No `QUEUE_IMAGE_TTL_HOURS` handling or return-link mechanism — those are v0.3.
> - No changes to the v0.1 user-written flow other than presenting the new AI option alongside it.
> - Do not remove, deprecate, or hide the user-written caption option.
>
> **Constraints:**
>
> - Prompt confidentiality: the system prompt must live server-side and must never be returned to the client or logged verbatim. Safety-filter logs may reference the prompt version, not its content.
> - Cost enforcement is server-side and authoritative. Do not rely on the client to stop making requests.
> - The `CAPTION_REVEAL_MIN_MS` floor is enforced server-side by holding the response, not client-side by a setTimeout — per §3.7.8, this anticipates v0.3 community captioning where client-side timing would leak the source.
> - Staging image TTL is enforced by the Azure Blob Storage lifecycle policy, not by application code. Defence in depth.
> - The safety filter module from v0.1 is extended, not replaced. Its v0.1 tests must continue to pass.
> - The caption prompt file is checked into the repo and versioned. Any prompt change is a deliberate commit, reviewable in diff.
> - Follow the terminology rules from v0.1. New terms this iteration: `ai` as a caption source, `draft` as a captioning-in-progress state, `abandoned` as a terminal state for captioning sessions that never accept.
>
> **Protocol:**
>
> - Same as v0.1: one milestone at a time, pause after each, stop and ask if anything isn't covered by the spec.
> - Update `prompt-log.md` with v0.2 decisions.
> - When working on the safety filter extension, write the new tests first. This is a high-risk surface and test-first gives us confidence.
>
> **Done when:**
>
> - A user can choose between writing their own caption (v0.1 behaviour) and requesting one from AI.
> - The AI path produces a caption within acceptable latency, displayed with the reveal UX.
> - *Try again* produces a different caption. The attempt cap is enforced after `CAPTION_MAX_ATTEMPTS`.
> - *Abandon* cleans up the staged image and creates no submission row.
> - The safety filter rejects a curated set of unsafe test images and the user sees the "can't caption this one" message only after internal re-roll attempts are exhausted.
> - The daily spend cap halts new AI requests cleanly without affecting the user-written path.
> - All v0.1 tests continue to pass. The takedown-abuse simulation still behaves correctly. Lighthouse thresholds still hold.
> - The caption quality and safety test suite runs on schedule and produces a first baseline report.
> - The Terms and Privacy Policy are updated and a changelog entry notes the change.

# 2
canadacentral is fine.
Azure SQL Basic to start.
Github repo: corilo-dave/fkem
Subscription ID: a2812da7-0182-4473-b20b-5ff7c8167f3e
scaffolded ai-services.bicep

# 1
You are a senior infrastructure engineer building FKEM, a Next.js + Azure web application. Your task is to implement v0.0 — Infrastructure foundation as defined in the attached specification. No application code in this iteration.
Authoritative context: the full spec is attached as fkem-spec.md. Treat it as the source of truth. Relevant sections for this iteration: §3.1 (stack), §5 (infrastructure as code), §5.6 (backup/DR).
Before you write any code:

Read the spec sections listed above.
List every decision you'll need to make that isn't explicitly answered. For each, propose a default.
List any ambiguities or contradictions you find in the spec.
Produce a file-by-file plan: what you'll create, in what order, and why.

Wait for my approval on all three before writing code.
Deliverables for this iteration:

infra/main.bicep orchestrating the modules listed in §5.3.
infra/modules/*.bicep — one per module, matching the spec.
infra/parameters/{dev,staging,prod}.bicepparam — environment parameters.
.github/workflows/deploy.yml implementing the pipeline stages in §5.4 with OIDC federated credentials.
infra/README.md explaining how to deploy and what assumptions were made.

Non-goals — do not do these:

No application code, no Dockerfile, no database schema, no Next.js scaffold.
No Azure OpenAI resource (that's v0.2 per the iteration plan).
No custom domain wiring (that's launch-time).

Constraints:

Use Bicep, not Terraform. Azure-native throughout.
Follow the exact naming conventions in §3.1 and §3.3.
Use terminology from the spec verbatim in resource names and comments.
Every resource should be tagged with environment and iteration.
No hardcoded secrets; all go via Key Vault references.

Protocol:

Work one file at a time. After each, summarise what you did and pause.
If a decision arises not covered by the spec or by my earlier answers, stop and ask.
Commit after each module with a conventional-commit-style message.

Done when:

bicep build infra/main.bicep succeeds with no warnings.
az deployment sub create --what-if against the dev subscription shows the expected resources.
The GitHub Actions workflow runs successfully on a PR.