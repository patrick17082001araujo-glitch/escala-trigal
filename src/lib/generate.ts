import type { Database, Employee, Period, Slot } from '../types';
import { addDays, mondaysOverlapping, weekIndex, weekdayMon0 } from './dates';
import { exceedsConsecutive, previousWork, restBetween, restIsShort, weekWorkedMinutes } from './rules';
import { hoursFor, sundayHours } from './shifts';
import { restMinutes, workedMinutes } from './time';

const GROUP_PHASE: Record<string, number> = {
  'producao|tarde': 0,
  'confeitaria|manha': 1,
  'confeitaria|tarde': 2,
  'salgados|tarde': 3,
  'caixa|manha': 4,
  'caixa|tarde': 5,
  'limpeza|manha': 0,
  'producao|manha': 2,
  'balcao|manha': 3,
  'balcao|tarde': 5,
};

export function groupPhase(sectorId: string, period: string): number {
  return GROUP_PHASE[`${sectorId}|${period}`] ?? 1;
}

export function offWeekday(indexInGroup: number, monday: string, phase = 0): number {
  return ((indexInGroup + weekIndex(monday) + phase) % 6 + 6) % 6;
}

function hasSlot(slots: Slot[], employeeId: string, date: string): boolean {
  return slots.some((slot) => slot.employeeId === employeeId && slot.date === date);
}

function isDuty(slot: Slot): boolean {
  return slot.kind === 'work' || slot.kind === 'extra';
}

function openDates(db: Database, monday: string, from: string, to: string): string[] {
  return [0, 1, 2, 3, 4, 5, 6]
    .map((offset) => addDays(monday, offset))
    .filter((date) => date >= from && date <= to && db.settings.openWeekdays.includes(weekdayMon0(date)));
}

function canWorkDay(employee: Employee, date: string, db: Database): boolean {
  const weekday = weekdayMon0(date);
  if (!db.settings.openWeekdays.includes(weekday)) return false;
  if (employee.followShop) return true;
  return employee.workDays.includes(weekday);
}

function countSector(db: Database, slots: Slot[], date: string, sectorId: string, period: Period): number {
  const ids = new Set(db.employees.filter((employee) => employee.active && employee.sectorId === sectorId).map((employee) => employee.id));
  return slots.filter((slot) => slot.date === date && slot.kind === 'work' && slot.period === period && ids.has(slot.employeeId)).length;
}

function needCount(db: Database, date: string, sectorId: string, period: Period): number {
  const weekday = weekdayMon0(date);
  return db.needs.find((need) => need.sectorId === sectorId && need.kind === period && need.weekday === weekday)?.count ?? 0;
}

function shortage(db: Database, slots: Slot[], date: string, sectorId: string, period: Period): number {
  return needCount(db, date, sectorId, period) - countSector(db, slots, date, sectorId, period);
}

function tryPlace(db: Database, slots: Slot[], employee: Employee, date: string): Slot | null {
  if (hasSlot(slots, employee.id, date)) return null;
  const shift = hoursFor(db, employee, date);
  if (!shift) return null;
  const minutes = workedMinutes(shift.start, shift.end, shift.breakMin);
  if (minutes <= 0) return null;
  const cap = Math.min(employee.weeklyHours, db.settings.maxWeeklyHours) * 60;
  if (weekWorkedMinutes(slots, employee.id, date) + minutes > cap) return null;
  const prev = previousWork(slots, employee.id, date);
  if (prev) {
    const rest = restBetween(prev, {
      employeeId: employee.id,
      date,
      kind: 'work',
      start: shift.start,
      end: shift.end,
      manual: false,
    });
    if (rest != null && restIsShort(rest, db.settings)) return null;
  }
  const dates = slots.filter((slot) => slot.employeeId === employee.id && isDuty(slot)).map((slot) => slot.date);
  dates.push(date);
  if (exceedsConsecutive(dates, db.settings.maxConsecutiveDays)) return null;
  return {
    employeeId: employee.id,
    date,
    kind: 'work',
    period: employee.period,
    start: shift.start,
    end: shift.end,
    breakMin: shift.breakMin,
    toConfirm: shift.toConfirm,
    manual: false,
  };
}

function folga(employeeId: string, date: string): Slot {
  return { employeeId, date, kind: 'folga', manual: false };
}

function availableWeekdays(db: Database, employee: Employee): number[] {
  return db.settings.openWeekdays.filter((weekday) => employee.followShop || employee.workDays.includes(weekday));
}

