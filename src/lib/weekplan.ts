import type { DayPlan, Database, Employee } from '../types';
import { workedMinutes } from './time';
import { groupPhase, offWeekday } from './generate';
import { mondayOf, todayISO } from './dates';

const SHORT = ['Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb', 'Dom'];
const LONG = ['segunda', 'terça', 'quarta', 'quinta', 'sexta', 'sábado', 'domingo'];

export function emptyWeek(start = '06:00', end = '12:00', breakMin = 0, workDays: number[] = [0, 1, 2, 3, 4, 5]): DayPlan[] {
  return [0, 1, 2, 3, 4, 5, 6].map((weekday) => ({
    weekday,
    works: workDays.includes(weekday),
    start,
    end,
    breakMin,
  }));
}

export function minutesOf(days: DayPlan[]): number {
  return days.filter((day) => day.works).reduce((sum, day) => sum + Math.max(0, workedMinutes(day.start, day.end, day.breakMin)), 0);
}

export function hoursLabel(days: DayPlan[]): string {
  const total = minutesOf(days);
  const hours = Math.floor(total / 60);
  const minutes = total % 60;
  if (minutes === 0) return hours === 1 ? '1 hora na semana' : `${hours} horas na semana`;
  return `${hours}h${String(minutes).padStart(2, '0')} na semana`;
}

export function patternLabel(days: DayPlan[]): string {
  const offs = [...days.filter((day) => !day.works && day.weekday === 6), ...days.filter((day) => !day.works && day.weekday !== 6)].map((day) => SHORT[day.weekday]);
  const works = days.filter((day) => day.works);
  if (works.length === 6 && offs.length === 1 && offs[0] === 'Dom') return 'Seg a Sáb, folga Dom';
  if (!offs.length) return 'Trabalha todos os dias';
  return `Folga ${offs.join(' + ')}`;
}

export function proposePlan(employee: Employee, indexInGroup: number): DayPlan[] {
  const source = employee.today?.length === 7 ? employee.today : emptyWeek();
  const monday = mondayOf(todayISO());
  const off = offWeekday(indexInGroup, monday, groupPhase(employee.sectorId, employee.period));
  const sundayWorks = employee.sundayMode === 'sempre';
  const offs = new Set<number>([off]);
  if (sundayWorks) offs.add((off + 1) % 6);
  return source.map((day) => {
    if (day.weekday === 6) {
      return sundayWorks
        ? { ...day, works: true, start: '14:30', end: '19:30', breakMin: 0 }
        : { ...day, works: false };
    }
    if (offs.has(day.weekday)) return { ...day, works: false };
    return { ...day, works: source[day.weekday]?.works !== false };
  });
}

export function applyPlanToEmployee(employee: Employee, plan: DayPlan[]): Employee {
  const workDays = plan.filter((day) => day.weekday < 6 && day.works).map((day) => day.weekday);
  const off = plan.find((day) => day.weekday < 6 && !day.works)?.weekday ?? null;
  return {
    ...employee,
    plan,
    usePlan: true,
    customHours: true,
    hours: plan.map((day) => ({ weekday: day.weekday, start: day.start, end: day.end, breakMin: day.breakMin, toConfirm: false })),
    daysPerWeek: workDays.length,
    weeklyHours: Math.round((minutesOf(plan) / 60) * 100) / 100,
    workDays,
    followShop: false,
    dayOffMode: 'fixa',
    fixedDayOff: off,
    sundayMode: plan[6]?.works ? 'sempre' : employee.sundayMode === 'sempre' ? 'nao' : employee.sundayMode,
  };
}

export function applyTodayToEmployee(employee: Employee, today: DayPlan[]): Employee {
  const workDays = today.filter((day) => day.weekday < 6 && day.works).map((day) => day.weekday);
  return {
    ...employee,
    today,
    customHours: true,
    hours: today.map((day) => ({ weekday: day.weekday, start: day.start, end: day.end, breakMin: day.breakMin, toConfirm: false })),
    daysPerWeek: Math.max(workDays.length, 1),
    weeklyHours: Math.round((minutesOf(today) / 60) * 100) / 100,
    workDays,
    followShop: workDays.length >= 6,
  };
}

export function planGapLines(db: Database): string[] {
  const lines: string[] = [];
  for (const sector of db.sectors) {
    for (const kind of ['manha', 'tarde'] as const) {
      for (const weekday of db.settings.openWeekdays) {
        const need = db.needs.find((item) => item.sectorId === sector.id && item.kind === kind && item.weekday === weekday)?.count ?? 0;
        if (need <= 0) continue;
        const have = db.employees.filter((employee) => employee.active && employee.sectorId === sector.id && employee.period === kind && employee.plan?.[weekday]?.works).length;
        const missing = need - have;
        if (missing > 0) {
          const when = kind === 'manha' ? 'manhã' : 'tarde';
          lines.push(missing === 1
            ? `Falta 1 pessoa de ${sector.name} na ${when} de ${LONG[weekday]}`
            : `Faltam ${missing} pessoas de ${sector.name} na ${when} de ${LONG[weekday]}`);
        }
      }
    }
  }
  return lines;
}

export function ensurePlans(employee: Employee): Employee {
  const today = employee.today?.length === 7 ? employee.today : emptyWeek();
  const plan = employee.plan?.length === 7 ? employee.plan : today.map((day) => ({ ...day, works: day.weekday !== 6 && day.weekday !== 2 }));
  return { ...employee, today, plan, usePlan: employee.usePlan ?? false };
}
