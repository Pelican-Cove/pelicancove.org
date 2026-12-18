import { contentSchema } from '@pelicancove/admin-agent/contracts';
import type { Locale, PublishedContent } from '@pelicancove/admin-agent/contracts';
import { isLocale, locales } from '../../lib/i18n/locales';
export type PublicStore = {
 route(locale: Locale, path: string): Promise<string | null>;
 read(entityId: string, locale: Locale): Promise<PublishedContent | null>;
};
export function createPublicQueries(store: PublicStore) {
 return {
  async resolvePublicRoute({ locale, path }: { locale: string; path: string }) {
   if (!isLocale(locale) || !/^\/(?:[a-z0-9-]+(?:\/[a-z0-9-]+)*)?$/.test(path)) return null;
   const id = await store.route(locale, path);
   const content = id ? await store.read(id, locale) : null;
   if (!content) return null;
   const parsed = contentSchema.safeParse(content.payload);
   return parsed.success && parsed.data.visibility === 'public' && parsed.data.kind === content.kind && content.locale === locale ? { ...content, payload: parsed.data } : null;
  },
  async availableLocales(entityId: string): Promise<Locale[]> {
   const available = await Promise.all(locales.map(async locale => {
    const content = await store.read(entityId, locale);
    return content && content.locale === locale && contentSchema.safeParse(content.payload).success && content.payload.visibility === 'public' ? locale : null;
   }));
   return available.filter((locale): locale is Locale => locale !== null);
  }
 };
}
export async function resolvePublicRoute(input: { locale: string; path: string }) {
 const { publicQueries } = await import('./store');
 return publicQueries.resolvePublicRoute(input);
}
export async function availableLocales(entityId: string) {
 const { publicQueries } = await import('./store');
 return publicQueries.availableLocales(entityId);
}