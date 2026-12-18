# AGENTS.md

Guidance for humans and coding agents working in this repository.

## Project

Website for Pelican Cove Counseling Center (pelicancove.org). Open source, MIT license.
Design spec: `docs/specs/2026-12-17-pelicancove-rebuild-design.md`.
Phase 1 plan: `docs/plans/2026-12-17-pelicancove-phase1-plan.md`.

## Code layout

pnpm workspace + Turborepo monorepo:

- `apps/web` — Next.js site (public pages, chat-only admin, API routes)
- `packages/db` — Prisma schema, client, content/version helpers
- `packages/admin-agent` — AI admin assistant: typed mod registry, Anthropic SDK adapter (mockable)
- `packages/ui` — app-local UI components
- `packages/e2e` — Playwright config and end-to-end specs

No shared external component libraries (`@cc/*` or similar). Keep UI, e2e config, utils and SEO tooling local to this repo.

## Verify before every commit

Run from the repo root; all must pass:

```sh
pnpm install --frozen-lockfile
pnpm build
pnpm typecheck
pnpm lint
pnpm test
pnpm test:e2e
pnpm audit --audit-level high
```

Tests never call the real Anthropic API; use the mocked provider.

## Pinned versions

Exact pins, no ranges: Next 16.5.3, React/React DOM 19.2.9, Turbo 2.11.17, pnpm 10.34.10,
Vitest 5.1.2, Prisma + @prisma/client 7.10.1, Tailwind CSS 4.3.5, Playwright 1.66.1,
TypeScript 5.9.3, @anthropic-ai/sdk 1.22.0.

Dependency rules:

- Any version change needs a clean `pnpm audit --audit-level high` (0 critical/high).
- No silent minor/major bumps; record version changes and the reason in the plan.
- Install with lifecycle scripts disabled unless a package is explicitly allow-listed.

### Security override

`@prisma/config>effect` is overridden to `3.22.6` (scoped to `@prisma/config` only).
Reason: advisory GHSA-7589-6fvf-x4pw (ReDoS) affects `effect <=3.22.0`; Prisma 7.10.1 pins `effect@3.20.0`.
Remove the override once a Prisma release depends on a patched `effect`, then re-run the full audit.

## Configuration and secrets

- Never commit secrets. Only `.env.example` is tracked.
- AI provider: `ANTHROPIC_API_KEY`, model via `ANTHROPIC_MODEL`.
- Deployment configuration is kept outside this repository.

## AI admin rules

- AI proposes drafts only; staff review a before/after preview and publish manually.
- Every content change is versioned; undo creates a reversal draft that needs explicit confirmation.

## Git

- Work on branches; open a PR to `main`.
- PRs merge with a merge commit; never squash or rebase.
- Commit only files that belong to the task.
