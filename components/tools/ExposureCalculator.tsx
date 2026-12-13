'use client';

import { useRef, useState } from 'react';

import {
  DEFAULT_CAMERA,
  FLASH_MAX,
  FLASH_MIN,
  ND_PRESETS,
  TARGET_MAX,
  TARGET_MIN,
  VALUE_SETS,
  ambientEv,
  ambientStops,
  compensate,
  customFlashPower,
  estimatedPower,
  flashStops,
  formatEditableValue,
  formatPower,
  formatValue,
  parseDirectValue,
  parsePositiveNumber,
  roundEv,
  signed,
  sliderIndex,
  syncCustomFlashPowers,
  totalNdStops,
  type CameraKey,
  type CameraValues,
  type CompensationLimit,
  type FlashEntry,
  type FlashMode,
  type Locks,
  type NdFilter
} from '@/lib/exposure/exposure';

const CAMERA_KEYS: readonly CameraKey[] = ['iso', 'shutter', 'aperture'];

const CAMERA_LABELS: Record<CameraKey, string> = {
  iso: 'ISO',
  shutter: '快門',
  aperture: '光圈'
};

const CAMERA_PREFIX: Record<CameraKey, string> = {
  iso: 'ISO ',
  shutter: '',
  aperture: 'f/'
};

interface CalculatorState {
  baseAmbient: number;
  camera: CameraValues;
  locks: Locks;
  evLocked: boolean;
  target: number;
  targetMin: number;
  targetMax: number;
  limits: CompensationLimit[];
  nds: NdFilter[];
  flashes: FlashEntry[];
}

function createInitialState(): CalculatorState {
  return {
    baseAmbient: ambientStops(DEFAULT_CAMERA, 0),
    camera: { ...DEFAULT_CAMERA },
    locks: { iso: false, shutter: false, aperture: false, nd: false },
    evLocked: false,
    target: 0,
    targetMin: TARGET_MIN,
    targetMax: TARGET_MAX,
    limits: [],
    nds: [],
    flashes: []
  };
}

type ExposureChange =
  | { kind: 'camera'; key: CameraKey; value: number }
  | { kind: 'nd'; update: (nds: NdFilter[]) => NdFilter[] }
  | { kind: 'target'; value: number };

function changeExposure(previous: CalculatorState, change: ExposureChange): CalculatorState {
  let { camera, nds, target, targetMin, targetMax } = previous;
  const previousNd = totalNdStops(nds);
  let limits: CompensationLimit[] = [];

  if (change.kind === 'camera') camera = { ...camera, [change.key]: change.value };
  if (change.kind === 'nd') nds = change.update(nds);
  if (change.kind === 'target') {
    target = Math.max(targetMin, Math.min(targetMax, roundEv(change.value)));
  }

  if (previous.evLocked || change.kind === 'target') {
    ({ camera, nds, limits } = compensate({
      camera,
      nds,
      locks: previous.locks,
      target,
      baseAmbient: previous.baseAmbient,
      exclude: change.kind === 'camera' ? change.key : change.kind === 'nd' ? 'nd' : undefined,
    }));
  } else {
    target = ambientEv(camera, totalNdStops(nds), previous.baseAmbient);
    targetMin = Math.min(targetMin, roundEv(target));
    targetMax = Math.max(targetMax, roundEv(target));
  }

  const ndTotal = totalNdStops(nds);
  const flashes = flashStops(previous.camera, previousNd) === flashStops(camera, ndTotal)
    ? previous.flashes
    : syncCustomFlashPowers(previous.flashes, camera, ndTotal);
  return { ...previous, camera, nds, target, targetMin, targetMax, limits, flashes };
}

interface CommitFieldProps
  extends Omit<
    React.InputHTMLAttributes<HTMLInputElement>,
    'value' | 'onChange' | 'onBlur'
  > {
  value: string;
  onCommit: (raw: string) => void;
  /** Size the field to its text so a prefix such as "ISO" stays next to the value. */
  fitContent?: boolean;
}

/**
 * Free-text field with local draft state. Typing never writes to parent state;
 * Enter or blur commits only an edited draft. The formatted `value` can
 * round the underlying setting, so it must not be committed as input.
 */
