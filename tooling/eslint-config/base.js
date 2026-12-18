import js from '@eslint/js';
import ts from 'typescript-eslint';
export default [ { ignores: ['dist/**', '.next/**', 'generated/**', 'next-env.d.ts'] }, js.configs.recommended, ...ts.configs.recommended ];
