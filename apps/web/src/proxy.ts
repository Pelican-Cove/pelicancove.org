import { NextResponse, type NextRequest } from 'next/server';
import { isLocale } from './lib/i18n/locales';
import { resolvePublicRoute } from './server/content/queries';
export async function proxy(request: NextRequest) {
 const segments = request.nextUrl.pathname.split('/');
 if (isLocale(segments[1] ?? '')) {
  try { await resolvePublicRoute({ locale: segments[1]!, path: `/${segments.slice(2).join('/')}` }); }
  catch { return new NextResponse('Content temporarily unavailable. Please call (626) 214-8590 or try again later.', { status: 503, headers: { 'cache-control': 'no-store', 'x-robots-tag': 'noindex', 'content-type': 'text/plain; charset=utf-8', 'retry-after': '60' } }); }
 }
 const headers = new Headers(request.headers);
 const locale = request.nextUrl.pathname.split('/')[1];
 headers.set('x-public-language', locale === 'zh' ? 'zh-Hant' : locale === 'es' ? 'es' : 'en');
 return NextResponse.next({ request: { headers } });
}
export const config = { matcher: ['/((?!api|_next|media).*)'] };
