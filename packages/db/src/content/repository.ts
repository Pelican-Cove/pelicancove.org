import type { Prisma, PrismaClient } from '../../generated/prisma/client.js';
import type { ContentPage, ContentPayload, ContentQuery, PublishedContent, Target } from './types.js';
type Row = Prisma.ContentLocaleGetPayload<{ include: { entity: true; publishedVersion: true } }>;
function published(row: Row): PublishedContent | null {
 const version = row.publishedVersion;
 if (row.entity.archivedAt || !version || version.state !== 'published') return null;
 const payload = version.payloadJson as unknown as ContentPayload;
 if (payload.visibility !== 'public' || payload.kind !== row.entity.kind) return null;
 return { entityId: row.entityId, locale: row.locale, kind: row.entity.kind, title: payload.title, slug: payload.slug, revision: row.revision, publishedVersionId: version.id, payload };
}
export class ContentRepository {
 constructor(private readonly client: PrismaClient) {}
 async readPublished({ entityId, locale }: Target): Promise<PublishedContent | null> {
  const row = await this.client.contentLocale.findUnique({ where: { entityId_locale: { entityId, locale } }, include: { entity: true, publishedVersion: true } });
  return row ? published(row) : null;
 }
 async listPublished(query: ContentQuery): Promise<ContentPage> {
  const { kind, locale, limit } = query;
  if (!Number.isInteger(limit) || limit < 1 || limit > 50) throw new Error('Invalid limit (1–50)');
  let after: string | undefined;
  if (query.cursor !== undefined) {
   try {
    const value = JSON.parse(Buffer.from(query.cursor, 'base64url').toString()) as { v: number; kind: string; locale: string; after: string };
    if (value.v !== 1 || value.kind !== kind || value.locale !== locale || !/^[0-9a-f-]{36}$/.test(value.after)) throw new Error();
    after = value.after;
   } catch { throw new Error('Invalid cursor'); }
  }
  const rows = await this.client.contentLocale.findMany({
   where: { locale, entity: { kind, archivedAt: null }, entityId: after ? { gt: after } : undefined,
    publishedVersion: { is: { state: 'published', payloadJson: { path: ['visibility'], equals: 'public' } } } },
   orderBy: { entityId: 'asc' }, take: limit + 1, include: { entity: true, publishedVersion: true }
  });
  const visible = rows.map(published).filter((row): row is PublishedContent => row !== null);
  const items = visible.slice(0, limit).map(({ entityId, kind, locale, title, slug, revision }) => ({ entityId, kind, locale, title, slug, revision }));
  const last = items.at(-1);
  return { items, ...(visible.length > limit && last ? { nextCursor: Buffer.from(JSON.stringify({ v: 1, kind, locale, after: last.entityId })).toString('base64url') } : {}) };
 }
}
