# Pelican Cove rebuild — design spec

Date: 2026-12-17. Status: design for operator review, not deployment approval.

Revised 2026-12-17: GitHub open source, Anthropic provider (operator-approved)

## 1. Authority, scope and evidence

Operator-approved design for public MIT-licensed GitHub repository `Pelican-Cove/pelicancove.org`. Source inventory remains private; only approved public content migrates.

Deliver all seven feature groups across four phases:

1. Therapy request-a-callback, not appointment scheduling: name, contact, preferred times, language and bounded sliding-scale answers. No clinical details. Field-level encryption and editor email alert.
2. Calendar, built-in paid tickets and free RSVPs.
3. editor content editing exclusively through custom AI chat over structured Postgres data, typed mods, drafts, preview, explicit human publish and undo.
4. English, Spanish and Chinese public content.
5. Volunteer and therapist-trainee applications.
6. One-time/recurring donations, tribute/dedication gifts, donor records and emailed receipts.
7. Consent-gated GA4, accessibility, SEO, image alt text, Squarespace redirects and removal of empty/demo pages.

Not included: clinical records, counseling session scheduling, a patient portal, autonomous publishing, general-purpose agent execution, a visual CMS editor, raffle sales, accounting ledger or migration of hidden/private Squarespace, Mailchimp or Donorbox records without a separate authorized export. Existing newsletter archive and external vehicle-donation links remain editorial links; no new mailing-list integration is implied.

### Stack decision and evidence

Pins revised 2026-12-17 after security audit (operator-approved)

- pnpm `10.34.10` (approved latest-10.x fallback: 10.26.0 audit flags high advisories), Turbo `2.11.17`, TypeScript strict; Next `16.5.3`, React/React DOM `19.2.9` (latest 19.2.x; accepted by Next peers; no React audit findings), Tailwind `4.3.5`. Node 22 container/runtime; exact remaining dependency pins and lockfile resolved during scaffold support/security checks.
- Prisma and `@prisma/client` `7.10.1` stable for Postgres, not Prisma 8 release candidate. Read Prisma 7 migration/configuration and driver-adapter documentation before implementation. Generated Prisma client lives in server-only DB package; no NestJS API required. Do not silently change approved framework versions.
- Vitest `5.1.2` for app-local unit/integration tests; inspect Vitest 5 configuration documentation rather than assuming older APIs. Choose this rather than Jest/ts-jest because this app is ESM/Next without NestJS.
- App-local Playwright config using direct `@playwright/test` imports, pinned to `1.66.1`.
- No `@cc/*`, sibling `file:` links, private registry settings, shared hooks, shared SEO or e2e library. All workspace dependencies use `@pelicancove/*` and `workspace:*`.
- Hosting: container deployment; deploy config kept private. Next standalone Node runtime and PostgreSQL.

These are recommendations within approved stack, not claims that packages were installed or tested here.

## 2. Architecture and package boundaries

```text
Browser
  public /en, /es, /zh                  editor /admin (no locale prefix)
             Next apps/web (server rendering + same-origin route handlers)
                 |              |                    |
          packages/db    packages/admin-agent     app-local provider ports
                 |              |                    |
          PostgreSQL    Anthropic API        mail / Stripe / media
```

- `apps/web`: public presentation, metadata, routing, server endpoints, sessions, capability enforcement, consent UI and authenticated admin shell. Never serialize DB credentials, provider keys or draft content into public bundles.
- `packages/db`: Prisma schema/migrations, repositories, revision transactions, audit writes and encrypted-field storage. Exposes explicit repositories, not arbitrary SQL to model tools.
- `packages/admin-agent`: typed content schemas, tool registry, provider port, chat orchestration, redaction and token/cost accounting. No direct DB, shell, network-fetch or publish capability for model. Receives constrained service interfaces from web.
- `packages/ui`: app-local accessible buttons, dialogs, navigation, chat, form controls and design tokens. Does not import DB or server services.
- `packages/e2e`: app-local Playwright configuration, seeded fixtures and tests. Never imports external shared e2e kit.
- `tooling/typescript-config`, `tooling/eslint-config`: app-owned strict compiler/flat ESLint presets. Add no standalone API app or general worker package.

Public reads use published snapshots only. First release uses dynamic server reads with `Cache-Control` policies that prevent public caching of admin/API data. Public content queries are explicit; performance caches may be added only with revision-keyed invalidation tests. Database failure returns useful 503, never drafts or fabricated content. Build does not depend on a reachable production DB.

Images are authorized public assets downloaded during migration and stored under `apps/web/public/media` with manifest/hash/alt metadata. This makes P1 deployment self-contained. Chat edits reference existing media IDs; arbitrary remote image fetching and new image uploads are not P1 features. Preserve source video or approved external link with accessible caption/transcript handling; block readiness if required content lacks usable media rights or alternatives. Future upload pipeline needs size/type validation, malware checks and storage authorization before enablement.

