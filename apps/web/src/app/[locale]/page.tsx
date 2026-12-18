import { PublicPage, publicMetadata } from '../../components/public-page';
export const dynamic = 'force-dynamic';
export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }) { const { locale } = await params; return publicMetadata(locale, '/'); }
export default async function Home({ params }: { params: Promise<{ locale: string }> }) { const { locale } = await params; return <PublicPage locale={locale} path="/" />; }
