import { createContext, useContext, useEffect, useState } from 'react';
import type { ReactNode } from 'react';
import { emptyDatabase } from './data/seed';
import type { Database } from './types';
import { deletePhoto, loadDatabase, loadPhotos, replacePhotos, saveDatabase, savePhoto } from './lib/storage';

interface Ask {
  question: string;
  detail?: string;
  resolve: (value: boolean) => void;
}

interface StoreValue {
  db: Database;
  photos: Record<string, string>;
  readOnly: boolean;
  ask: Ask | null;
  answer: (value: boolean) => void;
  confirm: (question?: string, detail?: string) => Promise<boolean>;
  write: (recipe: (db: Database) => Database) => void;
  commit: (recipe: (db: Database) => Database, detail?: string) => Promise<boolean>;
  setPhoto: (id: string, dataUrl: string | null) => Promise<void>;
  replaceAll: (db: Database, photos: Record<string, string>) => Promise<void>;
}

const StoreContext = createContext<StoreValue | null>(null);

export function StoreProvider({
  children,
  initial,
  readOnly = false,
}: {
  children: ReactNode;
  initial?: Database;
  readOnly?: boolean;
}) {
  const [db, setDb] = useState<Database>(() => initial ?? loadDatabase() ?? emptyDatabase());
  const [photos, setPhotos] = useState<Record<string, string>>({});
  const [ask, setAsk] = useState<Ask | null>(null);

  useEffect(() => {
    if (!readOnly) saveDatabase(db);
  }, [db, readOnly]);

  useEffect(() => {
    if (readOnly) return;
    loadPhotos().then(setPhotos).catch(() => undefined);
  }, [readOnly]);

  function confirm(question = 'Salvar esta mudança?', detail?: string) {
    return new Promise<boolean>((resolve) => setAsk({ question, detail, resolve }));
  }

  function answer(value: boolean) {
    ask?.resolve(value);
    setAsk(null);
  }

  function write(recipe: (current: Database) => Database) {
    setDb((current) => recipe(current));
  }

  async function commit(recipe: (current: Database) => Database, detail?: string) {
    const ok = await confirm('Salvar esta mudança?', detail);
    if (!ok) return false;
    write(recipe);
    return true;
  }

  async function setPhoto(id: string, dataUrl: string | null) {
    if (dataUrl) await savePhoto(id, dataUrl);
    else await deletePhoto(id);
    setPhotos((current) => {
      const next = { ...current };
      if (dataUrl) next[id] = dataUrl;
      else delete next[id];
      return next;
    });
  }

  async function replaceAll(next: Database, nextPhotos: Record<string, string>) {
    setDb(next);
    await replacePhotos(nextPhotos);
    setPhotos(nextPhotos);
  }

  return (
    <StoreContext.Provider value={{ db, photos, readOnly, ask, answer, confirm, write, commit, setPhoto, replaceAll }}>
      {children}
    </StoreContext.Provider>
  );
}

export function useStore(): StoreValue {
  const value = useContext(StoreContext);
  if (!value) throw new Error('Store ausente');
  return value;
}
