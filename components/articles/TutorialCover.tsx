import { articleImageSet } from '@/lib/article-images';

type TutorialCoverProps = {
  src: string;
  alt: string;
  className?: string;
  sizes: string;
};

// 文章封面：managed 路徑（/images/generated/articles/<slug>/…）走 manifest
// 量測寬度組出的響應式 <picture>；未知路徑沿用原 <img> 行為。
// <picture> 使用 display:contents，不改變原有排版與 hover 動效。
export default function TutorialCover({ src, alt, className, sizes }: TutorialCoverProps) {
  const set = articleImageSet(src);
  if (!set) {
    return (
      // eslint-disable-next-line @next/next/no-img-element -- Unmanaged covers retain their intrinsic size and direct source URL.
      <img
        src={src}
        alt={alt}
        className={className}
        loading="lazy"
        decoding="async"
        fetchPriority="auto"
      />
    );
  }
  return (
    <picture className="contents">
      <source type="image/avif" srcSet={set.avifSrcSet} sizes={sizes} />
      <source type="image/webp" srcSet={set.webpSrcSet} sizes={sizes} />
      <img
        src={set.fallbackSrc}
        alt={alt}
        className={className}
        loading="lazy"
        decoding="async"
        fetchPriority="auto"
      />
    </picture>
  );
}
