export function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

export function roundToMultiple(value: number, multiple: number): number {
  return Math.round(value / multiple) * multiple;
}
