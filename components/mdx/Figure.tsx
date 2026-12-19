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

type Dimensions = { width?: number; height?: number };

function frameWidth(...images: (Dimensions | null)[]) {
  // Size the caption and images together. The taller photo limits both equal columns.
  const ratios = images.flatMap(image => image?.width && image.height ? [image.width / image.height] : []);
  if (!ratios.length) return undefined;
  const column = `88svh * ${Math.min(...ratios)}`;
  return images.length === 2 ? `calc(${column} * 2 + 0.25rem)` : `calc(${column})`;
}

function FigureFrame({ caption, source, children, maxWidth, pair }: Caption & { children: ReactNode; maxWidth?: string; pair?: boolean }) {
  return (
    <figure style={{ maxWidth }} className={`
      article-figure
      relative left-1/2 -translate-x-1/2
      ${pair ? 'w-[min(100vw,72rem)]' : 'w-full max-[767px]:w-screen'}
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
export function createArticleFigures(
  Image: ComponentType<ArticleImageProps & { sizes?: string }>,
  useDimensions: (src: string) => Dimensions | null
) {
  function Figure({ caption, source, alt, ...image }: ArticleImageProps & Caption) {
    const dimensions = useDimensions(image.src) ?? image;
    return (
      <FigureFrame caption={caption} source={source} maxWidth={frameWidth(dimensions)}>
        <Image {...image} alt={alt} sizes={FIGURE_SIZES} />
      </FigureFrame>
    );
  }

  function ComparisonFigure({ leftSrc, leftAlt, leftLabel, rightSrc, rightAlt, rightLabel, caption, source }: ComparisonProps) {
    const left = useDimensions(leftSrc);
    const right = useDimensions(rightSrc);
    const photos = [
      { side: 'left', src: leftSrc, alt: leftAlt, label: leftLabel, dimensions: left },
      { side: 'right', src: rightSrc, alt: rightAlt, label: rightLabel, dimensions: right }
    ];
    return (
      <FigureFrame caption={caption} source={source} pair maxWidth={frameWidth(left, right)}>
        <div className="grid grid-cols-2 items-start gap-1">
          {photos.map(({ side, src, alt, label, dimensions }) => (
            <ComparisonImage key={side} label={label} alt={alt}
              ratio={dimensions?.width && dimensions.height ? dimensions.width / dimensions.height : undefined}
              enlarged={<Image src={src} alt={alt} sizes="96vw" />}>
              <Image src={src} alt={alt} sizes="calc(min(50vw, 36rem) - 2px)" />
            </ComparisonImage>
          ))}
        </div>
      </FigureFrame>
    );
  }

  return { Figure, ComparisonFigure };
}
