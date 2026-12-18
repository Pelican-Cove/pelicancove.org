import { expect, it } from 'vitest';
import { render, screen } from '@testing-library/react';
import '@testing-library/jest-dom/vitest';
import Home from '../src/app/page.js';
it('renders Pelican Cove home', () => { render(<Home />); expect(screen.getByRole('heading', { name: 'Pelican Cove Counseling Center' })).toBeVisible(); });
