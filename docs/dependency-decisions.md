# Dependency decisions — 2026-12-17

Operator pins: pnpm 10.34.10, Turbo 2.11.17, Next/eslint-config-next 16.5.3,
React/DOM 19.2.9, Prisma/client/adapter-pg 7.10.1, Vitest 5.1.2,
Tailwind/PostCSS plugin 4.3.5, Playwright 1.66.1, TypeScript 5.9.3,
Anthropic official SDK 1.22.0. All direct dependency versions exact; public npm only.

Prisma config scoped override `@prisma/config>effect: 3.22.6` repairs
GHSA-7589-6fvf-x4pw. Remove when Prisma pins patched effect; repeat audit and gates.
Prisma-only override `prisma>mysql2: 3.25.0` repairs high advisory
GHSA-f763-mv98-7rv9 (SQL injection with NO_BACKSLASH_ESCAPES). Prisma 7.10.1
pins mysql2 3.24.4; affected versions are <=3.24.6. Application uses PostgreSQL
only; mysql2 is an unused Prisma transitive dependency, not an application driver.
Keep Prisma at 7.10.1. Remove override when a stable Prisma ships mysql2 >=3.25.0,
then regenerate lockfile and rerun audit and all gates. Prisma 8.0.0-rc.45 pins
mysql2 3.26.1 but is a pre-release, not an approved stable upgrade.

Lifecycle allowlist: `esbuild`, `@prisma/engines`. Prisma package lifecycle stays blocked;
generation runs explicitly. No shared registry, external shared hooks, or CI workflows.

Task 4: added `zod` `4.6.7`, latest stable public npm version queried 2026-12-17.
Strict discriminated content/block and mod schemas plus JSON Schema tool definitions require
runtime validation. Exact pin; no other external dependencies or lifecycle permissions added.
DB consumes type-only contracts through agent `./contracts` subpath, never provider runtime.
Task 4 audit and full gates must remain clean before delivery.

Documentation reviewed:
- https://www.prisma.io/docs/guides/upgrade-prisma-orm/v7
- https://vitest.dev/config/ (5.1.2)

Prisma 7 uses ESM, explicit `prisma.config.ts`, required generator output,
`prisma-client` generator and driver adapters. Schema has no domain models yet;
validate/generate never connect to DB. Driver client factory/domain migrations belong to Task 2.
Vitest 5 uses `defineConfig`, explicit suites and OXC automatic JSX, not legacy esbuild JSX.
Node target 22.12+ (22.x); validation uses Node 22.24.0 and pnpm 10.34.10.
ESLint 9.39.5 is deprecated upstream but retained for approved Next-compatible baseline;
no known audit vulnerabilities. TypeScript 5.9.3 fits typescript-eslint peer range.

Scaffold contains no live admin endpoint or model tools. Provider adapter supports injected
mock; unit tests never use real API. Runtime rejects test-auth/provider mock flags in production.
Postgres scaffold test uses unique disposable container/database, SELECT 1, always removes it.
No domain migration/seed exists before Task 2; browser scaffold needs no database.
Standalone server runner copies static output and serves actual built standalone artifact.
## Task 5 public shell

No new external packages or version changes. Web now uses existing DB/contracts/UI workspace
packages; UI consumes type-only block contracts. Public rendering validates persisted snapshots.
Fonts: system-ui/-apple-system/Segoe UI sans-serif; Georgia/Times New Roman serif headings.
No Adobe Fonts, font downloads, or new font license obligations.

WCAG relative-luminance contrast (sRGB, rounded): original blue #4576A1 on white 4.82:1;
original orange #F7951D on white 2.26:1 (fails normal text, accents only).
Text blue #305A7D on #FFFDF8 7.16:1 and footer #EDF2F6 6.46:1.
Button white on dark orange #9A4C00 6.16:1. Body #243746 on #FFFDF8 12.08:1.
All normal text pairs exceed AA 4.5:1. Original brand orange retained for decorative borders.
Media dimensions optional until migration supplies measured assets; never invent dimensions.
Original geometric SVG is test fixture only, not substituted source photography.

## Task 7 accessibility tooling

Added exact `@axe-core/playwright` `4.14.1`, development-only in e2e package.
Automated accessibility checks need browser-integrated axe. Installed with lifecycle
scripts disabled; package requires no lifecycle scripts. No other new dependency,
audit override or ignore. Lifecycle allowlist remains `esbuild`, `@prisma/engines`.
