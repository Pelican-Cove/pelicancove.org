import { clearAnalyticsCookies, getConsent } from './state';
export function stopAnalytics(measurementId?: string): void {
 if (measurementId) Reflect.set(window, `ga-disable-${measurementId}`, true);
 clearAnalyticsCookies();
 if (document.getElementById('pelican-analytics')) location.reload();
}
declare global { interface Window { dataLayer?: unknown[]; gtag?: (...args: unknown[]) => void; pelicanAnalyticsPath?: string } }
export function analyticsPathAllowed(pathname: string, allowedPaths: readonly string[]): boolean {
 const path = pathname.replace(/\/+$/, '') || '/';
 return allowedPaths.includes(path) && !/(?:^|\/)(admin|callback|intake|application|applications|confirmation|preview)(?:\/|$)/i.test(path) && !location.search && !location.hash;
}
export async function loadAnalyticsIfAllowed({ pathname, measurementId, allowedPaths = [] }: { pathname: string; measurementId?: string; allowedPaths?: readonly string[] }): Promise<void> {
 const path = pathname.replace(/\/+$/, '') || '/';
 if (!getConsent()?.analytics || !measurementId || !/^G-[A-Z0-9]+$/.test(measurementId) || !analyticsPathAllowed(path, allowedPaths)) { if (document.getElementById('pelican-analytics')) stopAnalytics(measurementId); return; }
 Reflect.set(window, `ga-disable-${measurementId}`, false);
 if (!document.getElementById('pelican-analytics')) {
  window.dataLayer = [];
  // Google documents an Arguments object, not an Array, for each command.
  // eslint-disable-next-line prefer-rest-params
  window.gtag = function () { window.dataLayer?.push(arguments); };
  window.gtag('js', new Date());
  window.gtag('config', measurementId, { send_page_view: false, allow_google_signals: false, allow_ad_personalization_signals: false, page_location: `https://www.pelicancove.org${path}`, page_referrer: '', page_title: '' });
  const script = document.createElement('script'); script.id = 'pelican-analytics'; script.async = true;
  script.src = `https://www.googletagmanager.com/gtag/js?id=${measurementId}`; document.head.append(script);
 }
 if (window.pelicanAnalyticsPath === path) return;
 window.pelicanAnalyticsPath = path;
 window.gtag?.('event', 'page_view', { page_location: `https://www.pelicancove.org${path}`, page_path: path, page_referrer: '', page_title: '' });
}
