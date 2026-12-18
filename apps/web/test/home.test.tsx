import { expect, it } from 'vitest';
import Home from '../src/app/page.js';
it('redirects root home to English public route', () => {
 expect(() => Home()).toThrow('NEXT_REDIRECT');
 try { Home(); } catch (error) { expect((error as { digest: string }).digest).toContain('/en'); }
});
