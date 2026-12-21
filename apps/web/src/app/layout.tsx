import type { ReactNode } from 'react';
import { headers } from 'next/headers';
import './globals.css';
import { assertSafeRuntime } from '../server/runtime';
export const metadata = { title: 'Pelican Cove Counseling Center', description: 'Care, connection, and community.' };
export default async function RootLayout({ children }: { children: ReactNode }) { assertSafeRuntime(); const lang = (await headers()).get('x-public-language') ?? 'en'; return <html lang={lang}><body>{children}</body></html>; }