function mondayViolates(db: Database, employee: Employee): boolean {
  const start = hoursFor(db, { ...employee, customHours: employee.customHours }, '2026-12-07')?.start;
  const probe = hoursFor(db, employee, addDays('2026-01-05', 0));
  const mondayStart = probe?.start ?? start ?? '06:00';
  const rest = (24 * 60) + (toMin(mondayStart) - toMin(db.settings.sundayEnd));
  return rest < db.settings.minRestHours * 60;
}

function toMin(hhmm: string): number {
  const [h, m] = hhmm.split(':').map(Number);
  return (h || 0) * 60 + (m || 0);
}

function pickOffs(
  available: number[],
  count: number,
  index: number,
  monday: string,
  phase: number,
  fixed: number | null,
  forceMonday: boolean,
): Set<number> {
  const offs = new Set<number>();
  if (fixed != null && available.includes(fixed)) offs.add(fixed);
  if (forceMonday && available.includes(0) && offs.size < count) offs.add(0);
  const pool = available.filter((day) => !offs.has(day));
  if (!pool.length) return offs;
  let cursor = ((index + weekIndex(monday) + phase) % pool.length + pool.length) % pool.length;
  while (offs.size < count && pool.length) {
    offs.add(pool[cursor]);
    pool.splice(cursor, 1);
    if (!pool.length) break;
    cursor = cursor % pool.length;
  }
  return offs;
}

function rotate<T>(list: T[], by: number): T[] {
  if (!list.length) return list;
  const shift = ((by % list.length) + list.length) % list.length;
  return list.slice(shift).concat(list.slice(0, shift));
}

function sundayCrew(db: Database, sunday: string, kept: Slot[]): Set<string> {
  const chosen = new Set<string>();
  if (!db.settings.sundayExtra) return chosen;
  const week = weekIndex(addDays(sunday, -weekdayMon0(sunday)));
  for (const sector of db.sectors) {
    const need = db.needs.find((item) => item.sectorId === sector.id && item.kind === 'extra' && item.weekday === 6)?.count ?? 0;
    if (need <= 0) continue;
    const people = db.employees
      .filter((employee) => employee.active && employee.sectorId === sector.id && employee.sundayMode !== 'nao')
      .sort((a, b) => a.name.localeCompare(b.name, 'pt-BR') || a.id.localeCompare(b.id));
    const sempre = people.filter((employee) => employee.sundayMode === 'sempre');
    const vez = rotate(people.filter((employee) => employee.sundayMode === 'vez'), week);
    let filled = 0;
    for (const employee of [...sempre, ...vez]) {
      if (filled >= need) break;
      const manual = kept.find((slot) => slot.employeeId === employee.id && slot.date === sunday);
      if (manual) {
        if (manual.kind === 'extra') filled += 1;
        continue;
      }
      const saturday = addDays(sunday, -1);
      if (db.settings.openWeekdays.includes(5)) {
        const saturdayHours = hoursFor(db, employee, saturday);
        if (saturdayHours && restIsShort(restMinutes(saturday, saturdayHours.end, sunday, db.settings.sundayStart), db.settings)) continue;
      }
      const prev = previousWork(kept, employee.id, sunday);
      if (prev?.end) {
        const rest = restBetween(prev, {
          employeeId: employee.id,
          date: sunday,
          kind: 'extra',
          start: db.settings.sundayStart,
          end: db.settings.sundayEnd,
          manual: false,
        });
        if (rest != null && restIsShort(rest, db.settings)) continue;
      }
      chosen.add(employee.id);
      filled += 1;
    }
  }
  return chosen;
}

