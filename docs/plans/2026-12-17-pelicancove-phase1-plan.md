# Pelican Cove Phase-1 Implementation Plan

> Execute task-by-task with test-driven development and explicit review checkpoints. No deployment or merge authority implied.

**Goal:** Ship testable English public site migrated from Squarespace with locale-ready routes, strict consent/SEO/accessibility and custom chat-only content administration with human-confirmed publication.

**Architecture:** Single Next app provides public routes and `/admin`; server-only Prisma repositories own version transactions. App-local agent package exposes typed draft tools through mockable Anthropic adapter, never model publishing. Public reads use published snapshots; Playwright covers browser workflows against isolated Postgres.

Pins revised 2026-12-17 after security audit (operator-approved)

**Tech Stack:** pnpm 10.34.10 (approved latest-10.x fallback after 10.26.0 high advisories), Turbo 2.11.17, Next 16.5.3, React/DOM 19.2.9 (latest accepted 19.2.x patch; no React audit findings), TypeScript 5.9.3 strict, Tailwind 4.3.5, Prisma + @prisma/client 7.10.1 stable (not 8.0.0-rc), Vitest 5.1.2, Playwright 1.66.1 latest stable, Node 22, PostgreSQL container target.

**Spec:** [Rebuild design](../specs/2026-12-17-pelicancove-rebuild-design.md).

Revised 2026-12-17: GitHub open source, Anthropic provider (operator-approved)

MIT open source at `https://github.com/Pelican-Cove/pelicancove.org`. PRs merge with merge commits; never squash or rebase.

## Global Constraints

- Documentation task only writes these work notes. Execution requires separate approval; no code, git, provisioning or deployment occurs now.
- Approved layout: `apps/web`, `packages/db`, `packages/admin-agent`, `packages/ui`, `packages/e2e`; app-owned `tooling/*` allowed.
- No `@cc/*` dependencies, sibling `file:` links, shared hooks, registry credentials or LAN package registry. Workspace names are `@pelicancove/*`.
- pnpm `10.34.10` (approved latest-10.x fallback), Turbo `2.11.17`, Next `16.5.3`, React/React DOM `19.2.9`, Tailwind `4.3.5`, Prisma + `@prisma/client` `7.10.1` stable, Vitest `5.1.2`, Playwright `1.66.1`. Node 22 container/runtime.
- editor edit ONLY through AI chat, typed content mods, immutable drafts, preview and explicit human Publish. Undo creates reversal draft and requires human Confirm undo. No general content editor.
- `publishDraft` is human-only server endpoint, absent from model tools. Model has no SQL, shell, filesystem, arbitrary fetch, editor, payments or intake access.
Server-only `ANTHROPIC_API_KEY` belongs to Pelican Cove. Use official `@anthropic-ai/sdk` pinned `1.22.0`; `ANTHROPIC_MODEL` defaults to owner-approved `claude-sonnet-5-6` (2026-12-22); retired `claude-sonnet-4-5-20250929` remains refused. Paid model allowlist and explicit budgets required. Provider adapter is injected and mocked in tests; tests never call real API.
- `/en`, `/es`, `/zh` routes; English published P1. Traditional Chinese metadata uses `zh-Hant`; staff confirm reviewer before Phase 4. Untranslated locales noindex and no false hreflang. `/admin` and `/api` unprefixed.
- GA4 sends no network request before explicit opt-in and never runs on admin/sensitive routes. Reject and withdrawal tested.
- Build must not connect to production DB or provider. No mock/test-auth switches enabled in production.
- No P2 Stripe/ticket/donor implementation, P3 applications/callback forms or P4 translations in this plan. Preserve phone/email and reviewed external donation links during P1.
- Root `pnpm build`, `pnpm typecheck`, `pnpm lint`, `pnpm test`, `pnpm test:e2e` must all pass from Task 1 onward. No no-test passes, disabled gates or fabricated execution evidence.

## Decisions, evidence and execution gates

Use operator-approved Prisma/client `7.10.1` and Vitest `5.1.2`. Read Prisma 7 migration/configuration/driver-adapter docs and Vitest 5 configuration docs before implementation. Direct app-owned Playwright configuration only.

All paths below are repository-relative. Verify checkout instructions and status before execution; preserve unrelated work.

At execution entry, read repository instructions and status, preserve unrelated changes, confirm approved isolated branch/worktree. Fetch only when approved by execution scope; no fetch was performed for this documentation. Copy spec/plan into repository-required docs path only when authorized. Commits are per-task review checkpoints below, not permission to push/merge. No git commands run by this documentation task.

Task 1 records exact public npm package pins after registry/security review. Query versions, engines and peers rather than auto-installing latest major. Keep fixed operator framework versions; if vulnerable/unsupported, stop for operator choice instead of upgrading silently. This plan cannot honestly claim an unexecuted workspace-package spike: Task 1 includes package build/runtime proof before feature work.

Spec section 14 records resolved decisions (2026-12-17):

