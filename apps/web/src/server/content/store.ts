import { createClient, ContentRepository } from '@pelicancove/db';
import { createPublicQueries } from './queries';
import type { Media } from '@pelicancove/ui';
export async function readMedia(): Promise<Media> {
 const rows = await database().mediaAsset.findMany();
 return Object.fromEntries(rows.map(row => [row.id, { src: row.localPath }]));
}
let client: ReturnType<typeof createClient> | undefined;
export function database() { return client ??= createClient(process.env.DATABASE_URL ?? ''); }
const queries = createPublicQueries({
 async route(locale, path) { return (await database().contentRoute.findUnique({ where: { locale_path: { locale, path } } }))?.entityId ?? null; },
 async read(entityId, locale) { return new ContentRepository(database()).readPublished({ entityId, locale }); }
});
export const publicQueries = { ...queries,
 async publishedPaths() {
  const rows = await database().contentRoute.findMany();
  const paths: string[] = [];
  for (const row of rows) if (await queries.resolvePublicRoute({ locale: row.locale, path: row.path })) paths.push(`/${row.locale}${row.path === '/' ? '' : row.path}`);
  return paths;
 },
 async pathFor(entityId: string, locale: import('../../lib/i18n/locales').Locale) { return (await database().contentRoute.findUnique({ where: { entityId_locale: { entityId, locale } } }))?.path ?? null; }
};
