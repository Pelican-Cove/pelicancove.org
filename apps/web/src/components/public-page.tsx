import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { ContentBlocks } from '@pelicancove/ui';
import { MigratedBlocks } from './migrated-blocks';
import { resolvePublicRoute, availableLocales } from '../server/content/queries';
import { isLocale } from '../lib/i18n/locales';
import { readMedia, publicQueries } from '../server/content/store';
export async function publicMetadata(locale: string, path: string): Promise<Metadata> {
 if (!isLocale(locale)) return { robots: { index: false } };
 const content = await resolvePublicRoute({ locale, path });
 return content ? { title: content.payload.seo?.title ?? content.title, description: content.payload.seo?.description } : { title: 'Translation unavailable', robots: { index: false, follow: true } };
}
export async function PublicPage({ locale, path }: { locale: string; path: string }) {
 if (!isLocale(locale)) notFound();
 const content = await resolvePublicRoute({ locale, path });
 if (!content) {
  if (locale === 'en') notFound();
  return <main id="main-content" tabIndex={-1} className="shell unavailable" lang="en"><p className="eyebrow">Pelican Cove</p><h1>Translation unavailable</h1><p>This page is not yet available in your selected language.</p><a className="button" href="/en">Visit the English site</a></main>;
 }
 const payload = content.payload;
 const languages = await availableLocales(content.entityId);
 const media = await readMedia();
 const equivalents = await Promise.all(languages.map(async language => ({ language, path: await publicQueries.pathFor(content.entityId, language) })));
 return <main id="main-content" tabIndex={-1} className="shell public-page"><nav aria-label="Available languages" className="language-links">{equivalents.filter(item => item.path !== null).map(({ language, path: equivalent }) => <a key={language} href={`/${language}${equivalent === '/' ? '' : equivalent}`} lang={language === 'zh' ? 'zh-Hant' : language}>{language === 'en' ? 'English' : language === 'es' ? 'Español' : '繁體中文'}</a>)}</nav><article>{payload.kind === 'page' && payload.eyebrow && <p className="eyebrow">{payload.eyebrow}</p>}<h1>{payload.title}</h1>{payload.kind === 'page' && payload.summary && <p className="lead">{payload.summary}</p>}{(payload.kind === 'team' || payload.kind === 'board') && <><p className="lead">{payload.name}{payload.kind === 'team' && payload.credentials ? `, ${payload.credentials}` : ''}</p><p>{payload.role}</p>{payload.kind === 'team' && <p>{payload.languages.join(', ')}</p>}{payload.portrait && <ContentBlocks blocks={[{ type: 'image', ...payload.portrait }]} media={media} />}</>}{payload.kind === 'post' && payload.excerpt && <p className="lead">{payload.excerpt}</p>}{payload.kind === 'event' && <aside><h2>Event archive</h2><p>Historical community event. This is not a booking calendar.</p>{payload.venue && <p>{payload.venue}</p>}</aside>}{payload.kind === 'partner' && <><p>{payload.name}</p>{payload.logo && <ContentBlocks blocks={[{ type: 'image', ...payload.logo }]} media={media} />}<ContentBlocks blocks={[{ type: 'link', label: `Visit ${payload.name}`, href: payload.url }]} media={media} /></>}<MigratedBlocks blocks={payload.blocks} media={media} team={path === '/team'} />{(payload.kind === 'workshop' || payload.kind === 'event') && payload.gallery && <ContentBlocks blocks={[{ type: 'gallery', images: payload.gallery }]} media={media} />}{payload.kind === 'workshop' && payload.inquiryLink && <ContentBlocks blocks={[{ type: 'link', ...payload.inquiryLink }]} media={media} />}{path === '/donate' && <section><h2>Support accessible care</h2><p><a className="button" href="https://donorbox.org/embed/give-monthly-9?default_interval=m&amp;show_content=true">Donate securely through Donorbox</a></p><p>Donations are handled on the external provider’s website.</p></section>}{path === '/contact' && <section><h2>Contact us</h2><p><a href="tel:+16262148590">(626) 214-8590</a></p><p><a href="mailto:contact@pelicancove.org">contact@pelicancove.org</a></p><p>Please do not send clinical or confidential information by email.</p></section>}</article></main>;
}
