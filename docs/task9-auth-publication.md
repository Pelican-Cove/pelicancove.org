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
keyed IP bucket and 20 authenticated operations/minute per editor. Expired
buckets are purged on subsequent requests. Raw IPs never persist. With proxy
trust disabled, clients share a conservative unknown-IP bucket. Set
`ADMIN_TRUST_PROXY=true` only when direct app access is blocked and a trusted
proxy overwrites `x-forwarded-for`; never enable it on an untrusted public socket.
Forwarded host and proto are always ignored. Old login transactions are purged
on new sign-in. Session expiry is authorization, independent of physical cleanup.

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
- `ADMIN_TRUST_PROXY`: false unless trusted-proxy conditions above are met.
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
```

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
