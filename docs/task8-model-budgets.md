# Task 8 model and budget contract

## Model/pricing review — 2026-12-22

Official public pages checked without credentials:
- https://platform.claude.com/docs/en/about-claude/models/overview
- https://platform.claude.com/docs/en/about-claude/model-deprecations
- https://platform.claude.com/docs/en/about-claude/pricing

Spec default `claude-sonnet-4-5-20250929` was deprecated September 30, 2026,
retired November 30, 2026 on Anthropic-operated platforms. Official replacement
recommendation: `claude-sonnet-5-6`. Default remains unchanged; production refuses
retired model. Owner must approve explicit replacement configuration and budgets.
No fallback, free-tier model or real API request used.

USD per million standard global tokens confirmed on pricing page:

| Model | Input | Output | 5-minute cache write | 1-hour cache write | Cache read |
| --- | ---: | ---: | ---: | ---: | ---: |
| Sonnet 4.5 (retired) | 3 | 15 | 3.75 | 6 | 0.30 |
| Sonnet 5.6 | 2 | 10 | 2.50 | 4 | 0.10 |

Version `anthropic-global-standard-2026-12-22` stores integer nanodollars per token,
rounds aggregate upward to integer micro-USD. Cache writes conservatively use
1-hour rate; adapter never requests prompt caching, batch, fast mode or regional
inference. Prices are estimates, never claims about exact invoiced costs.

## Interfaces

`AdminModel.complete(request, {signal}): Promise<ModelReply>` returns text,
validated tool calls, model, provider request ID and four token categories only.
No hidden thinking, raw provider bodies or prompt persistence.

`runAdminTurn({messages, actor, conversationId, signal?}, {model, tools, usage,
budget}): Promise<{text, drafts}>` has no publication field. Trusted actor is
injected into registry. No actor/capability field accepted from model tool inputs.
`ToolServices` adds optional third `{operationKey}` trusted argument; server
wrappers must pass it into existing VersionService proposal input. Keys derive
from conversation/editor/turn/round/tool-index/name, never provider call ID.

Usage port: `reserve(Reservation)`, `record(UsageEntry)`, `release(key)`.
Database repository serializes reservations and reconciliation using shared
transaction advisory lock. App-wide budget is not per-process or per-editor.

## Durable state machine

- New unique attempt: reserve worst-case UTF-8 input bound plus maximum output.
- Duplicate reservation key: CONFLICT, no new provider contact.
- Valid usage: atomically record deduplicated request ID and settle actual estimate.
- Definite no-charge failure: release reserved amount.
- Timeout, lost connection, malformed reply or unknown outcome: retain maximum.
- Crashed/expired reservation: conservatively uncertain, maximum retained.
  Unresolved charge carries into later days/months until trustworthy reconciliation.
- SDK `maxRetries: 0`. Orchestrator retries once only for definite unbilled 429
  with valid retry-after at most five seconds. Every attempt has separate durable
  reservation; rejected attempt releases, successful attempt records actual usage.
  Retry wait honours abort. Missing/long retry-after, outages and unknown outcomes
  never retry automatically.

Los Angeles calendar day/month start at local midnight, calculated by PostgreSQL
`date_trunc` with `America/Los_Angeles`, not fixed 24-hour arithmetic. DST and
month edge integration assertions cover both transitions.

## Schema compatibility

Additive migration `202612220001_ai_budgets`: bigint micro-USD estimate and nullable
reported amount, separate cache write/read counts, created timestamp, optional
unique reservation key, durable reservation table. Existing cents columns remain;
new writes derive upward-rounded cents for old readers. Existing rows multiply
cents by 10,000; original cache split is unknowable, classified conservatively as
writes. Legacy rows receive migration time because historical timestamp unknown.
Trigger converts old-binary cents inserts to micro-USD after expansion. Old
binaries remain schema compatible, but must never be allowed to issue unbudgeted
AI requests during rollback. New repository includes legacy usage in budget sums.

## Configuration

`ANTHROPIC_API_KEY`, `ANTHROPIC_MODEL`,
`ADMIN_AI_DAILY_BUDGET_MICRO_USD`, `ADMIN_AI_MONTHLY_BUDGET_MICRO_USD`.
Positive integer budgets only; missing/invalid values refuse calls. Error text
names variable, not its value. Lazy factory permits public build/site without AI.

Caps: 4 rounds, 8 calls/round, 2048 output tokens, 40 messages, 262144 serialized
context bytes, 30-second call timeout. Tool JSON validated before execution.

## Privacy choices and limitations

Conversation and tool-result context redact obvious emails/phones and common
credential patterns; typed public-content proposal inputs retain contact fields
to avoid corrupting legitimate public contact edits. Secrets still redacted there.
Plain text contact edits may therefore need a readContent/proposeDraft flow;
redaction is intentionally not a full personal-data classifier. No chat history
persistence or logging introduced. SDK logging explicitly off even if ambient
ANTHROPIC_LOG enables debug elsewhere. Future auth/routes must enforce access and
wire conversation ownership; Task 8 adds no HTTP endpoint.

Unit transport defaults deny unmatched fetch. Real PostgreSQL tests prove parallel
reservation exclusion, micro-unit accounting, duplicate IDs, expired charge and
release; schema upgrade script checks existing-main rows and legacy inserts.
