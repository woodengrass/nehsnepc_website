'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useEffect, useLayoutEffect, useRef, useState } from 'react';

import { SITE_NAV_PAGES } from './siteNavPages';

export default function SiteNavMenu() {
  const pathname = usePathname();
  const hamburgerRef = useRef<HTMLButtonElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);
  const previousPathnameRef = useRef(pathname);
  const [menuOpen, setMenuOpen] = useState(false);

  useEffect(() => {
    if (previousPathnameRef.current !== pathname) {
      previousPathnameRef.current = pathname;
      setMenuOpen(false);
    }
  }, [pathname]);

  useLayoutEffect(() => {
    const hamburger = hamburgerRef.current;
    const menu = menuRef.current;
    const panel = panelRef.current;
    if (!menuOpen || !hamburger || !menu || !panel) return;

    document.body.classList.add('menu-open');
    const background = new Map<HTMLElement, boolean>();
    // Inert sibling branches up to body, never the dialog or its trigger.
    for (let branch: HTMLElement | null = menu; branch && branch !== document.body; branch = branch.parentElement) {
      for (const sibling of branch.parentElement?.children ?? []) {
        if (sibling instanceof HTMLElement && sibling !== branch) {
          background.set(sibling, sibling.inert);
          sibling.inert = true;
        }
      }
    }

    const links = panel.querySelectorAll<HTMLAnchorElement>('a[href]');
    const focusable = [hamburger, ...links];
    function handleKeydown(event: KeyboardEvent) {
      // The About viewfinder handles wheel and keyboard input on window.
      event.stopPropagation();
      if (event.key === 'Escape') {
        event.preventDefault();
        setMenuOpen(false);
      }
      if (event.key !== 'Tab') return;

      event.preventDefault();
      const index = focusable.findIndex((element) => element === document.activeElement);
      const nextIndex = event.shiftKey
        ? (index <= 0 ? focusable.length - 1 : index - 1)
        : (index + 1) % focusable.length;
      focusable[nextIndex]?.focus();
    }

    const closeOnHistoryNavigation = () => setMenuOpen(false);
    document.addEventListener('keydown', handleKeydown);
    window.addEventListener('popstate', closeOnHistoryNavigation);
    panel.scrollTop = 0;
    links[0]?.focus({ preventScroll: true });

    return () => {
      document.removeEventListener('keydown', handleKeydown);
      window.removeEventListener('popstate', closeOnHistoryNavigation);
      document.body.classList.remove('menu-open');
      for (const [element, inert] of background) element.inert = inert;
      hamburger.focus({ preventScroll: true });
    };
  }, [menuOpen]);

  return (
    <div
      className="site-nav"
      ref={menuRef}
      onKeyDown={menuOpen ? undefined : (event) => event.stopPropagation()}
      onWheel={menuOpen ? (event) => event.stopPropagation() : undefined}
      {...(menuOpen ? { role: 'dialog', 'aria-modal': true, 'aria-label': '網站導覽' } as const : {})}
    >
      <button
        ref={hamburgerRef}
        className="site-nav-trigger"
        type="button"
        aria-label={menuOpen ? '關閉選單' : '開啟選單'}
        aria-expanded={menuOpen}
        aria-haspopup="dialog"
        aria-controls="site-nav-menu"
        onClick={() => setMenuOpen((open) => !open)}
      >
        <span aria-hidden="true" />
        <span aria-hidden="true" />
        <span aria-hidden="true" />
      </button>

      <div
        ref={panelRef}
        id="site-nav-menu"
        className="site-nav-panel"
        aria-hidden={!menuOpen}
        inert={!menuOpen}
      >
        <nav className="mx-auto my-auto flex shrink-0 flex-col gap-6" aria-label="網站主要導覽">
          {SITE_NAV_PAGES.map(({ href, title, localized, prefetch }, index) => {
            const active = pathname === href || pathname.startsWith(`${href}/`);

            return (
              <Link
                key={href}
                href={href}
                prefetch={prefetch}
                className="site-nav-link"
                style={{ transitionDelay: menuOpen ? `${100 + index * 50}ms` : undefined }}
                aria-current={active ? 'page' : undefined}
                onNavigate={(event) => {
                  setMenuOpen(false);
                  if (href === '/' && pathname === '/') {
                    event.preventDefault();
                    if (window.location.hash || window.location.search) {
                      window.history.pushState(null, '', href);
                    }
                    window.scrollTo({ top: 0, behavior: 'instant' });
                  }
                }}
              >
                <span lang="en">{title}</span>
                <span className="text-base font-medium tracking-normal">{localized}</span>
              </Link>
            );
          })}
        </nav>
      </div>
    </div>
  );
}