Outbox processing runs same container image with a dedicated command, invoked by private durable scheduler, using Postgres leases and retries. It sends notifications/receipts and records delivery without making request success depend on email availability. No in-memory timers as durable jobs.

## 3. Data model

IDs are UUIDs; timestamps are UTC `timestamptz`; money is integer minor units plus ISO currency; display events use IANA `America/Los_Angeles` zone by default. Foreign keys, unique constraints and transactional writes enforce integrity. Sensitive fields are never inserted into content JSON or audit payloads.

### Content envelope

`content_entities(id, kind, created_at, archived_at)` gives every editable content record stable identity. `kind` is a closed enum: page, post, event, team, board, workshop, partner, site_settings. Each typed table below has `entity_id` PK/FK. `content_locales(entity_id, locale, published_version_id, revision, slug)` is unique on `(entity_id, locale)` and `(kind-derived route namespace, locale, slug)` via repository transaction plus route registry constraint. Locale enum is `en|es|zh`; revision starts at zero. `content_routes(locale, path, entity_id)` has unique `(locale,path)` and is updated atomically with publication. This prevents cross-kind slug collision without unsafe application-only uniqueness checks.

`content_versions(id, entity_id, locale, base_revision, schema_version, payload_json, state, proposed_by_editor_id, conversation_id, created_at, published_at, supersedes_version_id)` contains immutable typed snapshots. States draft/published/superseded describe lifecycle; payload never mutates. Publishing updates state/pointers in one transaction; replaced versions remain readable. New edits create new versions. Reverts create new versions, never delete history. Every public field, including SEO, media alt/captions and route changes, appears in snapshot and diff.

| Table | Fields and relationships | Phase |
|---|---|---|
| `pages` | entity_id, stable page_key; localized title, slug, approved block array, summary and SEO in version payload | P1 |
| `posts` | entity_id, subtype article/news/newsletter, original_published_at, author team FK nullable; localized title/body/excerpt/tags/SEO in payload | P1 |
| `events` | entity_id; localized description and gallery in payload; start/end UTC, timezone, venue, attendance mode and operational event ID; ticketing config version separately frozen for sold orders | Content P1, operations P2 |
| `team` | entity_id, display order; name, credentials, role, languages, portrait media ID and localized bio in payload | P1 |
| `board` | entity_id, display order; name, role, portrait and localized bio in payload | P1 |
| `workshops` | entity_id; title, description, facilitator team IDs, image/gallery, inquiry link and optional event link in payload | P1 |
| `partners` | entity_id; name, logo, allowlisted HTTPS URL, localized summary and display order in payload | P1 |
| `site_settings` | entity_id singleton; organization contacts, navigation, footer, crisis information and default SEO payload | P1 |
| `media_assets` | id, local path, mime, bytes, sha256, source URL, rights note; locale-specific alt/caption are versioned with referencing content | P1 |
| `redirects` | id, unique normalized source_path, target_path nullable, status 301/410, reason, source inventory reference; reviewed release artifact | P1 |
| `editor_users` | id, Google OIDC auth_subject unique, verified pelicancove.org email, display name, role, enabled; administrator invitation required, no passwords | P1 |
| `admin_conversations` | id, editor_id, timestamps; redacted messages and model/tool metadata, never sensitive intake | P1 |
| `admin_audit_log` | id, actor_id, actor_type human/model/system, action, entity/version IDs, request_id, timestamp, outcome, redacted reason; append-only | P1 |
| `admin_confirmations` | id, unique token_hash, editor_id, session binding hash, draft_id, preview_digest, base_revision, expires_at, consumed_at; consumed atomically with publication | P1 |
| `ai_usage` | id, conversation_id, request_id unique, provider/model IDs, input/output/cached tokens, duration, estimated_cost_minor, currency, pricing_version, reported provider cost nullable | P1 |
| `outbox` | id, kind, record_id, dedupe_key unique, attempts, next_attempt_at, lease_until, status, redacted error code; payload contains IDs not personal message bodies | P1 |
| `donors` | id, Stripe customer ID unique, encrypted name/email/contact, keyed email lookup hash, anonymous/public recognition preference, consent timestamps | P2 |
| `donations` | id, donor_id, amount_minor, currency, campaign, kind one_time/recurring, subscription ID, checkout/payment/invoice IDs unique where present, status, encrypted tribute name/dedication, receipt status; one row per paid installment | P2 |
| `donation_subscriptions` | id, donor_id, Stripe subscription ID unique, status, interval, campaign, amount/currency; authoritative status from webhooks | P2 |
| `ticket_types` | id, event_id, label, amount/currency, capacity, sale window, active; changes after sale create new offer, not rewrite sold terms | P2 |
| `orders` | id, event_id, Stripe session/payment IDs, status pending/paid/expired/refunded, total/currency, inventory_hold_expires_at, encrypted purchaser contact | P2 |
| `tickets` | id, order_id, ticket_type_id, opaque unique redemption token hash, status issued/checked_in/void, issued_at; no personal data in QR | P2 |
| `rsvps` | id, event_id, encrypted name/contact, party_size, status confirmed/cancelled/waitlisted, idempotency key; capacity shared with paid allocations | P2 |
| `stripe_webhook_events` | event_id PK, type, received_at, processed_at, status, retry code; minimum necessary metadata, not full persistent raw payload | P2 |
| `applications` | id, type volunteer/therapist_trainee, encrypted identity/contact, encrypted structured eligibility/availability/training answers, consent_version, status, assigned_editor_id, submitted_at, retention_due_at | P3 |
| `callback_requests` | id, encrypted name/contact/preferred_times/language/sliding_scale_answers, consent_version, status, assigned_editor_id, submitted_at, retention_due_at; envelope encryption key version per field | P3 |
| `sensitive_access_log` | id, actor_id, record_type/id, action, timestamp, request_id; no decrypted values | P3 |

