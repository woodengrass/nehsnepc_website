import matter from 'gray-matter';
import { parse } from 'yaml';

export function parseArticleFrontmatter(raw: string) {
  // Match gray-matter's BOM normalization before checking its engine selector.
  const source = raw.replace(/^\uFEFF/, '');
  if (matter.test(source) && !source.startsWith('----')) {
    const { name } = matter.language(source);
    if (name && !/^ya?ml$/i.test(name)) {
      throw new Error('Only YAML frontmatter is supported.');
    }
  }
  // YAML 1.2 core keeps date scalars as written, including impossible dates.
  return matter(raw, { language: 'yaml', engines: { yaml: (value) => parse(value, { schema: 'core' }) } });
}
