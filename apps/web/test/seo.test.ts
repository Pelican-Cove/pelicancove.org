import { expect, it } from 'vitest';
import { buildMetadata } from '../src/lib/seo/metadata';
import { safeJsonLd } from '../src/lib/seo/jsonld';
it('canonical metadata strips query, uses real descriptions and genuine alternates', () => {
 const metadata = buildMetadata({ title: 'Real title', path: '/en/contact?email=private', description: undefined, languages: { en: '/en/contact' } });
 expect(metadata.alternates?.canonical).toBe('https://www.pelicancove.org/en/contact');
 expect(metadata.description).toBeUndefined();
 expect(metadata.alternates?.languages).toEqual({ en: 'https://www.pelicancove.org/en/contact' });
 expect(metadata.openGraph).toMatchObject({ title: 'Real title', url: 'https://www.pelicancove.org/en/contact' });
});
it('escapes script termination and JS line separators', () => {
 expect(safeJsonLd({ name: '</script>\u2028&' })).toBe('{"name":"\\u003c/script\\u003e\\u2028\\u0026"}');
});
