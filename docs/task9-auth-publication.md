# Task 9 — stage 1 authentication foundation

## Scope and release status

Stage 1 adds staff Google Workspace sign-in and shared server guards only. No chat,
preview, confirmation issuance/consumption, publish or undo routes are included.
Administration stays disabled by default. Real invited Google sign-in on staging
must be verified before enabling production authentication. This work does not
authorize deployment or claim live authentication acceptance.

The model default is owner-approved `claude-sonnet-5-6`; retired
`claude-sonnet-4-5-20250929` remains refused. No fallback. AI daily/monthly budget
amounts remain blank and required; no spending authority is inferred.

## Sign-in flow

`GET /admin` provides only a sign-in handoff. `POST /api/admin/auth/signin`
requires same canonical Origin and a browser-bound CSRF token. A five-minute DB
login transaction holds random state hash, browser-cookie hash, nonce and PKCE
verifier. Authorization uses S256 and `openid email`. The hosted-domain hint is
not authorization. Browser cookie is host-only, HttpOnly, Secure, SameSite=Lax;
Lax permits Google's top-level GET callback.

`GET /api/admin/auth/callback` atomically consumes the matching unexpired
state/browser transaction before token exchange. Callback replay fails. The
cross-site callback uses OIDC state plus browser binding instead of an Origin
header or session CSRF token, since Google's navigation cannot send those.
Discovery, token and key requests each have a 10-second timeout. The maintained
MIT `openid-client` library is pinned exactly to 6.9.1. It uses Web APIs supported
by Node 22.24.0. Explicit non-repudiation checks enforce ID-token signature
validation, including code-flow tokens. Library issuer/audience/expiry/nonce
checks are supplemented by exact Google issuer, audience, nonempty subject,
expiry, nonce, boolean `email_verified=true`, exact `hd=pelicancove.org`, and
Workspace email checks. Tests generate local RSA keys and mock every issuer
request; no real Google or Anthropic requests occur.

Only an existing enabled invited editor may bind a first subject. Row locking
serializes competing first sign-ins; unique subject constraint prevents duplicate
bindings. Subsequent sign-in resolves the bound subject, not an email takeover.
No silent rebinding, password or public invitation endpoint exists. Only `/admin`
is an allowed return path; arbitrary input resolves to that path. Redirect origin
comes from configuration, never Host or forwarded host/proto.

## Sessions and guards

DB stores only session token and CSRF hashes, never raw session tokens. Sessions
expire after 30 minutes idle or 12 hours absolute, checked using DB clock. Sign-in
rotates the browser session; sign-out revokes it and clears cookies. Operator
revocation ends all editor sessions; disable also ends sessions. `requireEditor`
loads enabled/status/role and capabilities on every call. Editor grants public
content read/preview/propose/publish capabilities; administrator additionally
grants editor management and audit/usage reads. No identity headers are trusted.

All admin responses are no-store and noindex, carry generated request IDs, and
use safe error envelopes. Sign-in/sign-out bodies are bounded to 4096 streamed
bytes and reject unknown actor fields. POST routes check exact same Origin and
CSRF. Callback query is bounded to 4096 characters and guarded by one-use OIDC
transaction. Audits contain action/outcome/IDs only, not emails, request input,
OAuth codes/tokens, CSRF, nonce, PKCE verifier or provider payloads.

Rate limits are PostgreSQL-backed atomic counters: 30 auth requests/minute per
keyed IP bucket and 20 authenticated operations/minute per editor. Sign-out uses
only the editor bucket, so anonymous traffic cannot exhaust staff sign-out limits.
`ADMIN_TRUSTED_PROXY_HOPS` is required (1–10): select the address that many entries
from the right of `x-forwarded-for`. Configure the actual trusted proxy chain and
block direct access; each trusted hop must append the peer address or overwrite
with its verified address. Reject missing, malformed or short chains with 503;
there is no shared unknown-client bucket. IPv6 addresses share their /64 bucket.
Forwarded host/proto remain ignored. No raw addresses persist.

