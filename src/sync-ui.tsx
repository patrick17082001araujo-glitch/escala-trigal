import { useState } from 'react';
import { loadLocalBackup } from './lib/code-storage';
import { linkFor } from './lib/sync-logic';
import { useStore } from './store';

/** Linha pequena, em palavras simples, que diz se a escala está salva na nuvem. */
export function SyncStatusLine() {
  const { sync } = useStore();
  const [note, setNote] = useState('');
  if (!sync) return null;

  function downloadBackup() {
    const json = loadLocalBackup();
    if (!json) {
      setNote('Não achei a cópia antiga neste celular.');
      return;
    }
    const url = URL.createObjectURL(new Blob([json], { type: 'application/json' }));
    const link = document.createElement('a');
    link.href = url;
    link.download = 'escala-trigal-antes-da-nuvem.json';
    link.click();
    URL.revokeObjectURL(url);
  }

  return (
    <>
      <div className={`sync sync-${sync.status}`} role="status" aria-live="polite">
        <span>{sync.text}</span>
        {sync.status === 'erro' ? <button className="btn btn-small" type="button" onClick={sync.retry}>Tentar de novo</button> : null}
      </div>
      {sync.backedUp ? (
        <div className="note">
          Este celular tinha uma escala diferente da que está na nuvem. Abri a da nuvem. A cópia antiga ficou guardada.
          <div className="stack">
            <button className="btn" type="button" onClick={downloadBackup}>Guardar a cópia antiga</button>
            <button className="btn" type="button" onClick={sync.dismissBackup}>Fechar aviso</button>
          </div>
          {note ? <p>{note}</p> : null}
        </div>
      ) : null}
    </>
  );
}

/** Botões para passar o link para outro celular e para sair do código. */
export function SyncControls() {
  const { sync, confirm, leaveCode, readOnly } = useStore();
  const [note, setNote] = useState('');
  if (!sync || readOnly) return null;
  const code = sync.code;

  async function shareLink() {
    const url = linkFor(code, location.origin + location.pathname);
    const text = `Escala da Trigal. Abra este link no celular e toque em Adicionar à tela inicial. Ele já entra com o código da padaria.\n${url}`;
    if (navigator.share) {
      try {
        await navigator.share({ title: 'Escala Trigal', text });
        return;
      } catch (error) {
        if (error instanceof DOMException && error.name === 'AbortError') return;
      }
    }
    const opened = window.open(`https://wa.me/?text=${encodeURIComponent(text)}`, '_blank', 'noopener,noreferrer');
    if (!opened) {
      try {
        await navigator.clipboard.writeText(text);
        setNote('Não abriu o WhatsApp. O link foi copiado. Cole na conversa.');
      } catch {
        setNote(text);
      }
    }
  }

  async function leave() {
    const ok = await confirm('Sair deste código?', 'A escala continua guardada na nuvem. Este celular volta a pedir o código da padaria.');
    if (ok) leaveCode();
  }

  return (
    <div className="stack no-print">
      <button className="btn btn-whatsapp" type="button" onClick={() => void shareLink()}>Link para outro celular</button>
      <button className="btn" type="button" onClick={() => void leave()}>Sair deste código</button>
      {note ? <div className="note">{note}</div> : null}
    </div>
  );
}
