'use client';

import { useEffect } from 'react';
import { ABOUT_FOCUS_CONTENT } from '@/lib/about_content';

type GsapInstance = typeof import('gsap').gsap;
type GsapContext = ReturnType<GsapInstance['context']>;
type ScrollTriggerInstance = InstanceType<typeof import('gsap/ScrollTrigger').ScrollTrigger>;
type ArchiveSceneModule = typeof import('@/lib/archive_scene');

const FOCUS_POINT = 62;
const FOCUS_INPUT_GUARD_MS = 50;
const STATION_SNAP_POINTS = [0.325, 0.855];

type ArchiveScene = {
  setProgress: (progress: number, immediate?: boolean) => void;
  setExitProgress: (progress: number, immediate?: boolean) => void;
  setRenderingPaused: (isPaused: boolean) => void;
  destroy: () => void;
};

type ExitPageFrame = {
  left: number;
  top: number;
  width: number;
  height: number;
  approach: number;
  opacity: number;
  progress: number;
};

export default function AboutExperience() {
  useEffect(() => {
    const pageQuery = document.querySelector<HTMLElement>('.obscura');
    const focusReadingQuery = document.getElementById('focusReading');
    const microprismCanvasQuery = document.getElementById('microprismCanvas') as HTMLCanvasElement | null;
    const viewfinderImageQuery = document.querySelector<HTMLImageElement>('.obscura-image');
    const archiveCanvasQuery = document.getElementById('archiveCanvas') as HTMLCanvasElement | null;
    const focusGuideQuery = document.getElementById('focusGuide');
    const storyQuery = document.querySelector<HTMLElement>('.obscura-story');
    const afterwordQuery = document.querySelector<HTMLElement>('.obscura-afterword');
    const exitQuery = document.querySelector<HTMLElement>('.obscura-exit');
    const exitStageQuery = document.querySelector<HTMLElement>('.obscura-exit-stage');

    if (
      !pageQuery ||
      !focusReadingQuery ||
      !microprismCanvasQuery ||
      !viewfinderImageQuery ||
      !archiveCanvasQuery ||
      !focusGuideQuery ||
      !storyQuery ||
      !afterwordQuery ||
      !exitQuery ||
      !exitStageQuery
    ) {
      return;
    }

    const page: HTMLElement = pageQuery;
    const focusReading: HTMLElement = focusReadingQuery;
    const microprismCanvas: HTMLCanvasElement = microprismCanvasQuery;
    const viewfinderImage: HTMLImageElement = viewfinderImageQuery;
    const archiveCanvas: HTMLCanvasElement = archiveCanvasQuery;
    const focusGuide: HTMLElement = focusGuideQuery;
    const story: HTMLElement = storyQuery;
    const afterword: HTMLElement = afterwordQuery;
    const exit: HTMLElement = exitQuery;
    const exitStage: HTMLElement = exitStageQuery;
    const exitLinks = afterword.querySelectorAll('a');
    const stations = Array.from(story.querySelectorAll<HTMLElement>('.obscura-panel'));
    const listeners = new AbortController();
    const archiveLoad = new AbortController();
    const { signal } = listeners;
    const prefersReducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
    const hidesCoordinates = window.matchMedia('(max-width: 767px), (hover: none) and (pointer: coarse)');

    let focusFrame: number | null = null;
    let focusInputGuardUntil = 0;
    let prismFrame: number | null = null;
    let resizeFrame: number | null = null;
    let prismSceneCanvas: HTMLCanvasElement | null = null;
    let prismError = 1;
    let currentFocusValue = 8;
    let pendingFocusValue = currentFocusValue;
    let archiveProgress = 0;
    let archiveExitProgress = 0;
    let archiveScene: ArchiveScene | null = null;
    let archiveModules: Promise<[typeof import('gsap'), typeof import('gsap/ScrollTrigger'), ArchiveSceneModule] | null> | null = null;
    let motionContext: GsapContext | null = null;
    let storyTrigger: ScrollTriggerInstance | null = null;
    let exitTrigger: ScrollTriggerInstance | null = null;
    let refreshTriggers: (() => void) | null = null;
    let isExperienceUnlocked = false;
    let isExitSettled = false;
    let measuredViewport = '';
    let cancelCoordinateLookup: (() => void) | undefined;

    // A fixed projection must reserve the paper's full scroll range, including overflow on short screens.
    function reserveAfterwordSpace() {
      exitStage.style.height = getComputedStyle(afterword).height;
    }

    const paperObserver = new ResizeObserver(reserveAfterwordSpace);

    function resetAfterwordProjection() {
      isExitSettled = false;
      paperObserver.disconnect();
      exitStage.style.removeProperty('height');
      afterword.classList.remove('is-projecting', 'is-projection-interactive', 'is-exit-settled');
      afterword.style.removeProperty('opacity');
      afterword.style.removeProperty('transform');
      archiveCanvas.style.removeProperty('opacity');
    }

    function beginAfterwordProjection() {
      if (afterword.classList.contains('is-projecting')) return;
      reserveAfterwordSpace();
      paperObserver.observe(afterword);
      afterword.classList.add('is-projecting');
      afterword.classList.remove('is-exit-settled');
      isExitSettled = false;
    }

    function settleAfterword() {
      if (isExitSettled) return;
      resetAfterwordProjection();
      isExitSettled = true;
      afterword.classList.add('is-exit-settled');
      archiveCanvas.style.opacity = '0';
      archiveScene?.setRenderingPaused(true);
    }

    function projectAfterword(frame: ExitPageFrame) {
      const { left, top, width, height, approach, opacity, progress } = frame;
      if (opacity <= 0 || progress <= 0) {
        resetAfterwordProjection();
        return;
      }

      if (progress === 1 && archiveExitProgress === 1) {
        settleAfterword();
        return;
      }
      beginAfterwordProjection();
      const bounds = exitStage.getBoundingClientRect();
      afterword.classList.toggle('is-projection-interactive', opacity === 1 && width >= bounds.width * 0.9);
      afterword.style.opacity = String(opacity);
      // Match the projection first, then the real page, including any scroll past its top.
      const scale = width / bounds.width;
      const scaleY = (1 - approach) * height / bounds.height + approach * scale;
      const y = top + approach * Math.min(0, bounds.top);
      afterword.style.transform = `translate3d(${left}px, ${y}px, 0) scale(${scale}, ${scaleY})`;
      const reveal = Math.max(0, Math.min(1, (progress - 0.99) / 0.005));
      archiveCanvas.style.opacity = String(1 - reveal * reveal * (3 - 2 * reveal));
    }

    function preloadArchiveModules() {
      archiveModules ??= Promise.all([import('gsap'), import('gsap/ScrollTrigger'), import('@/lib/archive_scene')])
        .catch((error) => {
          if (!archiveLoad.signal.aborted) console.error('Unable to load the archive modules.', error);
          return null;
        });
      return archiveModules;
    }

    async function loadArchiveScene() {
      try {
        const modules = await preloadArchiveModules();
        if (!modules || archiveLoad.signal.aborted) return;
        const [{ gsap }, { ScrollTrigger }, { createArchiveScene }] = modules;
        const scene = await createArchiveScene(archiveCanvas, projectAfterword, archiveLoad.signal) as ArchiveScene | null;
        if (!scene) return;
        if (archiveLoad.signal.aborted || story.getBoundingClientRect().top < window.innerHeight * 0.75) {
          scene.destroy();
          return;
        }
        archiveScene = scene;
        gsap.registerPlugin(ScrollTrigger);
        page.classList.add('is-archive-3d');
        motionContext = gsap.context(() => {
          storyTrigger = ScrollTrigger.create({
            trigger: story,
            start: 'top top',
            end: '+=540%',
            pin: true,
            snap: {
              snapTo: snapToNearestStation,
              delay: 0.08,
              duration: { min: 0.2, max: 0.55 },
              ease: 'power2.out',
              inertia: false
            },
            onUpdate: ({ progress }) => updateStoryProgress(progress)
          });
          exitTrigger = ScrollTrigger.create({
            trigger: exit,
            start: 'top top',
            endTrigger: exitStage,
            end: 'top top',
            onUpdate: ({ progress }) => updateExitProgress(progress)
          });
        }, page);
        refreshTriggers = () => ScrollTrigger.refresh();
        refreshTriggers();
        measuredViewport = viewportSize();
        updateStoryProgress(storyTrigger?.progress ?? 0);
        updateExitProgress(exitTrigger?.progress ?? 0);
      } catch (error) {
        if (archiveLoad.signal.aborted) return;
        console.error('Unable to initialize the archive scene.', error);
        showDomFallback();
      }
    }

    function showDomFallback() {
      if (archiveLoad.signal.aborted) return;
      const stationMidpoint = (STATION_SNAP_POINTS[0] + STATION_SNAP_POINTS[1]) / 2;
      const readingPosition = archiveExitProgress > 0 ? exitStage
        : archiveProgress > 0 ? stations[archiveProgress < stationMidpoint ? 0 : 1]
        : undefined;
      archiveLoad.abort();
      motionContext?.revert();
      archiveScene?.destroy();
      motionContext = archiveScene = storyTrigger = exitTrigger = null;
      refreshTriggers = null;
      resetAfterwordProjection();
      page.classList.remove('is-archive-3d', 'is-in-story');
      readingPosition?.scrollIntoView({ block: readingPosition === exitStage ? 'start' : 'center', behavior: 'instant' });
    }

    function updateStoryProgress(progress: number) {
      archiveProgress = progress;
      page.classList.toggle('is-in-story', progress > 0);
      archiveScene?.setRenderingPaused(progress === 0 || isExitSettled);
      archiveScene?.setProgress(progress, progress === 0);
      if (progress === 0) resetAfterwordProjection();
    }

    function updateExitProgress(progress: number, immediate = false) {
      archiveExitProgress = progress;
      if (isExitSettled && progress < 1 && archiveProgress > 0) {
        // Pin immediately on reverse scroll, before the next damped camera frame.
        beginAfterwordProjection();
        archiveScene?.setRenderingPaused(false);
      }
      archiveScene?.setExitProgress(progress, immediate);
    }

    function focusDistanceValue(value: number) {
      const normalizedValue = value / 100;
      if (normalizedValue >= 0.97) return Number.POSITIVE_INFINITY;
      return 0.45 / Math.pow(1 - normalizedValue, 1.54);
    }

    function focusDistance(value: number) {
      const distance = focusDistanceValue(value);
      if (!Number.isFinite(distance)) return '\u221e';
      if (distance < 1) return distance.toFixed(2);
      return distance < 10 ? distance.toFixed(1) : String(Math.round(distance));
    }

    function focusSensitivity(value: number) {
      const distance = focusDistanceValue(value);
      if (!Number.isFinite(distance)) return 1;
      const distanceFromFocus = Math.abs(distance - 2);
      if (distanceFromFocus <= 1) return 0.35;
      return 0.35 + Math.min(1, (distanceFromFocus - 1) / 0.5) * 0.65;
    }

    function renderMicroprism() {
      prismFrame = null;
      if (isExperienceUnlocked) return;
      const bounds = microprismCanvas.getBoundingClientRect();
      const size = Math.round(bounds.width);
      if (!size || !viewfinderImage.naturalWidth) return;

      const pixelRatio = Math.min(window.devicePixelRatio || 1, 2);
      const renderedSize = size * pixelRatio;
      if (microprismCanvas.width !== renderedSize || microprismCanvas.height !== renderedSize) {
        microprismCanvas.width = renderedSize;
        microprismCanvas.height = renderedSize;
      }
      const context = microprismCanvas.getContext('2d');
      if (!context) return;
      context.setTransform(pixelRatio, 0, 0, pixelRatio, 0, 0);
      context.clearRect(0, 0, size, size);

      if (!prismSceneCanvas || prismSceneCanvas.width !== renderedSize || prismSceneCanvas.height !== renderedSize) {
        prismSceneCanvas = document.createElement('canvas');
        prismSceneCanvas.width = renderedSize;
        prismSceneCanvas.height = renderedSize;
        const sceneContext = prismSceneCanvas.getContext('2d');
        if (!sceneContext) return;
        sceneContext.setTransform(pixelRatio, 0, 0, pixelRatio, 0, 0);
        const imageScale = Math.max(window.innerWidth / viewfinderImage.naturalWidth, window.innerHeight / viewfinderImage.naturalHeight);
        const imageWidth = viewfinderImage.naturalWidth * imageScale;
        const imageHeight = viewfinderImage.naturalHeight * imageScale;
        const imageLeft = (window.innerWidth - imageWidth) * 0.5;
        const imageTop = (window.innerHeight - imageHeight) * 0.62;
        const cropLeft = window.innerWidth / 2 - size / 2;
        const cropTop = window.innerHeight / 2 - size / 2;
        sceneContext.drawImage(viewfinderImage, imageLeft - cropLeft, imageTop - cropTop, imageWidth, imageHeight);
      }

      const center = size / 2;
      const outerRadius = size * 0.49;
      const innerRadius = size * 0.31;
      const facetCount = 48;
      const displacement = prismError * 8;

      for (let index = 0; index < facetCount; index += 1) {
        const startAngle = (index / facetCount) * Math.PI * 2;
        const endAngle = ((index + 1) / facetCount) * Math.PI * 2;
        const facetAngle = (startAngle + endAngle) / 2;
        const direction = index % 4 < 2 ? 1 : -1;

        context.save();
        context.beginPath();
        context.arc(center, center, outerRadius, startAngle, endAngle);
        context.arc(center, center, innerRadius, endAngle, startAngle, true);
        context.closePath();
        context.clip();
        context.drawImage(
          prismSceneCanvas,
          Math.cos(facetAngle) * displacement * direction,
          Math.sin(facetAngle) * displacement * direction,
          size,
          size
        );
        context.restore();

        context.beginPath();
        context.moveTo(center + Math.cos(startAngle) * innerRadius, center + Math.sin(startAngle) * innerRadius);
        context.lineTo(center + Math.cos(startAngle) * outerRadius, center + Math.sin(startAngle) * outerRadius);
        context.strokeStyle = `rgba(255, 255, 255, ${0.035 + prismError * 0.07})`;
        context.lineWidth = 0.5;
        context.stroke();
      }
    }

    function scheduleMicroprism(error: number) {
      if (isExperienceUnlocked) return;
      prismError = error;
      if (!prismFrame) prismFrame = window.requestAnimationFrame(renderMicroprism);
    }

    function unlockExperience() {
      if (isExperienceUnlocked) return;
      isExperienceUnlocked = true;
      focusInputGuardUntil = performance.now() + FOCUS_INPUT_GUARD_MS;
      setFocusLock(false);
      page.classList.add('is-unlocked');
      focusGuide.textContent = ABOUT_FOCUS_CONTENT.lockedPrompt;
      if (prismFrame !== null) window.cancelAnimationFrame(prismFrame);
      prismFrame = null;
      prismSceneCanvas = null;
      microprismCanvas.width = 0;
      microprismCanvas.height = 0;
      page.querySelector('.obscura-flash')?.animate([{ opacity: 0.95 }, { opacity: 0 }], {
        duration: 550,
        easing: 'ease-out'
      });
      void loadArchiveScene();
    }

    function applyFocus(value: number) {
      const valueInRange = Math.max(0, Math.min(100, Number(value)));
      currentFocusValue = valueInRange;
      const sideRange = valueInRange < FOCUS_POINT ? FOCUS_POINT : 100 - FOCUS_POINT;
      const signedError = (valueInRange - FOCUS_POINT) / sideRange;
      const focusError = Math.min(1, Math.abs(signedError));
      const opticalFocus = 1 - focusError;
      const distance = focusDistance(valueInRange);
      const isFocused = Math.abs(valueInRange - FOCUS_POINT) <= 0.8;

      page.style.setProperty('--focus', String(opticalFocus));
      page.style.setProperty('--focus-error', String(focusError));
      page.style.setProperty('--split-offset', `${signedError * 18}px`);
      focusReading.textContent = distance === '\u221e' ? distance : `${distance}m`;
      page.classList.toggle('is-focused', isFocused);
      if (isFocused) unlockExperience();
      scheduleMicroprism(focusError);
    }

    function setFocus(value: number) {
      const valueInRange = Math.max(0, Math.min(100, Number(value)));
      currentFocusValue = valueInRange;
      pendingFocusValue = valueInRange;
      if (Math.abs(valueInRange - FOCUS_POINT) <= 0.8) {
        if (focusFrame !== null) window.cancelAnimationFrame(focusFrame);
        focusFrame = null;
        applyFocus(valueInRange);
        return;
      }
      if (focusFrame === null) {
        focusFrame = window.requestAnimationFrame(() => {
          focusFrame = null;
          applyFocus(pendingFocusValue);
        });
      }
    }

    function adjustFocus(amount: number) {
      if (!amount) return;
      void preloadArchiveModules();
      const nextValue = currentFocusValue + amount * focusSensitivity(currentFocusValue);
      const crossesFocus = (currentFocusValue - FOCUS_POINT) * (nextValue - FOCUS_POINT) <= 0;
      if (crossesFocus || Math.abs(nextValue - FOCUS_POINT) <= 1.1) {
        setFocus(FOCUS_POINT);
        return;
      }
      setFocus(nextValue);
    }

    function snapToNearestStation(progress: number) {
      const nearest = STATION_SNAP_POINTS.reduce((closest, point) => (
        Math.abs(point - progress) < Math.abs(closest - progress) ? point : closest
      ));
      return Math.abs(nearest - progress) <= 0.055 ? nearest : progress;
    }

    function setFocusLock(locked: boolean) {
      document.documentElement.classList.toggle('is-focus-locked', locked);
      document.body.classList.toggle('is-focus-locked', locked);
      for (const link of exitLinks) {
        if (locked) link.tabIndex = -1;
        else link.removeAttribute('tabindex');
      }
    }

    function updateVisitorCoordinate() {
      const coordinate = page.querySelector('.obscura-coordinate-top');
      if (!coordinate || signal.aborted || prefersReducedMotion.matches || hidesCoordinates.matches) return;
      coordinate.textContent = 'LOCATING...';
      fetch('https://ipwho.is/', { signal })
        .then((response) => response.json())
        .then((location) => {
          if (!location.success || typeof location.latitude !== 'number' || typeof location.longitude !== 'number') {
            throw new Error('IP location is unavailable.');
          }
          const latitude = `${Math.abs(location.latitude).toFixed(2)}${location.latitude >= 0 ? ' N' : ' S'}`;
          const longitude = `${Math.abs(location.longitude).toFixed(2)}${location.longitude >= 0 ? ' E' : ' W'}`;
          coordinate.textContent = `${latitude} / ${longitude}`;
        })
        .catch(() => {
          if (!signal.aborted) coordinate.textContent = ABOUT_FOCUS_CONTENT.coordinateFallback;
        });
    }

    function queueVisitorCoordinate() {
      if (window.requestIdleCallback) {
        const id = window.requestIdleCallback(updateVisitorCoordinate, { timeout: 1500 });
        cancelCoordinateLookup = () => window.cancelIdleCallback(id);
      } else {
        const id = window.setTimeout(updateVisitorCoordinate, 0);
        cancelCoordinateLookup = () => window.clearTimeout(id);
      }
    }

    function handleWheel(event: WheelEvent) {
      if (event.defaultPrevented || event.ctrlKey || document.body.classList.contains('menu-open')) return;
      if (isExperienceUnlocked && performance.now() >= focusInputGuardUntil) return;
      event.preventDefault();
      if (isExperienceUnlocked) return;
      adjustFocus(event.deltaY * 0.04);
    }

    let focusPointerId: number | null = null;
    let lastPointerY: number | null = null;

    function handlePointerDown(event: PointerEvent) {
      if (isExperienceUnlocked || document.body.classList.contains('menu-open') || event.pointerType !== 'touch') return;
      focusPointerId = event.pointerId;
      lastPointerY = event.clientY;
      page.setPointerCapture(event.pointerId);
    }

    function handlePointerMove(event: PointerEvent) {
      if (event.pointerId !== focusPointerId || lastPointerY === null) return;
      event.preventDefault();
      // 對焦可在一個 gesture 中完成，但同一手勢的剩餘移動不能交回瀏覽器捲動。
      if (isExperienceUnlocked || document.body.classList.contains('menu-open')) return;
      const movement = lastPointerY - event.clientY;
      adjustFocus(movement * 0.18);
      lastPointerY = event.clientY;
    }

    function handlePointerEnd(event: PointerEvent) {
      if (event.pointerId !== focusPointerId) return;
      if (page.hasPointerCapture(event.pointerId)) page.releasePointerCapture(event.pointerId);
      focusPointerId = null;
      lastPointerY = null;
    }

    function handleKeydown(event: KeyboardEvent) {
      if (isExperienceUnlocked || event.defaultPrevented || event.ctrlKey || event.metaKey ||
        document.body.classList.contains('menu-open') ||
        !['ArrowDown', 'PageDown', ' ', 'ArrowUp', 'PageUp'].includes(event.key)) return;
      if (event.key === ' ' && event.target instanceof HTMLElement &&
        event.target.closest('button, a, input, select, textarea, [contenteditable], [role="button"]')) return;
      event.preventDefault();
      const direction = event.key === 'ArrowUp' || event.key === 'PageUp' ? -1 : 1;
      adjustFocus(direction * 20);
    }

    function viewportSize() {
      return `${archiveCanvas.clientWidth}×${archiveCanvas.clientHeight}`;
    }

    function handleResize() {
      if (storyTrigger && exitTrigger && measuredViewport !== viewportSize() && resizeFrame === null) {
        const storyProgress = archiveProgress;
        const exitProgress = archiveExitProgress;
        const offsetPastExit = Math.max(0, window.scrollY - exitTrigger.end);
        const heroProgress = window.scrollY / Math.max(1, storyTrigger.start);
        resizeFrame = window.requestAnimationFrame(() => {
          resizeFrame = null;
          if (!storyTrigger || !exitTrigger) return;
          measuredViewport = viewportSize();
          if (afterword.classList.contains('is-projecting')) reserveAfterwordSpace();
          // Refresh the viewport and pin spacing together before restoring the exit position.
          refreshTriggers?.();
          const y = exitProgress > 0
            ? exitTrigger.start + exitProgress * (exitTrigger.end - exitTrigger.start) + offsetPastExit
            : storyProgress > 0
              ? storyTrigger.start + storyProgress * (storyTrigger.end - storyTrigger.start)
              : storyTrigger.start * heroProgress;
          window.scrollTo({ top: y, behavior: 'instant' });
          storyTrigger.update();
          exitTrigger.update();
        });
      }
      if (isExperienceUnlocked) return;
      prismSceneCanvas = null;
      scheduleMicroprism(prismError);
    }

    function handlePageHide(event: PageTransitionEvent) {
      if (!event.persisted) {
        archiveLoad.abort();
        archiveScene?.destroy();
      }
    }

    function handleContextLost(event: Event) {
      event.preventDefault();
      showDomFallback();
    }

    function handleAfterwordFocus(event: FocusEvent) {
      if (!archiveScene || isExitSettled || !(event.target instanceof HTMLAnchorElement) ||
        !event.target.matches(':focus-visible')) return;
      // Tab uses the real exit links, which may still be projected into the tunnel.
      exitStage.scrollIntoView({ block: 'start', behavior: 'instant' });
      storyTrigger?.update();
      exitTrigger?.update();
      updateExitProgress(1, true);
      settleAfterword();
      event.target.scrollIntoView({ block: 'nearest', behavior: 'instant' });
    }

    function clearFocusStyles() {
      page.style.removeProperty('--focus');
      page.style.removeProperty('--focus-error');
      page.style.removeProperty('--split-offset');
    }

    function handleMotionChange(event: MediaQueryListEvent) {
      if (!event.matches) return;
      isExperienceUnlocked = true;
      cancelCoordinateLookup?.();
      setFocusLock(false);
      if (focusFrame !== null) window.cancelAnimationFrame(focusFrame);
      page.classList.remove('is-focus-active');
      clearFocusStyles();
      showDomFallback();
    }

    if (prefersReducedMotion.matches) return;
    page.classList.add('is-focus-active');
    setFocusLock(true);
    window.scrollTo(0, 0);
    applyFocus(8);
    if (!hidesCoordinates.matches) {
      if (document.readyState === 'complete') queueVisitorCoordinate();
      else window.addEventListener('load', queueVisitorCoordinate, { once: true, signal });
    }
    if (!viewfinderImage.complete) viewfinderImage.addEventListener('load', renderMicroprism, { once: true, signal });
    prefersReducedMotion.addEventListener('change', handleMotionChange, { signal });
    window.addEventListener('resize', handleResize, { signal });
    window.addEventListener('pagehide', handlePageHide, { signal });
    archiveCanvas.addEventListener('webglcontextlost', handleContextLost, { signal });
    afterword.addEventListener('focusin', handleAfterwordFocus, { signal });
    window.addEventListener('wheel', handleWheel, { passive: false, signal });
    page.addEventListener('pointerdown', handlePointerDown, { passive: true, signal });
    page.addEventListener('pointermove', handlePointerMove, { passive: false, signal });
    page.addEventListener('pointerup', handlePointerEnd, { passive: true, signal });
    page.addEventListener('pointercancel', handlePointerEnd, { passive: true, signal });
    window.addEventListener('keydown', handleKeydown, { signal });

    return () => {
      listeners.abort();
      archiveLoad.abort();
      motionContext?.revert();
      if (focusFrame !== null) window.cancelAnimationFrame(focusFrame);
      if (prismFrame !== null) window.cancelAnimationFrame(prismFrame);
      if (resizeFrame !== null) window.cancelAnimationFrame(resizeFrame);
      cancelCoordinateLookup?.();
      archiveScene?.destroy();
      resetAfterwordProjection();
      clearFocusStyles();
      focusGuide.textContent = ABOUT_FOCUS_CONTENT.prompt;
      page.classList.remove('is-focus-active', 'is-focused', 'is-unlocked', 'is-archive-3d', 'is-in-story');
      setFocusLock(false);
    };
  }, []);

  return null;
}
