'use client';

// Browser MDX compile + full article layout for `/preview`.
// Layout mirrors `app/tutorial/[slug]/page.tsx` (same grid, type,
// prose, and license footer) so the preview looks like the article.
// Deliberate gaps: no JSON-LD/SEO, no adjacent-article nav, and
// frontmatter problems render as visible warnings instead of failing.
import Link from 'next/link';
import { Component, createContext, memo, useContext, useEffect, useRef, useState, type ComponentProps, type ReactNode } from 'react';

import ArticleProse, { articleProseComponents, FIGURE_SIZES } from '@/components/articles/ArticleProse';
import { createArticleFigures } from '@/components/mdx/Figure';
import Callout from '@/components/mdx/Callout';
import Model3D from '@/components/mdx/Model3D';
import { ARTICLE_LICENSE, ARTICLE_LICENSE_NOTICE } from '@/lib/article-license';
import { getCategory } from '@/lib/article-settings';
import { formatDate } from '@/lib/format';
import { compilePreviewBody, type PreviewMdxModule } from '@/lib/preview/pipeline';
import { fetchCommittedImageOriginal } from '@/lib/preview/github';
import {
  loadPreviewManifest,
  previewImageSet,
  previewSourceRel,
  type PreviewImageSet,
  type PreviewManifest
} from '@/lib/preview/manifest';
import type { PreviewParsed } from '@/lib/preview/frontmatter';

type PreviewRendererProps = {
  slug: string;
  branch: string;
  parsed: PreviewParsed;
};

class PreviewBodyBoundary extends Component<{ children: ReactNode }, { message: string | null }> {
  state: { message: string | null } = { message: null };

