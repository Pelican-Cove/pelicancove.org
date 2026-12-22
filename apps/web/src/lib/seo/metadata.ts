import type { Metadata } from 'next';
export const CANONICAL_ORIGIN = 'https://www.pelicancove.org';
export function indexingEnabled() { return process.env.PUBLIC_INDEXING === 'true'; }
export function canonicalUrl(path: string) { return `${CANONICAL_ORIGIN}${path.split(/[?#]/)[0]}`; }
export function buildMetadata(content: { title: string; path: string; description?: string; languages?: Record<string, string>; draft?: boolean }): Metadata {
 const url = canonicalUrl(content.path);
 return { title: content.title, description: content.description, alternates: { canonical: url, languages: Object.fromEntries(Object.entries(content.languages ?? {}).map(([language, path]) => [language, canonicalUrl(path)])) }, openGraph: { title: content.title, description: content.description, url, siteName: 'Pelican Cove Counseling Center', type: 'website' }, robots: { index: indexingEnabled() && !content.draft, follow: true } };
}
