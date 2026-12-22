import { PolicyPage, policyMetadata } from '../../../components/policy-page';
export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }) { return policyMetadata((await params).locale, 'cookies'); }
export default async function Page({ params }: { params: Promise<{ locale: string }> }) { return <PolicyPage locale={(await params).locale} name="cookies" />; }
