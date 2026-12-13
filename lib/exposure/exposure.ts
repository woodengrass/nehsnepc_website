/**
 * Exposure calculator pure module.
 *
 * All photographic math, preset tables, formatting, and state transitions live
 * here as framework-free pure functions. `components/tools/ExposureCalculator`
 * owns the React state and rendering; this module never touches the DOM, so it
 * is importable during server rendering and unit-testable in isolation.
 */

export type CameraKey = 'iso' | 'shutter' | 'aperture';
type CompensationKey = CameraKey | 'nd';

export interface CameraValues {
  iso: number;
  shutter: number;
  aperture: number;
}

export interface Locks {
  iso: boolean;
  shutter: boolean;
  aperture: boolean;
  nd: boolean;
}

export interface NdFilter {
  id: number;
  name: string;
  stops: number;
}

export type FlashMode = 'custom' | 'estimate';

export interface FlashEntry {
  id: number;
  name: string;
  mode: FlashMode;
  power: number;
  draftPower: number;
  basePower: number;
  baseExposureStops: number;
  gn: number;
  distance: number;
}

export const ISO_VALUES: readonly number[] = [
  25, 32, 40, 50, 64, 80, 100, 125, 160, 200, 250, 320, 400, 500, 640, 800,
  1000, 1250, 1600, 2000, 2500, 3200, 4000, 5000, 6400, 8000, 10000, 12800,
  16000, 20000, 25600, 32000, 40000, 51200, 64000, 80000, 102400
];

export const APERTURE_VALUES: readonly number[] = [
  1, 1.1, 1.2, 1.4, 1.6, 1.8, 2, 2.2, 2.5, 2.8, 3.2, 3.5, 4, 4.5, 5, 5.6,
  6.3, 7.1, 8, 9, 10, 11, 13, 14, 16, 18, 20, 22, 25, 29, 32, 36, 40, 45
];

export const SHUTTER_VALUES: readonly number[] = [
  1, 0.8, 0.6, 0.5, 0.4, 1 / 3, 0.25, 0.2, 1 / 6, 0.125, 0.1, 1 / 13,
  1 / 15, 0.05, 0.04, 1 / 30, 0.025, 0.02, 1 / 60, 0.0125, 0.01, 0.008,
  0.00625, 0.005, 0.004, 0.003125, 0.0025, 0.002, 0.0015625, 0.00125, 0.001,
  0.0008, 0.000625, 0.0005, 0.0004, 0.0003125, 0.00025, 0.0002, 0.00015625,
  0.000125, 0.0001, 1 / 12800, 0.0000625, 0.00005, 1 / 25600, 0.00003125
];

export const SHUTTER_LABELS: readonly string[] = [
  '1s', '0.8s', '0.6s', '1/2', '1/2.5', '1/3', '1/4', '1/5', '1/6', '1/8',
  '1/10', '1/13', '1/15', '1/20', '1/25', '1/30', '1/40', '1/50', '1/60',
  '1/80', '1/100', '1/125', '1/160', '1/200', '1/250', '1/320', '1/400',
  '1/500', '1/640', '1/800', '1/1000', '1/1250', '1/1600', '1/2000', '1/2500',
  '1/3200', '1/4000', '1/5000', '1/6400', '1/8000', '1/10000', '1/12800',
  '1/16000', '1/20000', '1/25600', '1/32000'
];

export const VALUE_SETS: Record<CameraKey, readonly number[]> = {
  iso: ISO_VALUES,
  shutter: SHUTTER_VALUES,
  aperture: APERTURE_VALUES
};

export interface NdPreset {
  stops: number;
  name: string;
}

export const ND_PRESETS: readonly NdPreset[] = [
  { stops: 1, name: 'ND2' },
  { stops: 2, name: 'ND4' },
  { stops: 3, name: 'ND8' },
  { stops: 4, name: 'ND16' },
  { stops: 5, name: 'ND32' },
  { stops: 6, name: 'ND64' },
  { stops: 7, name: 'ND128' },
  { stops: 8, name: 'ND256' },
  { stops: 9, name: 'ND512' },
  { stops: 10, name: 'ND1024' }
];

export const TARGET_MIN = -10;
export const TARGET_MAX = 10;
export const FLASH_MIN = -9;
export const FLASH_MAX = 0;
const ND_MIN_STOPS = ND_PRESETS[0].stops;
const ND_MAX_STOPS = ND_PRESETS[ND_PRESETS.length - 1].stops;
const AUTO_SHUTTER_MAX = 30;

