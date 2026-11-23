export type EffortLevel = {
  count: number;
  filled: number;
};

export const EffortScale = ['low', 'medium', 'high', 'xhigh', 'max'];
const OffEfforts = ['none', 'off', 'minimal'];

export function effortLevel(effort: string): EffortLevel | undefined {
  if (OffEfforts.includes(effort)) return { count: EffortScale.length, filled: 0 };
  const position = EffortScale.indexOf(effort);
  if (position === -1) return undefined;
  return { count: EffortScale.length, filled: position + 1 };
}

export function effortBarHeights(count: number, tallest: number) {
  const step = Math.max(1, Math.round(tallest / 2 / Math.max(count - 1, 1)));
  return Array.from({ length: count }, (_, index) => tallest - (count - 1 - index) * step);
}

export function compareEfforts(first: string, second: string) {
  return EffortScale.indexOf(first) - EffortScale.indexOf(second);
}
