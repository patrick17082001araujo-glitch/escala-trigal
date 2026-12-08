import { initializeApp, getApps, getApp } from 'firebase/app';
import type { FirebaseApp } from 'firebase/app';
import { getAuth, signInAnonymously } from 'firebase/auth';
import type { Auth } from 'firebase/auth';
import {
  doc,
  getFirestore,
  initializeFirestore,
  onSnapshot,
  persistentLocalCache,
  persistentMultipleTabManager,
  serverTimestamp,
  setDoc,
} from 'firebase/firestore';
import type { Firestore } from 'firebase/firestore';
import { firebaseConfig } from './firebase-config';

/** Única coleção usada pelo app. O documento é sempre escalas/{código}. */
const COLLECTION = 'escalas';

export interface CloudSnapshot {
  /** O estado do app, em JSON, ou null se o documento não existe ou está vazio. */
  json: string | null;
  fromCache: boolean;
  hasPendingWrites: boolean;
}

let cached: { app: FirebaseApp; auth: Auth; db: Firestore } | null = null;

function context() {
  if (cached) return cached;
  const app = getApps().length ? getApp() : initializeApp(firebaseConfig);
  let db: Firestore;
  try {
    // Guarda uma cópia no celular: funciona sem internet e envia depois.
    db = initializeFirestore(app, { localCache: persistentLocalCache({ tabManager: persistentMultipleTabManager() }) });
  } catch {
    db = getFirestore(app);
  }
  cached = { app, auth: getAuth(app), db };
  return cached;
}

async function signedIn(): Promise<void> {
  const { auth } = context();
  await auth.authStateReady();
  if (!auth.currentUser) await signInAnonymously(auth);
}

function ref(code: string) {
  return doc(context().db, COLLECTION, code);
}

/** Entra de forma anônima e fica ouvindo o documento. Devolve a função que para de ouvir. */
export function connectCloud(code: string, handlers: { onSnapshot: (snap: CloudSnapshot) => void; onError: (error: unknown) => void }): () => void {
  let stopped = false;
  let unsubscribe: () => void = () => undefined;
  signedIn()
    .then(() => {
      if (stopped) return;
      unsubscribe = onSnapshot(
        ref(code),
        { includeMetadataChanges: true },
        (snap) => {
          const data = snap.data();
          handlers.onSnapshot({
            json: data && typeof data.data === 'string' ? data.data : null,
            fromCache: snap.metadata.fromCache,
            hasPendingWrites: snap.metadata.hasPendingWrites,
          });
        },
        (error) => handlers.onError(error),
      );
    })
    .catch((error) => {
      if (!stopped) handlers.onError(error);
    });
  return () => {
    stopped = true;
    unsubscribe();
  };
}

export async function writeCloud(code: string, json: string, deviceId: string): Promise<void> {
  await signedIn();
  await setDoc(ref(code), { data: json, version: 2, updatedAt: serverTimestamp(), updatedBy: deviceId });
}
