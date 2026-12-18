import { createClient } from '../src/client.js';
const url = process.env.DATABASE_URL ?? '';
if (!/^pelicancove_test_[a-z0-9_]+$/.test(new URL(url).pathname.slice(1))) throw new Error('Refusing non-test database');
const client = createClient(url);
try {
 const editor = await client.editorUser.create({ data: { authSubject: 'seed-editor', email: 'seed@pelicancove.org', displayName: 'Fixture editor', role: 'editor' } });
 const entity = await client.contentEntity.create({ data: { kind: 'page', page: { create: { pageKey: 'fixture-home' } } } });
 const version = await client.contentVersion.create({ data: { entityId: entity.id, locale: 'en', baseRevision: 0, state: 'published', publishedAt: new Date(), proposedByEditorId: editor.id, rationale: 'Isolated fixture', payloadJson: { kind: 'page', title: 'Pelican Cove', slug: 'home', visibility: 'public', blocks: [] } } });
 await client.contentLocale.create({ data: { entityId: entity.id, locale: 'en', revision: 1, slug: 'home', publishedVersionId: version.id } });
 await client.contentLocale.create({ data: { entityId: entity.id, locale: 'es' } });
 console.log('Seeded English published page and unpublished Spanish locale');
} finally { await client.$disconnect(); }
