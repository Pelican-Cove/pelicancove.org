import { z } from 'zod';
export const localeSchema = z.enum(['en', 'es', 'zh']);
export const kindSchema = z.enum(['page', 'post', 'event', 'team', 'board', 'workshop', 'partner', 'site_settings']);
export const uuidSchema = z.uuid();
const text = (max: number) => z.string().min(1).max(max).refine(value => ![...value].some(char => '<>'.includes(char) || (char.charCodeAt(0) < 32 && !'\t\n\r'.includes(char))), 'Plain text required');
export const urlSchema = z.string().max(2048).refine(value => {
 if (/[\s<>\\]/u.test(value) || [...value].some(char => char.charCodeAt(0) < 32)) return false;
 if (/^\/(?!\/)/u.test(value)) return !/%(?:2f|5c|0[0-9a-f]|1[0-9a-f])/iu.test(value);
 try { const url = new URL(value); return url.protocol === 'https:' && !url.username && !url.password; } catch { return false; }
}, 'HTTPS or local path required');
const contactHref = z.string().refine(value => /^tel:\+[1-9][0-9]{6,14}$/u.test(value) || /^mailto:[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}$/u.test(value), 'Valid phone or email link required');
const linkSchema = z.strictObject({ label: text(200), href: z.union([urlSchema, contactHref]) });
export const imageSchema = z.strictObject({ mediaId: uuidSchema, alt: text(500), caption: text(1000).optional() });
export const blockSchema = z.discriminatedUnion('type', [
 z.strictObject({ type: z.literal('heading'), level: z.union([z.literal(2), z.literal(3), z.literal(4)]), text: text(300) }),
 z.strictObject({ type: z.literal('paragraph'), text: text(10000) }),
 z.strictObject({ type: z.literal('list'), ordered: z.boolean(), items: z.array(text(2000)).min(1).max(50) }),
 z.strictObject({ type: z.literal('image'), ...imageSchema.shape }),
 z.strictObject({ type: z.literal('gallery'), images: z.array(imageSchema).min(1).max(20) }),
 z.strictObject({ type: z.literal('quote'), text: text(3000), attribution: text(300).optional() }),
 z.strictObject({ type: z.literal('link'), ...linkSchema.shape }),
 z.strictObject({ type: z.literal('cta'), ...linkSchema.shape })
]);
const blocks = z.array(blockSchema).max(100);
const base = { title: text(300), slug: z.string().max(200).regex(/^(?:[a-z0-9]+(?:[/-][a-z0-9]+)*)?$/u).refine(value => !/^(admin|api)(\/|$)/u.test(value)), visibility: z.enum(['public', 'archived']), seo: z.strictObject({ title: text(300), description: text(1000), image: imageSchema.optional() }).optional(), blocks };
export const contentSchema = z.discriminatedUnion('kind', [
 z.strictObject({ ...base, kind: z.literal('page'), eyebrow: text(300).optional(), summary: text(2000).optional() }),
 z.strictObject({ ...base, kind: z.literal('post'), excerpt: text(2000).optional(), tags: z.array(text(80)).max(30).optional() }),
 z.strictObject({ ...base, kind: z.literal('event'), startsAt: z.iso.datetime({ offset: true }).optional(), endsAt: z.iso.datetime({ offset: true }).optional(), timezone: text(100).refine(value => { try { new Intl.DateTimeFormat('en', { timeZone: value }); return true; } catch { return false; } }).optional(), venue: text(500).optional(), attendanceMode: z.enum(['in_person', 'online', 'hybrid']).optional(), gallery: z.array(imageSchema).max(20).optional() }),
 z.strictObject({ ...base, kind: z.literal('team'), name: text(200), credentials: text(300).optional(), role: text(300), languages: z.array(text(80)).max(20), portrait: imageSchema.optional() }),
 z.strictObject({ ...base, kind: z.literal('board'), name: text(200), role: text(300), portrait: imageSchema.optional() }),
 z.strictObject({ ...base, kind: z.literal('workshop'), facilitatorIds: z.array(uuidSchema).max(30).optional(), eventId: uuidSchema.optional(), inquiryLink: linkSchema.optional(), gallery: z.array(imageSchema).max(20).optional() }),
 z.strictObject({ ...base, kind: z.literal('partner'), name: text(200), logo: imageSchema.optional(), url: urlSchema.refine(value => value.startsWith('https://')), displayOrder: z.number().int().min(0).max(10000) }),
 z.strictObject({ ...base, kind: z.literal('site_settings'), contacts: z.strictObject({ phone: text(80).optional(), email: z.email().max(254).optional() }), navigation: z.array(linkSchema).max(30), footer: blocks, crisis: blocks })
]);
export type Locale = z.infer<typeof localeSchema>;
export type ContentKind = z.infer<typeof kindSchema>;
export type Target = { entityId: string; locale: Locale };
export type Link = z.infer<typeof linkSchema>;
export type Image = z.infer<typeof imageSchema>;
export type Block = z.infer<typeof blockSchema>;
export type ContentPayload = z.infer<typeof contentSchema>;
export type ContentPayloadByKind = { [K in ContentKind]: Extract<ContentPayload, { kind: K }> };
export type ContentSummary = Target & { kind: ContentKind; title: string; slug: string; revision: number };
export type PublishedContent = ContentSummary & { payload: ContentPayload; publishedVersionId: string };
export type ContentPage = { items: ContentSummary[]; nextCursor?: string };
export type ContentQuery = { kind: ContentKind; locale: Locale; cursor?: string; limit: number };
