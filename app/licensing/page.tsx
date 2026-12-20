import type { Metadata } from 'next';
import Link from 'next/link';

import { ARTICLE_LICENSE } from '@/lib/article-license';
import { CATEGORIES } from '@/lib/article-settings';
import { UNSPLASH_CREDITS } from '@/lib/unsplash-credits.js';

export const metadata: Metadata = {
  title: '授權 Licensing',
  description: '本站文章文字、照片、圖像與程式碼的授權方式與出處標註。',
  alternates: { canonical: '/licensing' }
};

const repositoryFiles = 'https://github.com/woodengrass/nehsnepc_website/blob/main';
const sectionClass = 'border-t border-[var(--color-line)] py-5 sm:py-8';
const headingClass = 'text-[1.4rem] leading-snug font-semibold text-[var(--color-text)]';
const linkClass = 'text-[var(--color-text)] underline underline-offset-4';

export default function LicensingPage() {
  return (
    <main className={`
      mx-auto
      w-[min(860px,calc(100%-140px))]
      pt-32
      pb-24
      text-base
      leading-[1.8]
      text-[var(--color-muted)]
      max-[767px]:w-[min(calc(100%-38px),620px)]
      max-[767px]:pt-20
    `}>
      <p className="mb-5 text-[0.62rem] tracking-[0.14em] uppercase">
        NEHS NEPC / Licensing
      </p>
      <h1 className={`
        text-[clamp(2.4rem,5vw,4rem)]
        leading-[1]
        font-medium
        tracking-[-0.04em]
        text-[var(--color-text)]
      `}>
        授權方式
      </h1>
      <p className="mt-5 mb-4 max-w-[38rem] sm:mt-6 sm:mb-12">
        文章文字可分享、改作及商用；社團照片與圖像須先取得許可；第三方照片依來源授權。
      </p>

      <section className={sectionClass}>
        <h2 className={headingClass}>照片與圖像</h2>
        <p className="mt-2">
          社團照片（含文章封面與內文照片）、標誌及自製圖像均保留所有權利。使用前請先
          <Link href="/contact" className={linkClass}>聯絡攝影社</Link>。
        </p>
        <p className="mt-2">
          第三方照片依來源授權；「關於我們」頁面有部分照片採用{' '}
          <a href="https://unsplash.com/license" className={linkClass}>Unsplash 授權</a>。
        </p>
      </section>

      <section id="articles" className={`${sectionClass} scroll-mt-[calc(var(--header-height)+2rem)]`}>
        <h2 className={headingClass}>文章文字 — <span className="whitespace-nowrap">{ARTICLE_LICENSE.name}</span></h2>
        <p className="mt-2">
          所有文章（{CATEGORIES.map(({ label }) => label).join('、')}）的文字採用創用 CC 姓名標示－相同方式分享 4.0 國際授權，
          可分享或改作，包括商業使用。封面與內文圖片不在文章的 CC 授權範圍內。
        </p>
        <p className="mt-2">
          重用時請註明作者與原文出處、附上授權連結，並說明是否做過修改。若散布改作，須以相同授權發布。
        </p>
        <p className="mt-2">
          標示範例：改編自 NEHS 攝影社〈文章標題〉（原文網址）
          （<a href={ARTICLE_LICENSE.canonicalUrl} className={linkClass}>{ARTICLE_LICENSE.name}</a>）；已節錄並調整段落順序。
        </p>
        <p className="mt-3 flex flex-wrap gap-x-5 gap-y-1">
          <a href={ARTICLE_LICENSE.summaryUrl} className={linkClass}>授權摘要</a>
          <a href={ARTICLE_LICENSE.legalCodeUrl} className={linkClass}>法律條款全文</a>
        </p>
      </section>

      <section className={sectionClass}>
        <h2 className={headingClass}>程式碼 — MIT</h2>
        <p className="mt-2">
          MIT 授權只適用於本站自行開發的程式碼。請參閱{' '}
          <a href={`${repositoryFiles}/LICENSE`} className={linkClass}>MIT 授權全文</a>
          {' '}與 <a href={`${repositoryFiles}/LICENSING.md`} className={linkClass}>專案授權說明</a>。
        </p>
        <p className="mt-2">
          第三方字型與函式庫保留原授權，例如
          <a href="/fonts/genryu/OFL.txt" className={linkClass}>源流明體</a>
          與 Noto Serif TC（SIL Open Font License 1.1）、
          GSAP（GSAP Standard License）及 model-viewer（Apache-2.0）。
        </p>
      </section>

      <section className={`${sectionClass} border-b`}>
        <h2 className={headingClass}>照片出處</h2>
        <details className="mt-1">
          <summary className="min-h-11 cursor-pointer py-2 text-[var(--color-text)]">
            查看 Unsplash 照片出處
          </summary>
          <ul className="mt-3 grid gap-3">
            {Object.values(UNSPLASH_CREDITS).map(({ id, description, photographer, url }) => (
              <li key={id}>
                <a
                  href={url}
                  className="flex flex-wrap items-baseline justify-between gap-x-4 border border-[var(--color-line)] px-4 py-3 hover:bg-[var(--color-line-soft)]"
                >
                  <span>{description}</span>
                  <span className={linkClass}>{photographer} on Unsplash</span>
                </a>
              </li>
            ))}
          </ul>
        </details>
      </section>
    </main>
  );
}
