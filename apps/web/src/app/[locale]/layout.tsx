import type { ReactNode } from 'react';
import { notFound } from 'next/navigation';
import { isLocale } from '../../lib/i18n/locales';
import { Navigation } from '../../components/navigation';
import { Footer } from '../../components/footer';
import { SkipLink } from '../../components/skip-link';
import { Consent } from '../../components/consent';
import { publicQueries } from '../../server/content/store';
export default async function PublicLayout({ children, params }: { children: ReactNode; params: Promise<{ locale: string }> }) {
 const { locale } = await params; if (!isLocale(locale)) notFound();
 return <><SkipLink /><header><div className="shell"><a className="brand" href="/en">Pelican Cove<span>Counseling Center</span></a><Navigation locale={locale} /></div></header><Consent measurementId={process.env.GA_MEASUREMENT_ID} allowedPaths={process.env.GA_MEASUREMENT_ID ? await publicQueries.publishedPaths() : []} />{children}<Footer /></>;
}
