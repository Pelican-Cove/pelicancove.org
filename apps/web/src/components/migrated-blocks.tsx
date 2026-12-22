import { ContentBlocks, type Media } from '@pelicancove/ui';
import type { Block } from '@pelicancove/admin-agent/contracts';

export function groupPhotos(blocks: Block[]): Block[] {
 const grouped: Block[] = [];
 for (const block of blocks) {
  const previous = grouped.at(-1);
  if (block.type === 'image' && previous?.type === 'image') {
   grouped.splice(-1, 1, { type: 'gallery', images: [previous, block].map(({ mediaId, alt, caption }) => ({ mediaId, alt, ...(caption ? { caption } : {}) })) });
  } else if (block.type === 'image' && previous?.type === 'gallery') {
   previous.images.push({ mediaId: block.mediaId, alt: block.alt, ...(block.caption ? { caption: block.caption } : {}) });
  } else grouped.push(structuredClone(block));
 }
 return grouped;
}

// Each migrated team member starts with their portrait, followed by their name,
// role/contact and bio. A short name directly before an email also starts a
// member without a portrait, so that member never joins the preceding biography.
export function splitTeam(blocks: Block[]): Block[][] {
 const groups: Block[][] = [];
 for (let i = 0; i < blocks.length; i++) {
  const block = blocks[i]!;
  const next = blocks[i + 1];
  const isUnpicturedName = block.type === 'paragraph' && block.text.length < 100 && !block.text.includes('@') && next?.type === 'paragraph' && /^[^\s@]+@[^\s@]+$/.test(next.text) && groups.at(-1)?.some(item => item.type === 'paragraph' && item.text.includes('@'));
  if (block.type === 'image' || !groups.length || isUnpicturedName) groups.push([]);
  groups.at(-1)!.push(block);
 }
 return groups;
}

export function MigratedBlocks({ blocks, media, team = false }: { blocks: Block[]; media: Media; team?: boolean }) {
 if (!team) return <ContentBlocks blocks={groupPhotos(blocks)} media={media} />;
 return <div className="team-members">{splitTeam(blocks).map((group, index) => {
  const portrait = group[0]?.type === 'image' ? group[0] : undefined;
  const body = portrait ? group.slice(1) : group;
  const name = body[0];
  return <section className={`team-member${portrait ? '' : ' without-portrait'}`} key={index} aria-labelledby={`member-${index}`}>
   {portrait && <div className="team-portrait"><ContentBlocks blocks={[portrait]} media={media} /></div>}
   <div className="team-biography">{name?.type === 'paragraph' && <h2 id={`member-${index}`}>{name.text}</h2>}<ContentBlocks blocks={name?.type === 'paragraph' ? body.slice(1) : body} media={media} /></div>
  </section>;
 })}</div>;
}