/** Compensation scans unlocked parameters in this fixed photographic order. */
const COMPENSATION_ORDER: readonly CompensationKey[] = [
  'shutter',
  'aperture',
  'iso',
  'nd'
];

export const DEFAULT_CAMERA: CameraValues = {
  iso: 100,
  shutter: 1 / 125,
  aperture: 5.6
};

export function nearestIndex(
  values: readonly number[],
  value: number
): number {
  let best = 0;
  for (let index = 1; index < values.length; index += 1) {
    if (
      Math.abs(values[index] - value) < Math.abs(values[best] - value)
    ) {
      best = index;
    }
  }
  return best;
}

export function sliderIndex(key: CameraKey, value: number): number {
  return nearestIndex(VALUE_SETS[key], value);
}

export function roundEv(value: number): number {
  return Number(value.toFixed(1));
}

export function signed(value: number): string {
  const rounded = roundEv(value);
  return `${rounded > 0 ? '+' : ''}${rounded.toFixed(1)}`;
}

export function formatValue(key: CameraKey, value: number): string {
  if (key === 'iso') return `ISO ${Math.round(value)}`;
  // 相機慣例：f/10 以上機身只顯示整數，小數由機身四捨五入，保持顯示與相機一致。
  if (key === 'aperture') {
    return `f/${value < 10 ? value.toFixed(1) : Math.round(value)}`;
  }
  const index = nearestIndex(SHUTTER_VALUES, value);
  if (SHUTTER_VALUES[index] === value) {
    return SHUTTER_LABELS[index];
  }
  if (value < 1) {
    const denominator = Number((1 / value).toPrecision(12));
    if (1 / denominator === value) return `1/${denominator}`;
  }
  return `${value}s`;
}

export function formatEditableValue(key: CameraKey, value: number): string {
  if (key === 'iso') return String(Math.round(value));
  if (key === 'aperture') {
    return value < 10 ? value.toFixed(1) : String(Math.round(value));
  }
  return formatValue(key, value);
}

export function formatPower(value: number): string {
  // 相機慣例：以整檔為底加餘數（如 1/2 +0.9 表 -0.1 檔），與機身顯示一致，保持不動。
  if (value >= -0.04) return '1/1';
  const baseStop = -Math.ceil(-value);
  const fine = Math.round((value - baseStop) * 10);
  const base = `1/${2 ** -baseStop}`;
  return fine ? `${base} +${fine / 10}` : base;
}

export function ambientStops(
  camera: CameraValues,
  ndStops: number
): number {
  return flashStops(camera, ndStops) + Math.log2(camera.shutter);
}

export function flashStops(
  camera: CameraValues,
  ndStops: number
): number {
  return (
    (Math.log2(camera.iso) - Math.log2(100)) -
    2 * Math.log2(camera.aperture) -
    ndStops
  );
}

export function totalNdStops(nds: readonly NdFilter[]): number {
  return nds.reduce((total, filter) => total + filter.stops, 0);
}

export function ambientEv(
  camera: CameraValues,
  ndStops: number,
  baseAmbient: number
): number {
  return ambientStops(camera, ndStops) - baseAmbient;
}

function boundedFlashPower(required: number) {
  const power = Math.max(FLASH_MIN, Math.min(FLASH_MAX, required));
  return { power, residual: required - power };
}

export function customFlashPower(flash: FlashEntry, camera: CameraValues, ndStops: number) {
  return boundedFlashPower(
    flash.basePower - (flashStops(camera, ndStops) - flash.baseExposureStops)
  );
}

export function estimatedPower(
  camera: CameraValues,
  ndStops: number,
  gn: number,
  distance: number
) {
  return boundedFlashPower(
    2 * (Math.log2(distance) - Math.log2(gn)) - flashStops(camera, ndStops)
  );
}

export function parsePositiveNumber(raw: string, minimum = 0): number | null {
  const text = raw.trim();
  if (!/^\+?(?:\d+(?:\.\d*)?|\.\d+)(?:e[+-]?\d+)?$/i.test(text)) return null;
  const value = Number(text);
  return Number.isFinite(value) && value > 0 && value >= minimum ? value : null;
}

/**
 * Parse a hand-typed camera value. Returns `null` for invalid input so the
 * caller can restore the previous display instead of storing garbage.
 */
