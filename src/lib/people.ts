import type { Database, Employee, Period } from '../types';
import { minutesOf } from './weekplan';

export interface PersonDetails {
  name: string;
  sectorId: string;
  period: Period;
}

/** Muda o nome, o setor e o período (manhã/tarde) de uma pessoa. O nome muda em todas as telas porque todas leem daqui. */
export function updatePersonDetails(db: Database, id: string, details: PersonDetails): Database {
  const name = details.name.trim();
  if (!name) return db;
  return {
    ...db,
    employees: db.employees.map((employee) => {
      if (employee.id !== id) return employee;
      const shift = db.shifts.find((item) => item.sectorId === details.sectorId && item.kind === details.period)
        ?? db.shifts.find((item) => item.sectorId === details.sectorId);
      const next: Employee = {
        ...employee,
        name,
        sectorId: details.sectorId,
        period: details.period,
        shiftId: shift?.id ?? employee.shiftId,
        example: employee.example && name === employee.name,
      };
      return next;
    }),
  };
}

/** Tira a pessoa e tudo o que é dela: os dias marcados na escala da semana/mês. Os horários dela e a escala 5x2 ficam dentro da própria pessoa. */
export function removePerson(db: Database, id: string): Database {
  return {
    ...db,
    employees: db.employees.filter((employee) => employee.id !== id),
    slots: db.slots.filter((slot) => slot.employeeId !== id),
  };
}

export interface RemovedPerson {
  employee: Employee;
  index: number;
  /** Dias da escala que eram dela, com a posição original. */
  slots: { index: number; slot: Database['slots'][number] }[];
}

export function captureRemoved(db: Database, id: string): RemovedPerson | null {
  const index = db.employees.findIndex((employee) => employee.id === id);
  if (index < 0) return null;
  const slots = db.slots
    .map((slot, slotIndex) => ({ index: slotIndex, slot }))
    .filter((item) => item.slot.employeeId === id);
  return { employee: db.employees[index], index, slots };
}

/** Desfaz a exclusão: põe a pessoa e os dias dela de volta no lugar. */
export function restorePerson(db: Database, removed: RemovedPerson): Database {
  if (db.employees.some((employee) => employee.id === removed.employee.id)) return db;
  const employees = db.employees.slice();
  employees.splice(Math.min(removed.index, employees.length), 0, removed.employee);
  const slots = db.slots.slice();
  for (const item of removed.slots) {
    const already = slots.some((slot) => slot.employeeId === item.slot.employeeId && slot.date === item.slot.date);
    if (!already) slots.splice(Math.min(item.index, slots.length), 0, item.slot);
  }
  return { ...db, employees, slots };
}

/** As horas que a pessoa trabalha por semana, pelo que está marcado em "Como é hoje". */
export function weeklyHoursOf(employee: Employee): number {
  return Math.round((minutesOf(employee.today) / 60) * 100) / 100;
}
