import type { Database } from '../types';

const KEY = 'trigal-escala-v2';
const PHOTO_DB = 'trigal-escala';
const PHOTO_STORE = 'fotos';

export function loadDatabase(): Database | null {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return null;
    const data = JSON.parse(raw) as Database;
    if (data?.version !== 2 || !Array.isArray(data.employees) || !Array.isArray(data.sectors)) return null;
    return data;
  } catch {
    return null;
  }
}

export function saveDatabase(db: Database): void {
  localStorage.setItem(KEY, JSON.stringify(db));
}

function openPhotos(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(PHOTO_DB, 1);
    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(PHOTO_STORE)) db.createObjectStore(PHOTO_STORE);
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

export async function loadPhotos(): Promise<Record<string, string>> {
  try {
    const db = await openPhotos();
    return await new Promise((resolve, reject) => {
      const tx = db.transaction(PHOTO_STORE, 'readonly');
      const store = tx.objectStore(PHOTO_STORE);
      const request = store.getAllKeys();
      const values = store.getAll();
      request.onerror = () => reject(request.error);
      values.onerror = () => reject(values.error);
      tx.oncomplete = () => {
        const photos: Record<string, string> = {};
        const keys = request.result as IDBValidKey[];
        const list = values.result as string[];
        keys.forEach((key, index) => {
          photos[String(key)] = list[index];
        });
        resolve(photos);
      };
    });
  } catch {
    return {};
  }
}

export async function savePhoto(id: string, dataUrl: string): Promise<void> {
  const db = await openPhotos();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(PHOTO_STORE, 'readwrite');
    tx.objectStore(PHOTO_STORE).put(dataUrl, id);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

export async function deletePhoto(id: string): Promise<void> {
  const db = await openPhotos();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(PHOTO_STORE, 'readwrite');
    tx.objectStore(PHOTO_STORE).delete(id);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

export async function replacePhotos(photos: Record<string, string>): Promise<void> {
  const db = await openPhotos();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(PHOTO_STORE, 'readwrite');
    const store = tx.objectStore(PHOTO_STORE);
    store.clear();
    for (const [id, dataUrl] of Object.entries(photos)) store.put(dataUrl, id);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

export interface BackupFile extends Database {
  photos?: Record<string, string>;
}

export function isBackup(value: unknown): value is BackupFile {
  if (!value || typeof value !== 'object') return false;
  const data = value as BackupFile;
  return data.version === 2 && Array.isArray(data.employees) && Array.isArray(data.sectors) && Array.isArray(data.slots) && !!data.settings;
}
