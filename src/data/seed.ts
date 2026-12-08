import type { Database, DayHours, DayPlan, Employee, Need, Period, Sector, Settings, Shift, SundayMode } from '../types';
import { monthBounds, shiftMonth } from '../lib/dates';
import { withGenerated } from '../lib/generate';

export const defaultSettings = (): Settings => ({
  maxWeeklyHours: 42,
  legacyWeeklyHours: 44,
  minRestHours: 11,
  maxConsecutiveDays: 6,
  costMultiplier: 1.29,
  openWeekdays: [0, 1, 2, 3, 4, 5],
  sundayExtra: true,
  sundayStart: '14:30',
  sundayEnd: '19:30',
  sundayBreak: 0,
  setupDone: false,
});

function hours(weekday: number, start: string, end: string, breakMin: number, toConfirm = false): DayHours {
  return { weekday, start, end, breakMin, toConfirm };
}

function weekTimes(morning: boolean, production: boolean, toConfirm = false): DayHours[] {
  return [0, 1, 2, 3, 4, 5, 6].map((weekday) => {
    if (production && morning) return hours(weekday, '05:00', '14:00', 60, true);
    if (production && !morning) return hours(weekday, '11:00', '20:00', 60, true);
    if (morning) return hours(weekday, '06:00', '12:00', 0, toConfirm);
    return hours(weekday, '13:30', '19:30', 0, toConfirm);
  });
}

interface SectorSeed {
  id: string;
  name: string;
  production: boolean;
  toConfirm?: boolean;
  morning: number;
  afternoon: number;
  sunday: number;
  morningShift: boolean;
  afternoonShift: boolean;
}

const SECTORS: SectorSeed[] = [
  { id: 'producao', name: 'Produção/Padaria', production: true, morning: 2, afternoon: 1, sunday: 0, morningShift: true, afternoonShift: true },
  { id: 'confeitaria', name: 'Confeitaria', production: true, morning: 1, afternoon: 1, sunday: 1, morningShift: true, afternoonShift: true },
  { id: 'salgados', name: 'Salgados', production: false, morning: 0, afternoon: 1, sunday: 1, morningShift: false, afternoonShift: true },
  { id: 'caixa', name: 'Caixa', production: false, morning: 1, afternoon: 1, sunday: 1, morningShift: true, afternoonShift: true },
  { id: 'balcao', name: 'Balcão', production: false, morning: 2, afternoon: 3, sunday: 2, morningShift: true, afternoonShift: true },
  { id: 'limpeza', name: 'Limpeza', production: false, toConfirm: true, morning: 1, afternoon: 0, sunday: 0, morningShift: true, afternoonShift: false },
];

export function seedSectors(): Sector[] {
  return SECTORS.map((sector) => ({ id: sector.id, name: sector.name }));
}

export function seedShifts(): Shift[] {
  const list: Shift[] = [];
  for (const sector of SECTORS) {
    if (sector.morningShift) {
      list.push({
        id: `${sector.id}-manha`,
        sectorId: sector.id,
        kind: 'manha',
        name: 'Manhã',
        times: weekTimes(true, sector.production, sector.toConfirm),
      });
    }
    if (sector.afternoonShift) {
      list.push({
        id: `${sector.id}-tarde`,
        sectorId: sector.id,
        kind: 'tarde',
        name: 'Tarde',
        times: weekTimes(false, sector.production, sector.toConfirm),
      });
    }
  }
  return list;
}

export function seedNeeds(): Need[] {
  const list: Need[] = [];
  for (const sector of SECTORS) {
    for (let weekday = 0; weekday < 7; weekday += 1) {
      if (sector.morningShift) {
        list.push({ sectorId: sector.id, kind: 'manha', weekday, count: weekday < 6 ? sector.morning : 0 });
      }
      if (sector.afternoonShift) {
        list.push({ sectorId: sector.id, kind: 'tarde', weekday, count: weekday < 6 ? sector.afternoon : 0 });
      }
      list.push({ sectorId: sector.id, kind: 'extra', weekday, count: weekday === 6 ? sector.sunday : 0 });
    }
  }
  return list;
}

function clock(sectorId: string, period: Period, weekday: number): { start: string; end: string; breakMin: number } {
  const production = sectorId === 'producao' || sectorId === 'confeitaria';
  if (production && period === 'manha') return { start: '05:00', end: '14:00', breakMin: 60 };
  if (production) return { start: '11:00', end: '20:00', breakMin: 60 };
  if (period === 'manha') return { start: '06:00', end: '12:00', breakMin: 0 };
  return { start: '13:30', end: '19:30', breakMin: weekday >= 0 ? 0 : 0 };
}

function todayPlan(sectorId: string, period: Period): DayPlan[] {
  return [0, 1, 2, 3, 4, 5, 6].map((weekday) => ({ weekday, works: weekday < 6, ...clock(sectorId, period, weekday) }));
}

