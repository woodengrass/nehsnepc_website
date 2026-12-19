import { createProcessor } from '@mdx-js/mdx';
import remarkGfm from 'remark-gfm';

const parser = createProcessor({ remarkPlugins: [remarkGfm] });
const CJK_PATTERN = /[\u3400-\u4dbf\u4e00-\u9fff\uf900-\ufaff]/g;

type ProseNode = { type: string; value?: string; children?: ProseNode[] };

function prose(node: ProseNode): string {
  if (node.type === 'text') return node.value ?? '';
  if (node.type === 'mdxJsxFlowElement' || node.type === 'mdxJsxTextElement') return '';
  return node.children?.map(prose).join(' ') ?? '';
}

/** Both article loaders strip frontmatter before passing the MDX body. */
export function readingMinutes(body: string): number {
  const text = prose(parser.parse(body));
  const cjkCharacters = (text.match(CJK_PATTERN) ?? []).length;
  const latinWords = (text.match(/[A-Za-z0-9]+(?:['_-][A-Za-z0-9]+)*/g) ?? []).length;
  return Math.max(1, Math.round(cjkCharacters / 450 + latinWords / 220));
}
