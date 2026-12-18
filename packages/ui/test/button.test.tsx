import { expect, it } from 'vitest';
import { render, screen } from '@testing-library/react';
import '@testing-library/jest-dom/vitest';
import { Button } from '../src/index.js';
it('renders accessible button', () => { render(<Button>Contact us</Button>); expect(screen.getByRole('button', { name: 'Contact us' })).toBeEnabled(); });