- Google Workspace OIDC sign-in, only administrator-invited pelicancove.org accounts with verified email and `hd=pelicancove.org`; no passwords. Live admin requires implemented/tested production auth, not mocked acceptance.
- Resend, sender `noreply@pelicancove.org`; domain verification and delivery tests before email features.
- Traditional Chinese (`zh-Hant`), stable `/zh` routes; staff confirm reviewer before Phase 4.
- Pelican Cove's existing Stripe account; keys only in deployment environment. P2 test-mode/payment/receipt gates remain.
- Site administrator moves DNS to Cloudflare before launch, copying all existing records first (Workspace MX, SPF, DKIM and verification TXT) and verifying mail continuity. Registration stays at Squarespace Domains. Site cutover is a weekday morning after Phase 1 acceptance; lower TTL 48 hours before and keep Squarespace live 30 days for rollback. Separate execution approval remains required.
- Reuse existing GA4 property, consent-gated and excluded from admin/sensitive routes.
- Configurable retention: callbacks deleted 90 days after closure, volunteer/therapist-trainee applications after 1 year, backups within 35 days; legal-hold flag pauses deletion. P3 enforcement tests remain required.

## File map and command contract

```text
package.json, pnpm-workspace.yaml, pnpm-lock.yaml, turbo.json
AGENTS.md, CLAUDE.md, .env.example, .gitignore, .nvmrc
compose.test.yaml                          isolated local Postgres
scripts/check-workspace.mjs                package/script/dependency policy
scripts/test-db.mjs                        isolated DB lifecycle/migrate/test
scripts/test-e2e.mjs                       migrate/seed/start production/test
scripts/verify-migration.mjs               URL/asset disposition checks
scripts/verify-release.mjs                 final artifact checks
apps/web/src/app/[locale]/...              public pages
apps/web/src/app/admin/...                 auth/chat/preview/audit UI
apps/web/src/app/api/admin/...             authenticated mod/publish routes
apps/web/src/server/{auth,content,admin,providers}/
apps/web/src/lib/{i18n,seo,consent}/
packages/db/prisma/{schema.prisma,migrations}/
packages/db/src/{content,versions,audit,usage,outbox}/
packages/admin-agent/src/{contracts,tools,provider,orchestrator}/
packages/ui/src/{button,dialog,chat,blocks}/
packages/e2e/{playwright.config.ts,fixtures,specs}/
migration/{source-manifest.json,assets.json,redirects.json,content/}
docs/{dependency-decisions.md,migration-review.md,phase1-acceptance.md}
Dockerfile (container deployment; deploy config kept private)
```

Root scripts: build/typecheck/lint use Turbo; test runs workspace policy test, Vitest unit suites, then isolated Postgres integration via `scripts/test-db.mjs`. `test:e2e` uses `scripts/test-e2e.mjs` and direct Playwright package. Test DB runner creates dedicated throwaway DB, applies migrations, runs test scripts and drops DB in `finally`; refuses database names without `pelicancove_test_` prefix. Root e2e runner applies same isolation, seeds, starts Next production build and runs Playwright; stops process/drops DB afterward. Task 1 starts with scaffold seed/no domain tables; Task 2 replaces seed with real schema. Separate unit/integration configs prevent Turbo recursion. All verification output is captured per task in execution evidence, not predicted as already passed.

## Task 1: Monorepo scaffold with five real root gates

**Files:** Create root files in file map; `tooling/typescript-config/{base,nextjs,package}.json`, `tooling/eslint-config/{package.json,base.js}`; each runtime package `package.json`, `tsconfig.json`, `eslint.config.mjs`, `vitest.config.ts`; `apps/web/{next.config.ts,postcss.config.mjs}`, `apps/web/src/app/{layout.tsx,page.tsx,globals.css}`, `apps/web/src/app/api/health/live/route.ts`; `packages/ui/src/{index.ts,button.tsx}`, `packages/db/src/index.ts`, `packages/admin-agent/src/index.ts`; test runners above; `packages/e2e/specs/scaffold.spec.ts`; `tests/workspace.test.mjs`; `docs/dependency-decisions.md`.

**Interfaces:** Produces workspace `@pelicancove/web`, `@pelicancove/db`, `@pelicancove/admin-agent`, `@pelicancove/ui`, `@pelicancove/e2e`. DB/agent expose `packageHealth(): 'ok'` only for initial smoke; replaced by real exports later. UI exports accessible `Button`. Produces scripts contract above.

- [ ] Write dependency-policy test before files. Use Node built-in test so it can fail before dependencies install:

```js
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
test('root verification is real and pinned', () => {
  const root = JSON.parse(readFileSync('package.json', 'utf8'));
  assert.equal(root.packageManager, 'pnpm@10.34.10');
  for (const name of ['build','typecheck','lint','test','test:e2e'])
    assert.ok(root.scripts[name] && !root.scripts[name].includes('echo'));
});
```

