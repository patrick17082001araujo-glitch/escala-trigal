import { describe, expect, it } from 'vitest';
import { createSeededDatabase, emptyDatabase, exampleDatabase } from '../data/seed';
import { addDays, mondayOf, weekdayMon0 } from './dates';
import { markAbsence } from './edits';
import { withGenerated } from './generate';
import { coverageReport } from './coverage';
import { scenarioCost } from './coverage';
import {
  alertsOn,
  exceedsConsecutive,
  hourAlertText,
  longestStreak,
  restIsShort,
  weekWorkedMinutes,
} from './rules';
import { restMinutes, workedMinutes } from './time';
import type { Slot } from '../types';

const settings = emptyDatabase().settings;

describe('descanso de 11 horas', () => {
  it('conta 10h30 entre a tarde e a manhã seguinte', () => {
    const minutes = restMinutes('2026-12-08', '19:30', '2026-12-09', '06:00');
    expect(minutes).toBe(10.5 * 60);
    expect(restIsShort(minutes, settings)).toBe(true);
  });

  it('aceita 11h30 do sábado de manhã e 11 horas exatas', () => {
    const saturday = restMinutes('2026-12-11', '19:30', '2026-12-12', '07:00');
    expect(saturday).toBe(11.5 * 60);
    expect(restIsShort(saturday, settings)).toBe(false);
    const exact = restMinutes('2026-12-11', '20:00', '2026-12-12', '07:00');
    expect(exact).toBe(11 * 60);
    expect(restIsShort(exact, settings)).toBe(false);
  });

  it('recusa a produção da tarde seguida da produção da manhã', () => {
    const minutes = restMinutes('2026-12-08', '20:00', '2026-12-09', '05:00');
    expect(minutes).toBe(9 * 60);
    expect(restIsShort(minutes, settings)).toBe(true);
  });

  it('aceita a produção da manhã no dia seguinte', () => {
    const minutes = restMinutes('2026-12-08', '14:00', '2026-12-09', '05:00');
    expect(minutes).toBe(15 * 60);
    expect(restIsShort(minutes, settings)).toBe(false);
  });
});

describe('dias seguidos', () => {
  it('permite 6 dias e recusa o 7º', () => {
    const six = ['2026-12-07', '2026-12-08', '2026-12-09', '2026-12-10', '2026-12-11', '2026-12-12'];
    expect(longestStreak(six)).toBe(6);
    expect(exceedsConsecutive(six, 6)).toBe(false);
    const seven = six.concat('2026-12-13');
    expect(longestStreak(seven)).toBe(7);
    expect(exceedsConsecutive(seven, 6)).toBe(true);
  });

  it('o domingo sem trabalho quebra a sequência', () => {
    const dates = ['2026-12-07', '2026-12-08', '2026-12-09', '2026-12-10', '2026-12-11', '2026-12-12', '2026-12-14'];
    expect(longestStreak(dates)).toBe(6);
  });
});

describe('horas na semana', () => {
  it('avisa acima de 42 e usa o limite antigo de 44', () => {
    expect(hourAlertText('Padeiro 1', 40 * 60, settings)).toBeNull();
    expect(hourAlertText('Padeiro 1', 43 * 60, settings)).toBe('Padeiro 1 passou de 42 horas nesta semana.');
    expect(hourAlertText('Padeiro 1', 45 * 60, settings)).toContain('44 horas');
  });

  it('soma só os dias da mesma semana', () => {
    const slots: Slot[] = [
      { employeeId: 'padeiro-1', date: '2026-12-07', kind: 'work', start: '05:00', end: '14:00', breakMin: 60, manual: false },
      { employeeId: 'padeiro-1', date: '2026-12-14', kind: 'work', start: '05:00', end: '14:00', breakMin: 60, manual: false },
    ];
    expect(weekWorkedMinutes(slots, 'padeiro-1', '2026-12-07')).toBe(8 * 60);
  });
});