function CommitField({ value, onCommit, onKeyDown, fitContent = false, style, ...rest }: CommitFieldProps) {
  const [draft, setDraft] = useState<string | null>(null);
  const shown = draft ?? value;

  const commit = () => {
    if (draft === null) return;
    setDraft(null);
    onCommit(draft);
  };

  return (
    <input
      {...rest}
      style={fitContent ? { ...style, width: `${Math.max(shown.length, 2) + 0.5}ch` } : style}
      value={shown}
      onChange={(event) => setDraft(event.target.value)}
      onBlur={commit}
      onKeyDown={(event) => {
        if (event.key === 'Enter') {
          event.preventDefault();
          commit();
        }
        onKeyDown?.(event);
      }}
    />
  );
}

function FlashReading({ flash, camera, ndStops }: {
  flash: FlashEntry;
  camera: CameraValues;
  ndStops: number;
}) {
  const isEstimate = flash.mode === 'estimate';
  const result = isEstimate
    ? estimatedPower(camera, ndStops, flash.gn, flash.distance)
    : customFlashPower(flash, camera, ndStops);
  const gap = Math.abs(result.residual);
  const gapText = roundEv(gap) === 0 ? '不到 0.1' : gap.toFixed(1);

  return (
    <p className="flash-status" role="status" aria-atomic="true">
      {isEstimate ? '估算功率' : '目前基準'}
      <strong>{formatPower(isEstimate ? roundEv(result.power) : flash.power)}</strong>
      {gap > 1e-9 && (
        <span className="mt-1 block text-[var(--color-text)]">
          {result.residual > 0
            ? `已達全功率，仍不足 ${gapText} EV。`
            : `已達最低功率，仍過亮 ${gapText} EV。`}
        </span>
      )}
    </p>
  );
}

