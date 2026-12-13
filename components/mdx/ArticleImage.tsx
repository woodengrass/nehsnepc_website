import { articleImageSet } from '@/lib/article-images';

export type ArticleImageProps = {
  src: string;
  alt?: string;
  width?: number;
  height?: number;
  title?: string;
};

const ARTICLE_IMAGE_SIZES = '(max-width: 767px) 100vw, 760px';

// Shared by Figure and the Markdown img override. The picture is valid in
// paragraphs too, unlike the Figure wrapper and its caption.
export default function ArticleImage({ src, alt = '', title, width, height, sizes = ARTICLE_IMAGE_SIZES }: ArticleImageProps & { sizes?: string }) {
  const set = articleImageSet(src);
  const image = (
    // eslint-disable-next-line @next/next/no-img-element -- Article derivatives already provide the optimized sizes.
    <img
      src={set?.fallbackSrc ?? src}
      alt={alt}
      title={title}
      width={set?.width ?? width}
      height={set?.height ?? height}
      className="h-auto max-w-full"
      loading="lazy"
      decoding="async"
    />
  );
  if (!set?.widths.length) return image;

  return (
    <picture className="contents">
      <source type="image/avif" srcSet={set.avifSrcSet} sizes={sizes} />
      <source type="image/webp" srcSet={set.webpSrcSet} sizes={sizes} />
      {image}
    </picture>
  );
}
