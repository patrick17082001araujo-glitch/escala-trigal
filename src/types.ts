export type Period = 'manha' | 'tarde';

export type ShiftKind = Period | 'extra';

export type DayOffMode = 'gira' | 'fixa';

export type SundayMode = 'nao' | 'vez' | 'sempre';

export interface DayHours {
  /** 0 = segunda … 6 = domingo */
  weekday: number;
  start: string;
  end: string;
  breakMin: number;
  toConfirm: boolean;
}

export interface Sector {
  id: string;
  name: string;
}

export interface Shift {
  id: string;
  sectorId: string;
  kind: Period;
  name: string;
  times: DayHours[];
}

export interface DayPlan {
  weekday: number;
  works: boolean;
  start: string;
  end: string;
  breakMin: number;
}

export interface Employee {
  id: string;
  name: string;
  sectorId: string;
  shiftId: string;
  period: Period;
  weeklyHours: number;
  daysPerWeek: number;
  active: boolean;
  example: boolean;
  dayOffMode: DayOffMode;
  fixedDayOff: number | null;
  followShop: boolean;
  workDays: number[];
  customHours: boolean;
  hours: DayHours[];
  sundayMode: SundayMode;
  /** How this person works today, Monday to Sunday. */
  today: DayPlan[];
  /** The new 5x2 week, after it is applied. */
  plan: DayPlan[];
  /** When true, the calendar follows plan instead of the automatic rotation. */
  usePlan: boolean;
}

export interface Need {
  sectorId: string;
  kind: ShiftKind;
  weekday: number;
  count: number;
}

export interface Slot {
  employeeId: string;
  date: string;
  kind: 'work' | 'folga' | 'extra';
  period?: Period;
  start?: string;
  end?: string;
  breakMin?: number;
  toConfirm?: boolean;
  manual: boolean;
}

export interface ScenarioLine {
  id: string;
  label: string;
  salary: number;
  count: number;
}

export interface Scenario {
  id: string;
  name: string;
  lines: ScenarioLine[];
  example: boolean;
}

export interface Settings {
  maxWeeklyHours: number;
  legacyWeeklyHours: number;
  minRestHours: number;
  maxConsecutiveDays: number;
  costMultiplier: number;
  /** Regular opening days. 0 = segunda … 5 = sábado. Sunday is the extra, not listed here. */
  openWeekdays: number[];
  sundayExtra: boolean;
  sundayStart: string;
  sundayEnd: string;
  sundayBreak: number;
  setupDone: boolean;
}

export interface Database {
  version: 2;
  sectors: Sector[];
  shifts: Shift[];
  employees: Employee[];
  needs: Need[];
  slots: Slot[];
  scenarios: Scenario[];
  settings: Settings;
}

export const WEEKDAY_NAMES = ['Segunda', 'Terça', 'Quarta', 'Quinta', 'Sexta', 'Sábado', 'Domingo'];

export const SUGGESTED_SECTORS = [
  'Balcão',
  'Caixa',
  'Produção/Padaria',
  'Confeitaria',
  'Salgados',
  'Limpeza',
];