export default function ExposureCalculator() {
  const [state, setState] = useState<CalculatorState>(createInitialState);
  const ndIdRef = useRef(1);
  const flashSeqRef = useRef(0);

  const ndTotal = totalNdStops(state.nds);
  const ambient = ambientEv(state.camera, ndTotal, state.baseAmbient);
  const targetSlider = roundEv(state.target);
  const gap = roundEv(state.target - ambient);

  const updateExposure = (change: ExposureChange) =>
    setState((previous) => changeExposure(previous, change));

  const handleCameraSlider = (key: CameraKey, index: number) =>
    updateExposure({ kind: 'camera', key, value: VALUE_SETS[key][index] });

  const handleLockToggle = (key: keyof Locks, checked: boolean) =>
    setState((previous) => ({ ...previous, locks: { ...previous.locks, [key]: checked } }));

  const handleDirectCommit = (key: CameraKey, raw: string, longOnly = false) => {
    const value = parseDirectValue(key, raw);
    if (value === null || (longOnly && value <= 1)) return;
    updateExposure({ kind: 'camera', key, value });
  };

  const handleTarget = (value: number) => updateExposure({ kind: 'target', value });

  const handleTargetStep = (step: number) =>
    setState((previous) =>
      changeExposure(previous, { kind: 'target', value: roundEv(previous.target) + step })
    );

  const handleLockEv = (checked: boolean) =>
    setState((previous) => ({ ...previous, evLocked: checked }));

  const handleResetBaseline = () => {
    setState((previous) => {
      const ndTotal = totalNdStops(previous.nds);
      const baseExposureStops = flashStops(previous.camera, ndTotal);
      return {
        ...previous,
        baseAmbient: ambientStops(previous.camera, ndTotal),
        target: 0,
        targetMin: TARGET_MIN,
        targetMax: TARGET_MAX,
        limits: [],
        flashes: previous.flashes.map((flash) => ({
          ...flash,
          basePower: flash.power,
          draftPower: flash.power,
          baseExposureStops,
        })),
      };
    });
  };

  const handleAddNd = () => {
    const id = ndIdRef.current++;
    updateExposure({ kind: 'nd', update: (nds) => [...nds, { id, ...ND_PRESETS[0] }] });
  };

  const handleNdSlider = (id: number, index: number) => {
    const preset = ND_PRESETS[index];
    updateExposure({
      kind: 'nd',
      update: (nds) => nds.map((filter) => filter.id === id ? { ...filter, ...preset } : filter)
    });
  };

  const handleRemoveNd = (id: number) =>
    updateExposure({ kind: 'nd', update: (nds) => nds.filter((filter) => filter.id !== id) });

  const handleAddFlash = () => {
    const power = -2;
    const id = ++flashSeqRef.current;
    setState((previous) => ({
      ...previous,
      flashes: [
        ...previous.flashes,
        {
          id,
          name: `閃燈 ${id}`,
          mode: 'custom',
          power,
          draftPower: power,
          basePower: power,
          baseExposureStops: flashStops(previous.camera, totalNdStops(previous.nds)),
          gn: 60,
          distance: 2
        }
      ]
    }));
  };

  const updateFlash = (
    id: number,
    update: (flash: FlashEntry, current: CalculatorState) => FlashEntry
  ) => {
    setState((previous) => ({
      ...previous,
      flashes: previous.flashes.map((flash) =>
        flash.id === id ? update(flash, previous) : flash
      )
    }));
  };

  const handleFlashMode = (id: number, mode: FlashMode) => {
    updateFlash(id, (flash) => ({ ...flash, mode }));
  };

  const handleRemoveFlash = (id: number) => {
    setState((previous) => ({
      ...previous,
      flashes: previous.flashes.filter((flash) => flash.id !== id)
    }));
  };

  const handleConfirmFlash = (id: number) => {
    updateFlash(id, (flash, current) => ({
      ...flash,
      power: flash.draftPower,
      basePower: flash.draftPower,
      baseExposureStops: flashStops(current.camera, totalNdStops(current.nds))
    }));
  };

  const handleCalculateFlash = (id: number) => {
    updateFlash(id, (flash, current) => {
      const ndTotal = totalNdStops(current.nds);
      const estimate = estimatedPower(current.camera, ndTotal, flash.gn, flash.distance);
      const power = roundEv(estimate.power);
      return {
        ...flash,
        mode: 'custom',
        power,
        draftPower: power,
        basePower: power + estimate.residual,
        baseExposureStops: flashStops(current.camera, ndTotal),
      };
    });
  };

  return (
    <main
      className={`
        mx-auto
        w-[min(1180px,calc(100%-140px))]
        pt-32
        pb-24
        max-[767px]:w-[min(calc(100%-38px),620px)]
        max-[767px]:pt-24
        [&_button:focus-visible]:outline-2
        [&_input:focus-visible]:outline-2
        [&_button:focus-visible]:outline-offset-2
        [&_input:focus-visible]:outline-offset-2
        max-[767px]:[&_button]:min-h-11
        max-[767px]:[&_button]:min-w-11
        max-[767px]:[&_input[type=range]]:h-11
        [&_input[type=range]]:min-w-0
      `}
    >
      <header
        className={`
          grid
          grid-cols-[1fr_auto]
          items-end
          gap-8
          border-b
          border-[var(--color-line)]
          pb-8
          max-[560px]:grid-cols-1
        `}
      >
        <div>
          <p
            className={`
              mb-5
              text-[0.62rem]
              tracking-[0.14em]
              text-[var(--color-muted)]
              uppercase
            `}
          >
            Tools / 01
          </p>
          <h1
            className={`
              text-[clamp(3rem,7vw,5.6rem)]
              leading-[0.88]
              font-medium
              tracking-[-0.055em]
            `}
          >
            曝光計算器
          </h1>
          <p
            className={`
              mt-6
              max-w-[34rem]
              text-[0.92rem]
              leading-[1.8]
              text-[var(--color-muted)]
            `}
          >
            先將目前參數設為基準，再選擇想要的曝光偏移。鎖定不想改變的參數，計算器會自動調整其餘項目。
          </p>
        </div>
        <button
          id="resetBaseline"
          className={`
            min-h-11
            border
            border-[var(--color-text)]
            px-4
            text-[0.8125rem]
            tracking-[0.1em]
            uppercase
            transition-colors
            hover:bg-[var(--color-text)]
            hover:text-[var(--color-bg)]
          `}
          type="button"
          onClick={handleResetBaseline}
        >
          設目前為基準
        </button>
      </header>

      <div
        className={`
          grid
          grid-cols-[minmax(0,7fr)_minmax(320px,5fr)]
          gap-12
          max-[900px]:grid-cols-1
          max-[900px]:gap-0
        `}
      >
        <div
          className={`
            min-w-0
          `}
        >
      <section
        className={`
          relative
          mt-10
          border-b
          border-[var(--color-line)]
          bg-[var(--color-blue)]
          px-6
          py-6
          text-white
          [&_button:focus-visible]:outline-white
          [&_input:focus-visible]:outline-white
          max-[560px]:px-4
        `}
      >
        <span
          className={`
            absolute
            top-0
            left-0
            bg-[var(--color-red)]
            px-3
            py-1
            text-[0.75rem]
            tracking-[0.14em]
            uppercase
          `}
        >
          Step 01 / 目標
        </span>
        <div
          className={`
            mt-7
            mb-4
            flex
            items-baseline
            justify-between
            gap-[13px]
          `}
        >
          <span
            className={`
              text-[0.8125rem]
              text-white/85
            `}
          >
            目前曝光偏移
          </span>
          <strong
            id="errorReading"
            aria-live="polite"
            className={`
              text-[clamp(2rem,5vw,3.6rem)]
              leading-none
              font-normal
            `}
          >
            {`${signed(ambient)} EV`}
          </strong>
        </div>
        <div
          className={`
            grid
            grid-cols-[auto_minmax(0,1fr)_auto]
            items-center
            gap-[13px]
            max-[560px]:gap-[9px]
          `}
        >
          <label
            className={`
              text-[0.8125rem]
            `}
            htmlFor="targetEv"
          >
            目標 EV
          </label>
          <input
            id="targetEv"
            className={`
              w-full
              accent-white
            `}
            type="range"
            min={state.targetMin}
            max={state.targetMax}
            step="0.1"
            value={targetSlider}
            aria-valuetext={`${signed(targetSlider)} EV`}
            onChange={(event) => handleTarget(Number(event.target.value))}
          />
          <output
            id="targetEvLabel"
            className={`
              text-right
              text-[1.2rem]
              whitespace-nowrap
            `}
          >
            {`${signed(state.target)} EV`}
          </output>
          <div className="col-span-3 flex flex-wrap items-center justify-between gap-x-2">
            <label className="inline-flex min-h-11 items-center gap-2 text-[0.8125rem]">
              <input
                id="lockEv"
                className="accent-white"
                type="checkbox"
                checked={state.evLocked}
                onChange={(event) => handleLockEv(event.target.checked)}
              />
              保持目標
            </label>
            <div className="flex gap-2">
              <button
                className="min-h-11 min-w-11 border border-white/60 px-2 text-[0.8125rem] disabled:opacity-50"
                type="button"
                aria-label="減少 0.1 EV"
                disabled={targetSlider <= state.targetMin}
                onClick={() => handleTargetStep(-0.1)}
              >
                −0.1
              </button>
              <button
                className="min-h-11 min-w-11 border border-white/60 px-2 text-[0.8125rem] disabled:opacity-50"
                type="button"
                aria-label="增加 0.1 EV"
                disabled={targetSlider >= state.targetMax}
                onClick={() => handleTargetStep(0.1)}
              >
                +0.1
              </button>
            </div>
          </div>
        </div>
        <p id="targetGap" className="text-[0.875rem] leading-relaxed not-empty:mt-2" role="status">
          {gap !== 0 && (
            <>
              {state.limits.length > 0
                ? state.limits.map(({ key, bound }) =>
                    `${key === 'nd' ? 'ND 濾鏡' : CAMERA_LABELS[key]}已達${bound === 'min' ? '下限' : '上限'}`
                  ).join('、')
                : '目前設定未達目標'}
              {`；與目標相差 ${Math.abs(gap).toFixed(1)} EV（${gap > 0 ? '曝光不足' : '曝光過多'}）。`}
            </>
          )}
        </p>
        <p
          className={`
            mt-3
            border-t
            border-white/20
            pt-3
            text-[0.8125rem]
            leading-[1.7]
            text-white/85
          `}
        >
          向右增加曝光，向左減少曝光。開啟「保持目標」後，改變任一參數時會自動補償。
        </p>
      </section>

      <section
        className={`
          relative
          mt-10
          border-b
          border-[var(--color-line)]
          pt-12
          pb-6
        `}
      >
        <div
          className={`
            absolute
            top-0
            left-0
            flex
            w-full
            items-center
            justify-between
            border-b
            border-[var(--color-line)]
            pb-3
          `}
        >
          <span
            className={`
              shrink-0
              text-[0.8125rem]
              tracking-[0.14em]
              uppercase
            `}
          >
            Step 02 / 相機參數
          </span>
          <span
            className={`
              text-right
              text-[0.75rem]
              text-[var(--color-muted)]
            `}
          >
            勾選鎖定 = 不參與自動調整
          </span>
        </div>
        <div
          id="cameraControls"
          className={`
            [&_.parameter-row]:grid
            [&_.parameter-row]:min-h-[47px]
            [&_.parameter-row]:grid-cols-[72px_minmax(0,1fr)_max-content_68px]
            [&_.parameter-row]:items-center
            [&_.parameter-row]:gap-[13px]
            [&_.parameter-row]:py-3
            [&_.parameter-row+_.parameter-row]:border-t
            [&_.parameter-row+_.parameter-row]:border-[rgba(10,10,10,0.12)]
            [&_.parameter-row>label:first-child]:text-[0.8125rem]
            [&_.parameter-row>label:first-child]:tracking-[0.09em]
            [&_input[type=range]]:w-full
            [&_input[type=range]]:accent-[var(--color-text)]
            [&_output]:flex
            [&_output]:items-baseline
            [&_output]:justify-end
            [&_output]:text-[1.08rem]
            [&_output]:font-semibold
            [&_output]:whitespace-nowrap
            [&_[data-direct]]:max-w-[clamp(84px,39vw,158px)]
            [&_.lock]:inline-flex
            [&_.lock]:min-h-11
            [&_.lock]:min-w-11
            [&_.lock]:items-center
            [&_.lock]:gap-2
            [&_.lock]:justify-self-end
            [&_.lock]:text-[0.8125rem]
            [&_.lock]:text-[var(--color-muted)]
            [&_.lock_input]:accent-[var(--color-text)]
            [&_[data-direct]]:border-0
            [&_[data-direct]]:bg-transparent
            [&_[data-direct]]:p-0
            [&_[data-direct]]:text-right
            [&_[data-direct]]:cursor-text
            [&_[data-direct]:focus]:border-b
            [&_[data-direct]:focus]:border-[var(--color-line)]
            [&_.long-exposure]:col-span-2
            [&_.long-exposure]:col-start-2
            [&_.long-exposure]:min-w-0
            [&_.long-exposure]:border-0
            [&_.long-exposure]:border-b
            [&_.long-exposure]:border-[var(--color-line)]
            [&_.long-exposure]:bg-transparent
            [&_.long-exposure]:py-1
            [&_.long-exposure]:text-[0.875rem]
            max-[767px]:[&_.long-exposure]:min-h-11
            max-[767px]:[&_.long-exposure]:text-base
            max-[767px]:[&_.parameter-row]:grid-cols-[auto_minmax(0,1fr)_max-content]
            max-[767px]:[&_.parameter-row]:gap-x-[10px]
            max-[767px]:[&_output]:col-start-3
            max-[767px]:[&_.lock]:col-start-1
            max-[767px]:[&_.lock]:row-start-2
          `}
        >
          {CAMERA_KEYS.map((key) => {
            const label = CAMERA_LABELS[key];
            return (
              <div key={key} className="slider-row parameter-row">
                <label>{label}</label>
                <input
                  data-camera={key}
                  type="range"
                  min="0"
                  max={VALUE_SETS[key].length - 1}
                  value={sliderIndex(key, state.camera[key])}
                  aria-label={label}
                  aria-valuetext={formatValue(key, state.camera[key])}
                  onChange={(event) =>
                    handleCameraSlider(key, Number(event.target.value))
                  }
                />
                <output title="點擊數值可直接輸入">
                  <span className={key === 'iso' ? 'mr-1' : undefined}>{CAMERA_PREFIX[key]}</span>
                  <CommitField
                    data-direct={key}
                    fitContent
                    className="max-[767px]:text-base"
                    aria-label={`直接輸入${label}`}
                    value={formatEditableValue(key, state.camera[key])}
                    onCommit={(raw) => handleDirectCommit(key, raw)}
                  />
                </output>
                <label className="lock">
                  <input
                    data-lock={key}
                    type="checkbox"
                    aria-label={`${label}鎖定`}
                    checked={state.locks[key]}
                    onChange={(event) =>
                      handleLockToggle(key, event.target.checked)
                    }
                  />
                  鎖定
                </label>
                {key === 'shutter' && (
                  <CommitField
                    className="long-exposure"
                    type="text"
                    inputMode="decimal"
                    aria-label="長曝秒數"
                    placeholder="長曝秒數"
                    value={
                      state.camera.shutter > 1 ? String(state.camera.shutter) : ''
                    }
                    onCommit={(raw) => handleDirectCommit('shutter', raw, true)}
                  />
                )}
              </div>
            );
          })}
        </div>
      </section>
        </div>

        <aside
          className={`
            min-w-0
            border-l
            border-[var(--color-line)]
            pl-12
            max-[900px]:mt-12
            max-[900px]:border-l-0
            max-[900px]:border-t
            max-[900px]:pl-0
          `}
          aria-label="選用曝光附件"
        >
      <section
        className={`
          mt-10
          border-b
          border-[var(--color-line)]
          py-[18px]
        `}
      >
        <div
          className={`
            mb-[10px]
            flex
            flex-wrap
            items-center
            justify-between
            gap-x-2
          `}
        >
          <span
            className={`
              text-[1.5rem]
              font-semibold
            `}
          >
            ND 濾鏡
            <small
              className={`
                ml-3
                text-[0.75rem]
                font-normal
                tracking-[0.12em]
                text-[var(--color-muted)]
                uppercase
                max-[360px]:hidden
              `}
            >
              Optional
            </small>
          </span>
          <div className="flex items-center gap-2">
            <label
              className={`
                inline-flex
                min-h-11
                min-w-11
                items-center
                gap-2
                text-[0.8125rem]
                text-[var(--color-muted)]
              `}
            >
              <input
                id="lockNd"
                className={`
                  accent-[var(--color-text)]
                `}
                type="checkbox"
                aria-label="ND 濾鏡鎖定"
                checked={state.locks.nd}
                onChange={(event) => handleLockToggle('nd', event.target.checked)}
              />
              鎖定
            </label>
            <button
              id="addNd"
              className={`
                border-b
                border-[var(--color-line)]
                min-h-11
                px-2
                text-[0.8125rem]
              `}
              type="button"
              aria-label="新增 ND 濾鏡"
              onClick={handleAddNd}
            >
              + 新增
            </button>
          </div>
        </div>
        <div
          id="ndStack"
          className={`
            text-[1.35rem]
            text-[rgba(10,10,10,0.72)]
          `}
        >
          {state.nds.length
            ? state.nds.map((filter) => filter.name).join(' + ')
            : '無濾鏡'}
        </div>
        <p
          className={`
            mt-2
            text-[0.8125rem]
            leading-[1.7]
            text-[var(--color-muted)]
          `}
        >
          裝上 ND 濾鏡時才需要新增。多個濾鏡會自動累加減光檔數。
        </p>
        <div
          id="ndList"
          className={`
            mt-[10px]
            grid
            gap-[7px]
            [&_.nd-card]:grid
            [&_.nd-card]:grid-cols-[minmax(0,1fr)_max-content_auto]
            [&_.nd-card]:items-center
            [&_.nd-card]:gap-3
            [&_.nd-card]:border
            [&_.nd-card]:border-[var(--color-line)]
            [&_.nd-card]:p-[13px]
            [&_input[type=range]]:w-full
            [&_input[type=range]]:accent-[var(--color-text)]
            [&_output]:text-right
            [&_output]:text-[1.35rem]
            [&_.remove]:text-[0.8125rem]
            [&_.remove]:text-[var(--color-muted)]
          `}
        >
          {state.nds.map((filter) => (
            <div key={filter.id} className="nd-card">
              <input
                type="range"
                min="0"
                max={ND_PRESETS.length - 1}
                step="1"
                value={filter.stops - 1}
                aria-label="ND 濾鏡減光檔數"
                aria-valuetext={`${filter.name}，${filter.stops} EV`}
                onChange={(event) =>
                  handleNdSlider(filter.id, Number(event.target.value))
                }
              />
              <output>{filter.name}</output>
              <button
                className="remove"
                type="button"
                aria-label={`刪除 ${filter.name}`}
                onClick={() => handleRemoveNd(filter.id)}
              >
                刪除
              </button>
            </div>
          ))}
        </div>
      </section>

      <section
        className={`
          border-b
          border-[var(--color-line)]
          py-[18px]
        `}
      >
        <div
          className={`
            mb-[10px]
            flex
            items-center
            justify-between
          `}
        >
          <span
            className={`
              text-[1.5rem]
              font-semibold
            `}
          >
            閃燈
            <small
              className={`
                ml-3
                text-[0.75rem]
                font-normal
                tracking-[0.12em]
                text-[var(--color-muted)]
                uppercase
              `}
            >
              Optional
            </small>
          </span>
          <button
            id="addFlash"
            className={`
              border-b
              border-[var(--color-line)]
              min-h-11
              px-2
              text-[0.8125rem]
            `}
            type="button"
            aria-label="新增閃燈"
            onClick={handleAddFlash}
          >
            + 新增
          </button>
        </div>
        <p
          className={`
            text-[0.8125rem]
            leading-[1.7]
            text-[var(--color-muted)]
          `}
        >
          需要混合環境光與閃燈時使用。可記錄現有功率，或用 GN 與距離估算輸出。
        </p>
        <div
          id="flashList"
          className={`
            mt-[10px]
            grid
            gap-[7px]
            [&_.flash-card]:border
            [&_.flash-card]:border-[var(--color-line)]
            [&_.flash-card]:p-[13px]
            [&_.flash-top]:flex
            [&_.flash-top]:items-center
            [&_.flash-top]:gap-[10px]
            max-[1100px]:[&_.flash-top]:flex-wrap
            [&_.flash-top>input]:min-w-0
            [&_.flash-top>input]:flex-1
            [&_.flash-top>input]:text-[1.15rem]
            [&_.flash-mode]:flex
            [&_.flash-mode]:gap-[10px]
            max-[1100px]:[&_.flash-mode]:order-3
            max-[1100px]:[&_.flash-mode]:w-full
            [&_.flash-mode_button]:min-h-11
            [&_.flash-mode_button]:border-b
            [&_.flash-mode_button]:border-transparent
            [&_.flash-mode_button]:px-2
            [&_.flash-mode_button]:text-[0.8125rem]
            [&_.flash-mode_button]:text-[var(--color-muted)]
            [&_.flash-mode_button[aria-pressed=true]]:border-[var(--color-text)]
            [&_.flash-mode_button[aria-pressed=true]]:text-[var(--color-text)]
            [&_.flash-fields]:mt-[13px]
            [&_.flash-fields]:grid
            [&_.flash-fields]:grid-cols-3
            [&_.flash-fields]:items-end
            [&_.flash-fields]:gap-3
            max-[1100px]:[&_.flash-fields]:grid-cols-2
            [&_.flash-fields_label]:grid
            [&_.flash-fields_label]:gap-[5px]
            [&_.flash-fields_label]:min-w-0
            [&_.flash-fields_label]:text-[0.8125rem]
            [&_.flash-fields_label]:text-[var(--color-muted)]
            [&_.flash-fields_label_strong]:text-[1.25rem]
            [&_.flash-fields_label_strong]:tracking-normal
            [&_.flash-fields_label_strong]:text-[var(--color-text)]
            [&_.flash-fields_input]:w-full
            [&_.flash-fields_button]:min-h-11
            [&_.flash-fields_button]:border-b
            [&_.flash-fields_button]:border-[var(--color-line)]
            [&_.flash-fields_button]:text-[0.8125rem]
            [&_.flash-status]:mt-3
            [&_.flash-status]:text-[0.82rem]
            [&_.flash-status]:tracking-[0.06em]
            [&_.flash-status]:text-[var(--color-muted)]
            [&_.flash-status_strong]:ml-[6px]
            [&_.flash-status_strong]:text-[1.3rem]
            [&_.flash-status_strong]:text-[var(--color-text)]
            [&_.remove]:min-w-11
            [&_.remove]:text-[0.8125rem]
            [&_.remove]:text-[var(--color-muted)]
            [&_.flash-card_input]:border-0
            [&_.flash-card_input]:border-b
            [&_.flash-card_input]:border-[var(--color-line)]
            [&_.flash-card_input]:bg-transparent
            [&_.flash-card_input:not([type=range])]:min-h-11
            [&_.flash-card_input:not([type=range])]:py-[5px]
            [&_.flash-fields_input]:text-[0.875rem]
            max-[767px]:[&_.flash-fields_input:not([type=range])]:text-base
          `}
        >
          {state.flashes.map((flash) => (
            <article key={flash.id} className="flash-card">
              <div className="flash-top">
                <input
                  value={flash.name}
                  aria-label="閃燈名稱"
                  onChange={(event) =>
                    updateFlash(flash.id, (entry) => ({
                      ...entry,
                      name: event.target.value
                    }))
                  }
                />
                <div className="flash-mode">
                  <button
                    aria-pressed={flash.mode === 'custom'}
                    type="button"
                    onClick={() => handleFlashMode(flash.id, 'custom')}
                  >
                    自訂基準
                  </button>
                  <button
                    aria-pressed={flash.mode === 'estimate'}
                    type="button"
                    onClick={() => handleFlashMode(flash.id, 'estimate')}
                  >
                    功率估算
                  </button>
                </div>
                <button
                  className="remove"
                  type="button"
                  aria-label={`刪除 ${flash.name}`}
                  onClick={() => handleRemoveFlash(flash.id)}
                >
                  刪除
                </button>
              </div>
              {flash.mode === 'custom' ? (
                <>
                  <div className="flash-fields">
                    <label>
                      亮度
                      <input
                        type="range"
                        min={FLASH_MIN}
                        max={FLASH_MAX}
                        step="0.1"
                        value={flash.draftPower}
                        aria-label={`${flash.name}亮度`}
                        aria-valuetext={formatPower(flash.draftPower)}
                        onChange={(event) => {
                          const draftPower = Number(event.target.value);
                          updateFlash(flash.id, (entry) => ({
                            ...entry,
                            draftPower
                          }));
                        }}
                      />
                    </label>
                    <label>
                      預覽
                      <strong>{formatPower(flash.draftPower)}</strong>
                    </label>
                    <button
                      type="button"
                      onClick={() => handleConfirmFlash(flash.id)}
                    >
                      確定
                    </button>
                  </div>
                </>
              ) : (
                <>
                  <div className="flash-fields">
                    <label>
                      GN
                      <CommitField
                        type="number"
                        inputMode="decimal"
                        min="1"
                        step="0.1"
                        aria-label={`${flash.name} GN 值`}
                        value={String(flash.gn)}
                        onCommit={(raw) => {
                          const gn = parsePositiveNumber(raw, 1);
                          if (gn === null) return;
                          updateFlash(flash.id, (entry) => ({
                            ...entry,
                            gn
                          }));
                        }}
                      />
                    </label>
                    <label>
                      距離（m）
                      <CommitField
                        type="number"
                        inputMode="decimal"
                        min="0.1"
                        step="0.1"
                        aria-label={`${flash.name}距離公尺`}
                        value={String(flash.distance)}
                        onCommit={(raw) => {
                          const distance = parsePositiveNumber(raw, 0.1);
                          if (distance === null) return;
                          updateFlash(flash.id, (entry) => ({
                            ...entry,
                            distance
                          }));
                        }}
                      />
                    </label>
                    <button
                      type="button"
                      onClick={() => handleCalculateFlash(flash.id)}
                    >
                      計算
                    </button>
                  </div>
                </>
              )}
              <FlashReading flash={flash} camera={state.camera} ndStops={ndTotal} />
            </article>
          ))}
        </div>
      </section>
        </aside>
      </div>
    </main>
  );
}
