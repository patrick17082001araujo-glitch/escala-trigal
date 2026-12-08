import type { Database, DayHours, Employee, Period } from '../types';
import { weekdayMon0 } from './dates';

export function sectorName(db: Pick<Database, 'sectors'>, sectorId: string): string {
  return db.sectors.find((sector) => sector.id === sectorId)?.name ?? 'Setor';
}

export function shiftById(db: Pick<Database, 'shifts'>, shiftId: string) {
  return db.shifts.find((shift) => shift.id === shiftId);
}

export function hoursFor(db: Database, employee: Employee, date: string): DayHours | undefined {
  const weekday = weekdayMon0(date);
  if (employee.customHours) {
    const own = employee.hours.find((item) => item.weekday === weekday);
    if (own) return own;
  }
  const shift = shiftById(db, employee.shiftId);
  return shift?.times.find((item) => item.weekday === weekday);
}

export function sundayHours(db: Database): DayHours {
  return {
    weekday: 6,
    start: db.settings.sundayStart,
    end: db.settings.sundayEnd,
    breakMin: db.settings.sundayBreak,
    toConfirm: false,
  };
}

export function periodOf(employee: Employee): Period {
  return employee.period === 'tarde' ? 'tarde' : 'manha';
}