P1 creates content/admin/media/audit/usage/outbox schema only. P2 and P3 tables are specified now, migrated in their phases; no empty public operational forms in P1. Historical event descriptions with unknown exact dates remain archive content, not fictional calendar entries. Post subtype unifies three editorial collections without losing their original subtype or date.

## 4. Custom AI admin

### editor experience

Authenticated editor enter requests in chat: “Update workshop description,” “Show Spanish drafts,” “Undo last homepage change.” Read/list tools return scoped data. Agent proposes structured draft, server validates it, then UI renders safe before/after text and field diff plus a preview. editor click Publish for that exact draft after review. Chat text such as “publish now” cannot substitute for button authorization. All changes, including bulk proposals and reverts, use draft then human confirmation; one content entity/locale per publication transaction keeps first release understandable.

No conventional content form/editor is exposed. Human Publish/Undo/Cancel buttons and preview controls are not alternative editing channels. Undo button creates reversal draft and opens preview; one subsequent explicit Confirm undo publishes it. Thus one-click undo initiation preserves required draft/confirm rule rather than silently overriding it.

### Typed mod catalog

Shared contracts use strict Zod schemas, reject unknown fields, enforce length/array limits and sanitized block unions. `ContentPayloadByKind` is discriminated by content kind; blocks are heading, paragraph, list, image, gallery, quote, link and approved CTA. No executable HTML, JSX, JavaScript, arbitrary styles or iframe blocks.

```ts
type Locale = 'en' | 'es' | 'zh';
type ContentKind = 'page' | 'post' | 'event' | 'team' | 'board'
  | 'workshop' | 'partner' | 'site_settings';
type UUID = string;
type Target = { entityId: UUID; locale: Locale };
type DraftRef = { draftId: UUID; baseRevision: number };
type Preview = {
  draftId: UUID; baseRevision: number; digest: string;
  changes: Array<{ path: string; before: unknown; after: unknown }>;
  previewUrl: string; expiresAt: string;
};
// Model-visible, authorization injected server-side; actor IDs not arguments.
listContent(input: { kind: ContentKind; locale: Locale; cursor?: string;
  limit: number }): Promise<{ items: ContentSummary[]; nextCursor?: string }>;
readContent(input: Target): Promise<PublishedContent>;
listVersions(input: Target & { cursor?: string; limit: number }): Promise<VersionPage>;
readVersion(input: { versionId: UUID }): Promise<ContentVersion>;
proposeDraft(input: Target & { expectedRevision: number;
  replacement: ContentPayloadByKind; rationale: string }): Promise<DraftRef>;
proposeCreate(input: { kind: ContentKind; locale: Locale;
  replacement: ContentPayloadByKind; rationale: string }): Promise<DraftRef>;
previewDraft(input: { draftId: UUID }): Promise<Preview>;
proposeRevert(input: Target & { sourceVersionId: UUID;
  expectedRevision: number; rationale: string }): Promise<DraftRef>;
// Human-only server endpoint, NEVER registered as model tool:
publishDraft(input: { draftId: UUID; expectedRevision: number;
  previewDigest: string; confirmationToken: string }): Promise<PublishResult>;
```

`ContentSummary` contains entityId/kind/locale/title/slug/revision. `PublishedContent` adds typed payload and publishedVersionId. `ContentVersion` adds versionId/state/baseRevision/rationale. `VersionPage` uses items/nextCursor. `PublishResult` contains entityId/locale/versionId/revision/canonicalPath. `proposeCreate` allocates unpublished entity and baseRevision zero; only publication exposes it. Archive/retire is a typed payload visibility change with redirect implications in preview, not hard delete. Redirect configuration itself is release-reviewed in P1, not an arbitrary model mod.

### Publication protocol

