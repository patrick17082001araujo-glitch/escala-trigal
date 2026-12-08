import type { Database, Slot } from '../types';
import { weekdayMon0, weekdayName } from './dates';
import { exceedsConsecutive, isDuty, nextWork, previousWork, restBetween, restIsShort, weekWorkedMinutes } from './rules';
import { hoursFor, sectorName, sundayHours } from './shifts';
import { workedMinutes } from './time';

export interface EditResult {
  db: Database;
  warnings: string[];
}

function replaceDay(slots: Slot[], employeeId: string, date: string, next: Slot): Slot[] {
  return slots.filter((slot) => !(slot.employeeId === employeeId && slot.date === date)).concat(next);
}

export function markAbsence(db: Database, date: string, absentId: string, coverId: string | null): EditResult {
  const absent = db.employees.find((employee) => employee.id === absentId);
  const warnings: string[] = [];
  if (!absent) return { db, warnings: ['Não encontrei a pessoa.'] };
  const current = db.slots.find((slot) => slot.employeeId === absentId && slot.date === date && isDuty(slot));
  let slots = replaceDay(db.slots, absentId, date, { employeeId: absentId, date, kind: 'folga', manual: true });
  if (!coverId) return { db: { ...db, slots }, warnings };

  const cover = db.employees.find((employee) => employee.id === coverId);
  if (!cover || !cover.active) return { db: { ...db, slots }, warnings: ['Não encontrei quem vai cobrir.'] };
  const sunday = weekdayMon0(date) === 6;
  const timing = sunday
    ? sundayHours(db)
    : current?.start && current.end
      ? { start: current.start, end: current.end, breakMin: current.breakMin ?? 0, toConfirm: current.toConfirm ?? false, weekday: weekdayMon0(date) }
      : hoursFor(db, absent, date);
  if (!timing) return { db: { ...db, slots }, warnings: ['Não achei o horário deste dia.'] };
  slots = slots.filter((slot) => !(slot.employeeId === coverId && slot.date === date));
  const slot: Slot = {
    employeeId: coverId,
    date,
    kind: sunday ? 'extra' : 'work',
    period: sunday ? undefined : absent.period,
    start: timing.start,
    end: timing.end,
    breakMin: timing.breakMin,
    toConfirm: timing.toConfirm,
    manual: true,
  };
  if (cover.sectorId !== absent.sectorId) {
    warnings.push(`${cover.name} é de ${sectorName(db, cover.sectorId)}, não de ${sectorName(db, absent.sectorId)}.`);
  }
  const prev = previousWork(slots, coverId, date);
  if (prev) {
    const rest = restBetween(prev, slot);
    if (rest != null && restIsShort(rest, db.settings)) {
      warnings.push(`${cover.name} precisa descansar ${db.settings.minRestHours} horas entre ${weekdayName(prev.date)} e ${weekdayName(date)}.`);
    }
  }
  const next = nextWork(slots, coverId, date);
  if (next?.start && slot.end) {
    const rest = restBetween(slot, next);
    if (rest != null && restIsShort(rest, db.settings)) {
      warnings.push(`${cover.name} precisa descansar ${db.settings.minRestHours} horas entre ${weekdayName(date)} e ${weekdayName(next.date)}.`);
    }
  }
  const minutes = weekWorkedMinutes(slots, coverId, date) + workedMinutes(slot.start ?? timing.start, slot.end ?? timing.end, slot.breakMin ?? 0);
  if (minutes > db.settings.maxWeeklyHours * 60) {
    warnings.push(`${cover.name} passou de ${db.settings.maxWeeklyHours} horas nesta semana.`);
  }
  const dates = slots.filter((item) => item.employeeId === coverId && isDuty(item)).map((item) => item.date);
  dates.push(date);
  if (exceedsConsecutive(dates, db.settings.maxConsecutiveDays)) {
    warnings.push(`${cover.name} vai trabalhar mais de ${db.settings.maxConsecutiveDays} dias seguidos.`);
  }
  return { db: { ...db, slots: slots.concat(slot) }, warnings };
}
