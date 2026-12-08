import { StrictMode, useEffect, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { registerSW } from 'virtual:pwa-register';
import { Shell } from './App';
import { databaseFrom, readShareHash } from './lib/share';
import type { SharePayload } from './lib/share';
import { CodeScreen } from './code-screen';
import { clearCode, loadCode, saveCode } from './lib/code-storage';
import { readCodeHash } from './lib/sync-logic';
import { StoreProvider } from './store';
import '@fontsource/atkinson-hyperlegible/latin-400.css';
import '@fontsource/atkinson-hyperlegible/latin-700.css';
import '@fontsource/fraunces/latin-600.css';
import '@fontsource/fraunces/latin-700.css';
import './styles.css';

registerSW({ immediate: true });

function takeCodeFromHash(): string | null {
  const found = readCodeHash(location.hash);
  if (found) {
    saveCode(found);
    history.replaceState(null, '', location.pathname + location.search);
  }
  return found;
}

function Root() {
  const [shared, setShared] = useState<SharePayload | null>(() => readShareHash(location.hash));
  const [code, setCode] = useState<string | null>(() => takeCodeFromHash() ?? loadCode());
  useEffect(() => {
    const onHash = () => {
      const found = takeCodeFromHash();
      if (found) setCode(found);
      setShared(readShareHash(location.hash));
    };
    window.addEventListener('hashchange', onHash);
    return () => window.removeEventListener('hashchange', onHash);
  }, []);
  if (shared) {
    return (
      <StoreProvider initial={databaseFrom(shared)} readOnly>
        <Shell />
      </StoreProvider>
    );
  }
  if (!code) {
    return <CodeScreen onEnter={(value) => { saveCode(value); setCode(value); }} />;
  }
  return (
    <StoreProvider key={code} code={code} onLeave={() => { clearCode(); setCode(null); }}>
      <Shell />
    </StoreProvider>
  );
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <Root />
  </StrictMode>,
);
