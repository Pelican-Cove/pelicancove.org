export type SafeCode = 'INVALID' | 'FORBIDDEN' | 'CONFLICT' | 'RATE_LIMITED' | 'UNAVAILABLE' | 'TIMEOUT' | 'ABORTED';
export class ModelError extends Error {
 constructor(readonly code: SafeCode, readonly definiteNoCharge = false, readonly retryAfterMs?: number) { super(code); this.name = 'ModelError'; }
}
export type TokenUsage = { inputTokens: number; outputTokens: number; cacheWriteTokens: number; cacheReadTokens: number };
export type AssistantBlock = { type: 'text'; text: string } | { type: 'thinking'; thinking: string; signature: string } | { type: 'redacted_thinking'; data: string } | { type: 'tool_use'; id: string; name: string; input: unknown };
export type ModelMessage = { role: 'user' | 'assistant'; content: string | Array<AssistantBlock | { type: 'tool_result'; tool_use_id: string; content: string }> };
export type ModelRequest = { model: string; system: string; messages: ModelMessage[]; tools: Array<{ name: string; description: string; input_schema: Record<string, unknown> }>; maxOutputTokens: number };
export type StopReason = 'end_turn' | 'tool_use' | 'stop_sequence' | 'max_tokens' | 'model_context_window_exceeded' | 'refusal' | 'pause_turn';
export type ModelReply = { continuation?: unknown; stopReason: StopReason; text: string; toolCalls: Array<{ id: string; name: string; input: unknown }>; model: string; usage: TokenUsage; requestId: string };
export interface AdminModel { complete(request: ModelRequest, options: { signal: AbortSignal }): Promise<ModelReply> }
export type Budget = { model: string; dailyMicroUsd: bigint; monthlyMicroUsd: bigint };
export type Reservation = { key: string; conversationId: string; model: string; pricingVersion: string; maximumMicroUsd: bigint; dailyMicroUsd: bigint; monthlyMicroUsd: bigint };
export type UsageEntry = { reservationKey: string; requestId: string; model: string; usage: TokenUsage; estimatedMicroUsd: bigint; durationMs: number };
export interface UsagePort {
 reserve(input: Reservation): Promise<void>;
 record(entry: UsageEntry): Promise<void>;
 release(key: string): Promise<void>;
}
// Validate again at orchestration boundary: injected adapters are not trusted.
export function validateReply(reply: ModelReply, model: string, maxOutputTokens: number): void {
 if (!reply || !['end_turn', 'tool_use', 'stop_sequence', 'max_tokens', 'model_context_window_exceeded', 'refusal', 'pause_turn'].includes(reply.stopReason) || reply.model !== model || typeof reply.text !== 'string' || !/^[A-Za-z0-9_-]{1,200}$/.test(reply.requestId ?? '') || !Array.isArray(reply.toolCalls) || !reply.usage) throw new ModelError('UNAVAILABLE');
 for (const key of ['inputTokens', 'outputTokens', 'cacheWriteTokens', 'cacheReadTokens'] as const) if (!Number.isSafeInteger(reply.usage[key]) || reply.usage[key] < 0) throw new ModelError('UNAVAILABLE');
 if (reply.usage.outputTokens > maxOutputTokens) throw new ModelError('UNAVAILABLE');
 const ids = new Set<string>();
 for (const call of reply.toolCalls) {
  if (!call || !/^[A-Za-z0-9_-]{1,100}$/.test(call.id) || ids.has(call.id) || typeof call.name !== 'string') throw new ModelError('UNAVAILABLE');
  ids.add(call.id);
 }
}
