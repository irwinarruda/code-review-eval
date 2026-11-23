export const Missing = '—';

const Count = new Intl.NumberFormat('en-US');
const Compact = new Intl.NumberFormat('en-US', { notation: 'compact', maximumFractionDigits: 1 });
const Cost = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD', minimumFractionDigits: 2 });
const Months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

export function formatPercent(value: number | undefined, digits = 1) {
  if (value === undefined) return Missing;
  return `${(value * 100).toFixed(digits)}%`;
}

export function formatInterval(interval: [number, number] | undefined) {
  if (!interval) return undefined;
  return `${Math.round(interval[0] * 100)}–${Math.round(interval[1] * 100)}%`;
}

export function formatCount(value: number | undefined) {
  if (value === undefined) return Missing;
  return Count.format(value);
}

export function formatCompact(value: number | undefined) {
  if (value === undefined) return Missing;
  return Compact.format(value);
}

export function formatCost(value: number | undefined) {
  if (value === undefined) return Missing;
  return Cost.format(value);
}

export function formatDuration(milliseconds: number | undefined) {
  if (milliseconds === undefined) return Missing;
  const seconds = Math.round(milliseconds / 1000);
  if (seconds < 60) return `${seconds}s`;
  const minutes = Math.floor(seconds / 60);
  if (minutes < 60) return `${minutes}m ${String(seconds % 60).padStart(2, '0')}s`;
  return `${Math.floor(minutes / 60)}h ${String(minutes % 60).padStart(2, '0')}m`;
}

export function formatDay(iso: string) {
  const date = new Date(iso);
  return `${Months[date.getUTCMonth()]} ${date.getUTCDate()}`;
}

export function formatFullDay(iso: string) {
  return `${formatDay(iso)}, ${new Date(iso).getUTCFullYear()}`;
}

export function formatMinute(iso: string) {
  const date = new Date(iso);
  return `${formatDay(iso)}, ${twoDigits(date.getUTCHours())}:${twoDigits(date.getUTCMinutes())} UTC`;
}

export function formatLocalMinute(iso: string) {
  const date = new Date(iso);
  return `${Months[date.getMonth()]} ${date.getDate()}, ${twoDigits(date.getHours())}:${twoDigits(date.getMinutes())}`;
}

function twoDigits(value: number) {
  return String(value).padStart(2, '0');
}
