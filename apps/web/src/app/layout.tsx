import type { ReactNode } from 'react';
import './globals.css';
import { assertSafeRuntime } from '../server/runtime';
export const metadata = { title: 'Pelican Cove Counseling Center', description: 'Care, connection, and community.' };
export default function RootLayout({ children }: { children: ReactNode }) { assertSafeRuntime(); return <html lang="en"><body>{children}</body></html>; }
