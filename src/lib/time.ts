export function toMinutes(hhmm: string): number {
  const [h, m] = hhmm.split(':').map(Number);
  return (h || 0) * 60 + (m || 0);
}

export function workedMinutes(start: string, end: string, breakMin: number): number {
  return toMinutes(end) - toMinutes(start) - breakMin;
}

export function restMinutes(prevDate: string, prevEnd: string, nextDate: string, nextStart: string): number {
  const prev = Date.parse(`${prevDate}T00:00:00`);
  const next = Date.parse(`${nextDate}T00:00:00`);
  const days = Math.round((next - prev) / 86_400_000);
  return days * 24 * 60 + (toMinutes(nextStart) - toMinutes(prevEnd));
}

export function formatHours(hours: number): string {
  const total = Math.round(hours * 60);
  const h = Math.floor(total / 60);
  const m = total % 60;
  if (m === 0) return h === 1 ? '1 hora' : `${h} horas`;
  const hourLabel = h === 1 ? '1 hora' : `${h} horas`;
  const minLabel = m === 1 ? '1 minuto' : `${m} minutos`;
  return `${hourLabel} e ${minLabel}`;
}

export function formatClock(hhmm: string): string {
  return hhmm;
}

export function rangeLabel(start: string, end: string): string {
  return `${start} às ${end}`;
}
