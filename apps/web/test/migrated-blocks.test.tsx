import { describe, expect, it } from 'vitest';
import { render, screen } from '@testing-library/react';
import { MigratedBlocks, groupPhotos, splitTeam } from '../src/components/migrated-blocks';
import type { Block } from '@pelicancove/admin-agent/contracts';
const photo: Block = { type: 'image', mediaId: '00000000-0000-4000-a000-000000000000', alt: 'Staff portrait' };
const paragraph = (text: string): Block => ({ type: 'paragraph', text });
describe('migrated photo layout', () => {
 it('groups consecutive photos without changing order, alt text or input', () => {
  const input = [photo, photo, paragraph('Text'), photo];
  const before = structuredClone(input);
  expect(groupPhotos(input)).toEqual([{ type: 'gallery', images: [{ mediaId: photo.mediaId, alt: photo.alt }, { mediaId: photo.mediaId, alt: photo.alt }] }, paragraph('Text'), photo]);
  expect(input).toEqual(before);
 });
 it('groups unpictured staff independently with their full biography', () => {
  const blocks = [photo, paragraph('First Person'), paragraph('first@example.org'), paragraph('First bio.'), paragraph('Second Person'), paragraph('second@example.org'), paragraph('Second bio.')];
  expect(splitTeam(blocks)).toHaveLength(2);
  render(<MigratedBlocks blocks={blocks} media={{ [photo.mediaId]: { src: '/media/portrait.webp' } }} team />);
  const first = screen.getByRole('region', { name: 'First Person' });
  const second = screen.getByRole('region', { name: 'Second Person' });
  expect(first.textContent).toContain('First bio.');
  expect(first.textContent).not.toContain('Second Person');
  expect(second.textContent).toContain('second@example.org');
  expect(second.textContent).toContain('Second bio.');
  expect(screen.getByAltText('Staff portrait')).toBeTruthy();
 });
});