function person(
  id: string,
  name: string,
  sectorId: string,
  period: Period,
  weeklyHours: number,
  sundayMode: SundayMode,
  indexInGroup: number,
): Employee {
  const today = todayPlan(sectorId, period);
  const off = indexInGroup % 6;
  const plan = today.map((day) => ({ ...day, works: day.weekday < 6 && day.weekday !== off }));
  return {
    id,
    name,
    sectorId,
    shiftId: `${sectorId}-${period}`,
    period,
    weeklyHours,
    daysPerWeek: 5,
    active: true,
    example: true,
    dayOffMode: 'gira',
    fixedDayOff: null,
    followShop: true,
    workDays: [],
    customHours: false,
    hours: [],
    sundayMode,
    today,
    plan,
    usePlan: false,
  };
}

export function seedEmployees(): Employee[] {
  return [
    person('padeiro-1', 'Padeiro 1', 'producao', 'manha', 40, 'nao', 0),
    person('padeiro-2', 'Padeiro 2', 'producao', 'manha', 40, 'nao', 1),
    person('padeiro-3', 'Padeiro 3', 'producao', 'tarde', 40, 'nao', 0),
    person('confeiteira-1', 'Confeiteira 1', 'confeitaria', 'manha', 40, 'vez', 0),
    person('confeiteira-2', 'Confeiteira 2', 'confeitaria', 'tarde', 40, 'vez', 0),
    person('salgadista-1', 'Salgadista 1', 'salgados', 'tarde', 30, 'vez', 0),
    person('caixa-1', 'Caixa 1', 'caixa', 'manha', 30, 'vez', 0),
    person('caixa-2', 'Caixa 2', 'caixa', 'tarde', 30, 'vez', 0),
    person('atendente-1', 'Atendente 1', 'balcao', 'manha', 30, 'vez', 0),
    person('atendente-2', 'Atendente 2', 'balcao', 'manha', 30, 'vez', 1),
    person('atendente-3', 'Atendente 3', 'balcao', 'tarde', 30, 'vez', 0),
    person('atendente-4', 'Atendente 4', 'balcao', 'tarde', 30, 'vez', 1),
    person('atendente-5', 'Atendente 5', 'balcao', 'tarde', 30, 'vez', 2),
    person('faxineira-1', 'Faxineira 1', 'limpeza', 'manha', 30, 'nao', 0),
  ];
}

export function seedScenarios() {
  return [
    {
      id: 'dois-integral',
      name: 'Contratar 2 em tempo integral',
      example: true,
      lines: [{ id: 'piso-integral', label: 'Piso tempo integral', salary: 1975, count: 2 }],
    },
    {
      id: 'dois-meio',
      name: '2 meio período (30h + 12h)',
      example: true,
      lines: [
        { id: 'meio-30', label: 'Meio período 30 horas', salary: 1410.71, count: 1 },
        { id: 'meio-12', label: 'Meio período 12 horas', salary: 564.29, count: 1 },
      ],
    },
  ];
}

export function emptyDatabase(): Database {
  return {
    version: 2,
    sectors: [],
    shifts: [],
    employees: [],
    needs: [],
    slots: [],
    scenarios: seedScenarios(),
    settings: defaultSettings(),
  };
}

export function exampleDatabase(): Database {
  return {
    version: 2,
    sectors: seedSectors(),
    shifts: seedShifts(),
    employees: seedEmployees(),
    needs: seedNeeds(),
    slots: [],
    scenarios: seedScenarios(),
    settings: { ...defaultSettings(), setupDone: false },
  };
}

export function createSeededDatabase(today = new Date()): Database {
  const year = today.getFullYear();
  const month = today.getMonth() + 1;
  const start = monthBounds(year, month).from;
  const end = monthBounds(shiftMonth(year, month, 1).year, shiftMonth(year, month, 1).month).to;
  const db = withGenerated(exampleDatabase(), start, end);
  db.settings.setupDone = true;
  return db;
}

export function blankPerson(sectorId: string, shiftId: string, period: Period): Employee {
  return {
    id: `pessoa-${crypto.randomUUID()}`,
    name: '',
    sectorId,
    shiftId,
    period,
    weeklyHours: period === 'manha' || period === 'tarde' ? 30 : 30,
    daysPerWeek: 5,
    active: true,
    example: false,
    dayOffMode: 'gira',
    fixedDayOff: null,
    followShop: true,
    workDays: [],
    customHours: false,
    hours: [],
    sundayMode: 'nao',
    today: [0, 1, 2, 3, 4, 5, 6].map((weekday) => ({ weekday, works: weekday < 6, start: '06:00', end: '12:00', breakMin: 0 })),
    plan: [0, 1, 2, 3, 4, 5, 6].map((weekday) => ({ weekday, works: weekday < 6 && weekday !== 2, start: '06:00', end: '12:00', breakMin: 0 })),
    usePlan: false,
  };
}
