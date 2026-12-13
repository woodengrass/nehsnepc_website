import type { Metadata } from 'next';
import Link from 'next/link';

import { TOOLS } from '@/lib/tools';

export const metadata: Metadata = {
  title: 'Tools',
  description: 'NEHS 攝影社實用工具 — 曝光計算器等外拍試算小工具。',
  alternates: { canonical: '/tools' }
};

const CARD_WRAPPER = `
  min-w-0
  border-r
  border-b
  border-[var(--color-line)]
`;

const ARTICLE_BASE = `
  grid
  min-h-full
  text-[var(--color-text)]
  transition-[background-color,color]
  duration-[260ms]
  ease-[cubic-bezier(0.22,1,0.36,1)]
  motion-reduce:transition-none
`;

const ARTICLE_AVAILABLE = `
  group-hover:bg-[var(--color-paper)]
  group-hover:text-[var(--color-ink)]
`;

const DESC_BASE = `
  max-w-[34em]
  text-[0.92rem]
  leading-[1.85]
  text-[var(--color-muted)]
  transition-colors
  duration-[260ms]
  ease-[cubic-bezier(0.22,1,0.36,1)]
  motion-reduce:transition-none
`;

const DESC_AVAILABLE = `
  group-hover:text-[rgba(17,17,17,0.66)]
`;

