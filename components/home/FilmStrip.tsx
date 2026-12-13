const FRAME_COUNT = 12;

const FRAME_VISIBILITY = [
  [1, '[@media(max-height:calc(420px_+_16em))]:max-[767px]:hidden'],
  [2, 'max-[767px]:hidden film-short:hidden'],
  [6, 'film-medium:hidden'],
  [8, 'film-tall:hidden']
] as const;

// Strip width less both side rails and the frame's two 1px borders.
const FRAME_SIZES = '(max-width: 767px) 216px, (max-width: 980px) 312px, calc(clamp(256px, 25vw, 432px) - 72px)';

export default function FilmStrip() {
  return (
    <div className={`
      contents
      max-[767px]:relative
      max-[767px]:order-first
      max-[767px]:-mx-[var(--page-pad)]
      max-[767px]:block
      max-[767px]:h-[clamp(272px,calc(100svh_-_190px_-_8rem),450px)]
      max-[767px]:w-[calc(100%_+_2_*_var(--page-pad))]
      max-[767px]:overflow-clip
    `} aria-hidden="true">
      <div className={`
        pointer-events-none
        absolute
        -top-[5%]
        right-[calc(clamp(-64px,-2vw,-16px)_+_40px)]
        z-[2]
        w-[clamp(256px,25vw,432px)]
        rotate-[3.5deg]
        bg-[#101010]
        px-[35px]
        py-[48px]
        text-[#ece9df]
        max-[980px]:right-[-81px]
        max-[980px]:w-[384px]
        max-[767px]:top-[clamp(44px,8svh,65px)]
        max-[767px]:right-[-73px]
        max-[767px]:w-[272px]
        max-[767px]:rotate-7
        max-[767px]:px-[27px]
        max-[767px]:py-[38px]
      `}>
        <span className={`
          absolute
          inset-y-0
          left-[9px]
          w-[18px]
          bg-[repeating-linear-gradient(180deg,transparent_0_20px,var(--color-bg)_20px_32px,transparent_32px_52px)]
          max-[767px]:left-[6px]
          max-[767px]:w-[13px]
        `} />
        <span className={`
          absolute
          inset-y-0
          right-[9px]
          w-[18px]
          bg-[repeating-linear-gradient(180deg,transparent_0_20px,var(--color-bg)_20px_32px,transparent_32px_52px)]
          max-[767px]:right-[6px]
          max-[767px]:w-[13px]
        `} />
        <span className={`
          absolute
          top-[17px]
          left-[35px]
          z-[2]
          text-[0.48rem]
          tracking-[0.17em]
          max-[767px]:left-[27px]
        `}>
          NEPC · 400
        </span>
        <div className="grid gap-[10px] max-[767px]:gap-[6px]">
          {Array.from({ length: FRAME_COUNT }, (_, index) => (
            <picture
              className={`
                relative
                block
                aspect-[3/2]
                overflow-hidden
                border
                border-white/40
                bg-[#272727]
                ${index === 2 ? 'translate-x-[3px] rotate-[0.7deg] shadow-[0.35rem_0.35rem_0_rgba(0,0,0,0.28)]' : ''}
                ${FRAME_VISIBILITY.filter(([start]) => index >= start).map(([, classes]) => classes).join(' ')}
              `}
              key={index}
            >
              <source
                type="image/avif"
                srcSet="/images/generated/hero-640.avif 640w, /images/generated/hero-1280.avif 1280w"
                sizes={FRAME_SIZES}
              />
              <source
                type="image/webp"
                srcSet="/images/generated/hero-640.webp 640w, /images/generated/hero-1280.webp 1280w"
                sizes={FRAME_SIZES}
              />
              {/* The frame owns the aspect ratio so an unavailable decorative image can collapse. */}
              <img
                className="h-auto w-full object-cover grayscale-[0.88] contrast-[1.12] brightness-[0.82]"
                src="/images/generated/hero-1280.webp"
                alt=""
                loading={index < 2 ? 'eager' : 'lazy'}
                decoding="async"
                fetchPriority={index === 0 ? 'high' : 'auto'}
              />
            </picture>
          ))}
        </div>
        <span className={`
          absolute
          right-[10px]
          bottom-[16px]
          z-[2]
          text-[0.48rem]
          leading-[2]
          tracking-[0.17em]
          [writing-mode:vertical-rl]
        `}>
          01A<br />05A
        </span>
      </div>
    </div>
  );
}
