type SiteNavPage = {
  href: string;
  title: string;
  localized: string;
  prefetch?: false;
};

type SiteNavSection = SiteNavPage & {
  indexLabel: string;
  description: string;
};

export const SITE_NAV_SECTIONS: readonly SiteNavSection[] = [
  {
    href: '/about',
    title: 'About',
    localized: '關於',
    indexLabel: '關於我們',
    description: '了解我們社團，體驗精美的展示頁面與我們的用心',
    // About 的預取會讓其他頁面也載入該路由專屬的樣式。
    prefetch: false
  },
  {
    href: '/tutorial',
    title: 'Tutorial',
    localized: '教學',
    indexLabel: '攝影教學',
    description: '公開的攝影教學，包含不同面向、深度的詳細教學文章'
  },
  {
    href: '/tools',
    title: 'Tools',
    localized: '工具',
    indexLabel: '實用工具',
    description: '為輔助日常攝影設計的輕量化工具'
  },
  {
    href: '/contact',
    title: 'Contact',
    localized: '聯絡',
    indexLabel: '與我們聯絡',
    description: '委託拍攝、合作或是其他聯絡我們的需求'
  }
];

export const SITE_NAV_PAGES: readonly SiteNavPage[] = [
  { href: '/', title: 'Home', localized: '首頁' },
  ...SITE_NAV_SECTIONS
];
