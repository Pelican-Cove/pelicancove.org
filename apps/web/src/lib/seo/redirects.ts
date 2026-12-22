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
export const goneBody = '<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><meta name="robots" content="noindex"><title>Page retired | Pelican Cove</title><style>*{box-sizing:border-box}body{margin:0;background:#fffdf8;color:#243746;font:1rem/1.65 system-ui,-apple-system,Segoe UI,sans-serif;border-top:.45rem solid #4576A1}header,main,footer{width:min(100% - 2.5rem,52rem);margin:auto;padding:1.5rem 0}header{border-bottom:3px solid #F7951D}header a{font-size:1.5rem;font-weight:700;text-decoration:none}h1{color:#305a7d;font-size:clamp(2rem,6vw,3rem);line-height:1.2}a{color:#305a7d;overflow-wrap:anywhere;text-underline-offset:.2em}nav ul{list-style:none;padding:0}nav a{display:inline-block;padding:.6rem 0;min-height:44px}:focus-visible{outline:3px solid #9a4c00;outline-offset:4px}footer{border-top:3px solid #F7951D}</style><body><header><a href="/en">Pelican Cove Counseling Center</a></header><main><h1>This page has been retired</h1><p>This content is no longer available.</p><nav aria-label="Helpful links"><ul><li><a href="/en">Pelican Cove home</a></li><li><a href="/en/contact">Contact Pelican Cove</a></li><li><a href="/en/crisis-resources">Crisis resources</a></li><li><a href="/en/cookies">Cookies and settings</a></li></ul></nav><p>If you are in immediate danger, call 911 or go to your nearest emergency room.</p></main><footer><p>Call <a href="tel:+16262148590">(626) 214-8590</a> or visit <a href="/en/contact">Contact Pelican Cove</a>.</p><p><a href="/en/cookies">Cookie settings on our Cookies page</a></p></footer></body></html>';
