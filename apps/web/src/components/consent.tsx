'use client';
import { useEffect, useRef, useState } from 'react';
import { usePathname } from 'next/navigation';
import { clearAnalyticsCookies, getConsent, setConsent } from '../lib/consent/state';
import { analyticsPathAllowed, loadAnalyticsIfAllowed, stopAnalytics } from '../lib/consent/analytics';
export function Consent({ measurementId, allowedPaths }: { measurementId?: string; allowedPaths: string[] }) {
 const [needsChoice, setNeedsChoice] = useState(false);
 const dialog = useRef<HTMLDialogElement>(null);
 const opener = useRef<HTMLElement | null>(null);
 const pathname = usePathname();
 useEffect(() => {
  const refresh = () => {
   const record = getConsent(); setNeedsChoice(!record);
   if (!record?.analytics) { stopAnalytics(measurementId); return; }
   if (!analyticsPathAllowed(location.pathname, allowedPaths)) { stopAnalytics(measurementId, false); return; }
   void loadAnalyticsIfAllowed({ pathname: location.pathname, measurementId, allowedPaths });
  };
  const originalPush = history.pushState;
  const originalReplace = history.replaceState;
  const guard = (original: typeof history.pushState): typeof history.pushState => function (data, unused, url) {
   if (url && document.getElementById('pelican-analytics')) {
    const target = new URL(String(url), location.href);
    if (target.search || (target.hash && (target.pathname !== location.pathname || !document.getElementById(target.hash.slice(1)))) || !analyticsPathAllowed(target.pathname, allowedPaths)) {
     if (measurementId) Reflect.set(window, `ga-disable-${measurementId}`, true);
    }
   }
   original.call(history, data, unused, url); refresh();
  };
  history.pushState = guard(originalPush); history.replaceState = guard(originalReplace);
  const openSettings = () => { opener.current = document.activeElement as HTMLElement; dialog.current?.showModal(); };
  window.addEventListener('pelican-cookie-settings', openSettings);
  refresh(); const timer = window.setInterval(refresh, 1000);
  window.addEventListener('storage', refresh);
  window.addEventListener('hashchange', refresh);
  window.addEventListener('popstate', refresh);
  return () => { window.removeEventListener('pelican-cookie-settings', openSettings); history.pushState = originalPush; history.replaceState = originalReplace; clearInterval(timer); window.removeEventListener('storage', refresh); window.removeEventListener('hashchange', refresh); window.removeEventListener('popstate', refresh); };
 }, [pathname, measurementId, allowedPaths]);
 function close() { dialog.current?.close(); opener.current?.focus(); }
 function choose(analytics: boolean) {
  const withdrawal = !analytics && (getConsent()?.analytics || !!document.getElementById('pelican-analytics'));
  try { setConsent({ analytics }); } catch { setNeedsChoice(true); close(); return; }
  setNeedsChoice(false); close();
  if (!analytics) clearAnalyticsCookies();
  if (withdrawal) { stopAnalytics(measurementId); return; }
  if (analytics) void loadAnalyticsIfAllowed({ pathname, measurementId, allowedPaths });
 }
 const buttons = <div className="consent-actions"><button type="button" onClick={() => choose(true)}>Accept optional cookies</button><button type="button" onClick={() => choose(false)}>Reject optional cookies</button></div>;
 return <>{needsChoice && <section className="consent-banner" aria-label="Cookie choices"><div className="shell"><h2>Optional analytics cookies</h2><p>Google Analytics stays off unless you accept. Change your choice in footer Cookie settings. <a href="/en/cookies">Read about cookies</a>.</p>{buttons}</div></section>}<dialog ref={dialog} aria-labelledby="cookie-settings-title" onCancel={() => { opener.current?.focus(); }}><h2 id="cookie-settings-title">Cookie settings</h2><p>Essential storage remembers your cookie choice for up to 180 days. Optional Google Analytics stays off unless you accept. Rejecting also withdraws earlier consent and removes analytics cookies.</p>{buttons}<button type="button" onClick={close}>Close settings</button></dialog></>;
}
