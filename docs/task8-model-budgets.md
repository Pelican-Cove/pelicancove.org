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
budget}): Promise<{text, drafts, stopCode?}>` has no publication field. Trusted actor is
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
  Uncertain maximum counts only in the Los Angeles day/month of creation. Active,
  unexpired reservations carry into the current period across midnight. A late
  trustworthy usage receipt may still settle an uncertain reservation. No refund
  is inferred from expiry. Expiry uses the DB clock plus 240 seconds.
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

Caps: 8 rounds, 8 calls/round, 32768 output tokens, 40 messages, 262144 serialized
context bytes, 180-second call timeout; reservation expiry 240 seconds. Tool input
limit stays 65536 bytes. Every migrated compact replacement plus 4096 tokens of
headroom fits the output cap using one token per UTF-8 byte as conservative text
estimate. Thinking shares the output budget, so truncation remains possible and
returns a distinguishable stopCode after usage accounting, without executing tools.
Draft references survive later cap, budget, abort, timeout or provider failures.

Official Sonnet 5.6 overview checked 2026-12-22:
https://platform.claude.com/docs/en/models/sonnet-5-6/overview — 128K max output,
adaptive thinking always on, default medium effort. Installed SDK 1.22.0
internal/constants.mjs has no Sonnet 5.6-specific non-streaming cap; explicit
180000 ms timeout avoids its derived non-streaming timeout check. No thinking
blocks are returned, stored or sent back. Output usage includes billable thinking.

Web createAdminModel(env, transport?) returns only a bounded run(input, tools,
client) closure. It constructs UsageRepository(client) internally, exposing no
raw adapter. Source boundary test reserves adapter imports to this factory.

## Worked budget estimates (not invoices or configured defaults)

Sonnet 5.6: $2/M input and $10/M output; no cache assumed. Five calls for
list/read/propose/preview/final. Expected figures are planning assumptions, not
measured token counts. Output includes a thinking allowance.

| Edit | Expected aggregate input/output | Expected actual | Largest request bytes assumed | One-attempt reservation |
| --- | --- | ---: | ---: | ---: |
| Small page | 12000 / 4000 tokens | $0.064000 | 20000 | $0.415872 |
| Largest page | 40000 / 12000 tokens | $0.200000 | 100000 | $0.735872 |
| Absolute context cap | not expected | not applicable | 262144 | $1.384448 |

Reservation formula unchanged: input <= serialized request bytes*2+4096,
output <=32768. No tighter tokenizer guarantee verified; reducing it would trade
safety for convenience. Arithmetic: (bytes*2+4096)*$0.000002 +32768*$0.000010.
Only one reservation held at a time per sequential turn; prior attempts settle
actual usage before next reserve. A hypothetical $2/day permits either example
with expected prior charges; this is not a default or spending authorization.
Concurrent turns and timeout maxima need extra headroom. Owner chooses amounts.

## PR review regression evidence

Tests live in packages/admin-agent/test/review.test.ts unless stated otherwise.
Initial regression run had 9/11 passing after early fixes; five-step flow still
failed RATE_LIMITED and draft retention threw UNAVAILABLE. Earlier red runs
caught contact corruption, absent contact-map export, prose rewriting, missing
stop handling and undersized output. All final tests pass.

| Item | Regression / red evidence | Fix |
| --- | --- | --- |
| 1 | preserves every public contact in contact/crisis-resources through read and replacement; old result contained placeholders | Authorized tool data keeps contacts, remains delimited |
| 2 | numbered contacts restore exactly and skip literal collisions deterministically; old createContactMap absent. Extended whole-turn check failed after restored values leaked into next request | Memory-only map; original placeholder input stays in model history; restore only at server/editor boundary |
| 3 | keeps ordinary credential prose and escaped quotes intact in tool data; old broad regex rewrote copy | Walk parsed strings, reject high-confidence keys; do not mutate proposal/tool data |
| 4 | accounts but never executes tools after each truncated/refusal/pause stop; old result lacked stopCode | Validated stopReason; account before stop |
| 5 | fits every migrated replacement with byte-token bound and headroom failed with 2048 cap | 32768 output, 180 seconds, DB expiry 240 seconds; DB expiry outlives provider timeout test |
| 6 | allows list read propose preview then final answer failed RATE_LIMITED; retains created drafts when next provider call fails threw | 8 rounds; safe partial result retains drafts |
| 7 | provider.test.ts null cache usage regression failed prior integer check | Null means zero; undefined/negative/fractional still rejected |
| 8 | usage.integration.test.ts repository rolls uncertain charge initially failed 3/3, clock parameter ignored | Injectable test clock, DB production clock; bounded creation-period charges and active carry |
| 9 | web/test/admin-model.test.ts factory exposes bounded run only failed object-versus-function | Closure wires UsageRepository; injected Sonnet transport proves reserve/send/record; source boundary test |
| 10 | Documentation decision, no failing executable behavior asserted | Default unchanged; worked cost table above; conservative bound retained |

## Privacy choices and limitations

Conversation contacts use deterministic per-turn numbered placeholders held only
in server memory, restored in tool inputs and editor responses. Literal tokens
are escaped collision-safely; unknown tokens and unresolved redaction markers in
proposals fail INVALID. Authorized tool content retains public contacts exactly.
Parsed tool strings are walked and high-confidence credentials rejected, never
silently rewritten. Ordinary Secret/password prose and escaped quotes survive.
Broad credential redaction applies only to conversation/answer text. Redaction
is not a full personal-data classifier. No chat history
persistence or logging introduced. SDK logging explicitly off even if ambient
ANTHROPIC_LOG enables debug elsewhere. Future auth/routes must enforce access and
wire conversation ownership; Task 8 adds no HTTP endpoint.

Unit transport defaults deny unmatched fetch. Real PostgreSQL tests prove parallel
reservation exclusion, micro-unit accounting, duplicate IDs, expired charge and
release; schema upgrade script checks existing-main rows and legacy inserts.
