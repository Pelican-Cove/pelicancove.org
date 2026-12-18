export type Locale = 'en' | 'es' | 'zh';
export type ContentKind = 'page' | 'post' | 'event' | 'team' | 'board' | 'workshop' | 'partner' | 'site_settings';
export type Target = { entityId: string; locale: Locale };
export type Link = { label: string; href: string };
export type Image = { mediaId: string; alt: string; caption?: string };
export type Block =
 | { type: 'heading'; level: 2 | 3 | 4; text: string }
 | { type: 'paragraph'; text: string }
 | { type: 'list'; ordered: boolean; items: string[] }
 | ({ type: 'image' } & Image)
 | { type: 'gallery'; images: Image[] }
 | { type: 'quote'; text: string; attribution?: string }
 | ({ type: 'link' | 'cta' } & Link);
type Base = { title: string; slug: string; visibility: 'public' | 'archived'; seo?: { title: string; description: string; image?: Image }; blocks: Block[] };
export type ContentPayloadByKind = {
 page: Base & { kind: 'page'; summary?: string };
 post: Base & { kind: 'post'; excerpt?: string; tags?: string[] };
 event: Base & { kind: 'event'; startsAt?: string; endsAt?: string; timezone?: string; venue?: string; attendanceMode?: 'in_person' | 'online' | 'hybrid'; gallery?: Image[] };
 team: Base & { kind: 'team'; name: string; credentials?: string; role: string; languages: string[]; portrait?: Image };
 board: Base & { kind: 'board'; name: string; role: string; portrait?: Image };
 workshop: Base & { kind: 'workshop'; facilitatorIds?: string[]; eventId?: string; inquiryLink?: Link; gallery?: Image[] };
 partner: Base & { kind: 'partner'; name: string; logo?: Image; url: string; displayOrder: number };
 site_settings: Base & { kind: 'site_settings'; contacts: { phone?: string; email?: string }; navigation: Link[]; footer: Block[]; crisis: Block[] };
};
export type ContentPayload = ContentPayloadByKind[ContentKind];
export type ContentSummary = Target & { kind: ContentKind; title: string; slug: string; revision: number };
export type PublishedContent = ContentSummary & { payload: ContentPayload; publishedVersionId: string };
export type ContentPage = { items: ContentSummary[]; nextCursor?: string };
export type ContentQuery = { kind: ContentKind; locale: Locale; cursor?: string; limit: number };