Expired buckets reset atomically within upsert. `AuthRepository.purge()` deletes
at most 100 rows per table using SKIP LOCKED: rate rows one day after expiry,
expired logins, sessions seven days after revocation/expiry. Sessions referenced
by any confirmation are retained for stage 2. Run this bounded maintenance method
periodically outside request transactions via `node scripts/admin-editor.mjs purge`. Session expiry is authorization,
independent of physical cleanup. Public content and auth share one lazy DB client.

Anonymous denials are sampled at most once per bucket/category/minute, including
one rate-limited event per bucket/minute, with a global ceiling of 100 anonymous
audit writes/minute. Anonymous sign-in starts are not permanent audit events;
accepted identities and sessions are. Denials use fixed safe reasons and known
session actor IDs. CLI mutations use operator actor type, null actor ID and a
separate target ID. Audit retention period remains an owner decision; no permanent
audit history is deleted automatically. Rate/audit sampling never changes access
or sign-out authorization.

`GET /api/health/live` probes process only. `GET /api/health/ready` performs
`SELECT 1` only; neither reveals configuration. Missing/invalid auth configuration
returns safe 503 while public pages and builds remain usable. Test-auth flags
are rejected at build configuration and disabled at runtime; no test adapter or
identity-header fallback is shipped.

## Configuration

- `DATABASE_URL`: server-only PostgreSQL connection, injected externally.
- `ADMIN_AUTH_ENABLED`: default false; true only for controlled acceptance.
- `ADMIN_AUTH_ORIGIN`: exact HTTPS origin, without path/query/trailing slash.
- `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`: server-only web OAuth client.
- `ADMIN_IP_HASH_KEY`: independent random 32-byte key encoded as 64 lowercase hex.
- `ADMIN_TRUSTED_PROXY_HOPS`: required integer 1–10; trusted-chain conditions above.
  Legacy `ADMIN_TRUST_PROXY` does not select addresses.
- Existing `ANTHROPIC_API_KEY`, `ANTHROPIC_MODEL`,
  `ADMIN_AI_DAILY_BUDGET_MICRO_USD`, `ADMIN_AI_MONTHLY_BUDGET_MICRO_USD` are not
  required for sign-in. Budget values remain owner decisions.

Never put secrets in public variables, source, CLI arguments or logs.

## Google client setup

1. In an organization-owned Google Cloud project, configure an internal Workspace
   OAuth consent screen restricted to the organization.
2. Create an OAuth web application client. Register the exact callback
   `https://www.pelicancove.org/api/admin/auth/callback` for production; use the
   exact separately configured HTTPS origin plus the same path for staging.
3. Request only `openid email`. Inject client credentials into the server secret
   environment; do not commit them. Configure canonical origin and IP hash key.
4. Apply migrations and invite the first administrator with the operator CLI.
5. Enable auth only in controlled staging. Verify invited account success,
   uninvited/disabled account denial, sign-out, session revocation, and forwarded
   header policy. Verify real Google issuer/domain/email claims.
6. Keep production disabled until that live acceptance is recorded. Publishing
   and chat still require later stages and Task 10 UI.

## Operator CLI

Build DB package first: `pnpm --filter @pelicancove/db build`. Inject
`DATABASE_URL` through a secure process environment. Commands:

```sh
node scripts/admin-editor.mjs invite account@pelicancove.org administrator
node scripts/admin-editor.mjs invite account@pelicancove.org editor
node scripts/admin-editor.mjs revoke-sessions account@pelicancove.org
node scripts/admin-editor.mjs disable account@pelicancove.org
node scripts/admin-editor.mjs enable account@pelicancove.org
node scripts/admin-editor.mjs reset-identity account@pelicancove.org
```

Enable preserves the bound Google subject and creates no session. Reset identity
is an explicit operator decision for a recreated Google account: it clears the
subject and revokes all sessions; it never enables a disabled editor. Verify
account ownership externally before running it. Emails normalize with trim and
lowercase. New DB inserts/updates enforce normalized emails through a NOT VALID
constraint that leaves legacy rows untouched; legacy mixed-case rows need an
operator-reviewed normalization before their next update.

Callback failures clear the login cookie and redirect to fixed `/admin` message
codes. Page input is never reflected. CSRF cookie lasts twelve hours, not five
minutes. Admin HTML has nonce-only script CSP, same-origin fetch, default-src
none, base-uri/form-action/frame-ancestors none and X-Frame-Options DENY. API
responses disallow framing too. Public CSP remains Task 11 scope.

