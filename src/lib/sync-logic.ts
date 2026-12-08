import type { Database } from '../types';

/** O código tem de ter pelo menos 12 caracteres (as regras do Firestore exigem isso). */
export const MIN_CODE_LENGTH = 12;

/** Deixa o código do jeito certo: sem espaços e em letras minúsculas. */
export function normalizeCode(raw: string): string {
  return raw.trim().replace(/\s+/g, '').toLowerCase();
}

export function isValidCode(code: string): boolean {
  return code.length >= MIN_CODE_LENGTH && code.length <= 100 && /^[a-z0-9_-]+$/.test(code);
}

/** Lê "#codigo=..." do endereço. Devolve o código pronto, ou null se não houver um código bom. */
export function readCodeHash(hash: string): string | null {
  const match = /^#codigo=(.*)$/.exec(hash);
  if (!match) return null;
  let value = match[1];
  try {
    value = decodeURIComponent(value);
  } catch {
    return null;
  }
  const code = normalizeCode(value);
  return isValidCode(code) ? code : null;
}

export function codeProblem(raw: string): string | null {
  const code = normalizeCode(raw);
  if (!code) return 'Escreva o código da padaria.';
  if (code.length < MIN_CODE_LENGTH) return `O código tem pelo menos ${MIN_CODE_LENGTH} letras e números. Confira se está completo.`;
  if (!isValidCode(code)) return 'O código só tem letras, números e o traço (-).';
  return null;
}

export function linkFor(code: string, base: string): string {
  const url = new URL(base);
  url.search = '';
  url.hash = `codigo=${encodeURIComponent(code)}`;
  return url.toString();
}

/** O celular já tem alguma coisa que valha guardar? */
export function hasContent(db: Database | null): boolean {
  return !!db && (db.employees.length > 0 || db.sectors.length > 0 || db.slots.length > 0);
}

export function parseCloudData(json: string | null | undefined): Database | null {
  if (!json) return null;
  try {
    const data = JSON.parse(json) as Database;
    if (data?.version !== 2 || !Array.isArray(data.employees) || !Array.isArray(data.sectors) || !Array.isArray(data.slots) || !data.settings) return null;
    return data;
  } catch {
    return null;
  }
}

export type FirstConnect =
  /** Nada na nuvem e nada no celular: espera a primeira mudança. */
  | 'wait'
  /** Nada na nuvem, mas o celular tem dados: sobe como primeira versão. */
  | 'upload'
  /** Nuvem e celular iguais. */
  | 'same'
  /** Usa a nuvem. */
  | 'use-cloud'
  /** Usa a nuvem, mas guarda antes uma cópia do que estava no celular. */
  | 'use-cloud-backup';

/**
 * Decide o que fazer na primeira vez que este celular fala com a nuvem.
 * `synced` quer dizer que este celular já tinha sincronizado com este código antes.
 */
export function decideFirstConnect(local: Database | null, cloud: Database | null, synced: boolean): FirstConnect {
  if (!cloud) return hasContent(local) ? 'upload' : 'wait';
  if (synced) return 'use-cloud';
  if (!hasContent(local)) return 'use-cloud';
  if (JSON.stringify(local) === JSON.stringify(cloud)) return 'same';
  return 'use-cloud-backup';
}

export type SyncStatus = 'conectando' | 'salvo' | 'salvando' | 'offline' | 'erro';

export function statusInfo(input: { online: boolean; pending: boolean; error: boolean; connected: boolean }): { status: SyncStatus; text: string } {
  if (input.error) return { status: 'erro', text: 'Erro ao salvar' };
  if (!input.online) {
    return input.pending
      ? { status: 'offline', text: 'Sem internet: salvo no celular, envia quando voltar' }
      : { status: 'offline', text: 'Sem internet: mostrando o que está no celular' };
  }
  if (input.pending) return { status: 'salvando', text: 'Salvando…' };
  if (!input.connected) return { status: 'conectando', text: 'Conectando…' };
  return { status: 'salvo', text: 'Salvo na nuvem ✓' };
}
