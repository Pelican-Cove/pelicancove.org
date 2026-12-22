'use client';
export function CookieSettingsButton() {
 return <button className="cookie-settings" type="button" onClick={() => window.dispatchEvent(new Event('pelican-cookie-settings'))}>Cookie settings</button>;
}
