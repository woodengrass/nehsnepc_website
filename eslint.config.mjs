import { builtinModules } from 'node:module';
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

const sourceFiles = '**/*.{js,cjs,mjs,jsx,ts,cts,mts,tsx}';
const previewFiles = `{lib,app}/preview/${sourceFiles}`;
const frontmatterParser = 'lib/article-frontmatter.ts';
const archiveScene = 'lib/archive_scene.js';
const heavyRuntimeRestriction = {
  regex: '^(?:three|gsap|@google/model-viewer)(?:/|$)',
  allowTypeImports: true,
  message: "Use the feature's lazy loader (dynamic import): shared and initial route bundles must stay free of heavy runtimes. See AGENTS.md.",
};
const previewImportMessage = 'Use the published article API or move the caller into the preview feature: preview code is isolated from the public site. See docs/posts.md.';
const previewImportRestriction = {
  regex: '^(?:@/|(?:\\.\\.?/)*)?(?:app|lib)/preview(?:/|$)',
  message: previewImportMessage,
};
const localPreviewImportRestriction = {
  regex: '^(?:\\.\\.?/)+preview(?:/|$)',
  message: previewImportMessage,
};
function restrictDynamicImport({ regex, message }) {
  const pattern = `/${regex.replaceAll('/', '\\x2f')}/`;
  return {
    selector: `ImportExpression[source.value=${pattern}], ImportExpression[source.expressions.length=0][source.quasis.0.value.cooked=${pattern}]`,
    message,
  };
}
const dynamicPreviewImport = restrictDynamicImport(previewImportRestriction);
const dynamicLocalPreviewImport = restrictDynamicImport(localPreviewImportRestriction);
const publicSyntaxRestrictions = [...frontmatterRestrictions, dynamicPreviewImport];
const nodeImportMessage = 'Use browser APIs or browser-safe modules: preview code runs in the browser. See docs/posts.md.';

export default defineConfig([
  ...nextVitals,
  ...nextTs,
  {
    files: [sourceFiles],
    ignores: [previewFiles, frontmatterParser],
    rules: {
      'no-restricted-syntax': ['error', ...publicSyntaxRestrictions],
    },
  },
  {
    files: [`{app,lib}/${sourceFiles}`],
    ignores: [previewFiles, frontmatterParser],
    rules: {
      'no-restricted-syntax': ['error', ...publicSyntaxRestrictions, dynamicLocalPreviewImport],
    },
  },
  {
    files: [frontmatterParser],
    rules: {
      'no-restricted-syntax': ['error', dynamicPreviewImport, dynamicLocalPreviewImport],
    },
  },
  {
    files: [previewFiles],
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
    files: [sourceFiles],
    ignores: [archiveScene],
    rules: {
      'no-restricted-imports': ['error', {
        patterns: [heavyRuntimeRestriction],
      }],
    },
  },
  {
    files: [sourceFiles],
    ignores: [
      previewFiles,
      archiveScene,
      // These test harnesses exercise the preview implementation directly.
      'tests/preview/consistency.spec.ts',
      'tests/preview/github.test.ts',
      'tests/preview/mdx.test.ts',
    ],
    rules: {
      'no-restricted-imports': ['error', {
        patterns: [heavyRuntimeRestriction, previewImportRestriction],
      }],
    },
  },
  {
    files: [`{app,lib}/${sourceFiles}`],
    ignores: [previewFiles, archiveScene],
    rules: {
      'no-restricted-imports': ['error', {
        patterns: [heavyRuntimeRestriction, previewImportRestriction, localPreviewImportRestriction],
      }],
    },
  },
  {
    // AboutExperience loads this scene through import().
    files: [archiveScene],
    rules: {
      'no-restricted-imports': ['error', {
        patterns: [previewImportRestriction, localPreviewImportRestriction],
      }],
    },
  },
  {
    files: [previewFiles],
    rules: {
      'no-restricted-syntax': ['error', ...frontmatterRestrictions],
      'no-restricted-imports': ['error', {
        paths: builtinModules
          .filter((name) => !name.startsWith('node:'))
          .map((name) => ({ name, message: nodeImportMessage })),
        patterns: [heavyRuntimeRestriction, { regex: '^node:', message: nodeImportMessage }],
      }],
    },
  },
  {
    files: [`tests/${sourceFiles}`],
    rules: {
      'no-restricted-syntax': ['error', ...publicSyntaxRestrictions, {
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
    '.agent/**',
    'hunt/.cloudflare/**',
    'hunt/dist/**',
    '.next/**',
    'out/**',
    'build/**',
    'next-env.d.ts',
    '.omo/**',
    '.playwright-mcp/**',
    '.stryker-tmp/**',
    '.vercel/**',
    'test-results/**',
  ]),
]);
