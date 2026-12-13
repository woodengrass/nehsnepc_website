import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';

import { MDXRemote } from 'next-mdx-remote/rsc';

import { mdxComponents } from '@/components/mdx';
import ArticleProse from '@/components/articles/ArticleProse';
import ReadingProgress from '@/components/articles/ReadingProgress';
import TutorialCover from '@/components/articles/TutorialCover';
import { ARTICLE_LICENSE, ARTICLE_LICENSE_NOTICE } from '@/lib/article-license';
import { articleMdxOptions } from '@/lib/article-mdx-options';
import { getAdjacentArticles, getAllArticles, getArticle, getCategory } from '@/lib/content';
import { formatDate } from '@/lib/format';
import { BASE_OPEN_GRAPH, DEFAULT_OG_IMAGE, JsonLd, articleJsonLd, breadcrumbJsonLd } from '@/lib/seo';

export function generateStaticParams() {
  // 構建期只展開正式文章；草稿由 getArticle 在開發環境動態提供。
  return getAllArticles(false).map((article) => ({ slug: article.slug }));
}

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const { slug } = await params;
  const article = getArticle(slug);
  if (!article) notFound();
  const images = article.cover ? [{ url: article.cover, alt: article.coverAlt ?? article.title }] : [DEFAULT_OG_IMAGE];
  return {
    title: article.title,
    description: article.description,
    authors: [{ name: article.author }],
    keywords: article.tags,
    alternates: {
      canonical: `/tutorial/${article.slug}`
    },
    openGraph: {
      ...BASE_OPEN_GRAPH,
      type: 'article',
      title: article.title,
      description: article.description,
      url: `/tutorial/${article.slug}`,
      publishedTime: article.date,
      modifiedTime: article.updated ?? article.date,
      authors: [article.author],
      tags: article.tags,
      images
    },
    twitter: {
      card: 'summary_large_image',
      images
    }
  };
}

