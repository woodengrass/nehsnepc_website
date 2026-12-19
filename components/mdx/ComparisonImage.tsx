'use client';

import { useRef, useState, type ReactNode } from 'react';

type Props = { label: string; alt: string; ratio?: number; children: ReactNode; enlarged: ReactNode };

export default function ComparisonImage({ label, alt, ratio, children, enlarged }: Props) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [open, setOpen] = useState(false);
  const [pointerFocus, setPointerFocus] = useState(false);

  return (
    <div
      className={`min-w-0 ${pointerFocus ? '[&_button]:outline-none!' : ''}`}
      // WebKit marks both native dialog focus transfers as :focus-visible even for taps.
      onClickCapture={(event) => setPointerFocus(event.detail > 0)}
      onKeyDownCapture={() => setPointerFocus(false)}
    >
      <button
        type="button"
        className="relative block w-full cursor-zoom-in"
        aria-label={`放大${label}：${alt}`}
        aria-haspopup="dialog"
        onBlur={() => {
          if (!dialog.current?.open) setPointerFocus(false);
        }}
        onClick={(event) => {
          // Safari doesn't focus a tapped button; give the dialog a return target.
          event.currentTarget.focus({ preventScroll: true });
          dialog.current?.showModal();
          setOpen(true);
        }}
      >
        {children}
        <span className="absolute top-2 left-2 bg-black/80 px-2 py-1 text-sm text-white">{label}</span>
      </button>
      <dialog
        ref={dialog}
        aria-label={`${label}：${alt}`}
        style={{ maxWidth: ratio ? `calc(100dvh * ${ratio})` : undefined }}
        className="m-auto w-[96vw] max-w-none max-h-none overflow-visible bg-transparent backdrop:bg-black [&_img]:max-h-dvh [&_img]:object-contain [&_img]:[clip-path:inset(0)]"
        onClose={() => setOpen(false)}
        onClick={(event) => {
          if (event.target === event.currentTarget) event.currentTarget.close();
        }}
      >
        <form method="dialog" className="fixed top-4 right-[var(--page-pad)] bg-black/80">
          <button
            aria-label="關閉"
            className="grid size-11 cursor-pointer place-items-center text-[var(--color-paper)] focus-visible:outline-current!"
          >
            <svg aria-hidden="true" width="32" height="32" viewBox="0 0 32 32" stroke="currentColor" strokeWidth="2">
              <path d="M5 5 27 27M27 5 5 27" />
            </svg>
          </button>
        </form>
        {open && enlarged}
      </dialog>
    </div>
  );
}
