import rows from '../../../../../migration/redirects.json';
export function normalizeLegacyPath(input: string): string | null {
 const path = input.split(/[?#]/)[0] ?? '';
 if (!path.startsWith('/') || path.startsWith('//') || /%(?:2f|5c|25)/i.test(path) || path.includes('\\')) return null;
 try { return decodeURIComponent(path).normalize('NFC').toLowerCase().replace(/\/+$/, '') || '/'; } catch { return null; }
}
export function resolveLegacyPath(path: string): { status: 301; target: string } | { status: 410 } | null {
 const key = normalizeLegacyPath(path);
 if (!key || /^\/(api|admin|_next|media)(\/|$)/.test(key) || ['/sitemap.xml', '/robots.txt'].includes(key)) return null;
 const row = rows.find(row => normalizeLegacyPath(row.sourcePath) === key);
 if (!row) return null;
 if (row.status === 410) return { status: 410 };
 if (row.status !== 301 || !row.targetPath || !/^\/en(?:\/[a-z0-9-]+)*$/.test(row.targetPath)) return null;
 return { status: 301, target: row.targetPath };
}
export function safeQuery(params: URLSearchParams): string {
 const page = params.getAll('page');
 return page.length === 1 && /^[1-9][0-9]{0,3}$/.test(page[0]!) ? `?page=${page[0]}` : '';
}
export const goneBody = '<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><meta name="robots" content="noindex"><title>Page retired | Pelican Cove</title><body><main><h1>This page has been retired</h1><p>This content is no longer available.</p><nav aria-label="Helpful links"><ul><li><a href="/en">Pelican Cove home</a></li><li><a href="/en/contact">Contact Pelican Cove</a></li><li><a href="/en/crisis-resources">Crisis resources</a></li><li><a href="/en/cookies">Cookies and settings</a></li></ul></nav><p>If you are in immediate danger, call 911 or go to your nearest emergency room.</p></main></body></html>';
