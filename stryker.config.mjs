const config = {
  mutate: [
    'lib/article-frontmatter.ts',
    'lib/article-mdx-options.ts',
    'lib/contact/config.ts',
    'lib/contact/request.ts',
    'lib/exposure/exposure.ts',
  ],
  testRunner: 'command',
  commandRunner: {
    command: [
      'tsx --test',
      'tests/content/frontmatter.test.ts',
      'tests/content/mdx.test.ts',
      'tests/contact/*.test.ts',
      'tests/preview/mdx.test.ts',
      'tests/tools/exposure.test.ts',
    ].join(' '),
  },
  coverageAnalysis: 'off',
  reporters: ['clear-text', 'progress', 'html', 'json'],
  ignorePatterns: ['/.agent', '/.env*', '/.next', '/assets', '/test-results', '/tests/golden'],
  cleanTempDir: 'always',
};

export default config;
