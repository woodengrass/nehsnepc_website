import { FIGURE_SIZES } from '@/components/articles/ArticleProse';

import ArticleImage, { type ArticleImageProps } from './ArticleImage';

type FigureProps = ArticleImageProps & {
  caption?: string;
};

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
