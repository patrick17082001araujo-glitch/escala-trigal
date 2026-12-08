import { useCallback, useEffect, useRef, useState } from 'react';
import type { Database } from './types';
import { connectCloud, writeCloud } from './lib/cloud';
import type { CloudSnapshot } from './lib/cloud';
import { deviceId, markSynced, saveLocalBackup, wasSynced } from './lib/code-storage';
import { decideFirstConnect, parseCloudData, statusInfo } from './lib/sync-logic';
import type { SyncStatus } from './lib/sync-logic';

export interface SyncInfo {
  code: string;
  status: SyncStatus;
  text: string;
  /** Avisa que uma cópia do que estava no celular ficou guardada. */
  backedUp: boolean;
  retry: () => void;
  dismissBackup: () => void;
}

const SAVE_DELAY = 500;

export function useCloudSync(input: { code: string | null; enabled: boolean; db: Database; applyCloud: (db: Database) => void }): SyncInfo | null {
  const { code, enabled, db, applyCloud } = input;
  const active = enabled && !!code;
  const [ready, setReady] = useState(false);
  const [connected, setConnected] = useState(false);
  const [pending, setPending] = useState(0);
  const [error, setError] = useState(false);
  const [online, setOnline] = useState(() => (typeof navigator === 'undefined' ? true : navigator.onLine));
  const [backedUp, setBackedUp] = useState(false);
  const [waiting, setWaiting] = useState(false);
  const [attempt, setAttempt] = useState(0);

  const dbRef = useRef(db);
  dbRef.current = db;
  const applyRef = useRef(applyCloud);
  applyRef.current = applyCloud;
  const readyRef = useRef(false);
  const lastJson = useRef<string | null>(null);
  const dirty = useRef(false);
  const timer = useRef<number | undefined>(undefined);

  useEffect(() => {
    const up = () => setOnline(true);
    const down = () => setOnline(false);
    window.addEventListener('online', up);
    window.addEventListener('offline', down);
    return () => {
      window.removeEventListener('online', up);
      window.removeEventListener('offline', down);
    };
  }, []);

  const flush = useCallback((json: string) => {
    if (!code) return;
    window.clearTimeout(timer.current);
    dirty.current = false;
    setWaiting(false);
    lastJson.current = json;
    setPending((n) => n + 1);
    writeCloud(code, json, deviceId())
      .then(() => setError(false))
      .catch(() => {
        lastJson.current = null;
        setError(true);
      })
      .finally(() => setPending((n) => Math.max(0, n - 1)));
  }, [code]);

  // Conecta e fica ouvindo a nuvem.
  useEffect(() => {
    if (!active || !code) return;
    readyRef.current = false;
    setReady(false);
    setConnected(false);
    lastJson.current = null;
    dirty.current = false;
    let retryTimer: number | undefined;

    function onSnapshot(snap: CloudSnapshot) {
      const cloud = parseCloudData(snap.json);
      if (!snap.fromCache) setConnected(true);
      if (!readyRef.current) {
        // Sem resposta do servidor ainda e nada guardado: espera, para não passar por cima da nuvem.
        if (!cloud && snap.fromCache) return;
        const synced = wasSynced(code!);
        if (!synced && snap.fromCache) return;
        const local = dbRef.current;
        const decision = decideFirstConnect(local, cloud, synced);
        if (cloud && (decision === 'use-cloud' || decision === 'use-cloud-backup' || decision === 'same')) {
          if (decision === 'use-cloud-backup') {
            saveLocalBackup(JSON.stringify(local));
            setBackedUp(true);
          }
          lastJson.current = JSON.stringify(cloud);
          if (decision !== 'same') applyRef.current(cloud);
        }
        readyRef.current = true;
        markSynced(code!);
        setReady(true);
        if (decision === 'upload') flush(JSON.stringify(local));
        if (decision === 'wait') lastJson.current = JSON.stringify(local);
        return;
      }
      if (snap.hasPendingWrites || dirty.current) return;
      if (cloud) {
        const json = JSON.stringify(cloud);
        if (json !== lastJson.current) {
          lastJson.current = json;
          applyRef.current(cloud);
        }
      }
    }

    function onError() {
      setError(true);
      // Tenta de novo daqui a pouco (por exemplo, se estava sem internet na primeira vez).
      retryTimer = window.setTimeout(() => setAttempt((n) => n + 1), 10000);
    }

    const stop = connectCloud(code, { onSnapshot, onError });
    return () => {
      stop();
      window.clearTimeout(retryTimer);
    };
  }, [active, code, attempt, flush]);

  // Quando o app salva, manda para a nuvem.
  useEffect(() => {
    if (!active || !ready) return;
    const json = JSON.stringify(db);
    if (json === lastJson.current) {
      dirty.current = false;
      setWaiting(false);
      return;
    }
    dirty.current = true;
    setWaiting(true);
    window.clearTimeout(timer.current);
    timer.current = window.setTimeout(() => flush(json), SAVE_DELAY);
    return () => window.clearTimeout(timer.current);
  }, [db, active, ready, flush]);

  // Ao sair do app, não deixa mudança esperando.
  useEffect(() => {
    if (!active) return;
    const onHide = () => {
      if (document.visibilityState === 'hidden' && dirty.current && readyRef.current) flush(JSON.stringify(dbRef.current));
    };
    document.addEventListener('visibilitychange', onHide);
    window.addEventListener('pagehide', onHide);
    return () => {
      document.removeEventListener('visibilitychange', onHide);
      window.removeEventListener('pagehide', onHide);
    };
  }, [active, flush]);

  const retry = useCallback(() => {
    setError(false);
    if (readyRef.current) flush(JSON.stringify(dbRef.current));
    else setAttempt((n) => n + 1);
  }, [flush]);

  if (!active || !code) return null;
  const info = statusInfo({ online, pending: pending > 0 || waiting, error, connected });
  return { code, status: info.status, text: info.text, backedUp, retry, dismissBackup: () => setBackedUp(false) };
}