Addresses above are placeholders, not staff identities. Domain and role validated;
invite creates a new enabled invited row and never overwrites a bound identity.
Duplicate invitation fails closed. Output contains only completion/request ID,
never secrets or account data. Every mutation is audited. No invitation UI.

## Migration and later-stage seams

Additive migration `202612220002_admin_auth` preserves existing editor,
confirmation and content rows. Adds invited timestamp, confirmation creation
 timestamp/index, sessions, login transactions and expiring rate counters. No
chat-turn tables or publication endpoint is added.

Stage 2 must consume confirmation in the same transaction as publication.
`VersionService.publishVersion` currently owns its transaction, so expose a
narrow transaction seam there rather than duplicate publication logic. Internal
publication receipt idempotency must not turn confirmation replay into success.
Stage 3 must reuse `createAdminModel`, usage repository and tool registry, load
fresh capabilities before each tool, and use durable DB turns rather than long
HTTP requests. Human confirmation material must never reach those model tools.

## Parent-review verification

Unmerged auth migration edited in place; no deployed migration history rewritten.
Real OIDC route integration uses PostgreSQL, local RSA signatures, mocked discovery,
token and key transport, real Set-Cookie propagation, requireEditor and sign-out.
Browser probe `node scripts/test-admin-browser.mjs` exercises packaged admin CSP,
button fetch and accessible failure without a production bypass. Full Google
browser redirect is not exercised: browser transport interception does not replace
server-side issuer transport. Real provider acceptance remains an operator gate.

Review tests cover trusted-hop spoofing/malformed chains/IPv6 grouping; noisy client
isolation and authenticated sign-out; normalized invitation; enable/reset; separate
operator target; sampled denials; typed transport failures; safe callback messages;
nonce headers; signed cookie flow; retention and concurrent bucket reset. Session
binding and CSRF verifier returned by requireEditor are non-enumerable server-only
properties, omitted from JSON. Do not explicitly copy them into model input.

Verification totals: 299 tests (root 25, agent 85, web 124, UI 3, DB unit 1,
PostgreSQL 61), plus 30 e2e and browser CSP 6 assertions. Previous 265 increased
by 34; no test removed. Frozen install, build, typecheck, lint, audit, Prisma
validate/generate, fresh migration, current-main upgrade, existing usage upgrade,
import repeat-apply and standalone smoke passed. Supplemental browser and signed
flow tests validate existing assembled behavior, not independent red-first changes.
Owner decisions: choose audit retention; verify trusted proxy chain; schedule bounded
cleanup; verify Google credentials before enabling production admin.

## Final parent-review corrections

IPv4-mapped IPv6 (both dotted and hexadecimal spelling) normalizes to plain IPv4
before rate bucketing; ordinary IPv6 still groups by /64. Regression initially
returned the shared zero-prefix /64 instead of 1.2.3.4, then passed.

The callback now calls `AuthRepository.signIn`: identity acceptance, per-editor
20/minute limit, old-session rotation and new-session creation share one DB
transaction under the editor row lock. Revoke acquires the same lock; reset
already did. Operator mutation ordered after a sign-in revokes that sign-in's
session, including after a replacement account subsequently binds. PostgreSQL
tests use awaited query barriers, not sleeps, to pause identity update while
reset/revoke begin. The two tests initially failed because atomic signIn was
absent. Supplemental limit test proves denied sign-in creates no extra session.

Typed invalid_client/unauthorized_client responses map to unavailable, not expired,
with fixed `provider_configuration` audit reason. No provider body is retained.
Both regressions initially received UNAUTHENTICATED/invalid_claims. CLI validation
paths share one complete usage string, including enable, reset-identity and purge.

Final follow-up gates: frozen install, build4, typecheck9, lint5, tests305
(root25 agent85 web127 UI3 DBunit1 PostgreSQL64), separate PostgreSQL64, e2e30,
audit with no known vulnerabilities, Prisma validate, standalone6 and browser6
passed. Previous299 increased6; no drop. No migration/schema change in this
follow-up; fresh migration still exercised by DB runners. No new dependencies.
Real Google acceptance and full browser OIDC redirect remain unverified.
