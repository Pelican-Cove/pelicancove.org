import type { PrismaClient } from '../../generated/prisma/client.js';
type Reservation = { key: string; conversationId: string; model: string; pricingVersion: string; maximumMicroUsd: bigint; dailyMicroUsd: bigint; monthlyMicroUsd: bigint };
type Entry = { reservationKey: string; requestId: string; model: string; usage: { inputTokens: number; outputTokens: number; cacheWriteTokens: number; cacheReadTokens: number }; estimatedMicroUsd: bigint; durationMs: number };
class UsageError extends Error { constructor(readonly code: 'RATE_LIMITED' | 'CONFLICT' | 'INVALID') { super(code); } }
export class UsageRepository {
 constructor(private readonly client: PrismaClient, private readonly testClock?: () => Date) {}
 async reserve(input: Reservation): Promise<void> {
  if (input.maximumMicroUsd <= 0n || input.dailyMicroUsd <= 0n || input.monthlyMicroUsd <= 0n) throw new UsageError('INVALID');
  await this.client.$transaction(async tx => {
   // One application-wide lock, shared by every web process. DB clock is authoritative.
   await tx.$queryRaw`SELECT pg_advisory_xact_lock(812736100)::text`;
   const prior = await tx.aiReservation.findUnique({ where: { key: input.key } });
   if (prior) throw new UsageError('CONFLICT');
   const instant = this.testClock?.() ?? (await tx.$queryRaw<Array<{ instant: Date }>>`SELECT now() AS instant`)[0]!.instant;
   await tx.$executeRaw`UPDATE ai_reservations SET state = 'uncertain' WHERE state = 'reserved' AND expires_at <= ${instant}`;
   // Uncertain charges belong to creation periods; active reservations carry across midnight.
   const [totals] = await tx.$queryRaw<Array<{ day: bigint; month: bigint }>>`
    WITH bounds AS (SELECT
      date_trunc('day', ${instant}::timestamptz AT TIME ZONE 'America/Los_Angeles') AT TIME ZONE 'America/Los_Angeles' AS day,
      date_trunc('month', ${instant}::timestamptz AT TIME ZONE 'America/Los_Angeles') AT TIME ZONE 'America/Los_Angeles' AS month),
    charges AS (
      SELECT created_at, charge_micro_usd AS amount, state = 'reserved' AND expires_at > ${instant} AS unresolved FROM ai_reservations
      UNION ALL
      SELECT created_at, estimated_micro_usd, false FROM ai_usage u
       WHERE u.reservation_key IS NULL
    )
    SELECT COALESCE(sum(amount) FILTER (WHERE unresolved OR created_at >= bounds.day),0)::bigint AS day,
           COALESCE(sum(amount) FILTER (WHERE unresolved OR created_at >= bounds.month),0)::bigint AS month
    FROM charges CROSS JOIN bounds`;
   if (!totals || totals.day + input.maximumMicroUsd > input.dailyMicroUsd || totals.month + input.maximumMicroUsd > input.monthlyMicroUsd) throw new UsageError('RATE_LIMITED');
   await tx.aiReservation.create({ data: { key: input.key, conversationId: input.conversationId, model: input.model, pricingVersion: input.pricingVersion, maximumMicroUsd: input.maximumMicroUsd, chargeMicroUsd: input.maximumMicroUsd, createdAt: (await tx.$queryRaw<Array<{ created: Date }>>`SELECT now() AS created`)[0]!.created, expiresAt: (await tx.$queryRaw<Array<{ expiry: Date }>>`SELECT now() + interval '660 seconds' AS expiry`)[0]!.expiry } });
  });
 }
 async release(key: string): Promise<void> {
  await this.client.aiReservation.updateMany({ where: { key, state: 'reserved' }, data: { state: 'released', chargeMicroUsd: 0n } });
 }
 async record(entry: Entry): Promise<void> {
  if (!/^[A-Za-z0-9_-]{1,200}$/.test(entry.requestId) || entry.estimatedMicroUsd < 0n || Object.values(entry.usage).some(n => !Number.isSafeInteger(n) || n < 0)) throw new UsageError('INVALID');
  await this.client.$transaction(async tx => {
   await tx.$queryRaw`SELECT pg_advisory_xact_lock(812736100)::text`;
   const reservation = await tx.aiReservation.findUnique({ where: { key: entry.reservationKey } });
   if (!reservation || reservation.model !== entry.model || reservation.state === 'released') throw new UsageError('CONFLICT');
   if (reservation.state === 'settled') {
    const receipt = await tx.aiUsage.findUnique({ where: { reservationKey: reservation.key } });
    if (!receipt || receipt.requestId !== entry.requestId) throw new UsageError('CONFLICT');
   }
   const prior = await tx.aiUsage.findUnique({ where: { requestId: entry.requestId } });
   if (prior) {
    if (prior.reservationKey !== reservation.key || prior.conversationId !== reservation.conversationId || reservation.state !== 'settled') throw new UsageError('CONFLICT');
    return;
   }
   const cents = (entry.estimatedMicroUsd + 9999n) / 10000n;
   if (cents > 2147483647n) throw new UsageError('INVALID');
   await tx.aiUsage.create({ data: { conversationId: reservation.conversationId, reservationKey: reservation.key, requestId: entry.requestId, provider: 'anthropic', model: entry.model, ...entry.usage, cachedTokens: entry.usage.cacheReadTokens + entry.usage.cacheWriteTokens, durationMs: entry.durationMs, estimatedCostMinor: Number(cents), estimatedMicroUsd: entry.estimatedMicroUsd, currency: 'USD', pricingVersion: reservation.pricingVersion } });
   // Settled charge stays in reservation; usage row is excluded using receipt marker.
   await tx.aiReservation.update({ where: { key: reservation.key }, data: { state: 'settled', chargeMicroUsd: entry.estimatedMicroUsd } });
  });
 }
}