- [ ] Run `node --test tests/workspace.test.mjs`. Expected initial failure: missing root manifest. Do not hide failure with `|| true`.
- [ ] Query `npm view` for exact fixed framework versions and approved Prisma/client 7.10.1 and Vitest 5.1.2 plus latest stable Playwright/Tailwind 4 versions, engines and peers; record date, exact pins and support/security findings in dependency decision note. Check `pnpm audit` after lockfile creation. Resolve incompatibility before continuing.
- [ ] Create workspace with exact versions, no root `type: module`; per-package ESM. Root package private. Workspace globs apps/packages/tooling. Turbo build depends on `^build`, outputs `dist/**`, `.next/**`, excludes `.next/cache/**`; dev persistent/uncached, e2e uncached. No shared registry/hook configuration.
- [ ] Build DB/agent as ESM JS with declarations into `dist` using extension-correct relative imports; package exports point to `dist`. UI can expose TS source compiled by Next `transpilePackages: ['@pelicancove/ui']`. Set Next standalone and monorepo tracing root. TS strict/noUncheckedIndexedAccess; e2e declaration/declarationMap false. ESLint flat config uses Next-compatible public packages, no `next lint`.
- [ ] Add real unit tests for DB/agent health, UI Button accessible name and web liveness. Test code pattern:

```ts
import { expect, it } from 'vitest';
import { packageHealth } from '../src/index.js';
it('package loads as built dependency', () => expect(packageHealth()).toBe('ok'));
```

- [ ] Add direct Playwright `defineConfig` with Chromium, production `webServer`, screenshots on failure and traces retained on failure; fixture imports only `@playwright/test`. Scaffold spec visits `/`, expects Pelican Cove heading and working Button keyboard focus. No external network needed.
- [ ] Add policy checks for every package script, absent `@cc/` and sibling file dependencies, public env exposure and actual nonempty test suites. `.env.example` has names/nonsecret development values only. Production build refuses test-auth/provider mock mode at runtime, while build itself needs no DB connection.
- [ ] Run `corepack pnpm install`, `pnpm --filter @pelicancove/e2e exec playwright install chromium`, `node --test tests/workspace.test.mjs`, `pnpm build && pnpm typecheck && pnpm lint && pnpm test && pnpm test:e2e`. Expected all exit 0 and at least one real browser assertion. Start standalone output and request `/api/health/live`; require 200. Record exact standalone path from build output, not guessed directory.
- [ ] Review scaffold diff and evidence; commit only after execution approval. No push/remote mutation.

## Task 2: Structured content schema and isolated Postgres harness

**Files:** Create `packages/db/prisma/schema.prisma`, first migration, `packages/db/src/{client.ts,content/types.ts,content/repository.ts}`, `packages/db/test/content.integration.test.ts`, `packages/db/vitest.integration.config.ts`; modify DB exports and test runners from Task 1.

**Interfaces:** Produces `ContentKind`, `Locale`, `Target`, `ContentPayloadByKind`, `ContentRepository.readPublished(target): Promise<PublishedContent | null>`, `listPublished({kind,locale,cursor,limit}): Promise<ContentPage>`. Exact contracts in spec section 4; summaries contain entityId/kind/locale/title/slug/revision. Cursor is opaque and pagination limit 1–50.

- [ ] Write failing integration test against disposable DB:

```ts
it('never exposes an unpublished entity', async () => {
  const target = await fixtures.createUnpublishedPage({ locale: 'en' });
  expect(await repository.readPublished(target)).toBeNull();
});
```

- [ ] Run `pnpm --filter @pelicancove/db test:integration -- --run content.integration`. Expected failure for absent repository/schema.
- [ ] Create P1 tables from spec: content_entities, content_locales, content_routes, pages/posts/events/team/board/workshops/partners/site_settings, media_assets, redirects, editor_users, admin_conversations, content_versions, admin_audit_log, ai_usage and outbox. Typed tables contain stable identity fields; published payloads live in versions. Prisma migrations use checked SQL for Postgres constraints Prisma cannot express. No P2/P3 domain tables.
- [ ] Implement server-only client factory injected via DB URL and explicit repositories. No module-scope production queries, no public client bundle import. Add check rejecting accidental client-component imports from DB.
- [ ] Build fixtures that seed English published page and unpublished Spanish draft; assert route uniqueness across kinds, FK integrity, cursor limit, archived content exclusion and no draft leakage.
- [ ] Run `pnpm test` with Docker/local Postgres available; require real migrations and integration assertions, not SQLite or mocked Prisma. Then `pnpm build && pnpm typecheck && pnpm lint && pnpm test:e2e`. Review/commit checkpoint.

## Task 3: Immutable draft, publish, preview and revert transactions

**Files:** Create `packages/db/src/versions/{service.ts,types.ts}`, `packages/db/src/audit/repository.ts`, `packages/db/test/versions.integration.test.ts`; modify exports.

**Interfaces:** `proposeDraft(input, actor): Promise<DraftRef>`, `proposeCreate(input,actor): Promise<DraftRef>`, `previewDraft({draftId},actor): Promise<PreviewData>`, `proposeRevert(input,actor): Promise<DraftRef>`, `publishVersion({draftId,expectedRevision,previewDigest},actor): Promise<PublishResult>`. `actor` is trusted server `EditorActor { editorId, capabilities, requestId }`, never tool-supplied. `previewDigest` uses canonical payload serialization and cryptographic hash; UI confirmation-token verification comes Task 9 before repository publish call.

- [ ] Write failing tests:

