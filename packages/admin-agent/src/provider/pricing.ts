import { ModelError } from './port.js';
import type { TokenUsage } from './port.js';
export const DEFAULT_MODEL = 'claude-sonnet-4-5-20250929';
export const PRICING_VERSION = 'anthropic-global-standard-2026-12-22';
// USD nanodollars per token, verified against official pricing page. No float money.
// https://platform.claude.com/docs/en/about-claude/pricing
// Cache writes conservatively use the higher 1-hour rate; adapter does not enable caching.
export const PRICES: Readonly<Record<string, { input: bigint; output: bigint; cacheWrite: bigint; cacheRead: bigint; retired: boolean }>> = Object.freeze({
 [DEFAULT_MODEL]: Object.freeze({ input: 3000n, output: 15000n, cacheWrite: 6000n, cacheRead: 300n, retired: true }),
 // Explicit configuration only; never automatic fallback or changed default.
 'claude-sonnet-5-6': Object.freeze({ input: 2000n, output: 10000n, cacheWrite: 4000n, cacheRead: 100n, retired: false }),
});
export function price(model: string) {
 const value = Object.hasOwn(PRICES, model) ? PRICES[model] : undefined;
 if (!value) throw new ModelError('UNAVAILABLE', true);
 return value;
}
export function costMicroUsd(model: string, usage: TokenUsage): bigint {
 const p = price(model);
 for (const n of Object.values(usage)) if (!Number.isSafeInteger(n) || n < 0) throw new ModelError('UNAVAILABLE');
 return (BigInt(usage.inputTokens) * p.input + BigInt(usage.outputTokens) * p.output + BigInt(usage.cacheWriteTokens) * p.cacheWrite + BigInt(usage.cacheReadTokens) * p.cacheRead + 999n) / 1000n;
}
