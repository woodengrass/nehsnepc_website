import Link from 'next/link';

import { getCategory, type ArticleMeta } from '@/lib/content';
import { formatDate } from '@/lib/format';
import TutorialCover from './TutorialCover';

type TutorialCardProps = {
  article: ArticleMeta;
  index: number;
};

export default function TutorialCard({ article, index }: TutorialCardProps) {
  const featured = index === 0;
  const titleId = `tutorial-title-${article.slug}`;

  return (
    <article className={`
      min-w-0
      border-b
      border-r
      border-[var(--color-line)]
      ${featured ? 'col-span-2 max-[767px]:col-auto' : ''}
    `}>
      <Link
        href={`/tutorial/${article.slug}`}
        aria-labelledby={titleId}
        className={`
          relative
          flex
          h-full
          flex-col
          focus-visible:z-10
          focus-visible:outline-offset-2
        `}
      >
        <div className={`
          group/cover
          relative
          overflow-hidden
          bg-[var(--color-surface)]
          ${featured ? 'aspect-[2/1] max-[767px]:aspect-[4/3]' : 'aspect-[4/3]'}
        `}>
          <span
            aria-hidden="true"
            className={`
              absolute
              right-4
              top-4
              z-[3]
              min-w-[2.3rem]
              bg-[var(--color-paper)]
              px-[0.45rem]
              py-[0.35rem]
              text-center
              text-[0.61rem]
              tracking-[0.1em]
              text-[var(--color-ink)]
            `}
          >
            {String(index + 1).padStart(2, '0')}
          </span>
          {article.cover ? (
            <>
              <TutorialCover
                src={article.cover}
                alt={article.coverAlt ?? article.title}
                sizes={featured
                  ? '(max-width: 980px) 100vw, 66vw'
                  : '(max-width: 767px) 100vw, (max-width: 980px) 50vw, 33vw'}
                className={`
                  h-[108%]
                  w-[108%]
                  max-w-none
                  -translate-x-[3%]
                  -translate-y-[3%]
                  grayscale-[0.85]
                  contrast-[1.12]
                  brightness-[0.72]
                  motion-safe:[transition:filter_var(--transition-slow),translate_var(--transition-slow)]
                  motion-safe:group-hover/cover:translate-x-0
                  group-hover/cover:grayscale-[0.08]
                  group-hover/cover:contrast-[1.06]
                  group-hover/cover:brightness-[0.88]
                `}
              />
              <span
                aria-hidden="true"
                className={`
                  pointer-events-none
                  absolute
                  inset-0
                  bg-[linear-gradient(115deg,rgba(16,43,78,0.58),transparent_42%,rgba(104,19,28,0.32))]
                  mix-blend-multiply
                `}
              />
            </>
          ) : (
            <span
              aria-hidden="true"
              className={`
                grid
                h-full
                w-full
                place-items-center
                text-[clamp(2rem,5vw,4rem)]
                font-bold
                tracking-[-0.05em]
                text-[rgba(10,10,10,0.18)]
              `}
            >
              NEPC
            </span>
          )}
        </div>
        <div className={`
          relative
          flex
          min-h-56
          flex-1
          flex-col
          overflow-hidden
          p-[1.2rem]
          after:absolute
          after:-bottom-8
          after:-right-8
          after:h-20
          after:w-20
          after:rotate-45
          after:border
          after:border-[var(--color-line)]
          ${index % 3 === 0
            ? 'after:border-0 after:bg-[var(--color-red)] after:opacity-[0.45]'
            : index % 3 === 1
              ? 'after:border-0 after:bg-[var(--color-blue)] after:opacity-50'
              : ''}
          max-[767px]:min-h-48
        `}>
          <p className={`
            mb-5
            text-[0.64rem]
            uppercase
            tracking-[0.14em]
            text-[var(--color-muted)]
          `}>
            {getCategory(article.category)?.label}
            {article.draft ? ' / DRAFT' : ''}
          </p>
          <h2 id={titleId} className={`
            max-w-[88%]
            font-semibold
            leading-[1.45]
            motion-safe:[transition:opacity_var(--transition-fast)]
            hover:opacity-[0.66]
            ${featured
              ? 'text-[clamp(1.7rem,2.7vw,2.7rem)] max-[767px]:text-[clamp(1.35rem,7vw,1.8rem)]'
              : 'text-[clamp(1.25rem,1.75vw,1.65rem)]'}
          `}>
            {article.title}
          </h2>
          {featured && (
            <p className="mt-3 line-clamp-3 max-w-[40rem] text-sm leading-relaxed text-[var(--color-muted)]">
              {article.description}
            </p>
          )}
          <p className={`
            mt-auto
            pt-[1.4rem]
            text-xs
            uppercase
            tracking-[0.14em]
            text-[var(--color-muted)]
          `}>
            <time dateTime={article.date}>{formatDate(article.date)}</time> / {article.readingMinutes} MIN
          </p>
        </div>
      </Link>
    </article>
  );
}
