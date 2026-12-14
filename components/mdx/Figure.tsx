import { FIGURE_SIZES } from '@/components/articles/ArticleProse';

import type { ComponentType, ReactNode } from 'react';
import { isFigureSource } from '@/lib/figure-source';
import type { ArticleImageProps } from './ArticleImage';
import ComparisonImage from './ComparisonImage';
import MDXLink from './MDXLink';

type Caption = {
  caption?: string;
  source?: string;
};

type ComparisonProps = Caption & {
  leftSrc: string;
  leftAlt: string;
  leftLabel: string;
  rightSrc: string;
  rightAlt: string;
  rightLabel: string;
};

function FigureFrame({ caption, source, children }: Caption & { children: ReactNode }) {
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
      {children}
      {caption ? (
        <figcaption>
          {isFigureSource(source) ? <MDXLink href={source}>{caption}</MDXLink> : caption}
        </figcaption>
      ) : null}
    </figure>
  );
}

// Production reads the generated manifest on the server; preview resolves branch media in the browser.
export function createArticleFigures(Image: ComponentType<ArticleImageProps & { sizes?: string }>) {
  function Figure({ caption, source, alt, ...image }: ArticleImageProps & Caption) {
    return (
      <FigureFrame caption={caption} source={source}>
        <Image {...image} alt={alt} sizes={FIGURE_SIZES} />
      </FigureFrame>
    );
  }

  function ComparisonFigure({ leftSrc, leftAlt, leftLabel, rightSrc, rightAlt, rightLabel, caption, source }: ComparisonProps) {
    const photos = [
      { side: 'left', src: leftSrc, alt: leftAlt, label: leftLabel },
      { side: 'right', src: rightSrc, alt: rightAlt, label: rightLabel }
    ];
    return (
      <FigureFrame caption={caption} source={source}>
        <div className="relative left-1/2 grid w-[min(100vw,56rem)] -translate-x-1/2 grid-cols-2 items-start gap-1">
          {photos.map(({ side, src, alt, label }) => (
            <ComparisonImage key={side} label={label} alt={alt} enlarged={<Image src={src} alt={alt} sizes="96vw" />}>
              <Image src={src} alt={alt} sizes="(max-width: 896px) 50vw, 446px" />
            </ComparisonImage>
          ))}
        </div>
      </FigureFrame>
    );
  }

  return { Figure, ComparisonFigure };
}
