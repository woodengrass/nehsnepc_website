import type { Metadata } from 'next';
import Link from 'next/link';

export const metadata: Metadata = {
  title: '教學文章編輯',
  description: 'NEHS 攝影社站內內容管理入口',
  robots: {
    index: false,
    follow: false,
    googleBot: {
      index: false,
      follow: false
    }
  }
};

const REPO_URL = 'https://github.com/woodengrass/nehsnepc_website';
const VERCEL_URL = 'https://vercel.com/dashboard';

const entryLink = `
  flex min-h-11 items-center justify-between gap-6 py-5
  text-[0.9rem] tracking-[0.08em] underline-offset-4 hover:underline
`;
const textLink = 'underline underline-offset-4';

export default function AdminGateway() {
  return (
    <main data-admin-root lang="zh-TW" aria-labelledby="admin-title">
      <p className="font-[family-name:var(--font-source)] text-[0.62rem] uppercase tracking-[0.12em] text-[var(--color-muted)]">
        Site — Admin／社團幹部使用
      </p>

      <div className="mt-8 border-l-4 border-[var(--color-red)] pl-6 max-[767px]:pl-4">
        <h1
          id="admin-title"
          className={`
            font-[family-name:var(--font-source)]
            text-[clamp(3.5rem,8vw,8.5rem)]
            leading-[0.85]
            font-bold
            tracking-[-0.055em]
            max-[767px]:text-[clamp(3.4rem,18vw,5.4rem)]
            max-[767px]:leading-[1.12]
          `}
        >
          教學文章編輯
        </h1>
        <p className="mt-4 font-[family-name:var(--font-source)] text-[0.62rem] uppercase tracking-[0.12em] text-[var(--color-muted)]">
          Admin
        </p>
      </div>

      <p className="mt-6 max-w-128 text-[0.9rem] leading-[1.8]">
        請用有儲存庫寫入權限的 GitHub 帳號登入。需要協助時，請聯絡{' '}
        <a href="mailto:woodengrass@woodengrass.me" className={textLink}>
          woodengrass@woodengrass.me
        </a>
        。
      </p>

      <div className="mt-8 grid items-start gap-x-12 gap-y-8 lg:grid-cols-[minmax(0,2fr)_minmax(16rem,1fr)]">
        <aside
          aria-label="編輯前提醒"
          className="border-l-4 border-[var(--color-red)] bg-[var(--color-surface)] px-5 py-4 text-[0.85rem] leading-[1.8]"
        >
          <ul className="list-disc space-y-1 pl-4">
            <li>已儲存的草稿人人可在 GitHub 讀到，請勿寫入私人資訊。</li>
            <li>儲存前確認目前是自己的 preview/ 分支。</li>
            <li>儲存不等於發佈，打字時也不會自動儲存。</li>
          </ul>
        </aside>

        <nav
          aria-label="編輯入口"
          data-admin-entries
          className={`
            min-w-0 self-start bg-[#101d2b] px-5 py-6 text-[var(--color-paper)]
            lg:sticky lg:top-[calc(var(--header-height)_+_1.5rem)] lg:col-start-2 lg:row-start-1 lg:row-span-2
          `}
        >
          <p className="font-[family-name:var(--font-source)] text-[0.62rem] uppercase tracking-[0.12em] opacity-70">
            Entries／編輯入口
          </p>
          <ul className="mt-4 list-none border-b border-white/15">
            <li className="border-t border-white/15">
              <Link href="/keystatic" prefetch={false} className={entryLink}>
                <span>前往編輯器</span>
                <span aria-hidden="true">→</span>
              </Link>
            </li>
            <li className="border-t border-white/15">
              <Link href="/tutorial" className={entryLink}>
                <span>教學文章頁面</span>
                <span aria-hidden="true">→</span>
              </Link>
            </li>
            <li className="border-t border-white/15">
              <a href={REPO_URL} target="_blank" rel="noopener noreferrer" className={entryLink}>
                <span>GitHub 儲存庫</span>
                <span aria-hidden="true">↗</span>
              </a>
            </li>
          </ul>
        </nav>

        <div className="min-w-0">
          <section aria-labelledby="publish-title" className="border-t border-[var(--color-line)] py-6">
            <p className="font-[family-name:var(--font-source)] text-[0.62rem] uppercase tracking-[0.12em] text-[var(--color-muted)]">
              Workflow／發佈前必讀
            </p>
            <h2
              id="publish-title"
              className="mt-3 font-[family-name:var(--font-source)] text-[clamp(1.75rem,3.5vw,3.5rem)] leading-[1.2] font-bold tracking-[-0.02em]"
            >
              流程：從儲存到發佈
            </h2>
            <ol className="mt-6 list-decimal divide-y divide-[var(--color-line-soft)] border-y border-[var(--color-line-soft)] pl-6 text-[0.9rem] leading-[1.8]">
              <li className="py-3">
                在編輯器選自己的分支。第一次建立時只輸入 amy（換成你的 GitHub 帳號），編輯器會自動加上 preview/，變成 preview/amy。
              </li>
              <li className="py-3">
                新增文章，保持「草稿」開啟，填好內容後按 Create，將稿件儲存到自己的分支。
              </li>
              <li className="py-3">
                <Link href="/preview" className={textLink}>前往預覽頁</Link>
                ，選同一分支及文章，檢查排版與圖片。預覽頁只顯示已儲存的內容。
              </li>
              <li className="py-3">
                回到編輯器，在同一個分支關閉「草稿」，再按 Save。
              </li>
              <li className="py-3">
                在 GitHub 開啟 Pull Request（PR），目標選 main。等 Project checks 通過、Vercel 預覽部署成功後，開啟部署預覽檢查文章。
              </li>
              <li className="py-3">
                確認無誤後，在 PR 選 Squash and merge（壓縮合併）。
              </li>
              <li className="py-3">
                到 <a href={VERCEL_URL} target="_blank" rel="noopener noreferrer" className={textLink}>Vercel 儀表板</a>
                確認正式部署成功，再到公開網站確認文章已上線。
              </li>
            </ol>
          </section>

          <details className="border-t border-[var(--color-line)] py-5">
            <summary className="cursor-pointer font-[family-name:var(--font-source)] text-[1.25rem] font-bold">
              內文與圖片操作
            </summary>
            <div className="mt-4 space-y-4 text-[0.9rem] leading-[1.8]">
              <p>
                內文可以使用一般 Markdown（例如標題、清單與連結），也可以插入四種自訂區塊：
              </p>
              <ul className="list-disc space-y-2 pl-6">
                <li>Figure：內文圖片。上傳圖片並填寫替代文字，圖說可選填。</li>
                <li>ComparisonFigure：並排比較兩張圖片。左右圖各填替代文字和標籤。</li>
                <li>Callout：提示框。選筆記、提示或警告，可另加標題。</li>
                <li>Model3D：3D 展示。填模型路徑和替代文字，可調整長寬比、自動旋轉和曝光度。</li>
              </ul>
              <h3 className="font-bold">插入一張圖片</h3>
              <ol className="list-decimal space-y-2 pl-6">
                <li>把游標移到要放圖的文字行（不要放在表格裡），輸入 / 並選 Figure。</li>
                <li>按 Choose file 上傳已取得授權的照片。選錯時按 Remove 重選。</li>
                <li>替代文字至少四個字，描述看不見照片的人需要知道的內容。圖片尺寸由網站自動判讀。</li>
                <li>按 Done 關閉面板，需要修改時按 Edit 重開。</li>
              </ol>
              <p>最佳化的圖片由網站建置流程產生，上傳後無需手動轉檔。</p>
            </div>
          </details>

          <details className="border-y border-[var(--color-line)] py-5">
            <summary className="cursor-pointer font-[family-name:var(--font-source)] text-[1.25rem] font-bold">
              同時編輯、網址與回退
            </summary>
            <ul className="mt-4 list-disc space-y-2 pl-6 text-[0.9rem] leading-[1.8]">
              <li>同時編輯：避免兩人同時修改同一篇文章，編輯前重新整理確認內容；分支發生衝突時請維護者協助。</li>
              <li>網址：改 slug 會移除舊網址，舊網址將顯示 404。已分享的連結要手動更新。</li>
              <li>回退：請維護者用 Git revert 建立還原的 PR，或在 Vercel 重新部署上一個成功版本。</li>
            </ul>
          </details>
        </div>
      </div>

      <nav
        aria-label="站內導覽"
        className="mt-8 flex flex-wrap gap-x-8 gap-y-3 border-t border-[var(--color-line)] pt-6 font-[family-name:var(--font-source)] text-[0.9rem] leading-[1.8]"
      >
        <Link href="/" className={textLink}>返回首頁</Link>
        <Link href="/tutorial" className={textLink}>前往教學</Link>
        <Link href="/contact" className={textLink}>與我們聯絡</Link>
      </nav>
    </main>
  );
}