  static getDerivedStateFromError(error: unknown) {
    // MDX resolves component names during render, after successful compilation.
    const missing = error instanceof Error && /^Expected (?:component|object) `([^`]+)` to be defined/.exec(error.message);
    return {
      message: missing
        ? `找不到文章元件「${missing[1]}」。請確認元件名稱與大小寫。`
        : '文章內文無法顯示，請檢查 MDX 語法與元件用法後再試。'
    };
  }

  render() {
    const { message } = this.state;
    return message ? <p role="alert">{message}</p> : this.props.children;
  }
}

function MissingImage({ src, label }: { src: string; label: string }) {
  return (
    <span
      role="img"
      aria-label={label}
      data-preview-missing-image={src}
      className="block border border-dashed border-[var(--color-red)] bg-[rgba(104,19,28,0.08)] px-5 py-10 text-center text-[0.85rem] leading-[1.9] text-[var(--color-text)]"
    >
      圖片衍生檔尚未產生：{src}
      <span className="mt-2 block text-[0.78rem] text-[var(--color-muted)]">
        分支上的新圖片需等待建置產生衍生檔；合併並建置成功後會正常顯示。
      </span>
    </span>
  );
}

function PreviewPicture({ set, alt, width, height, title, sizes = FIGURE_SIZES }: { set: PreviewImageSet; alt: string; width?: number; height?: number; title?: string; sizes?: string }) {
  // eslint-disable-next-line @next/next/no-img-element -- Uses the generator's fallback and responsive variants.
  const image = <img
    src={set.fallbackSrc}
    alt={alt}
    title={title}
    width={set.width ?? width}
    height={set.height ?? height}
    style={set.width && set.height ? { aspectRatio: `${set.width} / ${set.height}` } : undefined}
    className="h-auto max-w-full"
    loading="lazy"
    decoding="async"
  />;
  if (!set.widths.length) return image;
  return (
    <picture className="contents">
      <source type="image/avif" srcSet={set.avifSrcSet} sizes={sizes} />
      <source type="image/webp" srcSet={set.webpSrcSet} sizes={sizes} />
      {image}
    </picture>
  );
}

function usePreviewOriginal(rel: string | null, branch: string) {
  const [objectUrl, setObjectUrl] = useState<string | null>(null);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- Clear the old image as its URL is revoked and its replacement starts loading.
    setObjectUrl(null);
    setFailed(false);
    if (rel === null) return;
    const controller = new AbortController();
    let url: string | null = null;
    fetchCommittedImageOriginal(rel, branch, undefined, controller.signal).then(
      (result) => {
        if (controller.signal.aborted) {
          URL.revokeObjectURL(result.objectUrl);
          return;
        }
        url = result.objectUrl;
        setObjectUrl(result.objectUrl);
      },
      () => {
        if (!controller.signal.aborted) setFailed(true);
      }
    );
    return () => {
      controller.abort();
      if (url) URL.revokeObjectURL(url);
    };
  }, [rel, branch]);
  return { objectUrl, failed };
}

/**
 * Render a committed original from the preview branch when the deployed
 * derivatives are missing.
 */
function PreviewOriginalImage({
  rel,
  branch,
  src,
  alt,
  width,
  height,
  title
}: {
  rel: string;
  branch: string;
  src: string;
  alt: string;
  width?: number;
  height?: number;
  title?: string;
}) {
  const placeholderRef = useRef<HTMLSpanElement>(null);
  const { measure } = useContext(PreviewMediaContext);
  const [nearby, setNearby] = useState(false);
  useEffect(() => {
    const placeholder = placeholderRef.current;
    if (!placeholder) return;
    const observer = new IntersectionObserver(([entry]) => {
      if (!entry.isIntersecting) return;
      observer.disconnect();
      setNearby(true);
    }, { rootMargin: '250px 0px' });
    observer.observe(placeholder);
    return () => observer.disconnect();
  }, []);

  const { objectUrl, failed } = usePreviewOriginal(nearby ? rel : null, branch);
  if (failed) return <MissingImage src={src} label={alt} />;
  if (!objectUrl) {
    return (
      <span
        ref={placeholderRef}
        role={nearby ? 'status' : undefined}
        data-preview-original-loading={src}
        className="block border border-[var(--color-line)] px-5 py-10 text-center text-[0.85rem] leading-[1.9] text-[var(--color-muted)]"
      >
        {nearby ? '原圖載入中……' : '原圖將在接近畫面時載入'}
      </span>
    );
  }
  return (
    <span className="block">
      {/* eslint-disable-next-line @next/next/no-img-element -- The browser-owned blob URL is unavailable to the server image optimizer. */}
      <img src={objectUrl} alt={alt} title={title} width={width} height={height} className="h-auto max-w-full" loading="lazy" decoding="async"
        onLoad={event => measure?.(src, event.currentTarget)} />
      <span
        data-preview-original-badge={src}
        className="mt-2 block border-l-4 border-[var(--color-red)] pl-3 text-[0.78rem] leading-[1.9] text-[var(--color-muted)] [dialog_&]:hidden"
      >
        未處理原圖預覽：此為分支上的原始檔案，尚未產生響應式衍生檔；合併並建置成功後會改用最佳化圖片。
      </span>
    </span>
  );
}

type PreviewImageProps = {
  src: string;
  alt?: string;
  width?: number;
  height?: number;
  title?: string;
};

type OriginalDimensions = Record<string, { width: number; height: number }>;
const PreviewMediaContext = createContext<{
  branch: string;
  manifest: PreviewManifest | null;
  originals: OriginalDimensions;
  measure?: (src: string, image: HTMLImageElement) => void;
}>({ branch: '', manifest: null, originals: {} });

function PreviewArticleImage({ src, alt = '', width, height, title, sizes }: PreviewImageProps & { sizes?: string }) {
  const { branch, manifest } = useContext(PreviewMediaContext);
  const resolved = previewImageSet(src, manifest);
  if (resolved && 'missing' in resolved) {
    const sourceRel = previewSourceRel(src);
    return sourceRel
      ? <PreviewOriginalImage rel={sourceRel} branch={branch} src={src} alt={alt} width={width} height={height} title={title} />
      : <MissingImage src={src} label={alt} />;
  }
  if (resolved) return <PreviewPicture set={resolved.set} alt={alt} width={width} height={height} title={title} sizes={sizes} />;
  // eslint-disable-next-line @next/next/no-img-element -- The preview uses direct URLs when no generated manifest is available.
  return <img src={src} alt={alt} title={title} width={width} height={height} className="h-auto max-w-full" loading="lazy" decoding="async" />;
}

function PreviewModel({ poster, ...props }: ComponentProps<typeof Model3D>) {
  const { branch, manifest } = useContext(PreviewMediaContext);
  const resolved = poster ? previewImageSet(poster, manifest) : null;
  const missingRel = resolved && 'missing' in resolved && poster ? previewSourceRel(poster) : null;
  const { objectUrl } = usePreviewOriginal(missingRel, branch);
  return <Model3D {...props} poster={missingRel ? objectUrl ?? undefined : poster} />;
}

function usePreviewDimensions(src: string) {
  const { manifest, originals } = useContext(PreviewMediaContext);
  const resolved = previewImageSet(src, manifest);
  return resolved && 'set' in resolved ? resolved.set : originals[src] ?? null;
}

const previewComponents = {
  ...articleProseComponents,
  img: PreviewArticleImage,
  ...createArticleFigures(PreviewArticleImage, usePreviewDimensions),
  Callout,
  Model3D: PreviewModel
};

export default memo(function PreviewRenderer({ slug, branch, parsed }: PreviewRendererProps) {
  const [compiled, setCompiled] = useState<PreviewMdxModule | null>(null);
  const [manifest, setManifest] = useState<PreviewManifest | null>(null);
  const [originals, setOriginals] = useState<OriginalDimensions>({});
  function measure(src: string, { naturalWidth: width, naturalHeight: height }: HTMLImageElement) {
    setOriginals(previous => previous[src] ? previous : { ...previous, [src]: { width, height } });
  }
  const [manifestReady, setManifestReady] = useState(false);
  const [compileError, setCompileError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    compilePreviewBody(parsed.body).then(
      (module) => {
        if (!cancelled) setCompiled(module);
      },
      () => {
        if (!cancelled) setCompileError('文章內文編譯失敗，可能是 MDX 語法或元件用法錯誤；正式建置同樣會失敗。');
      }
    );
    loadPreviewManifest().then((loaded) => {
      if (cancelled) return;
      setManifest(loaded);
      setManifestReady(true);
    });
    return () => {
      cancelled = true;
    };
  }, [parsed]);

  const { data, warnings } = parsed;
  const Content = compiled?.default;

  return (
    <article data-preview-article={slug} data-preview-branch={branch}>
      {warnings.length > 0 ? (
        <div role="note" aria-label="frontmatter 檢查" className="mx-auto max-w-[65rem] px-8 max-[767px]:px-4">
          <div className="border border-[var(--color-line)] border-l-[6px] border-l-[var(--color-red)] p-[1.4rem]">
            <p className="mb-[0.7rem] text-[0.64rem] uppercase tracking-[0.14em] text-[var(--color-muted)]">
              Frontmatter 注意（正式建置會失敗）
            </p>
            <ul className="pl-6 text-[0.9rem] leading-[1.9]">
              {warnings.map((warning) => (
                <li key={warning} className="mb-[0.55em] marker:text-[var(--color-red)]">
                  {warning}
                </li>
              ))}
            </ul>
          </div>
        </div>
      ) : null}

      <header
        className={`
        grid
        grid-cols-12
        [padding:5rem_var(--page-pad)_1.5rem]
        max-[767px]:block
        max-[767px]:[padding-bottom:1.5rem]
      `}
      >
        <div
          className={`
          col-[1/13]
          flex
          justify-between
          border-y
          border-[var(--color-line)]
          py-[0.85rem]
          gap-4
          text-sm
          uppercase
          tracking-[0.14em]
          text-[var(--color-muted)]
        `}
        >
          <Link href="/tutorial" className="max-[767px]:tracking-normal max-[767px]:[word-break:keep-all]">Tutorial / 文章索引</Link>
          <span className="min-w-0 wrap-anywhere text-right">
            Preview／{branch}／{slug}
          </span>
        </div>
        <div
          className={`
          col-[1/9]
          min-h-[47vh]
          border-r
          border-[var(--color-line)]
          p-[1.25rem_2rem_1rem_0]
          max-[980px]:col-[1/8]
          max-[767px]:min-h-0
          max-[767px]:border-r-0
          max-[767px]:border-b
          max-[767px]:p-[1rem_0_3rem]
        `}
        >
          <span
            className={`
            inline-block
            border
            border-[var(--color-line)]
            px-3
            py-[0.45rem]
            text-[0.64rem]
            uppercase
            tracking-[0.14em]
            text-[var(--color-muted)]
          `}
          >
            {getCategory(data.category)?.label ?? data.category}
            {data.draft ? ' / DRAFT' : ''}
            {' / PREVIEW'}
          </span>
          <h1
            id="preview-article-title"
            tabIndex={-1}
            className={`
            mt-6
            scroll-mt-[calc(var(--header-height)+1rem)]
            max-w-[12em]
            text-[clamp(2.8rem,6vw,6.5rem)]
            font-semibold
            leading-[1.12]
            tracking-[-0.06em]
            max-[767px]:mt-5
            max-[767px]:text-[clamp(2.6rem,12vw,4.3rem)]
          `}
          >
            {data.title}
          </h1>
        </div>
        <div
          className={`
          col-[9/13]
          flex
          flex-col
          justify-end
          p-[2rem_0_1rem_1.5rem]
          max-[980px]:col-[8/13]
          max-[767px]:p-[1.5rem_0_0]
        `}
        >
          <p
            className={`
            text-[clamp(0.95rem,1.3vw,1.12rem)]
            leading-[1.85]
            text-[rgba(10,10,10,0.78)]
          `}
          >
            {data.description}
          </p>
          <div
            className={`
            mt-10
            grid
            gap-[0.55rem]
            border-t
            border-[var(--color-line)]
            pt-4
            text-[0.64rem]
            uppercase
            tracking-[0.14em]
            text-[var(--color-muted)]
            max-[767px]:grid-cols-2
          `}
          >
            {data.date ? <span>{formatDate(data.date)}</span> : null}
            {compiled && <span>{compiled.readingMinutes} MIN READ</span>}
            <span>{data.author}</span>
          </div>
        </div>
      </header>

      <ArticleProse data-preview-body>
        {compileError ? (
          <p role="alert">{compileError}</p>
        ) : Content && manifestReady ? (
          <PreviewBodyBoundary>
            <PreviewMediaContext value={{ manifest, branch, originals, measure }}>
              <Content components={previewComponents} />
            </PreviewMediaContext>
          </PreviewBodyBoundary>
        ) : (
          <p role="status">內文編譯中……</p>
        )}
      </ArticleProse>

      <footer
        className={`
        mx-auto
        max-w-[65rem]
        px-8
        pb-12
        max-[767px]:px-4
        max-[767px]:pb-8
      `}
      >
        <p
          className={`
          border-t
          border-[var(--color-line)]
          pt-6
          text-[0.78rem]
          leading-[1.9]
          tracking-[0.04em]
          text-[var(--color-muted)]
        `}
        >
          {ARTICLE_LICENSE_NOTICE}
          <a
            href={ARTICLE_LICENSE.summaryUrl}
            target="_blank"
            rel="noopener noreferrer"
            className={`
              ml-2
              whitespace-nowrap
              underline
              underline-offset-4
            `}
          >
            授權摘要
          </a>
          <Link
            href="/licensing#articles"
            className={`
            ml-4
            whitespace-nowrap
            underline
            underline-offset-4
          `}
          >
            文章授權方式
          </Link>
        </p>
        <p className="mt-6 text-[0.78rem] leading-[1.9] tracking-[0.04em] text-[var(--color-muted)]">
          預覽來源：{branch} 分支 slug「{slug}」的已提交內容；未儲存的打字內容不會顯示。本頁不列入索引與導覽。
        </p>
        <nav aria-label="站內導覽" className="mt-6">
          <Link href="/tutorial" className="underline underline-offset-4">
            返回文章索引
          </Link>
        </nav>
      </footer>
    </article>
  );
});
