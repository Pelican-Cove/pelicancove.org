import { vi } from 'vitest';
vi.stubGlobal('fetch', vi.fn(() => { throw new Error('Unmatched network denied'); }));
