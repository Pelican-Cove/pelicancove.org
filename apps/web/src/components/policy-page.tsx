import { policies, policyParagraphs } from '../lib/seo/policies';
import { buildMetadata } from '../lib/seo/metadata';
export function policyMetadata(locale: string, name: keyof typeof policies.pages) {
 return buildMetadata({ title: policies.pages[name].title, path: `/${locale}/${name}`, draft: policies.status !== 'approved' || locale !== 'en' });
}
export function PolicyPage({ locale, name }: { locale: string; name: keyof typeof policies.pages }) {
 if (locale !== 'en') return <main id="main-content" tabIndex={-1} className="shell unavailable" lang="en"><h1>Translation unavailable</h1><p>This policy draft is available in English only.</p><a href={`/en/${name}`}>Read English draft</a></main>;
 const policy = policies.pages[name];
 return <main id="main-content" tabIndex={-1} className="shell public-page"><article><h1>{policy.title}</h1>{policyParagraphs(policies, name).map(paragraph => <p key={paragraph}>{paragraph}</p>)}<p>Content version {policies.version}. Status: {policies.status}.</p></article></main>;
}
