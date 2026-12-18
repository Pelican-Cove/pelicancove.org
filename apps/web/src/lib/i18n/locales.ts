export const locales = ['en', 'es', 'zh'] as const;
export type Locale = typeof locales[number];
export function isLocale(value: string): value is Locale { return locales.some(locale => locale === value); }
export const languageTags = { en: 'en', es: 'es', zh: 'zh-Hant' } as const;
