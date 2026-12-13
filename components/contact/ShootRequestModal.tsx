'use client';

import { useEffect, useEffectEvent, useRef, useState } from 'react';
import type { ReactNode } from 'react';

export type ShootRequestDismissalState = 'pristine' | 'dirty' | 'submitting' | 'accepted';

type ShootRequestModalProps = {
  readonly onClose: () => void;
  readonly children?: ReactNode;
  readonly dismissalState?: ShootRequestDismissalState;
  readonly challengeOpen?: boolean;
  // Abort the local wait only; this does not retract a provider submission.
  readonly onCancelPending?: () => void;
};

function containsTrustedCaptcha(branch: HTMLElement): boolean {
  const frames = branch instanceof HTMLIFrameElement ? [branch] : Array.from(branch.querySelectorAll('iframe'));
  return frames.some((frame) => {
    try {
      const url = new URL(frame.src);
      return url.protocol === 'https:' &&
        (url.hostname === 'hcaptcha.com' || url.hostname.endsWith('.hcaptcha.com'));
    } catch (error) {
      if (error instanceof TypeError) return false;
      throw error;
    }
  });
}

export default function ShootRequestModal({
  onClose, children, dismissalState = 'pristine', challengeOpen = false, onCancelPending,
}: ShootRequestModalProps) {
  const modalCloseRef = useRef<HTMLButtonElement>(null);
  const modalBoxRef = useRef<HTMLDivElement>(null);
  const dialogRef = useRef<HTMLDivElement>(null);
  const scrollRef = useRef<HTMLDivElement>(null);
  const continueRef = useRef<HTMLButtonElement>(null);
  const [confirmation, setConfirmation] = useState<'dirty' | 'submitting' | null>(null);
  const confirming = confirmation === dismissalState;
  if (confirmation !== null && !confirming) setConfirmation(null);

  const close = () => {
    onCancelPending?.();
    onClose();
  };
  const requestDismissal = () => {
    switch (dismissalState) {
      case 'pristine':
      case 'accepted': close(); return;
      case 'dirty':
      case 'submitting': setConfirmation(dismissalState); return;
      default: {
        const exhaustive: never = dismissalState;
        return exhaustive;
      }
    }
  };
  const cancelConfirmation = () => {
    setConfirmation(null);
    modalCloseRef.current?.focus({ preventScroll: true });
  };
  const cancelPendingOnExit = useEffectEvent(() => onCancelPending?.());
  const handleKeydown = useEffectEvent((event: KeyboardEvent) => {
    // Cross-origin frame events never reach this listener. Provider owns its challenge.
    if (event.defaultPrevented) return;
    if (event.key === 'Escape') {
      if (confirming) {
        event.preventDefault();
        cancelConfirmation();
      } else if (!challengeOpen) {
        event.preventDefault();
        requestDismissal();
      }
      return;
    }
    if (event.key !== 'Tab' || challengeOpen || !modalBoxRef.current) return;
    const focusable = Array.from(modalBoxRef.current.querySelectorAll<HTMLElement>(
      ':is(button, iframe, input:not([type="hidden"]), select, textarea, [href], [tabindex]):not(:disabled):not([tabindex="-1"])'
    )).filter((element) => element.tabIndex >= 0 && !element.closest('[inert], [hidden]') &&
      element.getClientRects().length > 0 && getComputedStyle(element).visibility === 'visible');
    const first = focusable[0];
    const last = focusable[focusable.length - 1];
    if (event.shiftKey && document.activeElement === first && last) {
      event.preventDefault();
      last.focus();
    } else if (!event.shiftKey && document.activeElement === last && first) {
      event.preventDefault();
      first.focus({ preventScroll: true });
    }
  });

  useEffect(() => {
    if (confirming) continueRef.current?.focus({ preventScroll: true });
  }, [confirming]);

  useEffect(() => {
    const dialog = dialogRef.current;
    const scrollArea = scrollRef.current;
    if (!dialog || !scrollArea) return;
    const viewport = window.visualViewport;
    const fitViewport = () => {
      // A software keyboard can resize only the visual viewport.
      const unzoomed = viewport?.scale === 1;
      dialog.style.top = unzoomed ? `${viewport.offsetTop}px` : '';
      dialog.style.height = unzoomed ? `${viewport.height}px` : '';
    };
    fitViewport();
    viewport?.addEventListener('resize', fitViewport);
    viewport?.addEventListener('scroll', fitViewport);

    const observer = new ResizeObserver(() => {
      const focused = document.activeElement;
      if (focused instanceof HTMLElement && scrollArea.contains(focused)) {
        focused.scrollIntoView({ block: 'nearest', inline: 'nearest', behavior: 'instant' });
      }
    });
    observer.observe(scrollArea);
    return () => {
      observer.disconnect();
      viewport?.removeEventListener('resize', fitViewport);
      viewport?.removeEventListener('scroll', fitViewport);
    };
  }, []);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    const trigger = document.activeElement;
    const hadModalLock = document.body.classList.contains('has-modal');
    const background = new Map<HTMLElement, boolean>();
    const isolate = (element: HTMLElement) => {
      if (containsTrustedCaptcha(element)) {
        for (const child of element.children) {
          if (child instanceof HTMLElement) isolate(child);
        }
        return;
      }
      background.set(element, element.inert);
      element.inert = true;
    };
    // Snapshot sibling branches along the dialog's ancestor path, not its ancestors.
    for (let branch: HTMLElement | null = dialog; branch && branch !== document.body; branch = branch.parentElement) {
      for (const sibling of branch.parentElement?.children ?? []) {
        if (sibling instanceof HTMLElement && sibling !== branch) isolate(sibling);
      }
    }
    // Release only our lock if a late trusted challenge appears inside an isolated branch.
    // Newly portalled body siblings stay untouched; never reapply inert to provider portals.
    const observer = new MutationObserver(() => {
      for (const [element, inert] of background) {
        if (!inert && containsTrustedCaptcha(element)) element.inert = false;
      }
    });
    observer.observe(document.body, { childList: true, subtree: true, attributes: true, attributeFilter: ['src'] });
    document.body.classList.add('has-modal');
    modalCloseRef.current?.focus({ preventScroll: true });
    const listener = (event: KeyboardEvent) => handleKeydown(event);
    document.addEventListener('keydown', listener);
    return () => {
      document.removeEventListener('keydown', listener);
      observer.disconnect();
      cancelPendingOnExit();
      for (const [element, inert] of background) element.inert = inert;
      document.body.classList.toggle('has-modal', hadModalLock);
      if (trigger instanceof HTMLElement && trigger.isConnected) trigger.focus({ preventScroll: true });
    };
  }, []);

  return (
    <div
      className={`
        fixed
        inset-0
        z-950
        grid
        grid-rows-[minmax(0,1fr)]
        place-items-center
        transition-[opacity,visibility]
        duration-[260ms]
        ease-[cubic-bezier(0.22,1,0.36,1)]
        motion-reduce:transition-none
      `}
      role="dialog"
      ref={dialogRef}
      id="shoot-request-dialog"
      aria-modal="true"
      aria-labelledby="shoot-request-dialog-title"
      style={{ paddingTop: 'env(safe-area-inset-top)', paddingBottom: 'env(safe-area-inset-bottom)' }}
    >
      <button
        className={`
          absolute
          inset-0
          bg-[rgba(9,9,9,0.86)]
          backdrop-blur-[9px]
        `}
        type="button"
        tabIndex={-1}
        aria-label="關閉表單"
        onClick={requestDismissal}
      />
      <div
        className={`
          relative
          z-1
          flex
          h-[min(680px,86%)]
          w-[min(760px,90vw)]
          flex-col
          border
          border-[rgba(17,17,17,0.28)]
          bg-[var(--color-paper)]
          text-[var(--color-ink)]
          shadow-[1.3rem_1.3rem_0_var(--color-red)]
          max-[767px]:h-[calc(100%-4rem)]
          max-[767px]:w-[calc(100vw-2rem)]
          max-[767px]:shadow-[0.7rem_0.7rem_0_var(--color-red)]
          [@media(max-height:480px)]:h-[calc(100%-1.5rem)]
        `}
        ref={modalBoxRef}
      >
        <header className="flex min-h-12 shrink-0 items-stretch justify-between gap-2">
          <p
            id="shoot-request-dialog-title"
            className="self-center py-2 pl-6 text-[0.62rem] tracking-[0.14em] text-[var(--color-muted)] uppercase max-[767px]:pl-3"
          >
            02 / SHOOT REQUEST / <span className="whitespace-nowrap">接拍申請</span>
          </p>
          <button
            className="min-h-12 min-w-28 shrink-0 border-b border-l border-[rgba(17,17,17,0.25)] px-2 text-xs tracking-[0.08em] uppercase hover:bg-[var(--color-blue)] hover:text-[var(--color-paper)] max-[767px]:min-w-21"
            ref={modalCloseRef}
            type="button"
            onClick={requestDismissal}
          >
            Close / 關閉
          </button>
        </header>
        {confirming ? (
          <section className="space-y-4 border-b border-[rgba(17,17,17,0.25)] p-6" aria-label="確認關閉表單">
            <p role="status">{dismissalState === 'submitting'
              ? '停止等待不代表已取消送出。' : '尚未送出的內容將不會保留。'}</p>
            <div className="flex flex-wrap gap-4">
              <button className="min-h-11" ref={continueRef} type="button" onClick={cancelConfirmation}>繼續填寫</button>
              <button className="min-h-11" type="button" onClick={close}>確認關閉</button>
            </div>
          </section>
        ) : null}
        <div ref={scrollRef} className="min-h-0 flex-1 overflow-y-auto overscroll-contain">
          <div inert={confirming}>{children}</div>
        </div>
      </div>
    </div>
  );
}
