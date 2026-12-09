import { useCallback, useEffect, useRef, useState } from 'react';
import type { Database } from './types';
import { connectCloud, writeCloud } from './lib/cloud';
import type { CloudSnapshot } from './lib/cloud';
import { clearUnsent, deviceId, hasUnsent, markSynced, markUnsent, saveLocalBackup, wasSynced } from './lib/code-storage';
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

/**
 * Liga o app à nuvem.
 *
 * Regra principal: uma mudança feita neste celular nunca é apagada por uma versão antiga da nuvem.
 * - `lastJson`: a última versão que este celular e a nuvem tinham igual.
 * - `dirty`: há mudança deste celular que ainda não foi mandada (ou que falhou ao mandar).
 * - `writing`: uma gravação está a caminho da nuvem.
 * Enquanto dirty ou writing, só aceitamos da nuvem a confirmação da nossa própria gravação.
 */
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
  const writing = useRef(0);
  const timer = useRef<number | undefined>(undefined);
  const flushRef = useRef<(json: string) => void>(() => undefined);

  useEffect(() => {
    const up = () => {
      setOnline(true);
      // Voltou a internet: se ficou alguma mudança deste celular sem enviar, manda agora.
      if (readyRef.current && dirty.current) flushRef.current(JSON.stringify(dbRef.current));
    };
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
    markUnsent(code);
    writing.current += 1;
    setPending((n) => n + 1);
    writeCloud(code, json, deviceId())
      .then(() => {
        setError(false);
        // Só tira a marca se não houve outra mudança depois desta gravação.
        if (!dirty.current && writing.current <= 1 && JSON.stringify(dbRef.current) === json) clearUnsent(code);
      })
      .catch(() => {
        // Não foi para a nuvem: a mudança continua sendo deste celular e será enviada de novo.
        dirty.current = true;
        setWaiting(true);
        setError(true);
      })
      .finally(() => {
        writing.current = Math.max(0, writing.current - 1);
        setPending((n) => Math.max(0, n - 1));
      });
  }, [code]);
  flushRef.current = flush;

  // Conecta e fica ouvindo a nuvem.
  useEffect(() => {
    if (!active || !code) return;
    // Se já estávamos ligados (só reconectando), não refaz a "primeira conexão".
    const reconnecting = readyRef.current;
    let retryTimer: number | undefined;

    function onSnapshot(snap: CloudSnapshot) {
      const cloud = parseCloudData(snap.json);
      if (!snap.fromCache) setConnected(true);

      if (!readyRef.current && !reconnecting) {
        // Sem resposta do servidor ainda e nada guardado: espera, para não passar por cima da nuvem.
        if (!cloud && snap.fromCache) return;
        const synced = wasSynced(code!);
        if (!synced && snap.fromCache) return;
        const local = dbRef.current;
        let decision = decideFirstConnect(local, cloud, synced);
        // Este celular fechou antes de mandar uma mudança: ela vale, e vai para a nuvem agora.
        if (cloud && hasUnsent(code!) && JSON.stringify(local) !== JSON.stringify(cloud)) decision = 'upload';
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
        if (decision === 'upload') flush(JSON.stringify(dbRef.current));
        if (decision === 'wait') lastJson.current = JSON.stringify(dbRef.current);
        return;
      }
      readyRef.current = true;

      // Há mudança deste celular esperando ou a caminho: a nuvem não pode passar por cima.
      const localJson = JSON.stringify(dbRef.current);
      if (dirty.current || writing.current > 0 || localJson !== lastJson.current) {
        if (cloud && JSON.stringify(cloud) === localJson) {
          // A nuvem já tem exatamente o que está neste celular.
          lastJson.current = localJson;
          if (writing.current === 0) {
            dirty.current = false;
            setWaiting(false);
          }
        } else if (dirty.current && writing.current === 0 && !snap.hasPendingWrites) {
          // Uma gravação anterior falhou. Tenta de novo.
          flush(localJson);
        }
        return;
      }

      if (snap.hasPendingWrites) return;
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
    if (!active) return;
    const json = JSON.stringify(db);
    if (!ready) {
      // Ainda não falou com a nuvem. Se a pessoa mudou algo, guarda a marca para não perder depois.
      if (code && lastJson.current !== null && json !== lastJson.current) markUnsent(code);
      return;
    }
    if (json === lastJson.current) return;
    dirty.current = true;
    setWaiting(true);
    if (code) markUnsent(code);
    window.clearTimeout(timer.current);
    timer.current = window.setTimeout(() => flush(json), SAVE_DELAY);
    // Não cancela o envio quando o efeito roda de novo: só quando há outra mudança, que marca um novo envio.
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
      window.clearTimeout(timer.current);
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
