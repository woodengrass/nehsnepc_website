import { defineConfig, globalIgnores } from 'eslint/config';
import nextVitals from 'eslint-config-next/core-web-vitals';
import nextTs from 'eslint-config-next/typescript';

const frontmatterMessage = 'Use parseArticleFrontmatter(): article frontmatter accepts only YAML. See docs/posts.md.';
const frontmatterRestrictions = [
  {
    selector: ':matches(ImportDeclaration, ExportNamedDeclaration, ExportAllDeclaration, ImportExpression)[source.value=/^gray-matter(?:\\x2f|$)/]',
    message: frontmatterMessage,
  },
  {
    selector: 'CallExpression[callee.name="require"][arguments.0.value=/^gray-matter(?:\\x2f|$)/], TSExternalModuleReference[expression.value=/^gray-matter(?:\\x2f|$)/]',
    message: frontmatterMessage,
  },
];

export default defineConfig([
  ...nextVitals,
  ...nextTs,
  {
    files: ['**/*.{js,cjs,mjs,jsx,ts,cts,mts,tsx}'],
    ignores: ['lib/article-frontmatter.ts'],
    rules: {
      'no-restricted-syntax': ['error', ...frontmatterRestrictions],
    },
  },
  {
    files: ['{lib,app}/preview/**/*.{js,cjs,mjs,jsx,ts,cts,mts,tsx}'],
    ignores: ['lib/preview/request.ts'],
    rules: {
      'no-restricted-globals': ['error', {
        globals: [{
          name: 'fetch',
          message: 'Use fetchWithTimeout() from lib/preview/request.ts: preview requests need a deadline that covers the response body. See lib/preview/github-requests-need-deadlines.adr.md.',
        }],
        checkGlobalObject: true,
      }],
    },
  },
  {
    files: ['**/*.{js,cjs,mjs,jsx,ts,cts,mts,tsx}'],
    // AboutExperience loads this scene through import().
    ignores: ['lib/archive_scene.js'],
    rules: {
      'no-restricted-imports': ['error', {
        patterns: [{
          regex: '^(?:three|gsap|@google/model-viewer)(?:/|$)',
          allowTypeImports: true,
          message: "Use the feature's lazy loader (dynamic import): shared and initial route bundles must stay free of heavy runtimes. See AGENTS.md.",
        }],
      }],
    },
  },
  {
    files: ['tests/**/*.{js,cjs,mjs,jsx,ts,cts,mts,tsx}'],
    rules: {
      'no-restricted-syntax': ['error', ...frontmatterRestrictions, {
        selector: [
          'CallExpression[callee.name="waitForTimeout"]',
          'CallExpression[callee.computed=false][callee.property.name="waitForTimeout"]',
          'CallExpression[callee.computed=true][callee.property.value="waitForTimeout"]',
        ].join(', '),
        message: 'Use a locator assertion or expect.poll(): fixed delays do not establish readiness.',
      }],
    },
  },
  globalIgnores([
    '.next/**',
    'out/**',
    'build/**',
    'next-env.d.ts',
    '.omo/**',
    '.playwright-mcp/**',
    '.vercel/**',
    'test-results/**',
  ]),
]);
