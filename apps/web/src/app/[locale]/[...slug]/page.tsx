import { PublicPage, publicMetadata } from '../../../components/public-page';
export const dynamic = 'force-dynamic';
type Props = { params: Promise<{ locale: string; slug: string[] }> };
export async function generateMetadata({ params }: Props) { const { locale, slug } = await params; return publicMetadata(locale, `/${slug.join('/')}`); }
export default async function Page({ params }: Props) { const { locale, slug } = await params; return <PublicPage locale={locale} path={`/${slug.join('/')}`} />; }
