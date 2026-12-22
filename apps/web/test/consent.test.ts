import { beforeEach, expect, it, vi } from 'vitest';
import { loadAnalyticsIfAllowed, stopAnalytics } from '../src/lib/consent/analytics';
import { setConsent } from '../src/lib/consent/state';
let script: unknown;
beforeEach(() => {
 const data = new Map<string, string>(); script = null;
 vi.stubGlobal('localStorage', { getItem: (key: string) => data.get(key) ?? null, setItem: (key: string, value: string) => data.set(key, value) });
 vi.stubGlobal('location', { search: '', hash: '', pathname: '/en', hostname: 'localhost', reload: vi.fn() });
 vi.stubGlobal('window', {});
 vi.stubGlobal('document', { cookie: '', getElementById: () => script, createElement: () => ({}), head: { append: (value: unknown) => { script = value; } } });
 setConsent({ analytics: true });
});
it('counts each allowed path change once after script exists', async () => {
 const options = { measurementId: 'G-TEST123', allowedPaths: ['/en', '/en/contact'] };
 await loadAnalyticsIfAllowed({ ...options, pathname: '/en' });
 await loadAnalyticsIfAllowed({ ...options, pathname: '/en' });
 await loadAnalyticsIfAllowed({ ...options, pathname: '/en/contact' });
 const events = window.dataLayer?.map(value => Array.from(value as IArguments)).filter(value => value[0] === 'event');
 expect(events).toHaveLength(2);
});
it('stops loaded analytics immediately with disable flag and reload', async () => {
 await loadAnalyticsIfAllowed({ pathname: '/en', measurementId: 'G-TEST123', allowedPaths: ['/en'] });
 stopAnalytics('G-TEST123');
 expect(Reflect.get(window, 'ga-disable-G-TEST123')).toBe(true);
 expect(location.reload).toHaveBeenCalledOnce();
});
it('missing measurement ID keeps analytics off', async () => {
 await loadAnalyticsIfAllowed({ pathname: '/en', allowedPaths: ['/en'] }); expect(script).toBeNull();
});
for (const path of ['/admin', '/en/intake', '/en/application', '/en/preview', '/en/draft']) it(`never loads analytics on ${path}`, async () => {
 await loadAnalyticsIfAllowed({ pathname: path, measurementId: 'G-TEST123', allowedPaths: ['/en'] }); expect(script).toBeNull();
});
it('allows trailing slash published paths', async () => {
 await loadAnalyticsIfAllowed({ pathname: '/en/', measurementId: 'G-TEST123', allowedPaths: ['/en'] });
 expect(script).not.toBeNull();
});
it('gtag queues documented Arguments objects, never arrays', async () => {
 await loadAnalyticsIfAllowed({ pathname: '/en', measurementId: 'G-TEST123', allowedPaths: ['/en'] });
 expect(Object.prototype.toString.call(window.dataLayer?.[0])).toBe('[object Arguments]');
});
