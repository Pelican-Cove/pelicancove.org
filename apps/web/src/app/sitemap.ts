import type { MetadataRoute } from 'next';
import { publicQueries } from '../server/content/store';
import { canonicalUrl } from '../lib/seo/metadata';
import { policies, approvedPolicyPaths } from '../lib/seo/policies';
export const dynamic = 'force-dynamic';
export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
 return [...(await publicQueries.publishedPaths()).filter(path => !/(?:^|\/)(admin|api|privacy|cookies|preview|callback|application|confirmation)(?:\/|$)/.test(path)), ...approvedPolicyPaths(policies)].map(path => ({ url: canonicalUrl(path) }));
}
