import { compile, type CompileOptions } from '@mdx-js/mdx';
import rehypeSlug from 'rehype-slug';
import remarkGfm from 'remark-gfm';

type Primitive = string | number | boolean;

type Expression = { type: string; value?: unknown; operator?: string; argument?: Expression };

type Attribute = {
  name?: string;
  type: string;
  articleLiteral?: number | false;
  value?: string | null | {
    type: string;
    value: string;
    data?: { estree?: { type: string; sourceType?: string; body: { type: string; expression?: Expression }[] } };
  };
};

type Node = {
  type: string;
  tagName?: string;
  children?: Node[];
  name?: string | null;
  attributes?: Attribute[];
  alt?: string;
  url?: string;
  identifier?: string;
  position?: { start: { line: number } };
};

// Only registered article blocks opt in to typed literal props. Other JSX and
// all executable MDX expressions still go through MDXRemote's default filter.
const articleBlocks = new Set(['Figure', 'ComparisonFigure', 'Callout', 'Model3D']);

function isJsx(node: Node): boolean {
  return node.type === 'mdxJsxFlowElement' || node.type === 'mdxJsxTextElement';
}

function visit(node: Node, callback: (node: Node) => void): void {
  callback(node);
  for (const child of node.children ?? []) visit(child, callback);
}

function literal(attribute: Attribute): Primitive | undefined {
  if (attribute.type !== 'mdxJsxAttribute') return undefined;
  if (attribute.value === null) return true;
  if (typeof attribute.value === 'string') return attribute.value;
  const statement = attribute.value?.data?.estree?.body[0];
  if (statement?.type !== 'ExpressionStatement') return undefined;
  const expression = statement.expression;
  if (expression?.type === 'Literal') {
    const value = expression.value;
    if (typeof value === 'string' || typeof value === 'boolean' ||
        (typeof value === 'number' && Number.isFinite(value))) return value;
  }
  if (expression?.type === 'UnaryExpression' && (expression.operator === '-' || expression.operator === '+') &&
      expression.argument?.type === 'Literal' && typeof expression.argument.value === 'number' &&
      Number.isFinite(expression.argument.value)) {
    return expression.operator === '-' ? -expression.argument.value : expression.argument.value;
  }
}

// Before the expression filter runs, turn verified literals into inert
// attributes. This compiler-only property survives the MDX-to-HAST clone;
// source JSX attributes cannot set it.
function remarkLiteralArticleProps() {
  return (tree: Node) => visit(tree, (node) => {
    if (!isJsx(node) || !node.name || !articleBlocks.has(node.name)) return;
    for (const attr of node.attributes ?? []) {
      if (typeof attr.value !== 'object' || attr.value === null) continue;
      const value = literal(attr);
      if (value === undefined) continue;
      if (typeof value === 'number' || value === false) attr.articleLiteral = value;
      attr.value = value === true ? null : String(value);
    }
  });
}

function rehypeTypedArticleProps() {
  return (tree: Node) => visit(tree, (node) => {
    if (!isJsx(node)) return;
    for (const attr of node.attributes ?? []) {
      const value = attr.articleLiteral;
      if (value === undefined) continue;
      delete attr.articleLiteral;
      // Create fresh ESTree for the primitive; never copy author expression AST.
      attr.value = {
        type: 'mdxJsxAttributeValueExpression',
        value: String(value),
        data: { estree: {
          type: 'Program',
          sourceType: 'module',
          body: [{ type: 'ExpressionStatement', expression: { type: 'Literal', value } }]
        } }
      };
    }
  });
}

function rehypePlainHeadings() {
  return (tree: Node) => visit(tree, (node) => {
    const tag = isJsx(node) ? node.name : node.tagName;
    if (!tag || !/^h[1-6]$/.test(tag)) return;
    visit(node, (parent) => {
      if (!parent.children) return;
      parent.children = parent.children.flatMap((child) =>
        child.tagName === 'a' || (isJsx(child) && child.name === 'a') ? child.children ?? [] : [child]
      );
    });
  });
}

export const articleMdxOptions = {
  remarkPlugins: [remarkGfm, remarkLiteralArticleProps],
  rehypePlugins: [rehypeSlug, rehypePlainHeadings, rehypeTypedArticleProps]
} satisfies Pick<CompileOptions, 'remarkPlugins' | 'rehypePlugins'>;

type ComponentUse = {
  name: string;
  line: number;
  props: ReadonlyMap<string, Primitive | undefined>;
  spread: boolean;
};

type ArticleImageUse = {
  src: string | undefined;
  alt?: string;
  line: number;
  kind: 'Figure' | 'ComparisonFigure' | 'Model3D poster' | 'Markdown image' | 'img';
};

function stringProp(props: ComponentUse['props'], name: string): string | undefined {
  const value = props.get(name);
  return typeof value === 'string' ? value : undefined;
}

/** Compile the same syntax as the page, collecting media and JSX before normalization. */
export async function inspectArticleBody(body: string): Promise<{ components: ComponentUse[]; images: ArticleImageUse[] }> {
  const components: ComponentUse[] = [];
  const images: ArticleImageUse[] = [];
  const definitions = new Map<string, string>();
  const references: { identifier: string; alt?: string; line: number }[] = [];
  await compile(body, {
    ...articleMdxOptions,
    remarkPlugins: [
      () => (tree: Node) => visit(tree, (node) => {
        const line = node.position?.start.line ?? 1;
        if (node.type === 'image') images.push({ src: node.url, alt: node.alt, line, kind: 'Markdown image' });
        if (node.type === 'imageReference' && node.identifier !== undefined) {
          references.push({ identifier: node.identifier, alt: node.alt, line });
        }
        if (node.type === 'definition' && node.identifier !== undefined && node.url !== undefined &&
            !definitions.has(node.identifier)) {
          definitions.set(node.identifier, node.url);
        }
        if (!isJsx(node) || !node.name) return;
        const props = new Map<string, Primitive | undefined>();
        let spread = false;
        for (const attr of node.attributes ?? []) {
          if (attr.name === undefined) spread = true;
          else props.set(attr.name, literal(attr));
        }
        const name = node.name;
        components.push({ name, line, props, spread });
        if (name === 'Figure' || name === 'img') {
          images.push({ src: stringProp(props, 'src'), alt: stringProp(props, 'alt'), line, kind: name });
        } else if (name === 'ComparisonFigure') {
          images.push(
            { src: stringProp(props, 'leftSrc'), alt: stringProp(props, 'leftAlt'), line, kind: name },
            { src: stringProp(props, 'rightSrc'), alt: stringProp(props, 'rightAlt'), line, kind: name }
          );
        } else if (name === 'Model3D' && props.has('poster')) {
          images.push({ src: stringProp(props, 'poster'), line, kind: 'Model3D poster' });
        }
      }),
      ...articleMdxOptions.remarkPlugins
    ]
  });
  for (const { identifier, alt, line } of references) {
    images.push({ src: definitions.get(identifier), alt, line, kind: 'Markdown image' });
  }
  return { components, images };
}