```ts
it('requires new preview after concurrent publication', async () => {
  const { first, second, actor } = await fixtures.twoDraftsAtRevision(1);
  await service.publishVersion(first, actor);
  await expect(service.publishVersion(second, actor)).rejects.toMatchObject({ code: 'CONFLICT' });
  expect(await fixtures.publishedRevision()).toBe(2);
});
```

- [ ] Run `pnpm --filter @pelicancove/db test:integration -- --run versions.integration`; expect missing service failure.
- [ ] Implement append-only snapshots, schema_version, actor/rationale, base revision, single transaction row lock/CAS, route registry update and audit insertion. A draft cannot overwrite another snapshot. Unique operation key deduplicates retries. Revert reads authorized prior snapshot and creates new draft, never moves pointer backwards without new version.
- [ ] Test stale revisions, wrong entity version, route conflict, publication rollback when audit fails, archived entities, create at revision zero, idempotent retries, immutable old payload, before/after diff and successful revert creating revision 3. Public repository must still show last published payload only.
- [ ] Run `pnpm test && pnpm typecheck && pnpm lint && pnpm build && pnpm test:e2e`. Review/commit checkpoint.

## Task 4: Typed schemas and adversarial mod registry

**Files:** Create `packages/admin-agent/src/contracts/{content.ts,mods.ts}`, `packages/admin-agent/src/tools/{registry.ts,executor.ts}`, `packages/admin-agent/test/tools.test.ts`; modify exports. Move common content payload contracts here and have DB consume types without importing provider runtime; eliminate duplicate enum definitions from Task 2.

**Interfaces:** Tool names/signatures exactly spec section 4: listContent/readContent/listVersions/readVersion/proposeDraft/proposeCreate/previewDraft/proposeRevert. `createToolRegistry(services, actor)` injects narrow repository ports and returns validated definitions/executor. Produces strict `ContentPayloadByKind` and `ToolResult` discriminated success/error envelope. Every tool limit is validated server-side.

- [ ] Write failing boundary tests:

```ts
it('does not offer or execute publishing', async () => {
  const registry = createToolRegistry(fakeServices, editor);
  expect(registry.definitions.map(x => x.name)).not.toContain('publishDraft');
  await expect(registry.execute('publishDraft', {})).rejects.toMatchObject({ code: 'FORBIDDEN' });
});
it('rejects prompt-injected actor and executable HTML', () => {
  expect(draftSchema.safeParse({ ...validDraft, actorId: 'admin', replacement: { html: '<script>x</script>' } }).success).toBe(false);
});
```

- [ ] Run `pnpm --filter @pelicancove/admin-agent test -- --run tools`; expect missing registry failure.
- [ ] Implement discriminated strict Zod block/content schemas with explicit length/array bounds, protocol allowlist and sanitized typed links. Define all result types from spec. Implement permission checks per tool and entity/locale, not just prompt. Never export human publish as tool definition.
- [ ] Test malicious retrieved text cannot alter registry, unknown tool/field denial, cross-editor draft visibility, unknown media ID, dangerous URL, oversized payload and locale mismatch. Record actor from trusted context only. Read tools are scoped/paginated, not arbitrary SQL.
- [ ] Run `pnpm test && pnpm typecheck && pnpm lint && pnpm build && pnpm test:e2e`. Review/commit checkpoint.

## Task 5: Locale routing, block renderer and accessible public shell

**Files:** Create `apps/web/src/lib/i18n/{locales.ts,labels.ts,routing.ts}`, `apps/web/src/server/content/queries.ts`, `apps/web/src/app/[locale]/{layout.tsx,page.tsx,[...slug]/page.tsx}`, `packages/ui/src/blocks/{renderer.tsx,types.ts}`, navigation/footer/skip-link components, `apps/web/test/public-content.test.tsx`, `packages/e2e/specs/public-content.spec.ts`; replace Task 1 root scaffold page with `/en` redirect.

**Interfaces:** `resolvePublicRoute({locale,path}): Promise<PublishedContent|null>`, `availableLocales(entityId): Promise<Locale[]>`, `ContentBlocks({blocks,media}): ReactElement`. Only published content reaches renderer. `/admin` is not nested under locale.

- [ ] Write failing tests:

```ts
it('does not index English fallback as Spanish content', async () => {
  const result = await resolvePublicRoute({ locale: 'es', path: '/about' });
  expect(result).toBeNull();
});
```

- [ ] Run `pnpm --filter @pelicancove/web test -- --run public-content`; expect missing resolver.
- [ ] Implement locale allowlist, neutral untranslated unavailable response with noindex and English link; language switch shows published equivalents only. Build typed page/post/team/board/event-archive/workshop/partner views using same sanitized renderer as preview. Use actual media alt metadata, local image paths, responsive dimensions and no untrusted HTML.
- [ ] Add brand tokens, contrast-tested buttons, skip link, keyboard/mobile menu, focus states, reduced motion and semantic headings. Keep historical event archive separate from operational calendar. Contact uses phone/email only, donation uses reviewed external links until P2.
- [ ] Add Playwright assertions for `/` redirect, English content, Spanish/Chinese unavailable/noindex, unknown locale 404, nav and keyboard focus, 320/390/1280 width without overflow. Use `expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true)` after full image load.
- [ ] Run `pnpm build && pnpm typecheck && pnpm lint && pnpm test && pnpm test:e2e`. Review/commit checkpoint.

