'use client';

import dynamic from 'next/dynamic';
import { Component, type ReactNode } from 'react';

import EditorNotice from './editor-notice';

const KeystaticApp = dynamic(() => import('./keystatic-client'), {
  ssr: false,
  loading: () => <EditorNotice loading detail="請稍候。若一直無法載入，可以返回編輯入口再試一次。" />
});

// A route error.tsx cannot catch failures in its own layout, where the editor
// mounts so its state survives navigation between articles.
export default class EditorLoader extends Component<{ children?: never }, { failed: boolean }> {
  state = { failed: false };

  static getDerivedStateFromError() {
    return { failed: true };
  }

  render(): ReactNode {
    return this.state.failed
      ? <EditorNotice detail="請返回編輯入口再試一次；若仍無法使用，請聯絡網站維護者。" />
      : <KeystaticApp />;
  }
}