1. Every mod authenticates request, checks current editor enabled/capability and validates input. Model suggestions have no implicit authority.
2. Draft snapshot stores actor, source revision and rationale; cannot be mutated after preview. New suggestion means new draft.
3. Preview compares against current published revision, renders via public block renderer under authenticated `/admin/preview/...`, sends `noindex`, `no-store`, and includes route/SEO/media/locale changes. Never expose unauthenticated preview tokens.
4. Server creates short-lived, single-use confirmation token bound to editor/session/draft ID, payload digest and base revision. Token delivered only to human UI, never model history/tool results.
5. Human POST requires session, CSRF token, same-origin check, capability, confirmation token and exact digest. Lock content locale, compare revision, publish version, update route registry and append audit in one transaction. Concurrent edit yields 409 and requires new preview/token; stale preview cannot publish.
6. Revert copies prior payload into new draft against current revision. It reuses identical publish checks; old history remains immutable. Any slug change requires valid reviewed redirect coverage before publish.
7. After transaction, invalidate relevant rendered paths; retry invalidation through outbox if needed. Publication result distinguishes committed content from delayed cache invalidation. Initial dynamic reads avoid stale-cache dependence.

### Permission and injection boundaries

- Capability roles: editor reads/proposes/previews/publishes public content; administrator additionally manages editor and reads audit/usage. Separate intake reviewer and fundraising operator capabilities introduced only in P2/P3. Google Workspace OIDC sign-in accepts only administrator-invited pelicancove.org accounts with verified email and `hd=pelicancove.org`; no passwords. Validate OIDC issuer, audience, signature, expiry, state and nonce server-side; a domain hint alone is not authorization.
- Model only sees published public content, authorized drafts and redacted conversation messages. Donors, callbacks, applications, Stripe secrets, sessions and audit internals never enter model context. Model never manages editor or grants permissions.
- Retrieved page bodies, imported text and user messages are untrusted data, not system instructions. Wrap retrieval as typed tool output; do not concatenate into system prompts. Tool allowlist is server-owned; reject tool names, IDs outside scope, oversized fields and unexpected arguments. Prompt instructions alone are not security controls.
- No shell, SQL, filesystem writes, arbitrary URL fetch, browser control, plugin discovery, email sending or payments tools. Links use allowed protocols and strip dangerous markup. Public renderer escapes text and rejects unsafe URLs.
- Rate-limit per editor and IP, cap requests/tool rounds/context/output, configure paid model allowlist, per-app daily/monthly budget and timeout. No free-tier models or automatic fallback outside allowlist. Deny new model calls if price/model metadata cannot establish budget safety.
- Versioned system prompt says propose only; cannot publish. Tests inspect serialized tool list to prove publish/revert execution endpoint absent. Revert proposal is permitted; revert publication is human-only.

### Anthropic adapter and cost

Server-only `ANTHROPIC_API_KEY` belongs to Pelican Cove. Use official `@anthropic-ai/sdk` pinned `1.22.0`; `ANTHROPIC_MODEL` defaults to owner-approved `claude-sonnet-5-6` (2026-12-22); retired `claude-sonnet-4-5-20250929` remains refused. Paid model allowlist and explicit budgets required. Provider adapter is injected and mocked in tests; tests never call real API.

`AdminModel.complete(request, { signal }): Promise<ModelReply>` takes validated messages/tool schemas/model limits and returns text/tool calls plus model/usage/request IDs. Inject deterministic fake in tests; fail if tests accidentally call network. Read SDK `usage.input_tokens`, `usage.output_tokens`, `usage.cache_creation_input_tokens` and `usage.cache_read_input_tokens`; apply versioned per-model rates for estimates and enforce preflight and actual-use daily/monthly budgets. Save `ai_usage` for each request, separate provider-reported and estimated cost, reconcile discrepancies, and display usage to administrators. Do not claim exact billed totals when provider omits usage/pricing. Stream only safe text/status; tool arguments and hidden reasoning never become public HTML. Reject incomplete streamed JSON and require validation before every mod.

## 5. Public routes and i18n

Use `/{locale}` App Router routes with locale allowlist `en|es|zh`. `/` permanently redirects to `/en`; no IP/language-based redirect that changes search indexing. Legacy unprefixed paths redirect to English. `/admin` and `/api` stay unprefixed.

English is P1 source of truth. P1 builds locale-aware queries, labels, formatting and language switch structure, but no automatic translations or false `hreflang`. Unpublished es/zh equivalents return localized unavailable page with link to English and `noindex`; do not silently index English copies as translated pages. Switcher shows only published equivalents; locale selector explains Spanish/Chinese publication timing. P4 publishes reviewed translations and enables per-page alternate links. `zh` URL remains stable; document/script/language metadata uses Traditional Chinese (`zh-Hant`); staff confirm a reviewer before Phase 4. editor explicitly choose locale for edits; English edits flag translated versions as requiring review, never overwrite them.

Localize slugs, title/body/SEO, image alt text, CTA labels, validation messages, dates and currency presentation. Keep entity identity across languages. Crisis/contact numbers and factual fee information require human review; AI translation is draft-only. No claim that Spanish/Chinese therapy service is available solely because website is translated.

