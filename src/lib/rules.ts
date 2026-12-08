import type { Database, Employee, Period, Settings, Slot } from '../types';
import { addDays, mondayOf, weekdayMon0, weekdayName } from './dates';
import { lackPhrase } from './phrases';
import { restMinutes, workedMinutes } from './time';

export interface Alert {
  id: string;
  text: string;
  date?: string;
  employeeId?: string;
  kind: 'falta' | 'descanso' | 'horas' | 'seguidos' | 'domingo';
}

export function isDuty(slot: Slot): boolean {
  return slot.kind === 'work' || slot.kind === 'extra';
}

export function slotMinutes(slot: Slot): number {
  if (!isDuty(slot) || !slot.start || !slot.end) return 0;
  return Math.max(0, workedMinutes(slot.start, slot.end, slot.breakMin ?? 0));
}

export function previousWork(slots: Slot[], employeeId: string, date: string): Slot | undefined {
  let best: Slot | undefined;
  for (const slot of slots) {
    if (slot.employeeId !== employeeId || !isDuty(slot) || slot.date >= date) continue;
    if (!best || slot.date > best.date) best = slot;
  }
  return best;
}

export function nextWork(slots: Slot[], employeeId: string, date: string): Slot | undefined {
  let best: Slot | undefined;
  for (const slot of slots) {
    if (slot.employeeId !== employeeId || !isDuty(slot) || slot.date <= date) continue;
    if (!best || slot.date < best.date) best = slot;
  }
  return best;
}

export function restBetween(prev: Slot, next: Slot): number | null {
  if (!prev.end || !next.start) return null;
  return restMinutes(prev.date, prev.end, next.date, next.start);
}

export function restIsShort(minutes: number, settings: Pick<Settings, 'minRestHours'>): boolean {
  return minutes < settings.minRestHours * 60;
}

export function streakEndingAt(workDates: Set<string>, date: string): number {
  if (!workDates.has(date)) return 0;
  let count = 1;
  let cursor = addDays(date, -1);
  while (workDates.has(cursor)) {
    count += 1;
    cursor = addDays(cursor, -1);
  }
  return count;
}

export function longestStreak(dates: Iterable<string>): number {
  const set = new Set(dates);
  let best = 0;
  for (const date of set) best = Math.max(best, streakEndingAt(set, date));
  return best;
}

export function exceedsConsecutive(dates: Iterable<string>, maxDays: number): boolean {
  return longestStreak(dates) > maxDays;
}

export function weekWorkedMinutes(slots: Slot[], employeeId: string, dateInWeek: string): number {
  const monday = mondayOf(dateInWeek);
  const sunday = addDays(monday, 6);
  let total = 0;
  for (const slot of slots) {
    if (slot.employeeId !== employeeId || slot.date < monday || slot.date > sunday) continue;
    total += slotMinutes(slot);
  }
  return total;
}

export function hourAlertText(name: string, minutes: number, settings: Settings): string | null {
  const legacy = settings.legacyWeeklyHours * 60;
  const max = settings.maxWeeklyHours * 60;
  if (minutes > legacy) {
    return `${name} passou de ${settings.legacyWeeklyHours} horas nesta semana. O limite é ${settings.maxWeeklyHours}.`;
  }
  if (minutes > max) {
    return `${name} passou de ${settings.maxWeeklyHours} horas nesta semana.`;
  }
  return null;
}

export function employeeById(db: Database, id: string): Employee | undefined {
  return db.employees.find((employee) => employee.id === id);
}

export function activeEmployee(db: Database, id: string): Employee | undefined {
  const employee = employeeById(db, id);
  return employee?.active ? employee : undefined;
}

export function workOn(slots: Slot[], employeeId: string, date: string): Slot | undefined {
  return slots.find((slot) => slot.employeeId === employeeId && slot.date === date && slot.kind === 'work');
}

export function peopleWorking(db: Database, date: string, period: Period): { employee: Employee; slot: Slot }[] {
  const rows: { employee: Employee; slot: Slot }[] = [];
  for (const slot of db.slots) {
    if (slot.date !== date || slot.kind !== 'work' || slot.period !== period) continue;
    const employee = activeEmployee(db, slot.employeeId);
    if (!employee) continue;
    rows.push({ employee, slot });
  }
  return rows;
}

