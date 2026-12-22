export const CONSENT_VERSION = 1;
export const CONSENT_KEY = 'pelican-cove-consent';
export const CONSENT_MAX_AGE = 180 * 24 * 60 * 60 * 1000;
export type ConsentRecord = { version: number; analytics: boolean; chosenAt: number; expiresAt: number };
export function getConsent(): ConsentRecord | null {
 try {
  const value = JSON.parse(localStorage.getItem(CONSENT_KEY) ?? 'null') as ConsentRecord | null;
  const now = Date.now();
  return value && value.version === CONSENT_VERSION && typeof value.analytics === 'boolean' && Number.isFinite(value.chosenAt) && value.chosenAt <= now && value.expiresAt === value.chosenAt + CONSENT_MAX_AGE && value.expiresAt > now ? value : null;
 } catch { return null; }
}
export function setConsent({ analytics }: { analytics: boolean }): void {
 const chosenAt = Date.now();
 localStorage.setItem(CONSENT_KEY, JSON.stringify({ version: CONSENT_VERSION, analytics, chosenAt, expiresAt: chosenAt + CONSENT_MAX_AGE }));
}
export function clearAnalyticsCookies(): void {
 const hosts = location.hostname.split('.');
 const domains = ['', ...hosts.map((_, index) => hosts.slice(index).join('.')).flatMap(host => [host, `.${host}`])];
 const paths = ['/', ...location.pathname.split('/').map((_, index, parts) => parts.slice(0, index + 1).join('/') || '/')];
 for (const cookie of document.cookie.split(';')) {
  const name = cookie.split('=')[0]?.trim();
  if (!name || !/^(_ga(?:_|$)|_gid$|_gat(?:_|$))/.test(name)) continue;
  for (const domain of domains) for (const path of paths) document.cookie = `${name}=; Max-Age=0; Path=${path};${domain ? ` Domain=${domain};` : ''} SameSite=Lax`;
 }
}
