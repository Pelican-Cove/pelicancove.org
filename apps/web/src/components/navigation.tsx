'use client';
import { useState } from 'react';
import { navigation } from '../lib/i18n/labels';
import { localePath } from '../lib/i18n/routing';
import type { Locale } from '../lib/i18n/locales';
export function Navigation({ locale }: { locale: Locale }) {
 const [open, setOpen] = useState(false);
 return <><button className="menu-toggle" aria-expanded={open} aria-controls="main-navigation" onClick={() => setOpen(!open)}>Menu</button><nav id="main-navigation" aria-label="Main navigation" className={open ? 'navigation open' : 'navigation'}>{navigation.map(([label, path]) => <a key={label} href={localePath(locale, path)} onClick={() => setOpen(false)}>{label}</a>)}</nav></>;
}
