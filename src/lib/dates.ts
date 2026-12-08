const WEEKDAYS = [
  'domingo',
  'segunda-feira',
  'terça-feira',
  'quarta-feira',
  'quinta-feira',
  'sexta-feira',
  'sábado',
] as const;

const WEEKDAYS_SHORT = ['dom', 'seg', 'ter', 'qua', 'qui', 'sex', 'sáb'] as const;

const MONTHS = [
  'janeiro',
  'fevereiro',
  'março',
  'abril',
  'maio',
  'junho',
  'julho',
  'agosto',
  'setembro',
  'outubro',
  'novembro',
  'dezembro',
] as const;

export function parseISODate(iso: string): Date {
  const [y, m, d] = iso.split('-').map(Number);
  return new Date(y, (m || 1) - 1, d || 1);
}

export function formatISODate(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function todayISO(now = new Date()): string {
  return formatISODate(now);
}

export function addDays(iso: string, days: number): string {
  const date = parseISODate(iso);
  date.setDate(date.getDate() + days);
  return formatISODate(date);
}

export function daysBetween(from: string, to: string): number {
  const a = parseISODate(from).getTime();
  const b = parseISODate(to).getTime();
  return Math.round((b - a) / 86_400_000);
}

/** 0 = segunda … 6 = domingo */
export function weekdayMon0(iso: string): number {
  return (parseISODate(iso).getDay() + 6) % 7;
}

export function isSunday(iso: string): boolean {
  return weekdayMon0(iso) === 6;
}

export function mondayOf(iso: string): string {
  return addDays(iso, -weekdayMon0(iso));
}

export function openDaysOfWeek(monday: string): string[] {
  return Array.from({ length: 6 }, (_, i) => addDays(monday, i));
}

export function mondaysOverlapping(from: string, to: string): string[] {
  const out: string[] = [];
  let cursor = mondayOf(from);
  const last = mondayOf(to);
  while (cursor <= last) {
    out.push(cursor);
    cursor = addDays(cursor, 7);
  }
  return out;
}

export function eachDate(from: string, to: string): string[] {
  const out: string[] = [];
  for (let cursor = from; cursor <= to; cursor = addDays(cursor, 1)) out.push(cursor);
  return out;
}

export function monthBounds(year: number, month: number): { from: string; to: string } {
  const from = formatISODate(new Date(year, month - 1, 1));
  const to = formatISODate(new Date(year, month, 0));
  return { from, to };
}

export function shiftMonth(year: number, month: number, delta: number): { year: number; month: number } {
  const date = new Date(year, month - 1 + delta, 1);
  return { year: date.getFullYear(), month: date.getMonth() + 1 };
}

export function weekdayName(iso: string): string {
  return WEEKDAYS[parseISODate(iso).getDay()];
}

export function weekdayShort(iso: string): string {
  return WEEKDAYS_SHORT[parseISODate(iso).getDay()];
}

export function monthName(month: number): string {
  return MONTHS[month - 1] ?? '';
}

export function longDate(iso: string): string {
  const date = parseISODate(iso);
  return `${date.getDate()} de ${monthName(date.getMonth() + 1)}`;
}

export function fullDate(iso: string): string {
  const name = weekdayName(iso);
  const titled = name.charAt(0).toUpperCase() + name.slice(1);
  return `${titled}, ${longDate(iso)}`;
}

export function shortDayLabel(iso: string): string {
  const date = parseISODate(iso);
  const day = String(date.getDate()).padStart(2, '0');
  const month = String(date.getMonth() + 1).padStart(2, '0');
  return `${weekdayShort(iso)} ${day}/${month}`;
}

export function weekRangeLabel(monday: string): string {
  const end = addDays(monday, 6);
  const a = parseISODate(monday);
  const b = parseISODate(end);
  if (a.getMonth() === b.getMonth()) {
    return `${a.getDate()} a ${b.getDate()} de ${monthName(a.getMonth() + 1)}`;
  }
  return `${a.getDate()} de ${monthName(a.getMonth() + 1)} a ${b.getDate()} de ${monthName(b.getMonth() + 1)}`;
}

/** Monday of the week that contains 5 Jan 2026 — stable rotation start. */
export const EPOCH_MONDAY = '2026-01-05';

export function weekIndex(monday: string): number {
  return Math.floor(daysBetween(EPOCH_MONDAY, monday) / 7);
}

export function openDaysInMonth(year: number, month: number): string[] {
  const { from, to } = monthBounds(year, month);
  return eachDate(from, to).filter((iso) => !isSunday(iso));
}