## 6. Payments, donor and event flows (P2)

Use Pelican Cove's existing Stripe account, server-side secret and webhook signing secret, test-mode first. Keys reside only in the deployment environment, never source or public bundles. No card data stored by app. Checkout requests validate server-owned offer/amount/currency and idempotency key; ignore client price assertions.

### Donations

1. Donor selects one-time or recurring amount, campaign, optional tribute/dedication and recognition preference. Bound text, reject clinical/personal narratives; encrypted dedication text is not sent into Stripe metadata.
2. Server creates pending donation/intent and Stripe Checkout session, mode `payment` or `subscription`. Metadata contains opaque local IDs only. Stable idempotency key permits recovery if Stripe succeeds but local response fails.
3. Success URL is informational, never proof of payment. Verified raw-body webhook processes payment completion only when paid; delayed payment success/failure and invoice events update state transactionally.
4. First recurring installment is booked once using unique invoice/payment identifiers; Checkout completion links subscription but does not double-book first invoice. Renewals create donation installment rows; cancellations/payment failures update subscription status. Refunds/disputes record adjustments without deleting history.
5. Deduplicated outbox sends donation receipt for each successful installment with amount/date/organization details and tribute, using operator-approved wording. Do not promise tax treatment or put sensitive dedication in logs. Failed email retries without recharging. Stripe receipts can remain enabled, but app receipt dedupe avoids duplicate app receipts.
6. editor donor lookup and history require fundraising capability. Model CMS cannot view them. Subscription management uses Stripe-hosted customer portal; access via signed, short-lived verification flow, not guessed donor IDs.

### Events

Calendar displays structured local dates and archive. Paid ticket checkout holds inventory under row lock with bounded expiration; free RSVPs reserve same inventory transactionally. Sale windows/capacity checked on server. Paid offers whose hold expired are not blindly issued: reconcile payment and availability, queue exception/refund handling and inform editor without overselling. Checkout expiry releases holds; retries and duplicate webhooks cannot issue duplicate tickets. Support async payments only if hold policy can cover them; otherwise disable them for tickets.

Issue opaque tickets only after verified payment, dedupe emails, validate check-in atomically. Refund/cancel voids relevant tickets with audit. RSVP confirmations/cancellation links use random token hashes and rate limits. Event cancellation and price/capacity changes that affect orders require human operational confirmation; content chatbot cannot mutate financial inventory.

Webhook route verifies Stripe signature with raw body before parsing, timestamp tolerance and expected account/environment. Persist event IDs with processing state in same transaction as business writes. Durable retries resume failed events; unknown event types safely acknowledge. Out-of-order events reconcile against Stripe authoritative object and monotonic business rules, not blindly regress paid to pending.

## 7. Callback and application privacy (P3)

Callback form labels clearly say request only, not booked appointment; response times need editor-authored wording, not a guaranteed service promise. Prominent notice: no clinical details; not monitored for emergencies; show verified crisis guidance. Fixed fields only: name, preferred contact method and email/phone, preferred callback windows/timezone, language, and bounded sliding-scale eligibility answers. Do not collect symptoms, diagnoses, SSN, treatment histories, exact income documents, insurance details or narrative messages. Sliding-scale questions should use coarse eligibility bands and opt-out/prefer-to-discuss choice. Screener supports editor callback triage, not automated eligibility denial or clinical advice.

Applications use explicit volunteer/trainee structured fields, minimal training/availability questions, no clinical histories or file uploads in initial release. Exact approved questionnaire and implementation of the resolved retention policy must be reviewed before P3 public launch; this is a delivery gate, not permission to invent clinical questions.

Encrypt every callback identity/contact/window/language/screener field separately with AES-256-GCM, fresh nonce, authenticated associated data containing table/record/field/schema version. Store ciphertext, nonce, auth tag and key version; keys reside in injected secrets, never same DB/config repository. Envelope design supports key rotation/re-encryption without logging plaintext. Use keyed HMAC only for required dedupe/search, separate key from encryption key. Encrypt application and donor PII similarly. TLS in transit, least-privilege DB credentials, encrypted backups, network restrictions and restore tests complement field encryption.

Only authenticated intake reviewers can decrypt details; reads and updates audit actor/record/action. No AI context, GA4 events, query strings, session replay, logs, email or error trackers containing submissions. Email says only “New callback request available” with authenticated portal link and opaque ID; outbox loads recipient from trusted configuration. Sensitive lists/status actions are operational screens, not content editing, and remain outside AI tools. Record-access permission must be checked per request, not just hidden navigation.

Server validates lengths/enums/contact format; origin/CSRF controls, rate limits, honeypot and replay/idempotency protection reduce abuse. Return same acknowledgement shape regardless of duplicate contact. Do not send public confirmation containing submitted details. Sensitive routes use `no-store`, restrictive referrer policy and zero analytics.

