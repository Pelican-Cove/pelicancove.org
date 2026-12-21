import type { Locale } from './locales';
export function localePath(locale: Locale, path = '') { return `/${locale}${path ? `/${path.replace(/^\//, '')}` : ''}`; }
