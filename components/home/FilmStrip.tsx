const FRAME_COUNT = 12;

const FRAME_POSITIONS = [
  'object-[10%_60%]',
  'object-[34%_57%]',
  'object-[57%_62%]',
  'object-[78%_55%]',
  'object-[96%_60%]'
];

const FRAME_VISIBILITY = [
  [2, 'max-[767px]:hidden film-short:hidden'],
  [6, 'film-medium:hidden'],
  [8, 'film-tall:hidden']
] as const;

// Strip width less both side rails and the frame's two 1px borders.
const FRAME_SIZES = '(max-width: 767px) 215.6px, (max-width: 980px) 311.6px, calc(clamp(256px, 25vw, 432px) - 72.4px)';

export default function FilmStrip() {
  return (
    <div className={`
      pointer-events-none
      absolute
      -top-[5%]
      right-[calc(clamp(-64px,-2vw,-16px)_+_40px)]
      z-[2]
      w-[clamp(256px,25vw,432px)]
      rotate-[3.5deg]
      bg-[#101010]
      px-[35.2px]
      py-[48px]
      text-[#ece9df]
      max-[980px]:right-[-81px]
      max-[980px]:w-[384px]
      max-[767px]:top-[8%]
      max-[767px]:right-[-73px]
      max-[767px]:w-[272px]
      max-[767px]:rotate-7
      max-[767px]:px-[27.2px]
      max-[767px]:py-[38.4px]
    `} aria-hidden="true">
      <span className={`
        absolute
        inset-y-0
        left-[8.8px]
        w-[17.6px]
        bg-[repeating-linear-gradient(180deg,transparent_0_20px,var(--color-bg)_20px_32px,transparent_32px_52px)]
        max-[767px]:left-[5.6px]
        max-[767px]:w-[12.8px]
      `} />
      <span className={`
        absolute
        inset-y-0
        right-[8.8px]
        w-[17.6px]
        bg-[repeating-linear-gradient(180deg,transparent_0_20px,var(--color-bg)_20px_32px,transparent_32px_52px)]
        max-[767px]:right-[5.6px]
        max-[767px]:w-[12.8px]
      `} />
      <span className={`
        absolute
        top-[16.8px]
        left-[35.2px]
        z-[2]
        text-[0.48rem]
        tracking-[0.17em]
        max-[767px]:left-[27.2px]
      `}>
        NEPC · 400
      </span>
      <div className="grid gap-[9.6px] max-[767px]:gap-[6.4px]">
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
            {/* The frame sets the size. An auto-height image collapses on failure and crops to the frame when loaded. */}
            <img
              className={`absolute top-0 left-0 h-auto max-h-full w-full object-cover grayscale-[0.88] contrast-[1.12] brightness-[0.82] ${FRAME_POSITIONS[index % FRAME_POSITIONS.length]}`}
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
        right-[10.4px]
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
  );
}