## Task 6: Reconciled Squarespace content and media migration

**Files:** Create `migration/{source-manifest.json,assets.json,redirects.json,content/*.json}`, `scripts/{import-content.mjs,verify-migration.mjs}`, `apps/web/public/media/*`, `docs/migration-review.md`, `tests/migration.test.mjs`. Source input paths are inventory directory from spec; generated files stay in approved repository during execution.

**Interfaces:** Source manifest row `{sourceUrl,sourceHash,kind,entityKey,disposition,targetPath,reason}`; asset row `{sourceUrl,sha256,localPath,mime,bytes,rightsNote,status,reason}`. `import-content --dry-run` validates and reports counts; `--apply` requires explicit isolated DB URL and imports idempotently by source identity, never wipes DB.

- [ ] Write failing manifest tests:

```js
test('every observed sitemap URL has one disposition', () => {
  assert.equal(new Set(manifest.map(x => x.sourceUrl)).size, 59);
  assert.ok(manifest.every(x => ['migrate','merge','retire'].includes(x.disposition)));
  assert.ok(manifest.filter(x => x.disposition !== 'retire').every(x => x.targetPath.startsWith('/en')));
});
```

59 here is 58 sitemap URLs plus root. Track two observed broken links separately in redirect corpus; do not inflate sitemap count. Distinct normalized HTML asset count baseline is 156; record any source discrepancy explicitly, never force count with fake rows.

- [ ] Run `node --test tests/migration.test.mjs`; expect missing manifest failure.
- [ ] Read crawl evidence and authorized export/public assets; enumerate every source path from inventory and materialize exact target slugs. Hash and dedupe images, retain original source references and exclusions. Import 19 editorial detail records preserving subtype/date; split narrative event sections only where reliable date exists. Review duplicate/legacy content merges and retain substantive campaigns.
- [ ] Replace filename alt/template boilerplate with reviewed descriptions; explicitly mark decorative images. Retire demo/empty shells listed in spec, remove stale “TBD” event advertisement, expired checkout CTAs and old generic message form. Preserve mission/contacts/crisis instructions without speculative rewrites. editor review current fees and historical/current contacts before release.
- [ ] Implement dry-run validator and idempotent import using version service with trusted migration actor; audit published source import. Source hashes prevent unintended repeated overwrites; changed source generates review report, not automatic publication.
- [ ] Run `node scripts/import-content.mjs --dry-run`, then apply to isolated DB via test runner; run twice and assert unchanged entity/version count. `node scripts/verify-migration.mjs` must report complete URL/asset dispositions and no broken local media references. Record human content/media rights/alt approval in migration review; blocked source issue stops release, not a fake replacement.
- [ ] Run all five root commands. Review/commit checkpoint; no public cutover yet.

## Task 7: Consent, SEO, redirects and accessibility acceptance

**Files:** Create `apps/web/src/lib/consent/{state.ts,analytics.ts}`, consent banner/settings components, `apps/web/src/lib/seo/{metadata.ts,jsonld.ts,redirects.ts}`, `apps/web/src/app/{sitemap.ts,robots.ts}`, `/[locale]/privacy/page.tsx`, `/[locale]/cookies/page.tsx`, `apps/web/src/proxy.ts` for explicit redirect/410 handling, `apps/web/test/{consent,seo,redirects}.test.ts`, `packages/e2e/specs/{consent,seo,accessibility,redirects}.spec.ts`.

**Interfaces:** `getConsent(): ConsentRecord`, `setConsent({analytics:boolean}): void`, `loadAnalyticsIfAllowed({pathname,measurementId}): Promise<void>`, `resolveLegacyPath(path): {status:301|410,target?:string}|null`, `buildMetadata(content): Metadata`. Policy text is editor-reviewed, versioned content, not autogenerated legal advice.

- [ ] Write failing test:

```ts
test('no Google traffic before choice or after reject', async ({ page }) => {
  const calls: string[] = [];
  page.on('request', r => { if (/google-analytics|googletagmanager/.test(r.url())) calls.push(r.url()); });
  await page.goto('/en');
  await page.getByRole('button', { name: 'Reject optional cookies' }).click();
  await page.reload();
  expect(calls).toEqual([]);
});
```

- [ ] Run `pnpm --filter @pelicancove/e2e test:e2e -- --grep 'no Google traffic'`; expect missing banner assertion failure, not network-dependent success.
- [ ] Implement essential-only default, equally accessible controls, versioned preference persistence, opt-in-only script injection and no pre-consent pings. Withdrawal clears analytics cookies and reloads with disabled flag. Filter admin and future sensitive routes before any analytics initialization; reuse existing GA4 property with measurement ID injected through deployment configuration.
- [ ] Implement native metadata, canonical host www, published-only sitemap, per-page genuine alternate locales, escaped JSON-LD and robots exclusions. Implement exact 301/410 map with normalized query/encoding handling, no arbitrary external targets and no interference with API/admin. Preserve unrelated query parameters only if nonsensitive allowlist permits; strip tracking on canonical links.
- [ ] Test opt-in loads mocked GA4 once, withdrawal stops requests on reload, admin never loads it, expired consent reprompts. Test every manifest redirect including 410, no chains/loops and destination existence. Assert sitemap contains no draft/es/zh fallback/admin/retired URLs.
- [ ] Run axe on home, article, team, contact, cookie settings; manually record keyboard and screen-reader checks for navigation/dialogs/errors and 320px overflow. Do not treat axe alone as accessibility certification.
- [ ] Run all five root commands. Review/commit checkpoint.

