import type { Database, Period } from '../types';
import { eachDate, fullDate, isSunday, longDate, weekdayMon0, weekdayName } from './dates';
import { periodTitle } from './phrases';
import { activeEmployee, peopleWorking } from './rules';
import { sectorName } from './shifts';

export function slotPhrase(start?: string, end?: string, toConfirm?: boolean): string {
  if (!start || !end) return '';
  return `${start} às ${end}${toConfirm ? ' (a confirmar)' : ''}`;
}

export function peopleOn(db: Database, date: string, period: Period) {
  return peopleWorking(db, date, period).sort((a, b) => {
    const sector = a.employee.sectorId.localeCompare(b.employee.sectorId);
    if (sector !== 0) return sector;
    return a.employee.name.localeCompare(b.employee.name, 'pt-BR');
  });
}

export function extraPeople(db: Database, date: string) {
  return db.slots
    .filter((slot) => slot.date === date && slot.kind === 'extra')
    .map((slot) => ({ slot, employee: activeEmployee(db, slot.employeeId) }))
    .filter((row): row is { slot: typeof row.slot; employee: NonNullable<typeof row.employee> } => Boolean(row.employee))
    .sort((a, b) => a.employee.name.localeCompare(b.employee.name, 'pt-BR'));
}

export function folgaNames(db: Database, date: string): string[] {
  const names: string[] = [];
  for (const slot of db.slots) {
    if (slot.date !== date || slot.kind !== 'folga') continue;
    const employee = activeEmployee(db, slot.employeeId);
    if (employee) names.push(employee.name);
  }
  return names.sort((a, b) => a.localeCompare(b, 'pt-BR'));
}

export function dayLines(db: Database, date: string): string[] {
  if (isSunday(date)) {
    const extras = extraPeople(db, date);
    if (!db.settings.sundayExtra && !extras.length) return [`${fullDate(date)}`, 'A padaria está fechada.'];
    const lines = [`${fullDate(date)}`, '', 'DOMINGO (EXTRA)'];
    if (!extras.length) lines.push('Ninguém neste horário.');
    for (const { employee, slot } of extras) {
      lines.push(`• ${employee.name} — ${sectorName(db, employee.sectorId)} — ${slotPhrase(slot.start, slot.end, slot.toConfirm)}`);
    }
    return lines;
  }
  if (!db.settings.openWeekdays.includes(weekdayMon0(date))) {
    return [`${fullDate(date)}`, 'A padaria está fechada.'];
  }
  const lines = [fullDate(date), ''];
  for (const period of ['manha', 'tarde'] as const) {
    lines.push(periodTitle(period).toUpperCase());
    const people = peopleOn(db, date, period);
    if (!people.length) lines.push('Ninguém neste horário.');
    for (const { employee, slot } of people) {
      lines.push(`• ${employee.name} — ${sectorName(db, employee.sectorId)} — ${slotPhrase(slot.start, slot.end, slot.toConfirm)}`);
    }
    lines.push('');
  }
  const off = folgaNames(db, date);
  if (off.length) lines.push(`Folga: ${off.join(', ')}`);
  return lines;
}

export function rangeText(db: Database, from: string, to: string): string {
  const chunks = ['Trigal Padaria — Sapiranga/RS', ''];
  for (const date of eachDate(from, to)) {
    if (!db.settings.openWeekdays.includes(weekdayMon0(date)) && !(isSunday(date) && db.settings.sundayExtra)) continue;
    chunks.push(...dayLines(db, date), '');
  }
  return chunks.join('\n').trim();
}

export function dayTitle(date: string): string {
  return `Escala de ${weekdayName(date)}, ${longDate(date)}`;
}
