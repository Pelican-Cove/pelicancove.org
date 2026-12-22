import { afterAll, expect, it } from 'vitest';
import { randomUUID } from 'node:crypto';
import { createClient } from '../src/client.js';
import { UsageRepository } from '../src/usage/repository.js';
const client = createClient(process.env.DATABASE_URL!);
const repository = new UsageRepository(client);
afterAll(() => client.$disconnect());
it('serializes parallel reservations so daily budget cannot overshoot', async () => {
 const editor = await client.editorUser.create({ data: { authSubject: randomUUID(), email: `${randomUUID()}@pelicancove.org`, displayName: 'Editor', role: 'editor', status: 'active', enabled: true } });
 const conversation = await client.adminConversation.create({ data: { editorId: editor.id } });
 const input = { conversationId: conversation.id, model: 'test', pricingVersion: 'test', maximumMicroUsd: 60n, dailyMicroUsd: 100n, monthlyMicroUsd: 100n };
 const results = await Promise.allSettled([repository.reserve({ ...input, key: randomUUID() }), repository.reserve({ ...input, key: randomUUID() })]);
 expect(results.filter(r => r.status === 'fulfilled')).toHaveLength(1);
 expect(results.filter(r => r.status === 'rejected')).toHaveLength(1);
 await client.aiReservation.deleteMany({ where: { conversationId: conversation.id } });
});
async function fixture() {
 const editor = await client.editorUser.create({ data: { authSubject: randomUUID(), email: `${randomUUID()}@pelicancove.org`, displayName: 'Editor', role: 'editor', status: 'active', enabled: true } });
 const conversation = await client.adminConversation.create({ data: { editorId: editor.id } });
 return { key: randomUUID(), conversationId: conversation.id, model: 'test', pricingVersion: 'test', maximumMicroUsd: 60n, dailyMicroUsd: 100n, monthlyMicroUsd: 100n };
}
it('records micro-USD, separate caches, safe metadata and deduplicates request ID', async () => {
 const input = await fixture(); await repository.reserve(input);
 const entry = { reservationKey: input.key, requestId: randomUUID(), model: 'test', usage: { inputTokens: 1, outputTokens: 2, cacheWriteTokens: 3, cacheReadTokens: 4 }, estimatedMicroUsd: 7n, durationMs: 1 };
 await repository.record(entry); await repository.record(entry);
 const rows = await client.aiUsage.findMany({ where: { requestId: entry.requestId } });
 expect(rows).toHaveLength(1); expect(rows[0]).toMatchObject({ estimatedMicroUsd: 7n, estimatedCostMinor: 1, cacheWriteTokens: 3, cacheReadTokens: 4, cachedTokens: 7 });
 expect(JSON.stringify(rows, (_, v: unknown) => typeof v === 'bigint' ? String(v) : v)).not.toContain('canary-private');
 await expect(repository.reserve(input)).rejects.toMatchObject({ code: 'CONFLICT' });
 await client.aiReservation.deleteMany({ where: { conversationId: input.conversationId } });
 await client.aiUsage.deleteMany({ where: { conversationId: input.conversationId } });
});
it('expired crashed reservation stays conservatively charged across month boundary', async () => {
 const input = await fixture(); await repository.reserve(input);
 await client.aiReservation.update({ where: { key: input.key }, data: { createdAt: new Date('2020-01-01'), expiresAt: new Date('2020-01-02') } });
 await expect(repository.reserve({ ...input, key: randomUUID() })).rejects.toMatchObject({ code: 'RATE_LIMITED' });
 expect(await client.aiReservation.findUnique({ where: { key: input.key } })).toMatchObject({ chargeMicroUsd: 60n });
 await client.aiReservation.deleteMany({ where: { conversationId: input.conversationId } });
});
it('definite pre-send release permits new reservation', async () => {
 const input = await fixture(); await repository.reserve(input); await repository.release(input.key);
 await repository.reserve({ ...input, key: randomUUID() });
 await client.aiReservation.deleteMany({ where: { conversationId: input.conversationId } });
});
it.each([['2026-03-08T10:00:00Z', '2026-03-08T08:00:00.000Z', '2026-03-01T08:00:00.000Z'], ['2026-11-01T09:00:00Z', '2026-11-01T07:00:00.000Z', '2026-11-01T07:00:00.000Z'], ['2026-04-01T06:59:59Z', '2026-03-31T07:00:00.000Z', '2026-03-01T08:00:00.000Z'], ['2026-04-01T07:00:00Z', '2026-04-01T07:00:00.000Z', '2026-04-01T07:00:00.000Z']])('uses Los Angeles DST/month boundaries at %s', async (instant, day, month) => {
 const [row] = await client.$queryRaw<Array<{ day: Date; month: Date }>>`SELECT date_trunc('day', ${instant}::timestamptz AT TIME ZONE 'America/Los_Angeles') AT TIME ZONE 'America/Los_Angeles' AS day, date_trunc('month', ${instant}::timestamptz AT TIME ZONE 'America/Los_Angeles') AT TIME ZONE 'America/Los_Angeles' AS month`;
 expect(row?.day.toISOString()).toBe(day); expect(row?.month.toISOString()).toBe(month);
});