export default function ToolsPage() {
  const isSingleTool = TOOLS.length === 1;
  const imageSizes = isSingleTool
    ? 'auto, (width < 767px) 100vw, 50vw'
    : 'auto, (width < 767px) 100vw, (width < 980px) 50vw, 33vw';

  return (
    <main className={`
      relative
      min-h-screen
      px-[var(--page-pad)]
      [padding-top:calc(var(--header-height)_+_0.5rem)]
      pb-32
      max-[767px]:pb-20
    `}>
      <span
        className={`
          pointer-events-none
          absolute
          top-[var(--header-height)]
          right-[var(--page-pad)]
          text-[clamp(11rem,24vw,25rem)]
          leading-[0.9]
          font-bold
          text-[rgba(240,238,232,0.035)]
          max-[767px]:hidden
        `}
        aria-hidden="true"
      >
        03
      </span>

      <header className={`
        relative
        grid
        min-h-[clamp(12rem,28vh,17rem)]
        grid-cols-12
        border-y
        border-[var(--color-line)]
        max-[767px]:block
        max-[767px]:min-h-0
        max-[767px]:pb-5
      `}>
        <p className={`
          col-span-3
          self-start
          pt-4
          text-[0.68rem]
          tracking-[0.16em]
          text-[var(--color-muted)]
          uppercase
          max-[767px]:block
          max-[767px]:pt-[0.8rem]
        `}>
          NEHS NEPC / TOOLS
        </p>
        <h1 className={`
          col-start-4
          col-end-10
          self-center
          text-[clamp(4rem,9vw,9.5rem)]
          leading-[0.82]
          font-medium
          tracking-[-0.07em]
          max-[980px]:col-end-9
          max-[767px]:mt-9
          max-[767px]:text-[clamp(4rem,23vw,6.3rem)]
        `}>
          Tools
        </h1>
        <p className={`
          col-start-10
          col-end-13
          self-end
          border-l
          border-[var(--color-line)]
          pb-[1.4rem]
          pl-[1.4rem]
          text-[clamp(0.9rem,1.2vw,1.08rem)]
          leading-[1.8]
          text-[var(--color-muted)]
          max-[980px]:col-start-9
          max-[767px]:mt-6
          max-[767px]:border-t
          max-[767px]:border-l-0
          max-[767px]:pt-4
          max-[767px]:pb-0
          max-[767px]:pl-0
        `}>
          外拍時可直接使用的攝影試算工具。
        </p>
      </header>

      <div
        className={`
          mt-5
          flex
          justify-between
          gap-x-3
          border-y
          border-[var(--color-line)]
          py-3
          text-sm
          tracking-[0.06em]
          text-[var(--color-muted)]
          uppercase
        `}
      >
        <span>Utility index / 工具索引</span>
        <span className="shrink-0">{TOOLS.length} {isSingleTool ? 'tool' : 'tools'}</span>
        <span className={`
          max-[767px]:hidden
        `}>
          選擇可用工具即可開啟
        </span>
      </div>

      <div className={`
        mt-6
        grid
        border-t
        border-l
        border-[var(--color-line)]
        ${isSingleTool ? 'grid-cols-1' : 'grid-cols-3 max-[980px]:grid-cols-2 max-[767px]:grid-cols-1'}
      `}>
        {TOOLS.map((tool, index) => {
          const isAvailable = tool.status === 'available';
          const card = (
            <article className={`
              ${ARTICLE_BASE}
              ${isAvailable ? ARTICLE_AVAILABLE : ''}
              ${isSingleTool ? 'min-[767px]:grid-cols-2' : 'grid-rows-[auto_1fr]'}
            `}>
              <div className={`
                flex min-w-0 flex-col p-4
                ${isSingleTool ? 'min-[767px]:self-center min-[767px]:p-[clamp(1.5rem,4vw,4rem)]' : ''}
              `}>
                <div className="mb-3 flex items-start justify-between gap-3">
                  <h2 id={`tool-${tool.id}-title`} className={`
                    text-[clamp(1.35rem,2vw,1.8rem)]
                    leading-[1.35]
                    font-semibold
                  `}>
                    {tool.title}
                  </h2>
                  <span className={`
                    shrink-0
                    border border-[var(--color-line)]
                    px-2 py-1
                    text-xs
                    tracking-[0.1em]
                  `} aria-hidden="true">
                    {String(index + 1).padStart(2, '0')}
                  </span>
                </div>
                <p id={`tool-${tool.id}-description`} className={`${DESC_BASE} ${isAvailable ? DESC_AVAILABLE : ''} mb-5`}>
                  {tool.description}
                </p>
                <span className={`
                  mt-auto
                  flex
                  items-baseline
                  justify-between
                  gap-3
                  border-t
                  border-[var(--color-line)]
                  pt-3
                  tracking-[0.08em]
                `}>
                  <span>{isAvailable ? '開啟' : '建置中'} {isAvailable && <span aria-hidden="true">→</span>}</span>
                  <span className="text-sm uppercase">{isAvailable ? 'Open' : 'In progress'}</span>
                </span>
              </div>
              <div className={`
                relative
                self-start
                aspect-[4/3]
                overflow-hidden
                bg-[var(--color-surface)]
                ${isSingleTool ? '' : 'order-first'}
              `}>
                <picture className="block h-full w-full">
                  <source
                    type="image/avif"
                    srcSet={tool.imageAvifSrcSet}
                    sizes={imageSizes}
                  />
                  <source
                    type="image/webp"
                    srcSet={tool.imageWebpSrcSet}
                    sizes={imageSizes}
                  />
                  <img
                    className={`
                      h-full
                      w-full
                      object-contain
                      grayscale
                      contrast-[1.12]
                      brightness-[0.72]
                      transition-[filter]
                      duration-700
                      ease-[cubic-bezier(0.22,1,0.36,1)]
                      motion-reduce:transition-none
                      group-hover:grayscale-[0.15]
                      group-hover:contrast-[1.05]
                      group-hover:brightness-[0.85]
                    `}
                    src={tool.image}
                    alt={tool.imageAlt}
                    width={1280}
                    height={960}
                    loading="lazy"
                    decoding="async"
                  />
                </picture>
                <span className={`
                  absolute
                  inset-0
                  bg-[linear-gradient(135deg,transparent_0_66%,rgba(104,19,28,0.6)_66%_77%,rgba(16,43,78,0.7)_77%)]
                  opacity-55
                  mix-blend-multiply
                  transition-opacity
                  duration-[260ms]
                  ease-[cubic-bezier(0.22,1,0.36,1)]
                  motion-reduce:transition-none
                  group-hover:opacity-18
                `} aria-hidden="true" />
              </div>
            </article>
          );
          return tool.status === 'available' ? (
            <Link
              key={tool.id}
              href={tool.href}
              aria-labelledby={`tool-${tool.id}-title`}
              aria-describedby={`tool-${tool.id}-description`}
              className={`group ${CARD_WRAPPER}`}
            >
              {card}
            </Link>
          ) : (
            <div key={tool.id} className={CARD_WRAPPER}>
              {card}
            </div>
          );
        })}
      </div>
    </main>
  );
}
