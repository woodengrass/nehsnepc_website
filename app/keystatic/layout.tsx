import type { Metadata } from 'next';
import { headers } from 'next/headers';
import { permanentRedirect } from 'next/navigation';

import {
  getCanonicalOrigin,
  getGithubConfigurationFailure,
  isCanonicalOriginConfigured,
  isLocalMode,
  isPreviewEnv,
  normalizeOrigin
} from '@/lib/keystatic/storage';

import EditorLoader from './editor-loader';
import EditorNotice from './editor-notice';

export const dynamic = 'force-dynamic';

// The Keystatic admin UI is OAuth-gated and must never be indexed.
export const metadata: Metadata = {
  robots: { index: false, follow: false }
};

// Route-scoped admin shell. The shared root layout stays free of Keystatic
// imports so editor code never enters public bundles.
//
// Fail-closed UI guard (GitHub mode only; local loopback mode skips it):
// - Preview deployments and incomplete configuration render an unavailable notice.
// - A safe GET/HEAD arriving on a non-canonical host is redirected (308) to
//   the literal configured origin — the request Host is never reflected.
//   (API gate accepts the apex as an alias of the www canonical via
//   originsEquivalent; the redirect target stays the literal www canonical.)
// Layouts only serve GET/HEAD, so the redirect is inherently safe-method-only.
export default async function KeystaticLayout() {
  let unavailable: string | undefined;
  if (!isLocalMode()) {
    if (isPreviewEnv()) {
      unavailable = '預覽部署不開放文章編輯。';
    } else if (isCanonicalOriginConfigured()) {
      const canonical = getCanonicalOrigin();
      const requestHeaders = await headers();
      const host = requestHeaders.get('x-forwarded-host') ?? requestHeaders.get('host') ?? '';
      const proto = requestHeaders.get('x-forwarded-proto') ?? 'https';
      const requestOrigin = host ? normalizeOrigin(`${proto}://${host}`) : '';
      if (requestOrigin && requestOrigin !== canonical) {
        permanentRedirect(`${canonical}/keystatic`);
      }
    }
    if (!unavailable && getGithubConfigurationFailure()) {
      unavailable = '編輯器尚未完成設定，請聯絡網站維護者。';
    }
  }
  return (
    <div data-keystatic-root>
      {unavailable ? <EditorNotice detail={unavailable} /> : <EditorLoader />}
    </div>
  );
}
