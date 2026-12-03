import matter from 'gray-matter';

export function parseArticleFrontmatter(raw: string) {
  // Match gray-matter's BOM normalization before checking its engine selector.
  const source = raw.replace(/^\uFEFF/, '');
  if (matter.test(source) && !source.startsWith('----')) {
    const { name } = matter.language(source);
    if (name && !/^ya?ml$/i.test(name)) {
      throw new Error('Only YAML frontmatter is supported.');
    }
  }
  return matter(raw, { language: 'yaml' });
}
