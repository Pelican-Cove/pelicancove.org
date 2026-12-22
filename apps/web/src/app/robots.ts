import type { MetadataRoute } from 'next';
import { CANONICAL_ORIGIN, indexingEnabled } from '../lib/seo/metadata';
export const dynamic = 'force-dynamic';
export default function robots(): MetadataRoute.Robots {
 return { rules: { userAgent: '*', ...(indexingEnabled() ? { allow: '/', disallow: ['/admin', '/api/', '/*/preview', '/*/callback', '/*/application', '/*/confirmation'] } : { disallow: '/' }) }, sitemap: `${CANONICAL_ORIGIN}/sitemap.xml` };
}
