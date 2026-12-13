'use client';

import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from 'react';

import { isAllowedModelPath, MODEL_EXT, MODEL_PREFIX } from '@/lib/article-media-contract';

type Model3DProps = {
  src: string;
  alt: string;
  poster?: string;
  caption?: string;
  aspect?: string;
  autoRotate?: boolean;
  exposure?: number;
  interactionPrompt?: string;
};

type Phase = 'waiting' | 'loading-runtime' | 'loading-model' | 'ready' | 'failed' | 'unsupported';

const REDUCED_MOTION = '(prefers-reduced-motion: reduce)';

function subscribeToMotionPreference(onChange: () => void) {
  const preference = window.matchMedia(REDUCED_MOTION);
  preference.addEventListener('change', onChange);
  return () => preference.removeEventListener('change', onChange);
}

function supportsWebGL2() {
  try {
    const context = document.createElement('canvas').getContext('webgl2', {
      alpha: true,
      antialias: true,
      preserveDrawingBuffer: true
    });
    if (!context || context.isContextLost()) return false;
    context.getExtension('WEBGL_lose_context')?.loseContext();
    return true;
  } catch {
    return false;
  }
}

export default function Model3D({
  src,
  alt,
  poster,
  caption,
  aspect = '4 / 3',
  autoRotate = false,
  exposure = 1,
  interactionPrompt = 'DRAG TO ROTATE / 拖曳旋轉'
}: Model3DProps) {
  const frameRef = useRef<HTMLDivElement>(null);
  const [phase, setPhase] = useState<Phase>('waiting');
  const [retrySrc, setRetrySrc] = useState<string | null>(null);
  const reducedMotion = useSyncExternalStore(
    subscribeToMotionPreference,
    () => window.matchMedia(REDUCED_MOTION).matches,
    () => true
  );
  const source = typeof src === 'string' ? src.trim() : '';
  const validSource = isAllowedModelPath(source);

  useEffect(() => {
    const frame = frameRef.current;
    if (!frame || !validSource) return;
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (entry.isIntersecting) {
          observer.disconnect();
          setPhase(supportsWebGL2() ? 'loading-runtime' : 'unsupported');
        }
      },
      { rootMargin: '250px 0px' }
    );
    observer.observe(frame);
    return () => observer.disconnect();
  }, [validSource]);

  useEffect(() => {
    if (phase !== 'loading-runtime') return;
    let cancelled = false;
    import('@google/model-viewer').then(
      () => { if (!cancelled) setPhase('loading-model'); },
      () => { if (!cancelled) setPhase('failed'); }
    );
    return () => {
      cancelled = true;
    };
  }, [phase]);

  const attachViewer = useCallback((viewer: HTMLElement | null) => {
    if (!viewer) return;
    const handleLoad = () => setPhase('ready');
    const handleError = () => setPhase('failed');
    viewer.addEventListener('load', handleLoad);
    viewer.addEventListener('error', handleError);
    return () => {
      viewer.removeEventListener('load', handleLoad);
      viewer.removeEventListener('error', handleError);
    };
  }, []);

  const errorMessage = !validSource ? `模型路徑須為 ${MODEL_PREFIX} 下的 ${MODEL_EXT} 檔案。`
    : phase === 'failed' ? '3D 預覽無法載入' : null;
  const ready = phase === 'ready';
  const showViewer = validSource && (phase === 'loading-model' || ready);
  const loading = phase === 'loading-runtime' || phase === 'loading-model';

  function retry() {
    // model-viewer caches unsuccessful loads by URL, including after remount.
    const url = new URL(source, window.location.href);
    url.searchParams.set('retry', String(Date.now()));
    setRetrySrc(url.href);
    setPhase(supportsWebGL2() ? 'loading-runtime' : 'unsupported');
  }

  return (
    <figure className={`
      article-model
    `}>
      <div
        ref={frameRef}
        className={`
          relative
          aspect-[4/3]
          w-full
          overflow-hidden
          border
          border-[var(--color-line)]
          ${ready ? 'bg-[#0d0d0d]' : 'bg-[var(--color-paper)]'}
          [touch-action:pan-y]
          [&>model-viewer]:h-full
          [&>model-viewer]:w-full
          [&>model-viewer]:[--poster-color:transparent]
        `}
        style={{ aspectRatio: aspect }}
      >
        {showViewer ? (
          <model-viewer
            ref={attachViewer}
            src={retrySrc ?? source}
            alt={alt}
            inert={!ready}
            camera-controls
            loading="eager"
            auto-rotate={autoRotate && !reducedMotion ? true : undefined}
            interaction-prompt={reducedMotion ? 'none' : 'auto'}
            touch-action="pan-y"
            environment-image="neutral"
            shadow-intensity="1"
            exposure={String(exposure)}
          />
        ) : null}
        {poster && !ready ? (
          // eslint-disable-next-line @next/next/no-img-element -- The optional poster fills the viewer's existing aspect-ratio frame.
          <img
            className={`
              absolute
              inset-0
              h-full
              w-full
              grayscale-[0.7]
              brightness-[0.72]
            `}
            src={poster}
            alt=""
            loading="lazy"
          />
        ) : null}
        {ready ? (
          <span
            className={`
              pointer-events-none
              absolute
              right-3
              bottom-3
              max-w-[calc(100%_-_1.5rem)]
              bg-[var(--color-paper)]
              px-3
              py-2
              text-sm
              text-[var(--color-ink)]
            `}
          >
            {interactionPrompt}
          </span>
        ) : null}
        {loading ? (
          <span role="status" className="pointer-events-none absolute inset-x-0 bottom-0 bg-[var(--color-paper)] px-4 py-2 text-sm">
            3D 預覽載入中……
          </span>
        ) : null}
        {errorMessage || phase === 'unsupported' ? (
          <div className="absolute inset-x-0 bottom-0 bg-[var(--color-paper)] px-4 py-3 text-sm leading-relaxed">
            <div role={errorMessage ? 'alert' : 'status'}>
              <div>{errorMessage ?? '此瀏覽器無法顯示 3D 預覽。'}</div>
              <div>{alt}</div>
            </div>
            {phase === 'failed' ? (
              <button
                type="button"
                className="mt-2 border border-[var(--color-ink)] px-3 py-2 underline underline-offset-4"
                onClick={retry}
              >
                重新載入
              </button>
            ) : null}
          </div>
        ) : null}
      </div>
      {caption ? (
        <figcaption
          className={`
            mt-[0.8rem]
            text-right
            text-[0.68rem]
            tracking-[0.1em]
            text-[var(--color-muted)]
          `}
        >
          {caption}
        </figcaption>
      ) : null}
    </figure>
  );
}
