import { NextResponse, type NextRequest } from 'next/server';
import { isLocale } from './lib/i18n/locales';
import { resolvePublicRoute } from './server/content/queries';
import { resolveLegacyPath, safeQuery, goneBody } from './lib/seo/redirects';
export async function proxy(request: NextRequest) {
 const legacy = resolveLegacyPath(request.nextUrl.pathname);
 if (legacy?.status === 301) return new NextResponse(null, { status: 301, headers: { location: new URL(legacy.target + safeQuery(request.nextUrl.searchParams), process.env.PUBLIC_SITE_ORIGIN === 'http://127.0.0.1:3100' && process.env.ADMIN_AUTH_MODE === 'test' ? 'http://127.0.0.1:3100' : 'https://www.pelicancove.org').href } });
 if (legacy?.status === 410) return new NextResponse(goneBody, { status: 410, headers: { 'content-type': 'text/html; charset=utf-8', 'x-robots-tag': 'noindex' } });
 const segments = request.nextUrl.pathname.split('/');
 if (isLocale(segments[1] ?? '')) {
  try { await resolvePublicRoute({ locale: segments[1]!, path: `/${segments.slice(2).join('/')}` }); }
  catch { return new NextResponse('Content temporarily unavailable. Please call (626) 214-8590 or try again later.', { status: 503, headers: { 'cache-control': 'no-store', 'x-robots-tag': 'noindex', 'content-type': 'text/plain; charset=utf-8', 'retry-after': '60' } }); }
 }
 const headers = new Headers(request.headers);
 const locale = request.nextUrl.pathname.split('/')[1];
 headers.set('x-public-language', locale === 'zh' ? 'zh-Hant' : locale === 'es' ? 'es' : 'en');
 const response = NextResponse.next({ request: { headers } });
 if (process.env.PUBLIC_INDEXING !== 'true') response.headers.set('X-Robots-Tag', 'noindex');
 return response;
}
export const config = { matcher: ['/((?!api|_next|media).*)'] };