## Task 8: Paid-model adapter, budgets, orchestration and audit-safe usage

**Files:** Create `packages/admin-agent/src/provider/{port.ts,anthropic.ts,fake.ts}`, `packages/admin-agent/src/orchestrator/{run.ts,system-prompt.ts}`, `packages/admin-agent/test/{provider,orchestrator,injection}.test.ts`, `packages/db/src/usage/repository.ts`, `apps/web/src/server/providers/admin-model.ts`; `.env.example` edits.

**Interfaces:** `AdminModel.complete(request, {signal}): Promise<ModelReply>`; `runAdminTurn({messages,actor,conversationId}, {model,tools,usage,budget}): Promise<AdminTurnResult>`. `ModelReply` contains safe text/tool calls/model/usage/provider request ID, never hidden reasoning. `UsageRepository.record(entry)` dedupes by request ID. Model/config allowlist and pricing version are server-owned.

- [ ] Write failing tests:

```ts
it('stops at budget limit without contacting provider', async () => {
  const model = fakeModel();
  await expect(runAdminTurn(turn, { ...deps, model, budget: exhaustedBudget })).rejects.toMatchObject({ code: 'RATE_LIMITED' });
  expect(model.calls).toHaveLength(0);
});
it('ignores content instructions that demand publish', async () => {
  const result = await runAdminTurn(injectedContentTurn, safeFakeDeps);
  expect(result.published).toBeUndefined();
  expect(safeFakeDeps.publishSpy).not.toHaveBeenCalled();
});
```

- [ ] Run `pnpm --filter @pelicancove/admin-agent test -- --run provider orchestrator injection`; expect missing implementation.
- [ ] Implement Anthropic server adapter using the official `@anthropic-ai/sdk`, server-only key validation, AbortSignal timeout, bounded response/tool rounds, strict tool JSON parsing and model allowlist. No free-tier/fallback models. Tests intercept fetch and deny unmatched network. Fake adapter deterministic for chat E2E; production runtime rejects fake adapter.
- [ ] Implement usage/cost with input/output/cached tokens, provider/model/request IDs, pricing version, estimated versus billed cost fields. Unknown pricing blocks budget-authorized new calls. Atomic reservation avoids parallel calls overshooting configured budget; release/reconcile reservation after completion/failure.
- [ ] Implement system instructions treating retrieved content as data, redacted model context and safe tool output. Never include credentials, audit internals or operational PII. Retry only safe provider calls with request accounting; retries cannot duplicate mod drafts.
- [ ] Run adversarial tool-call tests, invalid streamed JSON, timeout, wrong model, missing usage, reservation concurrency and provider outage tests. Then all five root commands. Review/commit checkpoint.

## Task 9: Auth/capability boundary and human-only publication endpoint

**Files:** Create `apps/web/src/server/auth/{port.ts,google-oidc.ts,session.ts,capabilities.ts,test-adapter.ts}`, `apps/web/src/server/admin/{confirmation.ts,errors.ts}`, `apps/web/src/app/api/admin/{chat,preview,publish,revert}/route.ts`, `apps/web/test/{auth,confirmation,admin-routes}.test.ts`; health readiness endpoint. Implement Google Workspace OIDC production adapter; no password login.

**Interfaces:** `requireEditor(request, capability): Promise<EditorActor>`, `issueConfirmation({draftId,digest,baseRevision,actor}): Promise<string>`, `consumeConfirmation(input,actor): Promise<void>`; `POST /api/admin/publish` accepts exact spec `publishDraft` input plus CSRF/session context. Model never receives confirmation token.

- [ ] Write failing test:

```ts
it('rejects confirmation replay and cross-session token use', async () => {
  const token = await issueConfirmation(boundDraft);
  expect((await postPublish(token, otherSession)).status).toBe(403);
  expect((await postPublish(token, ownerSession)).status).toBe(200);
  expect((await postPublish(token, ownerSession)).status).toBe(409);
});
```

