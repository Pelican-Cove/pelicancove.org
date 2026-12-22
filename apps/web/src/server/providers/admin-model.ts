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
export async function createAdminModel(env: Record<string, string | undefined> = process.env) {
 const budget = readAdminBudget(env);
 const { AnthropicModel } = await import('@pelicancove/admin-agent/server');
 return { model: new AnthropicModel({ apiKey: env.ANTHROPIC_API_KEY!, model: budget.model }), budget };
}
