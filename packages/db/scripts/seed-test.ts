import { readFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { createClient } from '../src/client.js';
const url = process.env.DATABASE_URL ?? '';
if (!/^pelicancove_test_[a-z0-9_]+$/.test(new URL(url).pathname.slice(1))) throw new Error('Refusing non-test database');
const client = createClient(url);
try {
 const editor = await client.editorUser.create({ data: { authSubject: 'seed-editor', email: 'seed@pelicancove.org', displayName: 'Fixture editor', role: 'editor' } });
 const imageBytes = await readFile('../../apps/web/public/media/test-community.svg');
 const media = await client.mediaAsset.create({ data: { localPath: '/media/test-community.svg', mime: 'image/svg+xml', bytes: imageBytes.length, sha256: createHash('sha256').update(imageBytes).digest('hex'), rightsNote: 'Original geometric test illustration; not migrated photography' } });
 for (const [path, title] of [['/', 'Pelican Cove Counseling Center'], ['/contact', 'Contact'], ['/about', 'About'], ['/our-team', 'Our Team'], ['/events', 'Events'], ['/workshops', 'Workshops'], ['/donate', 'Donate']]) {
  const entity = await client.contentEntity.create({ data: { kind: 'page', page: { create: { pageKey: `fixture-${path}` } } } });
  const slug = path === '/' ? 'home' : path!.slice(1);
  const version = await client.contentVersion.create({ data: { entityId: entity.id, locale: 'en', baseRevision: 0, state: 'published', publishedAt: new Date(), proposedByEditorId: editor.id, rationale: 'Isolated fixture', payloadJson: { kind: 'page', title, slug, visibility: 'public', summary: 'Accessible, long-term mental health care in Alhambra.', blocks: [{ type: 'paragraph', text: 'Care, connection, and community.' }, { type: 'cta', label: 'Contact us', href: '/en/contact' }, ...(path === '/contact' ? [{ type: 'link', label: '(626) 214-8590', href: 'tel:' + '+1' + '626' + '214' + '8590' }, { type: 'link', label: 'contact@pelicancove.org', href: 'mailto:contact@pelicancove.org' }] : []), ...(path === '/' ? [{ type: 'image', mediaId: media.id, alt: 'Abstract blue waves and orange sun', caption: 'Test illustration' }] : [])] } } });
  await client.contentLocale.create({ data: { entityId: entity.id, locale: 'en', revision: 1, slug, publishedVersionId: version.id } });
  await client.contentRoute.create({ data: { entityId: entity.id, locale: 'en', path: path! } });
  await client.contentLocale.create({ data: { entityId: entity.id, locale: 'es' } });
 }
 console.log('Seeded isolated published English routes; Spanish unpublished');
} finally { await client.$disconnect(); }
