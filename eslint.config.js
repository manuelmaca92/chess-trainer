import js from '@eslint/js';
import { defineConfig, globalIgnores } from 'eslint/config';
import tseslint from 'typescript-eslint';

const NODE_BUILTINS = ['node:*', 'fs', 'fs/*', 'path', 'os', 'child_process', 'readline', 'events', 'stream', 'url'];

const CORE_FORBIDDEN_IMPORTS = [
  { group: NODE_BUILTINS, message: 'El núcleo no depende de la plataforma: define un puerto.' },
  { group: ['chess.js', 'stockfish', 'vite', '@chess-trainer/adapters', '@chess-trainer/adapters/*'], message: 'El núcleo no depende de librerías ni de adaptadores: define un puerto.' },
];

const DOMAIN_FORBIDDEN_IMPORTS = [
  ...CORE_FORBIDDEN_IMPORTS,
  { group: ['**/application/**', '../application', '../../application'], message: 'El dominio no conoce la capa de aplicación.' },
];

export default defineConfig(
  globalIgnores(['**/node_modules/**', '**/dist/**', 'apps/*/public/engine/**']),
  js.configs.recommended,
  tseslint.configs.strictTypeChecked,
  tseslint.configs.stylisticTypeChecked,
  {
    languageOptions: {
      parserOptions: { projectService: true, tsconfigRootDir: import.meta.dirname },
    },
  },
  {
    name: 'clean-code-guard-rails',
    rules: {
      complexity: ['error', 8],
      'max-depth': ['error', 3],
      'max-params': ['error', 4],
      'max-lines-per-function': ['error', { max: 30, skipBlankLines: true, skipComments: true }],
      'max-lines': ['error', { max: 220, skipBlankLines: true, skipComments: true }],
      'no-console': 'error',
      'no-restricted-syntax': ['error', { selector: 'TSEnumDeclaration', message: 'Usa uniones de literales en lugar de enum.' }],
      '@typescript-eslint/consistent-type-imports': 'error',
      '@typescript-eslint/explicit-module-boundary-types': 'error',
      '@typescript-eslint/prefer-readonly': 'error',
      '@typescript-eslint/switch-exhaustiveness-check': 'error',
      '@typescript-eslint/restrict-template-expressions': ['error', { allowNumber: true }],
    },
  },
  {
    name: 'core-depends-on-nothing',
    files: ['packages/core/src/**/*.ts'],
    ignores: ['packages/core/src/domain/**'],
    rules: { 'no-restricted-imports': ['error', { patterns: CORE_FORBIDDEN_IMPORTS }] },
  },
  {
    name: 'domain-depends-on-nothing',
    files: ['packages/core/src/domain/**/*.ts'],
    rules: { 'no-restricted-imports': ['error', { patterns: DOMAIN_FORBIDDEN_IMPORTS }] },
  },
  {
    name: 'portable-adapters-are-platform-free',
    files: ['packages/adapters/src/**/*.ts'],
    ignores: ['packages/adapters/src/node/**'],
    rules: { 'no-restricted-imports': ['error', { patterns: [{ group: NODE_BUILTINS, message: 'Solo src/node puede usar Node.' }] }] },
  },
  {
    name: 'console-only-at-the-edges',
    files: ['apps/puzzle-generator/src/*.ts', 'apps/*/scripts/**/*.ts', 'scripts/**/*.ts'],
    rules: { 'no-console': 'off' },
  },
  {
    name: 'tests',
    files: ['**/test/**/*.ts'],
    rules: {
      'max-lines-per-function': 'off',
      'max-lines': 'off',
      '@typescript-eslint/no-non-null-assertion': 'off',
    },
  },
  {
    name: 'plain-javascript',
    files: ['**/*.js'],
    extends: [tseslint.configs.disableTypeChecked],
  },
);
