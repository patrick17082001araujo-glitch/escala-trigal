import { describe, expect, it } from 'vitest';
import { createSeededDatabase } from '../data/seed';
import { contrastRatio } from './contrast';
import { monthBounds } from './dates';
import { schedulePdf } from './pdf';
import { databaseFrom, decodePayload, encodePayload, payloadFrom } from './share';
import { monthCsv, monthXlsx } from './xlsx';

describe('planilha e pdf', () => {
  const db = createSeededDatabase(new Date(2026, 11, 8));

  it('grava o mês em CSV e XLSX com folgas', () => {
    const csv = monthCsv(db, 2026, 12);
    expect(csv.charCodeAt(0)).toBe(0xfeff);
    expect(csv).toContain('Padeiro 1');
    expect(csv).toContain('Folga');
    expect(csv).toContain('Dias de folga');
    const xlsx = monthXlsx(db, 2026, 12);
    const text = new TextDecoder().decode(xlsx);
    expect(text).toContain('Padeiro 1');
    expect(text).toContain('sheet1.xml');
    expect(text).toContain('Folgas');
  });

  it('gera um PDF legível', () => {
    const { from } = monthBounds(2026, 12);
    const pdf = schedulePdf(db, from, from, 'Escala de teste');
    const header = new TextDecoder().decode(pdf.slice(0, 8));
    expect(header).toBe('%PDF-1.4');
    const body = new TextDecoder('latin1').decode(pdf);
    expect(body).toContain('Padeiro');
    expect(body).toContain('%%EOF');
  });
});

describe('link somente leitura', () => {
  it('ida e volta preserva nomes e horários', () => {
    const db = createSeededDatabase(new Date(2026, 11, 8));
    const payload = payloadFrom(db, '2026-12-07', '2026-12-13');
    const again = decodePayload(encodePayload(payload));
    expect(again?.employees.some((employee) => employee.name === 'Faxineira 1')).toBe(true);
    const view = databaseFrom(again!);
    const original = db.slots.find((slot) => slot.employeeId === 'faxineira-1' && slot.date === '2026-12-08');
    const copy = view.slots.find((slot) => slot.employeeId === 'faxineira-1' && slot.date === '2026-12-08');
    expect(copy?.kind).toBe(original?.kind);
    expect(copy?.start).toBe(original?.start);
  });
});

describe('contraste', () => {
  const pairs: [string, string][] = [
    ['#2C1810', '#FBF6EF'],
    ['#FFFFFF', '#9C341F'],
    ['#FFFFFF', '#075E54'],
    ['#FFFFFF', '#146C43'],
    ['#3E2418', '#F6D48A'],
    ['#6F1D14', '#F8D4CE'],
    ['#4A3024', '#FBF6EF'],
    ['#FFFFFF', '#3E2418'],
    ['#FFFFFF', '#6B3A1F'],
    ['#FFFFFF', '#7A3058'],
    ['#FFFFFF', '#6E3A0C'],
    ['#FFFFFF', '#1B4F38'],
    ['#FFFFFF', '#1E3A5F'],
    ['#FFFFFF', '#4E3568'],
  ];

  it('passa de 4,5:1', () => {
    for (const [ink, paper] of pairs) {
      expect(contrastRatio(ink, paper), `${ink} on ${paper}`).toBeGreaterThanOrEqual(4.5);
    }
  });
});
