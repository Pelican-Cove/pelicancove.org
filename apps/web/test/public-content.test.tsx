import { describe, expect, it } from 'vitest';
import type { PublishedContent } from '@pelicancove/admin-agent/contracts';
import { createPublicQueries } from '../src/server/content/queries';
const store = { route: async () => 'entity', read: async () => null };
const english: PublishedContent = { entityId: 'entity', locale: 'en', kind: 'page', title: 'Home', slug: 'home', revision: 1, publishedVersionId: 'published', payload: { kind: 'page', title: 'Home', slug: 'home', visibility: 'public', blocks: [] } };
describe('published routes', () => {
 it('rejects malformed published snapshots before rendering', async () => {
  const queries = createPublicQueries({ ...store, read: async () => ({ ...english, payload: { ...english.payload, blocks: [{ type: 'html', html: '<script>bad</script>' }] } } as unknown as PublishedContent) });
  expect(await queries.resolvePublicRoute({ locale: 'en', path: '/' })).toBeNull();
 });
 it('resolves exact locale and only lists published equivalents', async () => {
  const queries = createPublicQueries({ route: async (locale, path) => locale === 'en' && path === '/' ? 'entity' : null, read: async (_id, locale) => locale === 'en' ? english : null });
  expect(await queries.resolvePublicRoute({ locale: 'en', path: '/' })).toEqual(english);
  expect(await queries.resolvePublicRoute({ locale: 'en', path: '/missing' })).toBeNull();
  expect(await queries.availableLocales('entity')).toEqual(['en']);
 });
 it('rejects unknown locale and unsafe paths before storage access', async () => {
  const queries = createPublicQueries({ ...store, route: async () => { throw new Error('must not query'); } });
  for (const input of [{ locale: 'fr', path: '/' }, { locale: 'en', path: '//evil' }, { locale: 'en', path: '/../admin' }]) expect(await queries.resolvePublicRoute(input)).toBeNull();
 });
 it('never falls back to English for unpublished Spanish', async () => {
  const queries = createPublicQueries(store);
  expect(await queries.resolvePublicRoute({ locale: 'es', path: '/about' })).toBeNull();
 });
});