describe('escala gerada', () => {
  const db = createSeededDatabase(new Date(2026, 11, 8));

  it('dá a folga da semana e separa o domingo extra, sem estourar as regras', () => {
    const fullWeeks = ['2026-12-07', '2026-12-14', '2026-12-21'];
    for (const monday of fullWeeks) {
      for (const employee of db.employees) {
        const days = Array.from({ length: 6 }, (_, index) => addDays(monday, index));
        const sunday = addDays(monday, 6);
        const workedSunday = db.slots.some((slot) => slot.employeeId === employee.id && slot.date === sunday && slot.kind === 'extra');
        const work = days.filter((date) => db.slots.some((slot) => slot.employeeId === employee.id && slot.date === date && slot.kind === 'work'));
        const off = days.filter((date) => db.slots.some((slot) => slot.employeeId === employee.id && slot.date === date && slot.kind === 'folga'));
        expect(work.length + off.length).toBe(6);
        if (workedSunday) expect(off.length).toBeGreaterThanOrEqual(2);
        else expect(off.length).toBeGreaterThanOrEqual(1);
        expect(db.slots.some((slot) => slot.employeeId === employee.id && slot.date === sunday && slot.kind === 'work')).toBe(false);
        expect(weekWorkedMinutes(db.slots, employee.id, monday)).toBeLessThanOrEqual(employee.weeklyHours * 60 + (workedSunday ? 5 * 60 : 0));
        expect(weekWorkedMinutes(db.slots, employee.id, monday)).toBeLessThanOrEqual(42 * 60);
      }
    }

    const workDates = new Map<string, string[]>();
    for (const slot of db.slots) {
      if (slot.kind !== 'work' && slot.kind !== 'extra') continue;
      const list = workDates.get(slot.employeeId) ?? [];
      list.push(slot.date);
      workDates.set(slot.employeeId, list);
    }
    for (const dates of workDates.values()) {
      expect(exceedsConsecutive(dates, 6)).toBe(false);
    }

    for (const employee of db.employees) {
      const works = db.slots
        .filter((slot) => slot.employeeId === employee.id && slot.kind === 'work')
        .sort((a, b) => a.date.localeCompare(b.date));
      for (let index = 1; index < works.length; index += 1) {
        const rest = restMinutes(works[index - 1].date, works[index - 1].end!, works[index].date, works[index].start!);
        expect(rest).toBeGreaterThanOrEqual(11 * 60);
      }
    }
  });

  it('revez a folga e não tira as duas pessoas no mesmo dia', () => {
    const first = mondayOf('2026-12-08');
    const offOf = (id: string, monday: string) => {
      const slot = db.slots.find(
        (item) => item.employeeId === id && item.kind === 'folga' && item.date >= monday && item.date <= addDays(monday, 5),
      );
      return slot ? weekdayMon0(slot.date) : null;
    };
    expect(offOf('padeiro-1', first)).not.toBe(offOf('padeiro-2', first));
    expect(offOf('padeiro-1', addDays(first, 7))).toBe(((offOf('padeiro-1', first) ?? 0) + 1) % 6);
  });

  it('conta 8 horas na produção, com a pausa, e 6 horas no balcão', () => {
    const baker = db.slots.find((slot) => slot.employeeId === 'padeiro-1' && slot.kind === 'work')!;
    expect(workedMinutes(baker.start!, baker.end!, baker.breakMin!)).toBe(8 * 60);
    expect(baker.toConfirm).toBe(true);
    const cashier = db.slots.find((slot) => slot.employeeId === 'caixa-1' && slot.kind === 'work' && weekdayMon0(slot.date) < 5)!;
    expect(cashier.start).toBe('06:00');
    expect(cashier.end).toBe('12:00');
    const saturday = db.slots.find((slot) => slot.employeeId === 'caixa-1' && slot.kind === 'work' && weekdayMon0(slot.date) === 5);
    if (saturday) {
      expect(saturday.start).toBe('06:00');
      expect(saturday.end).toBe('12:00');
    }
  });

  it('avisa quem trabalhou no domingo sem duas folgas', () => {
    const base = emptyDatabase();
    const example = createSeededDatabase(new Date(2026, 11, 8));
    base.sectors = example.sectors;
    base.shifts = example.shifts;
    base.needs = example.needs;
    base.settings = example.settings;
    base.employees = example.employees.filter((employee) => employee.id === 'caixa-1').map((employee) => ({ ...employee, sundayMode: 'sempre' as const }));
    const db = withGenerated({ ...base, slots: [] }, '2026-12-07', '2026-12-13');
    const extra = db.slots.find((slot) => slot.employeeId === 'caixa-1' && slot.kind === 'extra');
    expect(extra?.start).toBe('14:30');
    expect(extra?.end).toBe('19:30');
    const offs = db.slots.filter((slot) => slot.employeeId === 'caixa-1' && slot.kind === 'folga' && slot.date <= '2026-12-12');
    expect(offs.length).toBeGreaterThanOrEqual(2);
    const texts = alertsOn(db, '2026-12-13').map((alert) => alert.text);
    expect(texts.some((text) => text.includes('trabalhou no domingo'))).toBe(false);
  });

  it('mostra a falta quando a única pessoa da função está de folga', () => {
    const off = db.slots.find((slot) => slot.employeeId === 'caixa-1' && slot.kind === 'folga');
    expect(off).toBeTruthy();
    const texts = alertsOn(db, off!.date).map((alert) => alert.text);
    expect(texts).toContain('Falta 1 pessoa de Caixa de manhã');
  });
});

