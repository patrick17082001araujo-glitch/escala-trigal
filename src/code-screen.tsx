import { useState } from 'react';
import type { FormEvent } from 'react';
import { Loaf } from './bits';
import { codeProblem, normalizeCode } from './lib/sync-logic';

export function CodeScreen({ onEnter, problem }: { onEnter: (code: string) => void; problem?: string }) {
  const [value, setValue] = useState('');
  const [message, setMessage] = useState(problem ?? '');

  function submit(event: FormEvent) {
    event.preventDefault();
    const found = codeProblem(value);
    if (found) {
      setMessage(found);
      return;
    }
    onEnter(normalizeCode(value));
  }

  return (
    <div className="shell">
      <header className="top">
        <div className="brand">
          <Loaf />
          <div>
            <strong>Trigal</strong>
            <span>Padaria · Sapiranga</span>
          </div>
        </div>
      </header>
      <main>
        <form className="card code-card" onSubmit={submit} noValidate>
          <h1>Digite o código da padaria</h1>
          <p className="hint">É o código que o Patrick passou. Com ele, todos os celulares veem a mesma escala.</p>
          <label className="field">
            Código da padaria
            <input
              value={value}
              onChange={(event) => { setValue(event.target.value); setMessage(''); }}
              autoCapitalize="none"
              autoCorrect="off"
              autoComplete="off"
              spellCheck={false}
              inputMode="text"
              aria-invalid={message ? true : undefined}
              aria-describedby={message ? 'code-problem' : undefined}
            />
          </label>
          {message ? <div className="alert" id="code-problem" role="alert"><strong>Confira o código</strong><p>{message}</p></div> : null}
          <button className="btn btn-primary" type="submit">Entrar</button>
        </form>
      </main>
    </div>
  );
}
