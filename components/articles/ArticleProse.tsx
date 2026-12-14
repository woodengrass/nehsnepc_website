import type { ComponentProps, ReactNode } from 'react';

import MDXLink from '@/components/mdx/MDXLink';

// 手機滿版；桌面從內文欄扣掉左右留白與邊框。
export const FIGURE_SIZES = '(max-width: 767px) 100vw, calc(min(100vw, 65rem) - 4rem - 2px)';

type ArticleProseProps = {
  children: ReactNode;
  'data-preview-body'?: true;
};

export default function ArticleProse({ children, ...props }: ArticleProseProps) {
  return (
    <div {...props} className={`
      mx-auto
      max-w-[65rem]
      border-x
      border-[var(--color-line-soft)]
      px-8
      pt-6
      pb-12
      text-xl
      leading-[2]
      text-[rgba(10,10,10,0.88)]
      [&>*:first-child]:mt-0
      [&>*:last-child]:mb-0
      [&_:is(h1,h2,h3,h4,h5,h6)[id]]:scroll-mt-[calc(var(--header-height)+2rem)]
      [&_h2]:relative
      [&_h2]:mt-12
      [&_h2]:mb-5
      [&_h2]:border-t
      [&_h2]:border-[var(--color-line)]
      [&_h2]:pt-4
      [&_h2]:text-[clamp(1.65rem,3vw,2.4rem)]
      [&_h2]:font-semibold
      [&_h2]:leading-[1.45]
      [&_h2]:before:absolute
      [&_h2]:before:left-0
      [&_h2]:before:top-[-1px]
      [&_h2]:before:h-1
      [&_h2]:before:w-16
      [&_h2]:before:bg-[var(--color-red)]
      [&_h3]:mt-8
      [&_h3]:mb-3
      [&_h3]:text-[1.35rem]
      [&_h3]:font-semibold
      [&_h3]:leading-[1.45]
      [&_h4]:font-semibold
      [&_h4]:leading-[1.45]
      [&_p]:mb-[1.6em]
      [&_p_img]:mx-auto
      [&_p_img]:max-h-[88svh]
      [&_a]:border-b
      [&_a]:border-[rgba(10,10,10,0.48)]
      [&_a]:transition-[color,border-color]
      [&_a]:duration-[var(--transition-fast)]
      [&_a:is(:hover,:focus)]:border-transparent
      [&_a:is(:hover,:focus)]:underline
      [&_a:is(:hover,:focus)]:transition-none
      [&_strong]:font-semibold
      [&_strong]:text-[var(--color-text)]
      [&_ul]:mb-[1.6em]
      [&_ul]:list-disc
      [&_ul]:pl-6
      [&_ol]:mb-[1.6em]
      [&_ol]:list-decimal
      [&_ol]:pl-6
      [&_li]:mb-[0.55em]
      [&_li]:marker:text-[var(--color-red)]
      [&_li.task-list-item]:list-none
      [&_blockquote]:my-[2.3em]
      [&_blockquote]:border-l-[5px]
      [&_blockquote]:border-[var(--color-blue)]
      [&_blockquote]:bg-[rgba(16,43,78,0.22)]
      [&_blockquote]:p-[1.2rem_1.4rem]
      [&_blockquote]:text-[rgba(10,10,10,0.72)]
      [&_code]:bg-[rgba(10,10,10,0.09)]
      [&_code]:px-[0.4em]
      [&_code]:py-[0.15em]
      [&_code]:font-mono
      [&_code]:text-[0.84em]
      [&_pre]:mb-[1.8em]
      [&_pre]:overflow-x-auto
      [&_pre]:border
      [&_pre]:border-[var(--color-line)]
      [&_pre]:bg-[#0e0e0e]
      [&_pre]:p-[1.2rem_1.4rem]
      [&_pre]:text-[var(--color-paper)]
      [&_pre_code]:bg-transparent
      [&_pre_code]:p-0
      [&_pre_code]:text-[0.82rem]
      [&_pre_code]:leading-[1.7]
      [&_hr]:my-[3.2em]
      [&_hr]:border-0
      [&_hr]:border-t
      [&_hr]:border-[var(--color-line)]
      [&_.article-table]:mb-[1.8em]
      [&_table]:w-full
      [&_table]:border-collapse
      [&_table]:text-[0.92rem]
      [&_th]:border
      [&_th]:border-[var(--color-line)]
      [&_th]:p-[0.65em_0.9em]
      [&_th]:text-left
      [&_th]:text-[0.7rem]
      [&_th]:font-normal
      [&_th]:tracking-[0.12em]
      [&_th]:text-[var(--color-muted)]
      [&_th]:uppercase
      [&_th]:whitespace-nowrap
      [&_td]:border
      [&_td]:border-[var(--color-line)]
      [&_td]:p-[0.65em_0.9em]
      [&_td]:text-left
      [&_:is(.article-figure,.article-model)]:my-8
      [&_:is(.article-figure,.article-model)>figcaption]:text-sm
      max-[767px]:border-0
      max-[767px]:px-4
      max-[767px]:pt-4
      max-[767px]:pb-8
      max-[767px]:text-base
      max-[767px]:[&_h2]:mt-10
      max-[767px]:[&_h2]:mb-4
      max-[767px]:[&_.article-model]:-mx-4
      max-[767px]:[&_:is(.article-figure,.article-model)>figcaption]:px-4
    `}>
      {children}
    </div>
  );
}

function ArticleTable(props: ComponentProps<'table'>) {
  return (
    <div className="article-table overflow-x-auto" role="region" aria-label="文章表格" tabIndex={0}>
      <table {...props} />
    </div>
  );
}

export const articleProseComponents = { a: MDXLink, table: ArticleTable };
