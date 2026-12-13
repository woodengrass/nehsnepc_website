import Link from 'next/link';

import { CATEGORIES, getCategory, type ArticleMeta, type CategoryId } from '@/lib/content';
import TutorialCard from './TutorialCard';

const FILTERS = [{ id: null, label: 'ALL' }, ...CATEGORIES];

type TutorialListingProps = {
  articles: ArticleMeta[];
  category?: CategoryId;
};

export default function TutorialListing({ articles, category }: TutorialListingProps) {
  const categoryInfo = category ? getCategory(category) : undefined;

  return (
    <main className={`
      relative
      min-h-screen
      px-[var(--page-pad)]
      pb-32
      pt-[calc(var(--header-height)_+_0.5rem)]
      max-[767px]:pb-20
    `}>
      <header className={`
        relative
        grid
        min-h-[43vh]
        grid-cols-12
        border-y
        border-[var(--color-line)]
        max-[767px]:block
        max-[767px]:min-h-0
      `}>
        <div className={`
          col-[1/9]
          flex
          flex-col
          justify-between
          border-r
          border-[var(--color-line)]
          p-[1rem_1rem_1.2rem_0]
          max-[980px]:col-[1/8]
          max-[767px]:min-h-[15rem]
          max-[767px]:border-r-0
          max-[767px]:border-b
          max-[767px]:p-[0.8rem_0_1.2rem]
        `}>
          <p className={`
            text-[0.64rem]
            uppercase
            tracking-[0.14em]
            text-[var(--color-muted)]
          `}>
            NEHS NEPC / TUTORIAL
          </p>
          <h1 className={`
            max-w-full
            overflow-wrap-anywhere
            text-[clamp(4rem,9vw,9.5rem)]
            font-semibold
            leading-[0.85]
            tracking-[-0.075em]
            max-[767px]:text-[clamp(3.8rem,21vw,6.2rem)]
          `}>
            {categoryInfo?.label ?? 'Tutorial'}
          </h1>
        </div>
        <div className={`
          col-[9/13]
          flex
          flex-col
          justify-end
          p-[1.2rem_0_1.2rem_1.4rem]
          max-[980px]:col-[8/13]
          max-[767px]:p-[1.2rem_0]
        `}>
          <p className={`
            max-w-[28rem]
            text-[clamp(0.95rem,1.3vw,1.12rem)]
            leading-[1.85]
            text-[rgba(10,10,10,0.78)]
          `}>
            {categoryInfo?.description ?? '透過圖文、影片、3D 模型演示製作的教學，適合任何程度的人。'}
          </p>
          <strong className={`
            mt-8
            text-[0.64rem]
            font-normal
            uppercase
            tracking-[0.14em]
            text-[var(--color-text)]
            max-[767px]:mt-6
          `}>
            {String(articles.length).padStart(2, '0')} ARTICLES
          </strong>
        </div>
      </header>

      <nav className={`
        my-8
        mb-20
        flex
        min-h-14
        items-stretch
        border-y
        border-[var(--color-line)]
        max-[767px]:my-[1.4rem]
        max-[767px]:mb-12
      `} aria-label="文章分類">
        <span className={`
          flex
          w-1/4
          shrink-0
          items-center
          border-r
          border-[var(--color-line)]
          px-5
          py-3
          text-[0.64rem]
          uppercase
          tracking-[0.14em]
          text-[var(--color-muted)]
          max-[767px]:hidden
        `}>
          Filter / 分類
        </span>
        {FILTERS.map(({ id, label }) => (
          <Link
            key={id ?? 'all'}
            href={id ? `/tutorial/category/${id}` : '/tutorial'}
            aria-current={id === (category ?? null) ? 'page' : undefined}
            className={`
              relative
              flex
              min-w-0
              basis-40
              items-center
              justify-center
              border-r
              border-[var(--color-line)]
              px-1
              py-3
              text-center
              text-[0.64rem]
              uppercase
              tracking-[0.14em]
              text-[var(--color-muted)]
              ${id
                ? `
                  motion-safe:[transition:color_var(--transition-fast),background-color_var(--transition-fast)]
                  hover:bg-[var(--color-blue)]
                  hover:text-[var(--color-text)]
                `
                : 'aria-[current=page]:text-[var(--color-ink)]'}
              aria-[current=page]:after:absolute
              aria-[current=page]:after:inset-x-0
              aria-[current=page]:after:bottom-0
              aria-[current=page]:after:h-1
              aria-[current=page]:after:bg-[var(--color-red)]
              focus-visible:outline-current
              focus-visible:-outline-offset-4
              max-[767px]:flex-1
            `}
          >
            {label}
          </Link>
        ))}
      </nav>

      {articles.length === 0 ? (
        <p className="py-16 text-[var(--color-muted)]">
          {category ? '這個分類的文章正在準備中。' : '第一篇文章正在準備中。'}
        </p>
      ) : (
        <div className={`
          grid
          grid-cols-3
          border-l
          border-t
          border-[var(--color-line)]
          max-[980px]:grid-cols-2
          max-[767px]:grid-cols-1
        `}>
          {articles.map((article, index) => (
            <TutorialCard key={article.slug} article={article} index={index} />
          ))}
        </div>
      )}
    </main>
  );
}
