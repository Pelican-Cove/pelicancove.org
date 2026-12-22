import { render, screen } from '@testing-library/react';
import { expect, it } from 'vitest';
import { ContentBlocks } from '../src/blocks/renderer.js';
it('renders plain text and only safe local media and links', () => {
 const { container } = render(<ContentBlocks blocks={[
  { type: 'paragraph', text: '<script>alert(1)</script>' },
  { type: 'heading', level: 2, text: 'Care' },
  { type: 'list', ordered: true, items: ['One'] },
  { type: 'quote', text: 'Together', attribution: 'Community' },
  { type: 'link', label: 'Unsafe', href: 'javascript:alert(1)' },
  { type: 'cta', label: 'Contact', href: '/en/contact' },
  { type: 'image', mediaId: 'photo', alt: 'Office', caption: 'Welcome' },
  { type: 'gallery', images: [{ mediaId: 'bad', alt: 'Bad' }] }
 ]} media={{ photo: { src: '/media/office.jpg', width: 640, height: 480 }, bad: { src: 'https://example.org/x.jpg', width: 1, height: 1 } }} />);
 expect(screen.getByText('<script>alert(1)</script>')).toBeTruthy();
 expect(container.querySelector('script')).toBeNull();
 expect(screen.getByRole('heading', { name: 'Care' })).toBeTruthy();
 expect(screen.getByRole('link', { name: 'Contact' }).getAttribute('href')).toBe('/en/contact');
 expect(container.querySelector('[href^="javascript"]')).toBeNull();
 expect(screen.getAllByRole('img')).toHaveLength(1);
 expect(screen.getByAltText('Office').getAttribute('src')).toBe('/media/office.jpg');
});
it('renders strict phone/email links while rejecting injected contact URLs', () => {
 const phone = 'tel:' + '+1' + '626' + '214' + '8590';
 const { container } = render(<ContentBlocks media={{}} blocks={[
  { type: 'link', label: 'Phone', href: phone },
  { type: 'link', label: 'Email', href: 'mailto:contact@pelicancove.org' },
  { type: 'link', label: 'Injected', href: 'mailto:contact@pelicancove.org?body=unsafe' },
  { type: 'link', label: 'Bad phone', href: 'tel:+123%0a456' }
 ]} />);
 expect(screen.getByRole('link', { name: 'Phone' }).getAttribute('href')).toBe(phone);
 expect(screen.getByRole('link', { name: 'Email' }).getAttribute('href')).toBe('mailto:contact@pelicancove.org');
 expect(container.querySelectorAll('a')).toHaveLength(2);
});