export function coverageAlerts(db: Database, date: string): Alert[] {
  const weekday = weekdayMon0(date);
  const alerts: Alert[] = [];
  if (weekday === 6) {
    if (!db.settings.sundayExtra) return alerts;
    for (const sector of db.sectors) {
      const need = db.needs.find((item) => item.sectorId === sector.id && item.kind === 'extra' && item.weekday === 6)?.count ?? 0;
      if (need <= 0) continue;
      const have = db.slots.filter((slot) => slot.date === date && slot.kind === 'extra' && db.employees.some((employee) => employee.id === slot.employeeId && employee.active && employee.sectorId === sector.id)).length;
      const missing = need - have;
      if (missing > 0) {
        alerts.push({
          id: `falta-${date}-${sector.id}-extra`,
          kind: 'falta',
          date,
          text: lackPhrase(sector.name, 'no domingo extra', missing),
        });
      }
    }
    return alerts;
  }
  if (!db.settings.openWeekdays.includes(weekday)) return alerts;
  for (const sector of db.sectors) {
    for (const kind of ['manha', 'tarde'] as const) {
      const need = db.needs.find((item) => item.sectorId === sector.id && item.kind === kind && item.weekday === weekday)?.count ?? 0;
      if (need <= 0) continue;
      const have = peopleWorking(db, date, kind).filter((row) => row.employee.sectorId === sector.id).length;
      const missing = need - have;
      if (missing > 0) {
        alerts.push({
          id: `falta-${date}-${sector.id}-${kind}`,
          kind: 'falta',
          date,
          text: lackPhrase(sector.name, kind === 'manha' ? 'de manhã' : 'de tarde', missing),
        });
      }
    }
  }
  return alerts;
}

export function sundayRestAlerts(db: Database, from: string, to: string): Alert[] {
  const alerts: Alert[] = [];
  for (const employee of db.employees) {
    if (!employee.active) continue;
    const extras = db.slots.filter((slot) => slot.employeeId === employee.id && slot.kind === 'extra' && slot.date >= from && slot.date <= to);
    for (const extra of extras) {
      const monday = addDays(extra.date, -weekdayMon0(extra.date));
      let offs = 0;
      for (let index = 0; index < 6; index += 1) {
        const date = addDays(monday, index);
        const worked = db.slots.some((slot) => slot.employeeId === employee.id && slot.date === date && isDuty(slot));
        if (!worked) offs += 1;
      }
      const missing = 2 - offs;
      if (missing > 0) {
        alerts.push({
          id: `domingo-${employee.id}-${extra.date}`,
          kind: 'domingo',
          date: extra.date,
          employeeId: employee.id,
          text: missing === 1
            ? `${employee.name} trabalhou no domingo: precisa de mais 1 folga nesta semana`
            : `${employee.name} trabalhou no domingo: precisa de mais ${missing} folgas nesta semana`,
        });
      }
    }
  }
  return alerts;
}

export function personAlerts(db: Database, from: string, to: string): Alert[] {
  const alerts: Alert[] = [];
  const seenHours = new Set<string>();
  for (const employee of db.employees) {
    if (!employee.active) continue;
    const workDates = new Set<string>();
    for (const slot of db.slots) {
      if (slot.employeeId === employee.id && isDuty(slot)) workDates.add(slot.date);
    }
    for (const slot of db.slots) {
      if (slot.employeeId !== employee.id || !isDuty(slot)) continue;
      if (slot.date < from || slot.date > to) continue;
      const prev = previousWork(db.slots, employee.id, slot.date);
      if (prev?.end && slot.start) {
        const rest = restMinutes(prev.date, prev.end, slot.date, slot.start);
        if (restIsShort(rest, db.settings)) {
          alerts.push({
            id: `descanso-${employee.id}-${slot.date}`,
            kind: 'descanso',
            date: slot.date,
            employeeId: employee.id,
            text: `${employee.name} precisa descansar ${db.settings.minRestHours} horas entre ${weekdayName(prev.date)} e ${weekdayName(slot.date)}.`,
          });
        }
      }
      if (streakEndingAt(workDates, slot.date) > db.settings.maxConsecutiveDays) {
        alerts.push({
          id: `seguidos-${employee.id}-${slot.date}`,
          kind: 'seguidos',
          date: slot.date,
          employeeId: employee.id,
          text: `${employee.name} vai trabalhar mais de ${db.settings.maxConsecutiveDays} dias seguidos.`,
        });
      }
      const weekKey = `${employee.id}-${mondayOf(slot.date)}`;
      if (!seenHours.has(weekKey)) {
        seenHours.add(weekKey);
        const minutes = weekWorkedMinutes(db.slots, employee.id, slot.date);
        const text = hourAlertText(employee.name, minutes, db.settings);
        if (text) {
          alerts.push({
            id: `horas-${weekKey}`,
            kind: 'horas',
            date: slot.date,
            employeeId: employee.id,
            text,
          });
        }
      }
    }
  }
  return alerts;
}

export function alertsOn(db: Database, date: string): Alert[] {
  const monday = mondayOf(date);
  const hours = personAlerts(db, monday, addDays(monday, 6)).filter(
    (alert) => alert.kind !== 'horas' ? alert.date === date : true,
  );
  const hourAlerts = hours.filter((alert) => alert.kind === 'horas' && alert.date && mondayOf(alert.date) === monday);
  const dayAlerts = hours.filter((alert) => alert.kind !== 'horas');
  return [...coverageAlerts(db, date), ...dayAlerts, ...hourAlerts, ...sundayRestAlerts(db, date, date)];
}

export function alertsBetween(db: Database, from: string, to: string): Alert[] {
  const list: Alert[] = [];
  for (let date = from; date <= to; date = addDays(date, 1)) {
    list.push(...coverageAlerts(db, date));
  }
  list.push(...personAlerts(db, from, to));
  list.push(...sundayRestAlerts(db, from, to));
  return list;
}