export function generateRange(db: Database, from: string, to: string): Slot[] {
  const kept = db.slots.filter((slot) => slot.date < from || slot.date > to || slot.manual);
  const auto: Slot[] = [];
  const all = () => kept.concat(auto);
  const active = db.employees.filter((employee) => employee.active && !employee.usePlan);
  const planned = db.employees.filter((employee) => employee.active && employee.usePlan && employee.plan?.length === 7);
  const openCount = db.settings.openWeekdays.length;
  const fullCut = Math.max(1, openCount - 1);
  const full = active.filter((employee) => employee.daysPerWeek >= fullCut);
  const part = active
    .filter((employee) => employee.daysPerWeek < fullCut)
    .sort((a, b) => a.sectorId.localeCompare(b.sectorId) || a.name.localeCompare(b.name, 'pt-BR'));

  for (const monday of mondaysOverlapping(from, to)) {
    for (const employee of planned) {
      for (let offset = 0; offset < 7; offset += 1) {
        const date = addDays(monday, offset);
        if (date < from || date > to || hasSlot(kept, employee.id, date) || hasSlot(auto, employee.id, date)) continue;
        const day = employee.plan.find((item) => item.weekday === offset);
        if (!day?.works) {
          if (offset < 6 && db.settings.openWeekdays.includes(offset)) auto.push(folga(employee.id, date));
          continue;
        }
        if (offset === 6 && db.settings.sundayExtra) {
          auto.push({
            employeeId: employee.id,
            date,
            kind: 'extra',
            start: day.start,
            end: day.end,
            breakMin: day.breakMin,
            manual: false,
          });
          continue;
        }
        if (!db.settings.openWeekdays.includes(offset)) continue;
        auto.push({
          employeeId: employee.id,
          date,
          kind: 'work',
          period: employee.period,
          start: day.start,
          end: day.end,
          breakMin: day.breakMin,
          manual: false,
        });
      }
    }
    const sunday = addDays(monday, 6);
    const crew = sunday >= from && sunday <= to ? sundayCrew(db, sunday, kept) : new Set<string>();
    const days = openDates(db, monday, from, to);
    const groups = new Map<string, Employee[]>();
    for (const employee of full) {
      const key = `${employee.sectorId}|${employee.period}`;
      const list = groups.get(key) ?? [];
      list.push(employee);
      groups.set(key, list);
    }
    for (const list of groups.values()) {
      list.sort((a, b) => a.name.localeCompare(b.name, 'pt-BR') || a.id.localeCompare(b.id));
    }

    for (const employee of full) {
      const group = groups.get(`${employee.sectorId}|${employee.period}`) ?? [employee];
      const index = Math.max(0, group.findIndex((item) => item.id === employee.id));
      const available = availableWeekdays(db, employee);
      const onSunday = crew.has(employee.id);
      let offsNeeded = Math.max(0, available.length - employee.daysPerWeek);
      if (onSunday) offsNeeded = Math.max(offsNeeded, 2);
      const offs = pickOffs(
        available,
        offsNeeded,
        index,
        monday,
        groupPhase(employee.sectorId, employee.period),
        employee.dayOffMode === 'fixa' ? employee.fixedDayOff : null,
        onSunday && mondayViolates(db, employee),
      );
      for (const date of days) {
        if (!canWorkDay(employee, date, db)) continue;
        if (hasSlot(kept, employee.id, date) || hasSlot(auto, employee.id, date)) continue;
        if (offs.has(weekdayMon0(date))) {
          auto.push(folga(employee.id, date));
          continue;
        }
        auto.push(tryPlace(db, all(), employee, date) ?? folga(employee.id, date));
      }
    }

    for (const employee of part) {
      const used = new Set<string>();
      const ranked = days
        .filter((date) => canWorkDay(employee, date, db) && !hasSlot(kept, employee.id, date) && !hasSlot(auto, employee.id, date))
        .map((date) => ({ date, gap: shortage(db, all(), date, employee.sectorId, employee.period) }))
        .filter((item) => item.gap > 0)
        .sort((a, b) => b.gap - a.gap || a.date.localeCompare(b.date));
      let placedDays = 0;
      for (const item of ranked) {
        if (placedDays >= employee.daysPerWeek) break;
        const placed = tryPlace(db, all(), employee, item.date);
        if (!placed) continue;
        auto.push(placed);
        used.add(item.date);
        placedDays += 1;
      }
      for (const date of days) {
        if (!canWorkDay(employee, date, db) || used.has(date) || hasSlot(kept, employee.id, date) || hasSlot(auto, employee.id, date)) continue;
        auto.push(folga(employee.id, date));
      }
    }

    if (sunday >= from && sunday <= to) {
      const extra = sundayHours(db);
      for (const employeeId of crew) {
        if (hasSlot(kept, employeeId, sunday) || hasSlot(auto, employeeId, sunday)) continue;
        auto.push({
          employeeId,
          date: sunday,
          kind: 'extra',
          start: extra.start,
          end: extra.end,
          breakMin: extra.breakMin,
          toConfirm: false,
          manual: false,
        });
      }
      const mondayAfter = addDays(sunday, 1);
      for (const employeeId of crew) {
        const extraSlot = all().find((slot) => slot.employeeId === employeeId && slot.date === sunday && slot.kind === 'extra');
        const mondaySlot = auto.find((slot) => slot.employeeId === employeeId && slot.date === mondayAfter && slot.kind === 'work' && !slot.manual);
        if (!extraSlot?.end || !mondaySlot?.start) continue;
        const rest = restBetween(extraSlot, mondaySlot);
        if (rest != null && restIsShort(rest, db.settings)) {
          const index = auto.findIndex((slot) => slot === mondaySlot);
          if (index >= 0) auto[index] = folga(employeeId, mondayAfter);
        }
      }
    }
  }

  return kept.concat(auto);
}

export function withGenerated(db: Database, from: string, to: string): Database {
  return { ...db, slots: generateRange(db, from, to) };
}