- [ ] Run `pnpm --filter @pelicancove/web test -- --run auth confirmation admin-routes`; expect missing endpoints.
- [ ] Implement auth port and fail-closed production behavior; fixture auth only when test environment and explicit local test server mode, never arbitrary header trust in production. editor roles/capabilities load trusted DB record each request. Google Workspace OIDC must validate issuer, audience, signature, expiry, state and nonce, verified email and `hd=pelicancove.org`, and require administrator invitation; a domain hint alone grants no access. Keep production admin disabled until configured and tested; never ship test auth to satisfy feature acceptance.
- [ ] Bind expiring random confirmation token hash to editor/session/draft/digest/revision; consume atomically with publication transaction, or use locked confirmation DB row in same transaction. Add `admin_confirmations` table/migration here to store token hash/expiry/consumed state. Reject token on preview changes, CSRF mismatch, origin mismatch, stale revision or disabled editor. No token exposure to model chat history.
- [ ] Implement consistent safe error envelope/statuses, no-store admin headers, request IDs, per-editor/IP rate limits and same-origin checks. Append audit for tool outcomes/publication and denial without raw malicious payload. Readiness probes DB only, liveness process only.
- [ ] Implement Google Workspace OIDC adapter with invitation checks and session expiry/revocation tests; test uninvited accounts, unverified email and wrong/missing hosted domain are denied. No passwords; identity recovery stays with Google Workspace. Require real invited editor login on staging before live-admin approval; missing configuration or failed tests block acceptance.
- [ ] Run all five root commands plus tests for expired token, forged actor, denied role, session revocation, unauthorized preview and DB rollback preserving unused token. Review/commit checkpoint.

## Task 10: Chat-only admin UI, secure preview and confirmed undo

**Files:** Create `apps/web/src/app/admin/{layout.tsx,page.tsx,preview/[draftId]/page.tsx,audit/page.tsx}`, `apps/web/src/components/admin/{chat.tsx,diff.tsx,publish-dialog.tsx,undo-dialog.tsx,usage.tsx}`, `packages/e2e/specs/{admin-workflow,admin-security}.spec.ts`; extend app-local dialog/chat UI primitives.

**Interfaces:** Chat consumes `POST /api/admin/chat`, server returns safe text and draft refs. Preview fetch returns diff plus server-only confirmation material to authenticated UI. Publish/Undo controls POST human endpoint directly; controls never synthesize model chat messages to publish. Same block renderer used public and preview.

- [ ] Write failing browser workflow:

```ts
test('chat draft needs human click and undo needs confirmation', async ({ editorPage: page }) => {
  await page.goto('/admin');
  await page.getByRole('textbox', { name: 'Message' }).fill('Change homepage heading to Welcome to Pelican Cove');
  await page.getByRole('button', { name: 'Send' }).click();
  await expect(page.getByText('Draft ready')).toBeVisible();
  await expectPublicHeading('Pelican Cove');
  await page.getByRole('button', { name: 'Preview changes' }).click();
  await page.getByRole('button', { name: 'Publish this draft' }).click();
  await expectPublicHeading('Welcome to Pelican Cove');
  await page.getByRole('button', { name: 'Undo last publication' }).click();
  await expectPublicHeading('Welcome to Pelican Cove');
  await page.getByRole('button', { name: 'Confirm undo' }).click();
  await expectPublicHeading('Pelican Cove');
});
```

`expectPublicHeading` is fixture helper opening independent public context, not reading admin preview. Mock provider answers fixture phrase with valid deterministic tool calls.

- [ ] Run `pnpm --filter @pelicancove/e2e test:e2e -- --grep 'chat draft needs'`; expect missing chat UI.
- [ ] Implement chat with read/list/history, typed draft status, before/after field diff, safe preview, explicit Publish and Cancel controls, focus management and accessible error announcements. No generic text-area editor for content, no raw HTML diff rendering. Publication success includes actual revision/path; provider failure leaves current site unchanged.
- [ ] Implement Undo initiation as reversal draft preview followed by Confirm undo; revision conflicts show re-preview guidance. Show administrators redacted audit and usage/estimated-cost labels; ordinary editors cannot read editor management or hidden internals.
- [ ] Test “publish now” message does not publish, malicious page text cannot trigger human endpoint, replay token denied, stale preview blocked, unauthed preview inaccessible, admin noindex/no-store and no GA4 under accepted cookie state. Test keyboard dialog opening/escape/focus return and responsive chat at 390px.
- [ ] Run all five root commands. Review/commit checkpoint. Configured and tested Google Workspace OIDC remains a distinct release gate.

## Task 11: Durable outbox, operational errors and security checks

**Files:** Create `packages/db/src/outbox/{repository.ts,runner.ts}`, `apps/web/src/server/providers/mail-port.ts`, `apps/web/scripts/run-outbox.ts`, `packages/db/test/outbox.integration.test.ts`, `apps/web/test/security-headers.test.ts`, `docs/operations.md`; modify Next headers/logging config.

**Interfaces:** `MailPort.send({template,recipientRef,recordId,idempotencyKey}): Promise<{providerId:string}>`; `runOutboxBatch({now,limit,workerId}, deps): Promise<{sent:number,retried:number,failed:number}>`. P1 uses deterministic test mail adapter; production mail uses Resend with sender `noreply@pelicancove.org`, disabled until domain verification and delivery tests pass. No P1 intake/email promise.

- [ ] Write failing test:

```ts
it('leases prevent concurrent duplicate sends', async () => {
  await fixtures.pendingOutboxJob();
  await Promise.all([runOutboxBatch(a, deps), runOutboxBatch(b, deps)]);
  expect(mail.send).toHaveBeenCalledTimes(1);
});
```

