/** Deployed public paths for optimized article models. Safe to use in the browser. */
export const MODEL_PREFIX = '/models/opt/';
export const MODEL_EXT = '.glb' as const;

export function isAllowedModelPath(value: string): boolean {
  return value.startsWith(MODEL_PREFIX) && value.toLowerCase().endsWith(MODEL_EXT);
}
