import { StrictMode, useEffect, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { registerSW } from 'virtual:pwa-register';
import { Shell } from './App';
import { databaseFrom, readShareHash } from './lib/share';
import type { SharePayload } from './lib/share';
import { StoreProvider } from './store';
import '@fontsource/atkinson-hyperlegible/latin-400.css';
import '@fontsource/atkinson-hyperlegible/latin-700.css';
import '@fontsource/fraunces/latin-600.css';
import '@fontsource/fraunces/latin-700.css';
import './styles.css';

registerSW({ immediate: true });

function Root() {
  const [shared, setShared] = useState<SharePayload | null>(() => readShareHash(location.hash));
  useEffect(() => {
    const onHash = () => setShared(readShareHash(location.hash));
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
  return (
    <StoreProvider>
      <Shell />
    </StoreProvider>
  );
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <Root />
  </StrictMode>,
);
