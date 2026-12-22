import type { ReactElement } from 'react';
import type { Block, Media } from './types.js';
function safeHref(href: string) {
 if (/^tel:\+[1-9][0-9]{6,14}$/u.test(href) || /^mailto:[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}$/u.test(href)) return true;
 if (/[\s<>\\]/u.test(href) || [...href].some(c => c.charCodeAt(0) < 32)) return false;
 if (/^\/(?!\/)/.test(href)) return !/%(?:2f|5c|0[0-9a-f]|1[0-9a-f])/i.test(href);
 try { const url = new URL(href); return url.protocol === 'https:' && !url.username && !url.password; } catch { return false; }
}
export function ContentBlocks({ blocks, media }: { blocks: Block[]; media: Media }): ReactElement {
 const image = (item: { mediaId: string; alt: string; caption?: string }, key?: number) => {
  const asset = media[item.mediaId];
  if (!asset || !/^\/media\/[a-zA-Z0-9_/-]+\.(?:png|jpe?g|webp|avif|svg)$/.test(asset.src) || asset.src.includes('..') || (asset.width !== undefined && asset.width <= 0) || (asset.height !== undefined && asset.height <= 0)) return null;
  return <figure key={key}><img src={asset.src} alt={item.alt} width={asset.width} height={asset.height} loading="lazy" />{item.caption && <figcaption>{item.caption}</figcaption>}</figure>;
 };
 return <div className="content-blocks">{blocks.map((block, index) => {
  switch (block.type) {
   case 'heading': { const Heading = `h${block.level}` as 'h2' | 'h3' | 'h4'; return <Heading key={index}>{block.text}</Heading>; }
   case 'paragraph': return <p key={index}>{block.text}</p>;
   case 'list': { const List = block.ordered ? 'ol' : 'ul'; return <List key={index}>{block.items.map((item, i) => <li key={i}>{item}</li>)}</List>; }
   case 'quote': return <blockquote key={index}><p>{block.text}</p>{block.attribution && <cite>{block.attribution}</cite>}</blockquote>;
   case 'image': return image(block, index);
   case 'gallery': return <div className="gallery" key={index}>{block.images.map(image)}</div>;
   case 'link': case 'cta': return safeHref(block.href) ? <p key={index}><a className={block.type === 'cta' ? 'button' : undefined} href={block.href}>{block.label}</a></p> : <p key={index}>{block.label}</p>;
  }
 })}</div>;
}
