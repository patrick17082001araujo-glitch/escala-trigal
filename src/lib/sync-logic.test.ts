import { describe, expect, it } from 'vitest';
import { emptyDatabase, exampleDatabase } from '../data/seed';
import {
  codeProblem,
  decideFirstConnect,
  hasContent,
  isValidCode,
  linkFor,
  normalizeCode,
  parseCloudData,
  readCodeHash,
  statusInfo,
} from './sync-logic';

describe('código da padaria', () => {
  it('lê o código do endereço', () => {
    expect(readCodeHash('#codigo=trigal-abcdefghij')).toBe('trigal-abcdefghij');
    expect(readCodeHash('#codigo=%20Trigal-ABCDEFGHIJ%20')).toBe('trigal-abcdefghij');
  });

  it('ignora endereços sem código bom', () => {
    expect(readCodeHash('')).toBeNull();
    expect(readCodeHash('#ver=abc')).toBeNull();
    expect(readCodeHash('#codigo=')).toBeNull();
    expect(readCodeHash('#codigo=curto')).toBeNull();
    expect(readCodeHash('#codigo=abc%ZZ')).toBeNull();
    expect(readCodeHash('#codigo=trigal/../outro-caminho')).toBeNull();
  });

  it('exige 12 caracteres e só letras, números, traço e sublinhado', () => {
    expect(isValidCode('a'.repeat(11))).toBe(false);
    expect(isValidCode('a'.repeat(12))).toBe(true);
    expect(isValidCode('abc def ghijk')).toBe(false);
    expect(isValidCode('abc/def/ghijk')).toBe(false);
    expect(normalizeCode('  Trigal -  X1 ')).toBe('trigal-x1');
  });

  it('explica o problema em palavras simples', () => {
    expect(codeProblem('')).toMatch(/Escreva/);
    expect(codeProblem('curto')).toMatch(/pelo menos 12/);
    expect(codeProblem('abc@defghijklm')).toMatch(/só tem letras/);
    expect(codeProblem('trigal-abcdefghij')).toBeNull();
  });

  it('monta o link para outro celular', () => {
    expect(linkFor('trigal-abcdefghij', 'https://x.github.io/escala-trigal/?a=1#velho')).toBe('https://x.github.io/escala-trigal/#codigo=trigal-abcdefghij');
    expect(readCodeHash(new URL(linkFor('trigal-abcdefghij', 'https://x.github.io/escala-trigal/')).hash)).toBe('trigal-abcdefghij');
  });
});

describe('primeira conexão com a nuvem', () => {
  const cheio = exampleDatabase();
  const vazio = emptyDatabase();

  it('sobe os dados do celular quando a nuvem está vazia', () => {
    expect(decideFirstConnect(cheio, null, false)).toBe('upload');
    expect(decideFirstConnect(vazio, null, false)).toBe('wait');
    expect(decideFirstConnect(null, null, false)).toBe('wait');
  });

  it('usa a nuvem quando o celular está vazio', () => {
    expect(decideFirstConnect(vazio, cheio, false)).toBe('use-cloud');
  });

  it('não faz nada quando são iguais', () => {
    expect(decideFirstConnect(cheio, structuredClone(cheio), false)).toBe('same');
  });

  it('prefere a nuvem, mas guarda cópia do celular, quando são diferentes', () => {
    const outro = { ...structuredClone(cheio), employees: cheio.employees.slice(1) };
    expect(decideFirstConnect(cheio, outro, false)).toBe('use-cloud-backup');
  });

  it('em um celular que já sincronizou, a nuvem manda sem cópia', () => {
    const outro = { ...structuredClone(cheio), employees: cheio.employees.slice(1) };
    expect(decideFirstConnect(cheio, outro, true)).toBe('use-cloud');
  });

  it('sabe se há algo para guardar', () => {
    expect(hasContent(vazio)).toBe(false);
    expect(hasContent(cheio)).toBe(true);
    expect(hasContent(null)).toBe(false);
  });
});

describe('dados da nuvem', () => {
  it('lê o estado guardado', () => {
    const db = exampleDatabase();
    expect(parseCloudData(JSON.stringify(db))?.employees.length).toBe(db.employees.length);
  });

  it('recusa lixo', () => {
    expect(parseCloudData(null)).toBeNull();
    expect(parseCloudData('')).toBeNull();
    expect(parseCloudData('{')).toBeNull();
    expect(parseCloudData('{"version":1}')).toBeNull();
    expect(parseCloudData('{"version":2,"employees":[],"sectors":[],"slots":[]}')).toBeNull();
  });
});

describe('linha de estado', () => {
  const base = { online: true, pending: false, error: false, connected: true };
  it('usa as palavras combinadas', () => {
    expect(statusInfo(base).text).toBe('Salvo na nuvem ✓');
    expect(statusInfo({ ...base, online: false, pending: true }).text).toBe('Sem internet: salvo no celular, envia quando voltar');
    expect(statusInfo({ ...base, error: true }).text).toBe('Erro ao salvar');
    expect(statusInfo({ ...base, pending: true }).status).toBe('salvando');
    expect(statusInfo({ ...base, connected: false }).status).toBe('conectando');
  });
});
