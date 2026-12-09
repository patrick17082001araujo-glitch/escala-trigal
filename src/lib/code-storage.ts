const CODE_KEY = 'trigal-escala-codigo';
const DEVICE_KEY = 'trigal-escala-aparelho';
const SYNCED_PREFIX = 'trigal-escala-sincronizado-';
export const BACKUP_KEY = 'trigal-escala-antes-da-nuvem';

export function loadCode(): string | null {
  try {
    return localStorage.getItem(CODE_KEY);
  } catch {
    return null;
  }
}

export function saveCode(code: string): void {
  localStorage.setItem(CODE_KEY, code);
}

export function clearCode(): void {
  const code = loadCode();
  localStorage.removeItem(CODE_KEY);
  if (code) localStorage.removeItem(SYNCED_PREFIX + code);
}

export function deviceId(): string {
  try {
    let id = localStorage.getItem(DEVICE_KEY);
    if (!id) {
      id = `cel-${Math.random().toString(36).slice(2, 10)}`;
      localStorage.setItem(DEVICE_KEY, id);
    }
    return id;
  } catch {
    return 'cel-sem-memoria';
  }
}

export function wasSynced(code: string): boolean {
  try {
    return localStorage.getItem(SYNCED_PREFIX + code) === '1';
  } catch {
    return false;
  }
}

export function markSynced(code: string): void {
  try {
    localStorage.setItem(SYNCED_PREFIX + code, '1');
  } catch {
    /* sem espaço: tudo bem */
  }
}

export function saveLocalBackup(json: string): void {
  try {
    localStorage.setItem(BACKUP_KEY, json);
  } catch {
    /* sem espaço: tudo bem */
  }
}

export function loadLocalBackup(): string | null {
  try {
    return localStorage.getItem(BACKUP_KEY);
  } catch {
    return null;
  }
}

/** Marca que este celular tem mudança que ainda não chegou na nuvem (sobrevive a fechar o app). */
const UNSENT_PREFIX = 'trigal-escala-nao-enviado-';

export function markUnsent(code: string): void {
  try {
    localStorage.setItem(UNSENT_PREFIX + code, '1');
  } catch {
    // sem espaço: segue sem a marca
  }
}

export function clearUnsent(code: string): void {
  try {
    localStorage.removeItem(UNSENT_PREFIX + code);
  } catch {
    // ignora
  }
}

export function hasUnsent(code: string): boolean {
  try {
    return localStorage.getItem(UNSENT_PREFIX + code) === '1';
  } catch {
    return false;
  }
}
