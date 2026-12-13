'use client';

import { useState } from 'react';
import { CONTACT_EMAIL } from '@/lib/contact/config';

export function ContactEmailActions() {
  const [copyStatus, setCopyStatus] = useState('');

  const copyEmail = async () => {
    try {
      await navigator.clipboard.writeText(CONTACT_EMAIL);
      setCopyStatus('已複製 Email 地址');
    } catch {
      setCopyStatus('無法複製，請手動選取 Email 地址。');
    }
  };

  return (
    <div className="text-sm">
      <div className="flex flex-wrap items-center gap-x-4">
        <a className="inline-flex min-h-11 items-center break-all text-[var(--color-blue)] underline underline-offset-4" href={`mailto:${CONTACT_EMAIL}`}>
          {CONTACT_EMAIL}
        </a>
        <button className="min-h-11 underline underline-offset-4" type="button" onClick={copyEmail}>複製 Email</button>
      </div>
      <p role="status">{copyStatus}</p>
    </div>
  );
}
