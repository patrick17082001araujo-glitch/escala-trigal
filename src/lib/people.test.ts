import { describe, expect, it } from 'vitest';
import { exampleDatabase } from '../data/seed';
import type { Database } from '../types';
import { captureRemoved, removePerson, restorePerson, updatePersonDetails } from './people';
import { decideFirstConnect } from './sync-logic';
import { monthCsv } from './xlsx';

function withSlots(db: Database): Database {
  const [a, b] = db.employees;
  return {
    ...db,
    slots: [
      { employeeId: a.id, date: '2026-12-07', kind: 'work', manual: false },
      { employeeId: b.id, date: '2026-12-07', kind: 'folga', manual: true },
      { employeeId: a.id, date: '2026-12-08', kind: 'folga', manual: true },
      { employeeId: b.id, date: '2026-12-08', kind: 'work', manual: false },
    ],
  };
}

describe('mudar nome', () => {
  it('muda o nome e o setor da pessoa e não mexe nas outras', () => {
    const db = exampleDatabase();
    const person = db.employees[0];
    const other = db.sectors.find((s) => s.id !== person.sectorId) ?? db.sectors[0];
    const next = updatePersonDetails(db, person.id, { name: '  Maria do Pão ', sectorId: other.id, period: 'tarde' });
    const changed = next.employees.find((e) => e.id === person.id)!;
    expect(changed.name).toBe('Maria do Pão');
    expect(changed.sectorId).toBe(other.id);
    expect(changed.period).toBe('tarde');
    expect(next.employees.slice(1)).toEqual(db.employees.slice(1));
  });

  it('o nome novo aparece na planilha do mês', () => {
    const db = exampleDatabase();
    const person = db.employees[0];
    const next = updatePersonDetails(db, person.id, { name: 'Joana Nova', sectorId: person.sectorId, period: person.period });
    const csv = monthCsv(next, 2026, 12);
    expect(csv).toContain('Joana Nova');
  });

  it('nome vazio não apaga o nome', () => {
    const db = exampleDatabase();
    const person = db.employees[0];
    expect(updatePersonDetails(db, person.id, { name: '   ', sectorId: person.sectorId, period: person.period })).toBe(db);
  });
});

describe('excluir pessoa', () => {
  it('tira a pessoa e os dias dela da escala, e mantém os das outras', () => {
    const db = withSlots(exampleDatabase());
    const target = db.employees[0];
    const next = removePerson(db, target.id);
    expect(next.employees.some((e) => e.id === target.id)).toBe(false);
    expect(next.slots.some((s) => s.employeeId === target.id)).toBe(false);
    expect(next.slots.length).toBe(2);
    expect(next.employees.length).toBe(db.employees.length - 1);
  });

  it('desfazer põe a pessoa e os dias dela de volta no lugar', () => {
    const db = withSlots(exampleDatabase());
    const target = db.employees[1];
    const removed = captureRemoved(db, target.id)!;
    const next = removePerson(db, target.id);
    const back = restorePerson(next, removed);
    expect(back.employees).toEqual(db.employees);
    expect(back.slots).toEqual(db.slots);
  });

  it('desfazer duas vezes não duplica', () => {
    const db = withSlots(exampleDatabase());
    const removed = captureRemoved(db, db.employees[0].id)!;
    const back = restorePerson(restorePerson(removePerson(db, db.employees[0].id), removed), removed);
    expect(back.employees.length).toBe(db.employees.length);
  });
});

describe('sincronização depois de mudar ou excluir', () => {
  it('um celular novo recebe a exclusão feita na nuvem', () => {
    const cloud = removePerson(exampleDatabase(), exampleDatabase().employees[0].id);
    const local = exampleDatabase();
    expect(decideFirstConnect(local, cloud, false)).toBe('use-cloud-backup');
  });

  it('a exclusão não volta: celular já sincronizado usa a nuvem sem a pessoa', () => {
    const full = exampleDatabase();
    const cloud = removePerson(full, full.employees[0].id);
    expect(decideFirstConnect(full, cloud, true)).toBe('use-cloud');
  });
});