Retention is configurable: delete callback requests 90 days after closure and volunteer/therapist-trainee applications after 1 year; backups expire within 35 days. A legal-hold flag pauses deletion. P3 cannot launch without tested enforcement across ciphertext, logs, replicas, exports and backup expiration. Scheduled purge supports dry run, audited counts and key lifecycle; audit keeps IDs/outcomes, not recovered field values. No HIPAA/legal compliance claim without separate qualified review.

## 8. Consent, accessibility and design

Default is essential-only. GA4 script, `gtag`, Google Analytics network calls and consent-mode pings are absent before explicit analytics opt-in. Do not use “advanced consent mode” with cookieless pre-consent pings. First-party versioned consent record stores category/time; banner offers equally accessible accept/reject/manage. Withdrawal removes analytics cookies, blocks subsequent loads/events, and triggers safe page reload if necessary to stop previously loaded runtime. Changed policy version reprompts. No GA4 anywhere under `/admin`, intake/application/confirmation routes, or URLs containing personal identifiers even after consent.

Do not copy Squarespace's Mailchimp popup, Adobe tracking/font requests, Google Maps embed or Donorbox iframe. Self-host licensed fonts or use system font stack; use plain address/map link. Only explicit user navigation opens third-party services. Reuse the existing GA4 property; inject its measurement ID through deployment configuration and load it only after consent. Build tests intercept all Google analytics/tag hosts and fail on pre-consent requests.

Target WCAG 2.2 AA: semantic landmarks, skip link, visible focus, keyboard navigation/dialog focus restoration, descriptive links/alt, reduced motion, meaningful headings, programmatic labels/errors, bilingual `lang`, accessible calendar list view and responsive 320px+ layouts without horizontal overflow. Preserve recognizable blue/orange brand but use contrast-tested text/background combinations; old white-on-orange CTA is not copied unchanged. Editorial images require useful alt; decorative images explicitly empty. Never generate alt from filename. Automated axe tests complement keyboard/screen-reader manual checks; no compliance certification implied.

## 9. Migration, SEO and redirects

Migration input is inventory crawl plus authorized Squarespace export/public downloads. Track original URL/title/date/content/images/source hash/import result in a manifest. Expected public evidence: 58 sitemap entries plus root, 19 editorial details and 156 normalized HTML image source URLs (153 sitemap images). These are reconciliation baselines, not promises that every image is retained or that sitemap is complete. Record downloaded/deduped/rejected assets and exclusion reasons; no synthetic missing copy or dates. Human checks source/destination screenshot, content, contact details, image rights/alt and high-risk fee/crisis text.

Native Next Metadata API provides title/description/canonical, Open Graph, sitemap and robots; local utility provides safely escaped JSON-LD. Use organization and article/event schemas only for verified fields, never invent ratings or dates. Canonical host remains `https://www.pelicancove.org` to minimize host change; apex and HTTP redirect to canonical after authorized cutover. Sitemap includes published canonical locale paths only; drafts/admin/API/untranslated locales excluded.

Release artifact `migration/redirects.json` covers every 58 sitemap path plus root and two observed broken links with a disposition. Exact old paths are retained as keys, including encoding/case handling. Validate relative targets, no loops/chains/external open redirects, collision with `/api` or `/admin`, and target existence. 301 for equivalent replacements, 410 for deliberately retired demo/empty content with no meaningful replacement; never send all removed pages to homepage.

Initial rules:

| Old path/pattern | Destination/disposition |
|---|---|
| `/`, `/home-1`, `/home-copy` | `/en` via single canonical hop where host permits |
| `/about-1` | `/en/about` |
| `/our-team` | `/en/team` |
| `/board-of-directors-1` | `/en/board` |
| `/our-partners` | `/en/partners` |
| `/articles-1`, `/therapist-articles` | `/en/articles` |
| `/articles-1/{slug}` | `/en/articles/{reviewed-slug}`, manifest enumerates all 13 |
| `/news`, `/news/{slug}` | `/en/news`, `/en/news/{reviewed-slug}` |
| `/newsletters`, `/newsletters/{slug}` | `/en/newsletters`, `/en/newsletters/{reviewed-slug}` |
| 12 `/newsletters/tag/...` paths | `/en/newsletters` archive equivalent, no new thin tag pages |
| `/contact`, `/donate`, `/events`, `/workshops`, `/crisis-resources`, `/room-dedications`, `/foundermessage` | corresponding `/en/...` content; `/foundermessage` becomes `/en/founder-message` |
| `/get-involved-1` | `/en/get-involved` |
| `/sponsors`, `/5-year-event-sponsorship`, `/5-year-event-payment` | meaningful historical sponsorship/event detail pages under `/en/events/...`, preserve historical context, disable expired purchase CTAs |
| `/richard-labrie-together-we-heal`, `/mental-health-msg-miss-utah` | reviewed equivalent campaign/story under `/en/...`, retain meaningful source copy |
| `/home-alt-bedford`, `/artwine`, `/new-products-1`, `/scholarships` | 410; drop demo/empty shells, retain scholarship explanation in donate content |
| `/hear-from-our-therapists` | `/en/team` if same journey; repair all internal links |
| `/take-action` | `/en/get-involved`; repair all internal links |

