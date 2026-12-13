import ArticleImage, { type ArticleImageProps } from './ArticleImage';

type FigureProps = ArticleImageProps & {
  caption?: string;
};

// 手機滿版；桌面從 760px 內文欄扣掉左右留白與邊框。
const FIGURE_SIZES = '(max-width: 767px) 100vw, calc(760px - 4rem - 2px)';

export default function Figure({ caption, ...image }: FigureProps) {
  return (
    <figure className={`
      article-figure
      my-[3em]
      [&_img]:h-auto
      [&_img]:w-full
      [&>figcaption]:mt-[0.8rem]
      [&>figcaption]:text-right
      [&>figcaption]:tracking-[0.1em]
      [&>figcaption]:text-[var(--color-muted)]
    `}>
      <ArticleImage {...image} sizes={FIGURE_SIZES} />
      {caption ? <figcaption>{caption}</figcaption> : null}
    </figure>
  );
}
