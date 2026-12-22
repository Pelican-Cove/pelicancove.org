import { ModelError } from '@pelicancove/admin-agent';
import type { Budget } from '@pelicancove/admin-agent';
import { DEFAULT_MODEL, price } from '@pelicancove/admin-agent/pricing';
// Lazy server factory: public build and public reads need no AI configuration.
// This module must never be imported by a client component.
export function readAdminBudget(env: Record<string, string | undefined>): Budget {
 function amount(name: string): bigint {
  const value = env[name];
  if (!value || !/^[1-9][0-9]{0,11}$/.test(value)) throw new Error(`Invalid ${name}`);
  return BigInt(value);
 }
 const dailyMicroUsd = amount('ADMIN_AI_DAILY_BUDGET_MICRO_USD');
 const monthlyMicroUsd = amount('ADMIN_AI_MONTHLY_BUDGET_MICRO_USD');
 const model = env.ANTHROPIC_MODEL ?? DEFAULT_MODEL;
 if (!model || model.trim() !== model) throw new Error('Invalid ANTHROPIC_MODEL');
 try { if (price(model).retired) throw new ModelError('UNAVAILABLE'); } catch { throw new Error('Invalid ANTHROPIC_MODEL'); }
 if (!env.ANTHROPIC_API_KEY?.trim()) throw new Error('Invalid ANTHROPIC_API_KEY');
 return { model, dailyMicroUsd, monthlyMicroUsd };
}
export async function createAdminModel(env: Record<string, string | undefined> = process.env, transport?: typeof fetch) {
 const budget = readAdminBudget(env);
 const { AnthropicModel } = await import('@pelicancove/admin-agent/server');
 const { runAdminTurn } = await import('@pelicancove/admin-agent');
 const model = new AnthropicModel({ apiKey: env.ANTHROPIC_API_KEY!, model: budget.model, fetch: transport });
 return async (input: Parameters<typeof runAdminTurn>[0], tools: Parameters<typeof runAdminTurn>[1]['tools'], client: ConstructorParameters<typeof import('@pelicancove/db').UsageRepository>[0]) => {
  const { UsageRepository } = await import('@pelicancove/db');
  return runAdminTurn(input, { model, tools, budget, usage: new UsageRepository(client) });
 };
}