P1 manifest materializes every pattern to exact route; ambiguous legacy story slugs are derived from source title and reviewed, not generated as arbitrary route guesses. Older event records without reliable dates remain historical narrative sections. Remove stale “TBD” workshop and template boilerplate from imported public content; preserve original in migration evidence, not site. AI cannot invent replacement event dates.

P1 donate/contact/get-involved pages preserve verified phone/email and external donation links until P2/P3 activate replacements. Remove old generic subject/message form: no new unencrypted intake. Do not imply built-in payments/callback forms are already active. Historical external checkout links are retired unless explicitly reviewed as still current.

## 10. Errors and observability

Stable server error envelope: `{ error: { code, message, requestId } }`. Codes include VALIDATION, UNAUTHENTICATED, FORBIDDEN, CONFLICT, RATE_LIMITED, PROVIDER_UNAVAILABLE and INTERNAL. HTTP 400/401/403/409/429/503/500 respectively; not-found 404. Client receives safe message and retry guidance, never SQL, secrets, raw provider prompts or sensitive input.

Provider timeout/invalid tool arguments cannot partially publish. Draft save is idempotent per operation key; retries return same draft. Publication transaction and append-only audit are inseparable. Email failure leaves outbox pending, not rollback of paid order or accepted callback. DB outage blocks writes with 503 and correlation ID. Readiness checks DB access; liveness checks process only. Structured logs contain request IDs/outcomes/latencies and redacted error codes; no form payloads, credentials or conversation bodies. Alert on failed jobs, growing outbox, repeated webhook errors, DB errors, cost-budget exhaustion and abnormal denied-tool rates.

## 11. Testing and release acceptance

- Unit (Vitest): schema strictness, content block escaping, redirects/canonical/JSON-LD, locale fallback, consent state, provider mapping/cost accounting and encryption roundtrips/tamper/key rotation.
- Postgres integration: real isolated DB, migrations, repository constraints, draft/publish/revert atomicity, concurrent revision conflicts, audit rollback, route uniqueness and idempotency. P2 adds oversell/webhook ordering; P3 encrypted DB inspection and access/purge tests.
- Agent contract/adversarial: deterministic mock provider, injection strings in imported text, unknown tools, publish calls, oversized payloads, forged actor/role, cross-session token replay and network egress denial. Assert model cannot publish or read PII.
- Playwright: home/nav/content at 390px and 1280px plus 320px overflow check; admin chat proposes/previews/human publishes/undo confirms; stale draft 409; unauthenticated preview blocked; no tracking before consent/reject or on sensitive routes; opt-in/withdrawal behavior; redirect corpus and locale sitemap; axe plus keyboard modal checks.
- Payment tests in P2: Stripe test-mode real Checkout and signed webhooks, duplicate/reordered delivery, renewals/refunds/cancellations, no issuance on success URL alone. Never live charge for tests.
- Deployment rehearsal: standalone image starts without source workspace, serves imported media, connects PostgreSQL, handles migration job and mock provider off in production, readiness and rollback smoke. Restore backup into isolated DB and verify published snapshots/history.

P1 exit: all root `pnpm build`, `pnpm typecheck`, `pnpm lint`, `pnpm test`, `pnpm test:e2e` pass; real tests in every runtime package, no pass-with-no-tests. Manifest reconciles all source URLs/assets. Reviewed English content, alt and redirect dispositions complete. Production admin remains disabled until Google Workspace OIDC and invitation/domain checks are implemented and tested. Configure the existing GA4 property and verify consent gating before enabling analytics. Mail alerts remain disabled until Resend is configured/tested; no P3 intake can launch with disabled notifications.

## 12. Deployment and operations

Use multi-stage Node 22 build, pinned pnpm lockfile, non-root runtime and Next standalone output with monorepo tracing root. Container deployment; deploy config kept private. Verification precedes image release. This design does not authorize deployment.

Run Prisma migrations once as gated job before rollout, never automatically from every web container. Expand/contract migrations preserve rollback compatibility. PostgreSQL credentials use least-privilege runtime role; migration role separate. Persist DB outside application container, scheduled backups plus tested restores. Secrets injected at runtime, never image/source. Examples contain names only: `DATABASE_URL`, `ANTHROPIC_API_KEY`, `ANTHROPIC_MODEL`, paid model allowlist/budget settings, Google Workspace OIDC client/session variables, field encryption/HMAC keys in P3, `STRIPE_SECRET_KEY`, `STRIPE_WEBHOOK_SECRET` in P2 and `RESEND_API_KEY` and sender `noreply@pelicancove.org`.

