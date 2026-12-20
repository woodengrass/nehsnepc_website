import type { Metadata, Viewport } from 'next';
import type { ReactNode } from 'react';

import SiteNav from '@/components/SiteNav';
import { BASE_OPEN_GRAPH, SITE_URL, JsonLd, organizationJsonLd, websiteJsonLd } from '@/lib/seo';

import './globals.css';

export const viewport: Viewport = {
  themeColor: '#090909',
  viewportFit: 'cover'
};

export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  title: {
    default: '竹科實中攝影社 NEPC',
    template: '%s — 竹科實中攝影社 NEPC'
  },
  description: '竹科實中攝影社 NEPC 官方網站 — 分享攝影知識，不論程度都能一起探索攝影的樂趣',
  openGraph: {
    ...BASE_OPEN_GRAPH,
    type: 'website'
  },
  twitter: {
    card: 'summary_large_image'
  }
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="zh-TW" data-scroll-behavior="smooth">
      <head>
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="anonymous" />
        {/* 源流明體由本站提供，英數與缺字沿用 Noto Serif TC。 */}
        {/* eslint-disable-next-line @next/next/no-page-custom-font -- The App Router root layout already loads this stylesheet site-wide. */}
        <link
          href="https://fonts.googleapis.com/css2?family=Noto+Serif+TC:wght@400..700&display=swap"
          rel="stylesheet"
        />
      </head>
      <body>
        <div className="site-chrome-nav">
          <SiteNav />
        </div>
        <div className="site-chrome">{children}</div>
        <div className="grain-overlay" aria-hidden="true" />
        <JsonLd data={organizationJsonLd()} />
        <JsonLd data={websiteJsonLd()} />
      </body>
    </html>
  );
}