export function parseDirectValue(
  key: CameraKey,
  raw: string
): number | null {
  const normalized = raw.trim().toLowerCase();
  if (key === 'iso') {
    return parsePositiveNumber(normalized.replace(/^iso/, ''), 1);
  }
  if (key === 'aperture') {
    return parsePositiveNumber(normalized.replace(/^f(?:\s*\/)?/, ''));
  }
  const parts = normalized.replace(/(?:秒|s)$/, '').split('/');
  if (parts.length === 1) return parsePositiveNumber(parts[0]);
  if (parts.length !== 2) return null;
  const numerator = parsePositiveNumber(parts[0]);
  const denominator = parsePositiveNumber(parts[1]);
  if (numerator !== null && denominator !== null) {
    const seconds = numerator / denominator;
    if (Number.isFinite(seconds) && seconds > 0) return seconds;
  }
  return null;
}

export interface CompensationInput {
  camera: CameraValues;
  nds: readonly NdFilter[];
  locks: Locks;
  target: number;
  baseAmbient: number;
  exclude?: CompensationKey;
}

export interface CompensationLimit {
  key: CompensationKey;
  bound: 'min' | 'max';
}

export interface CompensationResult {
  camera: CameraValues;
  nds: NdFilter[];
  limits: CompensationLimit[];
  residual: number;
}

const EXPOSURE_FACTORS: Record<CameraKey, number> = {
  shutter: 1,
  aperture: -2,
  iso: 1,
};

function shutterSeconds(logSeconds: number): number {
  return Number((2 ** logSeconds).toPrecision(6));
}

/**
 * Spend the remaining gap in priority order. Shutter times over one second
 * can be set directly; other camera adjustments use the nearest EV preset.
 * Only the first ND can change, so stacked filters keep their other settings.
 */
export function compensate(input: CompensationInput): CompensationResult {
  const { locks, target, baseAmbient, exclude } = input;
  const camera = { ...input.camera };
  const nds = [...input.nds];
  const limits: CompensationLimit[] = [];
  const shutterMax = Math.max(AUTO_SHUTTER_MAX, camera.shutter);
  let residual = target - ambientEv(camera, totalNdStops(nds), baseAmbient);

  for (const key of COMPENSATION_ORDER) {
    if (Math.abs(residual) < 1e-9) break;
    if (key === exclude || locks[key]) continue;
    if (key === 'nd') {
      const filter = nds[0];
      if (!filter) continue;
      const required = filter.stops - residual;
      if (required < ND_MIN_STOPS) limits.push({ key, bound: 'min' });
      if (required > ND_MAX_STOPS) limits.push({ key, bound: 'max' });
      const stops = Math.max(ND_MIN_STOPS, Math.min(ND_MAX_STOPS, Math.round(required)));
      if (stops !== filter.stops) nds[0] = { ...filter, name: `ND${2 ** stops}`, stops };
    } else {
      const presets = VALUE_SETS[key];
      const min = Math.min(presets[0], presets[presets.length - 1]);
      const max = key === 'shutter' ? shutterMax : presets[presets.length - 1];
      const current = camera[key];
      const desired = Math.log2(current) + residual / EXPOSURE_FACTORS[key];
      const maxLog = Math.log2(max);
      if (desired < Math.log2(min)) limits.push({ key, bound: 'min' });
      if (desired > maxLog) limits.push({ key, bound: 'max' });

      if (key === 'shutter' && desired > 0) {
        camera.shutter = desired >= maxLog ? max : shutterSeconds(desired);
      } else {
        let nearest = current;
        for (const preset of presets) {
          if (Math.abs(Math.log2(preset) - desired) < Math.abs(Math.log2(nearest) - desired)) {
            nearest = preset;
          }
        }
        camera[key] = nearest;
      }
    }
    residual = target - ambientEv(camera, totalNdStops(nds), baseAmbient);
    if (roundEv(residual) === 0) break;
  }

  // A later preset may overshoot after the shutter hit its upper limit.
  // In that case a slightly shorter long exposure can land exactly on target.
  if (roundEv(residual) !== 0 && !locks.shutter && exclude !== 'shutter') {
    const desired = Math.log2(camera.shutter) + residual;
    if (desired > 0 && desired < Math.log2(shutterMax)) {
      camera.shutter = shutterSeconds(desired);
      residual = target - ambientEv(camera, totalNdStops(nds), baseAmbient);
    }
  }
  return { camera, nds, limits, residual };
}

/**
 * Keep the custom baseline current even while the live GN estimate is shown.
 */
export function syncCustomFlashPowers(
  flashes: readonly FlashEntry[],
  camera: CameraValues,
  ndStops: number
): FlashEntry[] {
  return flashes.map((flash) => {
    const power = roundEv(customFlashPower(flash, camera, ndStops).power);
    if (power === flash.power && power === flash.draftPower) return flash;
    return { ...flash, power, draftPower: power };
  });
}
