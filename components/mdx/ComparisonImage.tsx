'use client';

import { useRef, useState, type ReactNode } from 'react';

type Props = { label: string; alt: string; children: ReactNode; enlarged: ReactNode };

export default function ComparisonImage({ label, alt, children, enlarged }: Props) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [open, setOpen] = useState(false);

  return (
    <div className="min-w-0">
      <button
        type="button"
        className="relative block w-full cursor-zoom-in"
        aria-label={`放大${label}：${alt}`}
        aria-haspopup="dialog"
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
        className="m-auto w-[96vw] max-w-none bg-transparent backdrop:bg-black/90 [&_img]:max-h-[85dvh] [&_img]:object-contain"
        onClose={() => setOpen(false)}
        onClick={(event) => {
          if (event.target === event.currentTarget) event.currentTarget.close();
        }}
      >
        <form method="dialog" className="ml-auto w-fit">
          <button className="cursor-pointer bg-[var(--color-paper)] px-4 py-2">關閉 ×</button>
        </form>
        {open && enlarged}
      </dialog>
    </div>
  );
}
