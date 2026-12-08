// Nuvem de mentira, só para o teste local com dois "celulares". NUNCA entra no app publicado.
import type { CloudSnapshot } from '../../src/lib/cloud';

const BASE = (window as unknown as { __FAKE_CLOUD__?: string }).__FAKE_CLOUD__ ?? 'http://127.0.0.1:8799';

export function connectCloud(code: string, handlers: { onSnapshot: (snap: CloudSnapshot) => void; onError: (error: unknown) => void }): () => void {
  let stopped = false;
  const source = new EventSource(`${BASE}/events?code=${encodeURIComponent(code)}`);
  source.onmessage = (event) => {
    if (stopped) return;
    const body = JSON.parse(event.data) as { json: string | null };
    handlers.onSnapshot({ json: body.json, fromCache: false, hasPendingWrites: false });
  };
  source.onerror = () => { if (!stopped) handlers.onError(new Error('fake offline')); };
  return () => { stopped = true; source.close(); };
}

export async function writeCloud(code: string, json: string, deviceId: string): Promise<void> {
  const response = await fetch(`${BASE}/doc?code=${encodeURIComponent(code)}`, { method: 'POST', body: JSON.stringify({ json, deviceId }) });
  if (!response.ok) throw new Error('fake write failed');
}