describe('meio período cobre o buraco', () => {
  it('coloca a pessoa extra no dia de folga do caixa', () => {
    const base = emptyDatabase();
    const sample = createSeededDatabase(new Date(2026, 11, 8));
    base.sectors = sample.sectors;
    base.shifts = sample.shifts;
    base.needs = sample.needs;
    base.settings = sample.settings;
    base.employees = sample.employees.filter((employee) => employee.id === 'caixa-1');
    base.employees.push({
      ...sample.employees.find((employee) => employee.id === 'caixa-1')!,
      id: 'caixa-extra',
      name: 'Caixa extra',
      weeklyHours: 12,
      daysPerWeek: 2,
      example: false,
      sundayMode: 'nao',
    });
    const db = withGenerated(base, '2026-12-07', '2026-12-13');
    const off = db.slots.find((slot) => slot.employeeId === 'caixa-1' && slot.kind === 'folga')!;
    const cover = db.slots.find((slot) => slot.employeeId === 'caixa-extra' && slot.date === off.date && slot.kind === 'work');
    expect(cover?.start).toBe('06:00');
    for (let index = 0; index < 6; index += 1) {
      const date = addDays('2026-12-07', index);
      const count = db.slots.filter((slot) => slot.date === date && slot.kind === 'work' && slot.period === 'manha' && slot.employeeId.startsWith('caixa')).length;
      expect(count).toBeGreaterThanOrEqual(1);
    }
  });
});

describe('cobertura da equipe real', () => {
  const rows = coverageReport(exampleDatabase());
  const row = (sectorId: string, kind: string) => rows.find((item) => item.sectorId === sectorId && item.kind === kind)!;

  it('mostra os dias e as horas que faltam para fechar a semana', () => {
    expect(row('producao', 'manha')).toMatchObject({ daysNeeded: 12, daysAvailable: 10, gapDays: 2, gapHours: 16, extraFullTime: 1 });
    expect(row('producao', 'tarde')).toMatchObject({ gapDays: 1, gapHours: 8, extraFullTime: 1 });
    expect(row('confeitaria', 'manha').gapDays).toBe(1);
    expect(row('confeitaria', 'tarde').gapHours).toBe(8);
    expect(row('salgados', 'tarde')).toMatchObject({ gapDays: 1, gapHours: 6 });
    expect(row('caixa', 'manha').gapHours).toBe(6);
    expect(row('caixa', 'tarde').gapDays).toBe(1);
    expect(row('balcao', 'manha')).toMatchObject({ daysNeeded: 12, daysAvailable: 10, gapDays: 2, gapHours: 12 });
    expect(row('balcao', 'tarde')).toMatchObject({ daysNeeded: 18, daysAvailable: 15, gapDays: 3, gapHours: 18 });
    expect(row('limpeza', 'manha')).toMatchObject({ gapDays: 1, gapHours: 6, extraFullTime: 1 });
  });
});

describe('custos', () => {
  it('usa salário vezes 1,29', () => {
    expect(scenarioCost([{ salary: 1975, count: 2 }], 1.29)).toBe(5095.5);
    expect(scenarioCost([{ salary: 1410.71, count: 1 }, { salary: 564.29, count: 1 }], 1.29)).toBe(2547.75);
  });
});

describe('troca manual', () => {
  it('não apaga uma folga marcada à mão', () => {
    const db = createSeededDatabase(new Date(2026, 11, 8));
    db.slots = db.slots.map((slot) =>
      slot.employeeId === 'padeiro-1' && slot.date === '2026-12-08'
        ? { employeeId: 'padeiro-1', date: '2026-12-08', kind: 'folga', manual: true }
        : slot,
    );
    const again = withGenerated(db, '2026-12-01', '2026-12-31');
    const kept = again.slots.find((slot) => slot.employeeId === 'padeiro-1' && slot.date === '2026-12-08');
    expect(kept).toMatchObject({ kind: 'folga', manual: true });
    expect(again.slots.filter((slot) => slot.employeeId === 'padeiro-1' && slot.date === '2026-12-08')).toHaveLength(1);
  });

  it('avisa quando a cobertura não deixa 11 horas de descanso', () => {
    const db = exampleDatabase();
    db.slots = [
      { employeeId: 'padeiro-3', date: '2026-12-08', kind: 'work', period: 'tarde', start: '11:00', end: '20:00', breakMin: 60, manual: false },
      { employeeId: 'padeiro-2', date: '2026-12-09', kind: 'work', period: 'manha', start: '05:00', end: '14:00', breakMin: 60, manual: false },
    ];
    const result = markAbsence(db, '2026-12-09', 'padeiro-2', 'padeiro-3');
    expect(result.warnings.some((warning) => warning.includes('precisa descansar 11 horas'))).toBe(true);
    expect(result.db.slots.some((slot) => slot.employeeId === 'padeiro-2' && slot.date === '2026-12-09' && slot.kind === 'folga' && slot.manual)).toBe(true);
    const cover = result.db.slots.find((slot) => slot.employeeId === 'padeiro-3' && slot.date === '2026-12-09');
    expect(cover?.kind).toBe('work');
    expect(cover?.start).toBe('05:00');
  });
});
