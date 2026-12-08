import { compressToEncodedURIComponent, decompressFromEncodedURIComponent } from 'lz-string';
import type { Database, Period, ShiftKind } from '../types';
import { defaultSettings } from '../data/seed';
import { eachDate } from './dates';

export interface SharePayload {
  v: 2;
  employees: { id: string; name: string; sectorId: string; sector: string; shiftId: string; period: Period }[];
  slots: { e: string; d: string; k: 'w' | 'f' | 'x'; p?: Period; s?: string; t?: string; b?: number; c?: 1 }[];
  needs: { s: string; k: ShiftKind; w: number; n: number }[];
}

export function payloadFrom(db: Database, from: string, to: string): SharePayload {
  const dates = new Set(eachDate(from, to));
  const used = new Set<string>();
  const slots = db.slots
    .filter((slot) => dates.has(slot.date))
    .map((slot) => {
      used.add(slot.employeeId);
      return {
        e: slot.employeeId,
        d: slot.date,
        k: slot.kind === 'work' ? 'w' as const : slot.kind === 'extra' ? 'x' as const : 'f' as const,
        p: slot.period,
        s: slot.start,
        t: slot.end,
        b: slot.breakMin,
        c: slot.toConfirm ? 1 as const : undefined,
      };
    });
  return {
    v: 2,
    employees: db.employees
      .filter((employee) => employee.active || used.has(employee.id))
      .map((employee) => ({
        id: employee.id,
        name: employee.name,
        sectorId: employee.sectorId,
        sector: db.sectors.find((sector) => sector.id === employee.sectorId)?.name ?? '',
        shiftId: employee.shiftId,
        period: employee.period,
      })),
    slots,
    needs: db.needs.map((need) => ({ s: need.sectorId, k: need.kind, w: need.weekday, n: need.count })),
  };
}

export function databaseFrom(payload: SharePayload): Database {
  const sectors = [...new Map(payload.employees.map((employee) => [employee.sectorId, { id: employee.sectorId, name: employee.sector }])).values()];
  return {
    version: 2,
    sectors,
    shifts: [],
    employees: payload.employees.map((employee) => ({
      id: employee.id,
      name: employee.name,
      sectorId: employee.sectorId,
      shiftId: employee.shiftId,
      period: employee.period,
      weeklyHours: 0,
      daysPerWeek: 5,
      active: true,
      example: false,
      dayOffMode: 'gira' as const,
      fixedDayOff: null,
      followShop: true,
      workDays: [],
      customHours: false,
      hours: [],
      sundayMode: 'nao' as const,
      today: [],
      plan: [],
      usePlan: false,
    })),
    needs: payload.needs.map((need) => ({ sectorId: need.s, kind: need.k, weekday: need.w, count: need.n })),
    slots: payload.slots.map((slot) => ({
      employeeId: slot.e,
      date: slot.d,
      kind: slot.k === 'w' ? 'work' : slot.k === 'x' ? 'extra' : 'folga',
      period: slot.p,
      start: slot.s,
      end: slot.t,
      breakMin: slot.b,
      toConfirm: slot.c === 1,
      manual: true,
    })),
    scenarios: [],
    settings: defaultSettings(),
  };
}

export function encodePayload(payload: SharePayload): string {
  return compressToEncodedURIComponent(JSON.stringify(payload));
}

export function decodePayload(encoded: string): SharePayload | null {
  try {
    const json = decompressFromEncodedURIComponent(encoded);
    if (!json) return null;
    const data = JSON.parse(json) as SharePayload;
    if (data?.v !== 2 || !Array.isArray(data.employees) || !Array.isArray(data.slots)) return null;
    return data;
  } catch {
    return null;
  }
}

export function readShareHash(hash: string): SharePayload | null {
  if (!hash.startsWith('#ver=')) return null;
  return decodePayload(hash.slice(5));
}

export function shareUrl(payload: SharePayload): string {
  const url = new URL(location.href);
  url.search = '';
  url.hash = `ver=${encodePayload(payload)}`;
  return url.toString();
}
