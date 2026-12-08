import type { Database, Period, ShiftKind } from '../types';
import { periodWord } from './phrases';
import { workedMinutes } from './time';

export interface CoverageGap {
  sectorId: string;
  sector: string;
  kind: ShiftKind;
  daysNeeded: number;
  daysAvailable: number;
  gapDays: number;
  hoursPerDay: number;
  gapHours: number;
  extraFullTime: number;
  people: number;
}

function typicalMinutes(db: Database, sectorId: string, kind: Period): number {
  const shift = db.shifts.find((item) => item.sectorId === sectorId && item.kind === kind);
  const monday = shift?.times.find((item) => item.weekday === 0);
  if (!monday) return 0;
  return Math.max(0, workedMinutes(monday.start, monday.end, monday.breakMin));
}

export function coverageReport(db: Database): CoverageGap[] {
  const rows: CoverageGap[] = [];
  const open = db.settings.openWeekdays;
  for (const sector of db.sectors) {
    for (const kind of ['manha', 'tarde'] as const) {
      const daysNeeded = db.needs
        .filter((need) => need.sectorId === sector.id && need.kind === kind && open.includes(need.weekday))
        .reduce((sum, need) => sum + need.count, 0);
      const people = db.employees.filter((employee) => employee.active && employee.sectorId === sector.id && employee.period === kind);
      const daysAvailable = people.reduce((sum, employee) => sum + Math.min(employee.daysPerWeek, open.length), 0);
      const hoursPerDay = typicalMinutes(db, sector.id, kind) / 60;
      const gapDays = daysNeeded - daysAvailable;
      const fullDays = Math.max(1, ...people.map((employee) => employee.daysPerWeek), 1);
      rows.push({
        sectorId: sector.id,
        sector: sector.name,
        kind,
        daysNeeded,
        daysAvailable,
        gapDays,
        hoursPerDay,
        gapHours: Math.max(0, gapDays) * hoursPerDay,
        extraFullTime: gapDays > 0 ? Math.ceil(gapDays / fullDays) : 0,
        people: people.length,
      });
    }
  }
  return rows.filter((row) => row.daysNeeded > 0 || row.people > 0);
}

export function coverageSentence(row: CoverageGap): string {
  const when = row.kind === 'extra' ? 'no domingo extra' : `de ${periodWord(row.kind as Period)}`;
  const who = `${row.sector} ${when}`;
  if (row.gapDays <= 0) {
    const spare = -row.gapDays;
    if (spare === 0) return `${who}: a equipe fecha a semana.`;
    return `${who}: a equipe fecha a semana, com ${spare === 1 ? '1 dia sobrando' : `${spare} dias sobrando`}.`;
  }
  const days = row.gapDays === 1 ? 'falta 1 dia' : `faltam ${row.gapDays} dias`;
  const hours = Number.isInteger(row.gapHours) ? `${row.gapHours} horas` : `${row.gapHours.toLocaleString('pt-BR', { maximumFractionDigits: 1 })} horas`;
  const extra = row.extraFullTime === 1 ? `mais 1 pessoa de ${row.sector}` : `mais ${row.extraFullTime} pessoas`;
  return `${who}: ${days} por semana (${hours}). Para fechar: ${extra} em tempo integral, ou ${hours} de meio período.`;
}

export function scenarioCost(salaries: { salary: number; count: number }[], multiplier: number): number {
  const base = salaries.reduce((sum, line) => sum + line.salary * line.count, 0);
  return Math.round(base * multiplier * 100) / 100;
}

export function sundayPay(db: Database, year: number, month: number): { name: string; sundays: number; hours: number }[] {
  const prefix = `${year}-${String(month).padStart(2, '0')}`;
  const rows = new Map<string, { name: string; sundays: number; hours: number }>();
  for (const slot of db.slots) {
    if (slot.kind !== 'extra' || !slot.date.startsWith(prefix) || !slot.start || !slot.end) continue;
    const employee = db.employees.find((item) => item.id === slot.employeeId);
    if (!employee) continue;
    const current = rows.get(employee.id) ?? { name: employee.name, sundays: 0, hours: 0 };
    current.sundays += 1;
    current.hours += Math.max(0, workedMinutes(slot.start, slot.end, slot.breakMin ?? 0)) / 60;
    rows.set(employee.id, current);
  }
  return [...rows.values()].sort((a, b) => a.name.localeCompare(b.name, 'pt-BR'));
}
