import Link from 'next/link';
import FilmStrip from './FilmStrip';

const HOME_LINKS = [
  {
    href: '/about',
    index: '01',
    title: 'About',
    localized: '關於我們',
    description: '了解我們社團，體驗精美的展示頁面與我們的用心'
  },
  {
    href: '/tutorial',
    index: '02',
    title: 'Tutorial',
    localized: '攝影教學',
    description: '公開的攝影教學，包含不同面向、深度的詳細教學文章'
  },
  {
    href: '/tools',
    index: '03',
    title: 'Tools',
    localized: '實用工具',
    description: '為輔助日常攝影設計的輕量化工具'
  },
  {
    href: '/contact',
    index: '04',
    title: 'Contact',
    localized: '與我們聯絡',
    description: '委託拍攝、合作或是其他聯絡我們的需求'
  }
] as const;

export default function Hero() {
  // 首頁為靜態預渲染，年份在每次部署建置時更新。
  const year = new Date().getFullYear();

  return (
    <main className={`
      relative
      min-h-screen
      bg-[var(--color-bg)]
    `}>
      <section
        className={`
          relative
          flex
          min-h-[max(760px,100svh)]
          flex-col
          items-start
          justify-end
          gap-[clamp(1rem,2vw,2rem)]
          overflow-hidden
          border-b
          border-[var(--color-line)]
          bg-[linear-gradient(90deg,transparent_calc(25%_-_1px),var(--color-line-soft)_25%,transparent_calc(25%_+_1px)),linear-gradient(90deg,transparent_calc(62%_-_1px),var(--color-line-soft)_62%,transparent_calc(62%_+_1px))]
          px-[var(--page-pad)]
          pb-8
          max-[767px]:min-h-svh
          max-[767px]:justify-start
          max-[767px]:gap-4
          max-[767px]:bg-[linear-gradient(90deg,transparent_calc(72%_-_1px),var(--color-line-soft)_72%,transparent_calc(72%_+_1px))]
          max-[767px]:pb-5
        `}
        aria-labelledby="home-title"
      >
        <span className={`
          pointer-events-none
          absolute
          top-[18%]
          left-[var(--page-pad)]
          z-0
          h-13
          w-13
          border-t
          border-l
          border-[var(--color-red)]
          max-[767px]:top-[clamp(88px,14svh,112px)]
          max-[767px]:h-10
          max-[767px]:w-10
        `} aria-hidden="true" />
        <div className={`
          absolute
          top-[2.2rem]
          left-[35%]
          z-[2]
          text-[0.58rem]
          tracking-[0.16em]
          text-[var(--color-muted)]
          uppercase
          max-[767px]:top-[24px]
          max-[767px]:left-[var(--page-pad)]
          max-[767px]:text-[10px]
        `} aria-hidden="true">
          N24°48′ / E120°58′
        </div>
        <div className={`
          absolute
          top-[45%]
          left-[1.2rem]
          z-[2]
          text-[0.58rem]
          tracking-[0.16em]
          text-[var(--color-muted)]
          uppercase
          [writing-mode:vertical-rl]
          max-[767px]:hidden
        `} aria-hidden="true">
          FRAME 01—05
        </div>
        <div className={`
          absolute
          top-[20%]
          left-[9%]
          z-[1]
          whitespace-nowrap
          text-[clamp(5.5rem,12vw,12rem)]
          leading-[0.8]
          font-bold
          tracking-[-0.06em]
          text-transparent
          [-webkit-text-stroke:1.5px_rgba(10,10,10,0.24)]
          max-[767px]:top-[clamp(85px,16svh,146px)]
          max-[767px]:left-2
          max-[767px]:whitespace-normal
          max-[767px]:text-[clamp(48px,17vw,92px)]
          max-[767px]:leading-[0.82]
          max-[767px]:tracking-[-0.1em]
          max-[767px]:[-webkit-text-stroke:1.25px_rgba(10,10,10,0.2)]
          max-[767px]:[text-orientation:mixed]
          max-[767px]:[writing-mode:vertical-rl]
        `} aria-hidden="true">
          EST. 2016
        </div>

        <div className={`
          @container
          relative
          z-[3]
          w-[min(61vw,960px)]
          border-l-4
          border-[var(--color-red)]
          pt-5
          pb-3
          pl-6
          pr-8
          min-[768px]:max-[980px]:w-[57vw]
          max-[767px]:mt-auto
          max-[767px]:w-full
          max-[767px]:pt-4
          max-[767px]:pl-[16px]
          max-[767px]:pr-[12px]
        `}>
          <h1 id="home-title">
            <span className={`
              relative
              flex
              flex-col
              items-start
              text-[min(clamp(5.4rem,14.3vw,14rem),30cqi)]
              leading-[0.67]
              font-bold
              tracking-[-0.09em]
              text-[var(--color-ink)]
              min-[768px]:max-[980px]:text-[min(14.3vw,29cqi)]
              max-[767px]:w-full
              max-[767px]:text-[min(clamp(4.7rem,25vw,7.5rem),30cqi)]
              max-[767px]:leading-[0.7]
            `}>
              <span>NEHS</span>
              <span className={`
                ml-[0.33em]
                text-[var(--color-bg)]
                [-webkit-text-stroke:2px_var(--color-ink)]
                max-[767px]:ml-[0.12em]
              `}>
                NEPC
              </span>
              <span className={`
                absolute
                -right-[5%]
                bottom-[-0.14em]
                -z-[1]
                h-[0.62em]
                w-[46%]
                bg-[var(--color-red)]
                max-[767px]:right-[2%]
                max-[767px]:w-[48%]
              `} aria-hidden="true" />
            </span>
            <span className={`
              mt-6
              block
              text-[clamp(1rem,2vw,1.5rem)]
              font-semibold
              tracking-[0.1em]
              max-[767px]:mt-5
            `}>
              竹科實中攝影社
            </span>
          </h1>
        </div>

        <FilmStrip />

        <a className={`
          relative
          z-[3]
          flex
          min-h-[44px]
          max-w-full
          items-center
          justify-between
          gap-4
          bg-[#101d2b]
          px-4
          py-2
          text-sm
          tracking-[0.08em]
          text-[var(--color-paper)]
          uppercase
          shadow-[0.3rem_0.3rem_0_rgba(10,10,10,0.08)]
          transition-colors
          hover:bg-[var(--color-red)]
          motion-reduce:transition-none
        `} href="#home-index">
          <span>Explore index</span>
          <span aria-hidden="true">↓</span>
        </a>
      </section>

      <section
        className={`
          relative
          bg-[#101d2b]
          px-[var(--page-pad)]
          pt-[clamp(7rem,13vw,13rem)]
          pb-8
          text-[var(--color-paper)]
          max-[767px]:pt-[clamp(3rem,16vw,6.5rem)]
          max-[767px]:pb-[1.2rem]
        `}
        id="home-index"
        aria-label="網站內容索引"
      >
        <span className={`
          absolute
          top-0
          right-[18%]
          h-[clamp(1.2rem,2vw,2rem)]
          w-[18%]
          bg-[var(--color-red)]
          max-[767px]:right-[12%]
          max-[767px]:w-[28%]
        `} aria-hidden="true" />
        <header className={`
          mb-[clamp(7rem,12vw,12rem)]
          grid
          grid-cols-[2fr_7fr_3fr]
          items-start
          gap-4
          max-[980px]:grid-cols-[2fr_7fr]
          max-[767px]:mb-[clamp(2rem,10vw,6rem)]
          max-[767px]:block
        `}>
          <p className={`
            text-[0.62rem]
            leading-[1.7]
            tracking-[0.12em]
            uppercase
            opacity-62
          `}>
            Club {year}
          </p>
        </header>

        <nav className={`
          border-t
          border-[rgba(248,247,244,0.35)]
        `} aria-label="網站主要內容">
          {HOME_LINKS.map((item) => (
            <Link className={`
              grid
              min-h-[clamp(9rem,13vw,13rem)]
              grid-cols-[1fr_minmax(0,5fr)_minmax(0,3fr)_auto]
              items-center
              gap-4
              border-b
              border-[rgba(248,247,244,0.35)]
              transition-[background-color,padding]
              duration-[260ms]
              ease-[cubic-bezier(0.22,1,0.36,1)]
              motion-reduce:transition-none
              hover:bg-[var(--color-red)]
              focus-visible:outline-[var(--color-paper)]
              focus-visible:-outline-offset-2
              min-[768px]:hover:px-4
              min-[768px]:max-[980px]:grid-cols-[0.8fr_minmax(0,5fr)_minmax(0,3fr)_auto]
              max-[767px]:min-h-34
              max-[767px]:grid-cols-[min(2rem,8vw)_minmax(0,1fr)_auto]
              max-[767px]:content-center
              max-[767px]:gap-x-2
              max-[767px]:gap-y-3
              max-[767px]:py-4
            `} href={item.href} key={item.href} prefetch={item.href === '/about' ? false : undefined}>
              <span className={`
                self-start
                pt-4
                text-[0.62rem]
                tracking-[0.12em]
                max-[767px]:col-start-1
                max-[767px]:row-start-1
                max-[767px]:pt-1
              `}>
                {item.index}
              </span>
              <span className={`
                @container
                max-[767px]:col-start-2
                max-[767px]:row-start-1
              `}>
                <span className={`
                  block
                  text-[min(clamp(3.5rem,8vw,8.5rem),25cqi)]
                  leading-[0.85]
                  tracking-[-0.055em]
                  [overflow-wrap:anywhere]
                  max-[767px]:text-[min(clamp(3.4rem,18vw,5.4rem),25cqi)]
                `}>
                  {item.title}
                </span>
              </span>
              <span className={`
                flex
                max-w-96
                flex-col
                gap-[0.8rem]
                text-[0.9rem]
                leading-[1.8]
                max-[767px]:col-start-2
                max-[767px]:row-start-2
                max-[767px]:text-base
                max-[767px]:leading-snug
              `}>
                <b className={`
                  font-medium
                  tracking-[0.08em]
                `}>
                  {item.localized}
                </b>
                <span className={`
                  max-[767px]:hidden
                `}>
                  {item.description}
                </span>
              </span>
              <span className={`
                justify-self-end
                text-[clamp(1.3rem,2.4vw,2.5rem)]
                font-light
                max-[767px]:col-start-3
                max-[767px]:row-span-2
                max-[767px]:row-start-1
                max-[767px]:text-[1.2rem]
              `} aria-hidden="true">
                ↗
              </span>
            </Link>
          ))}
        </nav>

        <footer className={`
          mt-[clamp(6rem,10vw,10rem)]
          flex
          flex-wrap
          justify-between
          gap-x-4
          border-t
          border-[rgba(248,247,244,0.35)]
          pt-4
          text-[0.58rem]
          tracking-[0.12em]
          uppercase
          max-[767px]:mt-24
          max-[767px]:leading-[1.5]
        `}>
          <span className="self-center opacity-62">© {year} NEHS NEPC</span>
          <span className={`
            flex
            items-center
            gap-6
          `}>
            <Link
              href="/licensing"
              className={`
                inline-flex
                min-h-[44px]
                items-center
                text-sm
                underline
                underline-offset-4
                focus-visible:outline-[var(--color-paper)]
                focus-visible:-outline-offset-2
              `}
            >
              授權 Licensing
            </Link>
            <span className={`
              opacity-62
              max-[767px]:hidden
            `}>
              Hsinchu, Taiwan
            </span>
          </span>
        </footer>
      </section>
    </main>
  );
}