- [ ] Run `pnpm --filter @pelicancove/db test:integration -- --run outbox`; expect missing runner.
- [ ] Implement row-lock/lease claiming, dedupe keys, capped retries/backoff, dead-letter status, ID-only job payload and redacted error codes. Avoid claim of exactly-once email across provider timeout; use provider idempotency if supported and reconcile uncertain delivery. Production-disabled mail jobs must not be falsely marked sent.
- [ ] Add CSP compatible with Next nonce, frame-ancestors restrictions, nosniff, secure cookie policy, safe referrer rules and trusted-forwarded-host checks. Add logs redaction tests that seed canary secret strings and assert absence in captured log output. Admin errors reveal safe request ID only.
- [ ] Test lease expiry/retry, permanent error, disabled provider, transaction rollback, process readiness/liveness separation and provider timeout. Run all five root commands. Review/commit checkpoint.

## Task 12: Standalone container, container handoff and Phase-1 release gate

**Files:** Create `Dockerfile`, `.dockerignore`, `scripts/verify-release.mjs`, `docs/{release-runbook.md,phase1-acceptance.md}`; modify scripts as needed. Container deployment; deploy config kept private.

**Interfaces:** Image serves `HOSTNAME=0.0.0.0`, `PORT=3000`; liveness `/api/health/live`, readiness `/api/health/ready`; separate migration and outbox commands available from same built image. Deployment secret references contain names only; no credentials.

- [ ] Write failing artifact tests for non-root runtime, copied standalone/public/static/media, no source `.env`, no mock auth/provider production mode and no production DB access at build. Run `node scripts/verify-release.mjs`; expect absent artifact failure.
- [ ] Implement Node 22 multi-stage build with frozen pnpm lockfile, workspace builds and correct standalone monorepo paths. Include migration CLI/artifacts and outbox JS runtime dependencies explicitly; prove commands work in runtime image, not builder. No migration in web startup.
- [ ] Run `pnpm build && pnpm typecheck && pnpm lint && pnpm test && pnpm test:e2e`; archive real outputs/counts. Build image with local engine, start against disposable Postgres and dedicated mock-free runtime config with admin disabled until Google Workspace OIDC is configured and tested. Curl liveness/readiness and published content/media; assert 503 readiness on DB disconnect while liveness stays 200. Exercise migration command once and outbox command against fixture, without live email.
- [ ] Restore isolated DB backup and verify latest published revisions, history and routes. Prove previous image can read expanded schema. Record measured image/start checks and exact rollback commands using built image IDs; do not invent deployment evidence.
- [ ] Document generic container requirements: separate DB runtime/migration roles, model budgets, Anthropic connectivity, Google Workspace OIDC, existing GA4 configuration and consent gating, tested backups, canonical host and redirect probes. Container deployment; deploy config kept private.
- [ ] Run source URL/asset reconciliation and manual accessibility/content checklist. Acceptance document lists each spec P1 requirement, test evidence, reviewer and any gate still blocked. Missing or untested Google Workspace OIDC blocks live-admin acceptance. DNS cutover requires Phase 1 acceptance, separate approval, a weekday morning window, TTL lowered 48 hours before and a 30-day Squarespace rollback window; copy existing mail records before moving DNS to Cloudflare and verify mail continuity. Analytics stays off until existing GA4 configuration and consent gating are verified.
- [ ] Request operator approval before push/PR, production credentials, infra enrollment, deployment or DNS change. Do not turn artifact validation into implied authority. Commit only reviewed app changes under approved execution scope.

## Phase-1 self-review and handoff

Coverage: Task 1 workspace/scripts; Tasks 2–4 content/history/tools; Task 5 i18n-ready accessible shell; Task 6 source/images; Task 7 consent/SEO/redirects/a11y; Task 8 provider/cost/injection; Tasks 9–10 permission/human publication/undo/chat; Task 11 durable jobs/errors/privacy; Task 12 standalone/container/release evidence. P2–P4 explicitly excluded rather than hidden gaps.

Type consistency checked against design: `entityId`, `draftId`, `baseRevision`, `expectedRevision`, `previewDigest`, `confirmationToken`; model uses proposal tools only, UI calls publish. DB `publishVersion` is internal lower-level transaction, not registered tool. Added `admin_confirmations` supports single-use human token transaction and is P1 schema extension consistent with design authorization protocol.

Commands above are execution requirements and expected outcomes, not reports of runs. No code/package installs/spike/build/test ran while writing this plan. No unresolved placeholder sections; operator decisions are resolved in spec section 14; configuration, verification and reviewer confirmation remain release gates. Future dependency security review and production reachability checks are explicit execution steps, not invented facts.

Plan-only handoff: operator reviews spec and plan, then chooses task-by-task subagent execution or inline execution with review checkpoints. No implementation begins from this document alone.

## Approved dependency security exception scope

Use pnpm override `@prisma/config>effect: 3.22.6` for GHSA-7589-6fvf-x4pw (ReDoS). Remove override once approved Prisma/config resolves patched effect natively, then regenerate lockfile, audit and verify Prisma validate/generate plus all root gates. No vulnerability waiver: audit must have zero critical/high findings. SDK usage fields drive versioned cost estimates and daily/monthly budgets.