export default async function ArticlePage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const article = getArticle(slug);
  if (!article) notFound();

  const category = getCategory(article.category);
  const { newer, older } = getAdjacentArticles(slug);
  const adjacent = [
    { article: older, label: '← OLDER', align: '' },
    { article: newer, label: 'NEWER →', align: 'min-[768px]:text-right' }
  ];

  return (
    <main className={`
      min-h-screen
      bg-[var(--color-bg)]
    `}>
      <ReadingProgress />
      <JsonLd data={articleJsonLd(article)} />
      <JsonLd
        data={breadcrumbJsonLd([
          { name: 'Home', path: '/' },
          { name: 'Tutorial', path: '/tutorial' },
          { name: article.title, path: `/tutorial/${article.slug}` }
        ])}
      />
      <header className={`
        grid
        grid-cols-12
        [padding:clamp(8.5rem,16vh,12rem)_var(--page-pad)_3.5rem]
        max-[767px]:block
        max-[767px]:[padding-top:7.5rem]
        max-[767px]:[padding-bottom:2.5rem]
      `}>
        <div className={`
          col-[1/13]
          flex
          items-center
          justify-between
          gap-3
          border-y
          border-[var(--color-line)]
          text-xs
          uppercase
          tracking-[0.1em]
          text-[var(--color-muted)]
        `}>
          <Link href="/tutorial" className="flex min-h-11 items-center py-2 text-sm hover:underline">
            Tutorial / 文章索引
          </Link>
          <span className="text-right">Scroll to read / 向下閱讀</span>
        </div>
        <div className={`
          col-[1/9]
          min-h-[47vh]
          border-r
          border-[var(--color-line)]
          p-[2rem_2rem_1rem_0]
          max-[980px]:col-[1/8]
          max-[767px]:min-h-0
          max-[767px]:border-r-0
          max-[767px]:border-b
          max-[767px]:p-[1.5rem_0_3rem]
        `}>
          <Link href={`/tutorial/category/${article.category}`} className={`
            inline-block
            border
            border-[var(--color-line)]
            px-3
            py-[0.45rem]
            text-[0.64rem]
            uppercase
            tracking-[0.14em]
            text-[var(--color-muted)]
          `}>
            {category?.label}
            {article.draft ? ' / DRAFT' : ''}
          </Link>
          <h1 className={`
            mt-[clamp(3rem,8vh,7rem)]
            max-w-[12em]
            text-[clamp(2.8rem,6vw,6.5rem)]
            font-semibold
            leading-[1.12]
            tracking-[-0.06em]
            max-[767px]:mt-[3.5rem]
            max-[767px]:text-[clamp(2.6rem,12vw,4.3rem)]
          `}>
            {article.title}
          </h1>
        </div>
        <div className={`
          col-[9/13]
          flex
          flex-col
          justify-end
          p-[2rem_0_1rem_1.5rem]
          max-[980px]:col-[8/13]
          max-[767px]:p-[1.5rem_0_0]
        `}>
          <p className={`
            text-[clamp(0.95rem,1.3vw,1.12rem)]
            leading-[1.85]
            text-[rgba(10,10,10,0.78)]
          `}>
            {article.description}
          </p>
          <div className={`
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
          `}>
            <span>{formatDate(article.date)}</span>
            <span>{article.readingMinutes} MIN READ</span>
            <span>{article.author}</span>
          </div>
        </div>
      </header>

      {article.cover ? (
        <div className={`
          relative
          mx-[var(--page-pad)]
          overflow-hidden
          before:absolute
          before:bottom-0
          before:left-[33.333%]
          before:top-0
          before:z-[2]
          before:w-px
          before:bg-[rgba(240,238,232,0.35)]
          after:absolute
          after:bottom-0
          after:left-[66.666%]
          after:top-0
          after:z-[2]
          after:w-px
          after:bg-[rgba(240,238,232,0.35)]
        `}>
          <TutorialCover
            src={article.cover}
            alt={article.coverAlt ?? article.title}
            sizes="(max-width: 767px) calc(100vw - 2.4rem), calc(100vw - 2 * clamp(1.25rem, 4vw, 4.5rem))"
            eager
            className={`
              aspect-[16/8]
              w-full
              grayscale-[0.6]
              contrast-[1.12]
              brightness-[0.8]
              max-[767px]:aspect-[4/3]
            `}
          />
        </div>
      ) : null}

      <ArticleProse>
        <MDXRemote
          source={article.content}
          components={mdxComponents}
          options={{ mdxOptions: articleMdxOptions }}
        />
      </ArticleProse>

      <footer className={`
        mx-auto
        max-w-[760px]
        px-8
        pb-32
        max-[767px]:px-[var(--page-pad)]
        max-[767px]:pb-20
      `}>
        {older || newer ? (
          <nav
            className={`
              grid
              border-l
              border-t
              border-[var(--color-line)]
              ${older && newer ? 'min-[768px]:grid-cols-2' : ''}
            `}
            aria-label="文章導覽"
          >
            {adjacent.map(({ article: neighbor, label, align }) => neighbor ? (
              <Link key={neighbor.slug} href={`/tutorial/${neighbor.slug}`} className={`
                group
                min-w-0
                border-b
                border-r
                border-[var(--color-line)]
                p-[1.2rem]
                min-[768px]:min-h-40
                ${align}
              `}>
                <span className="mb-2 block text-xs tracking-[0.14em] text-[var(--color-muted)]">
                  {label}
                </span>
                <span className="text-[1.05rem] leading-[1.6] group-hover:underline">
                  {neighbor.title}
                </span>
              </Link>
            ) : null)}
          </nav>
        ) : null}
        <p className={`
          mt-8
          border-t
          border-[var(--color-line)]
          pt-6
          text-[0.78rem]
          leading-[1.9]
          tracking-[0.04em]
          text-[var(--color-muted)]
        `}>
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
          <Link href="/licensing#articles" className={`
            ml-4
            whitespace-nowrap
            underline
            underline-offset-4
          `}>
            文章授權方式
          </Link>
        </p>
      </footer>
    </main>
  );
}