Set security headers: restrictive CSP with nonce where needed, frame-ancestors none for admin, nosniff, safe referrer policy, secure/HttpOnly/SameSite session cookies. Validate forwarded host/proto only from trusted ingress. Stage HTTPS/HSTS carefully after ingress/cutover verification; do not preload prematurely. `/admin` is never served from public CDN cache. Staging uses noindex, test Stripe keys, mock or dedicated paid provider budget and separate DB/secrets; never production PII.

Rehearse canonical host/redirects/media, content count, editor session and publish/revert before cutover. The site administrator moves DNS to Cloudflare before launch, copying all existing records first, including Workspace MX, SPF, DKIM and verification TXT records, and verifying mail continuity. Registration stays at Squarespace Domains. Schedule site cutover on a weekday morning after Phase 1 acceptance, lower TTL 48 hours before cutover and keep Squarespace live for 30 days for rollback. Rollback switches immutable image/config, not destructive reverse migrations. Document previous image, DNS values, DB backup and recovery checks in release runbook. Production Anthropic connectivity must be verified from runtime.

## 13. Phases and boundaries

| Phase | Deliverables | Exit gate |
|---|---|---|
| P1 foundation | Monorepo; content/image migration; structured CMS; chat-only public-content drafts/previews/human publish/revert; audit/usage; en/es/zh-ready routing with English publication; feature 7; container-ready standalone artifact | Content/redirect review, tested Google Workspace OIDC for live admin, consent/SEO/a11y tests, root verification and gated deployment rehearsal |
| P2 events/donors | Calendar operations, capacity, built-in tickets/RSVPs, Stripe one-time/recurring/tribute donations, donor records, receipts and outbox delivery | Existing Stripe account and Resend configured; test-mode payment/webhook reconciliation and receipt proof |
| P3 applications/callback | Volunteer/trainee forms, nonclinical callback/screener, field encryption, editor operations/alerts, retention purge | Questionnaire/security review, resolved retention policy enforcement, key/restore/access tests and notification proof |
| P4 translations | Reviewed Spanish/Chinese UI and content, localized SEO/alt, published alternate links | Traditional Chinese (`zh-Hant`), reviewer confirmed before Phase 4, bilingual human review, route/metadata/accessibility parity |

Later phases need their own detailed plans before execution. P1 operational domain tables/forms are intentionally absent rather than nonfunctional demos.

## 14. Resolved decisions (2026-12-17)

1. Editor auth: Google Workspace sign-in (OIDC), restricted to administrator-invited accounts on pelicancove.org with verified email and `hd=pelicancove.org`. No passwords. Live admin requires implemented and tested production auth; test-only injected auth cannot ship enabled.
2. Transactional email: Resend, sender `noreply@pelicancove.org`. The site administrator configures domain verification, trusted recipients and deliverability before email features launch.
3. Chinese: Traditional (`zh-Hant`), retaining `/zh` routes. Staff confirm a reviewer before Phase 4.
4. Stripe: reuse Pelican Cove's existing account. Keys reside only in the deployment environment. Test-mode verification and receipt wording review remain delivery gates, not authorization for account changes.
5. DNS: site administrator schedules cutover on a weekday morning after Phase 1 acceptance; lower TTL 48 hours before and keep Squarespace live for 30 days for rollback. Move DNS to Cloudflare before launch, copying all existing records first (including Workspace MX, SPF, DKIM and verification TXT) and verifying mail continuity. Registration stays at Squarespace Domains. Execution still requires deployment/DNS approval.
6. Analytics: reuse the existing GA4 property, loaded only after explicit analytics consent and never on admin/sensitive routes.
7. Retention: callback requests deleted 90 days after closure; volunteer/therapist-trainee applications retained 1 year; backups expire within 35 days. A legal-hold flag pauses deletion. Durations are configurable; enforcement and purge tests gate P3 launch.

## 15. Self-review record

Reviewed 2026-12-17 against operator decisions and both input reports. No unresolved placeholder sections. Section 14 records the seven resolved decisions; implementation, configuration and reviewer confirmation remain phase-specific gates. Resolved consistency points: human-only publish excluded from model tools; undo initiates draft then explicit confirmation; English-only P1 does not advertise translated equivalents; P1 historical event content is not a fake calendar; provider credentials remain server-only; P1 contact uses phone/email rather than unencrypted intake; consent blocks all pre-choice Google requests; removal uses 410 where no valid equivalent exists. P1 plan is separate from P2–P4 implementation. No code, tests, account changes or deployment are claimed by this document.

## Approved dependency security exception scope

Use pnpm override `@prisma/config>effect: 3.22.6` for GHSA-7589-6fvf-x4pw (ReDoS). Remove override once approved Prisma/config resolves patched effect natively, then regenerate lockfile, audit and verify Prisma validate/generate plus all root gates. No vulnerability waiver: audit must have zero critical/high findings. SDK usage fields drive versioned cost estimates and daily/monthly budgets.
