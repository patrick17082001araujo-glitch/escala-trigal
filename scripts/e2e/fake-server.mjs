import http from 'node:http';
const docs = new Map();
const clients = new Map();
http.createServer((req, res) => {
  const url = new URL(req.url, 'http://x');
  const code = url.searchParams.get('code');
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Headers', '*');
  if (req.method === 'OPTIONS') { res.writeHead(204); res.end(); return; }
  if (url.pathname === '/events') {
    res.writeHead(200, { 'Content-Type': 'text/event-stream', 'Cache-Control': 'no-cache' });
    res.write(`data: ${JSON.stringify({ json: docs.get(code) ?? null })}\n\n`);
    if (!clients.has(code)) clients.set(code, new Set());
    clients.get(code).add(res);
    req.on('close', () => clients.get(code)?.delete(res));
    return;
  }
  if (url.pathname === '/doc' && req.method === 'POST') {
    let body = '';
    req.on('data', (c) => { body += c; });
    req.on('end', () => {
      docs.set(code, JSON.parse(body).json);
      for (const c of clients.get(code) ?? []) c.write(`data: ${JSON.stringify({ json: docs.get(code) })}\n\n`);
      res.writeHead(200); res.end('ok');
    });
    return;
  }
  if (url.pathname === '/doc' && req.method === 'GET') { res.writeHead(200); res.end(docs.get(code) ?? ''); return; }
  if (url.pathname === '/seed' && req.method === 'POST') {
    let body = '';
    req.on('data', (c) => { body += c; });
    req.on('end', () => { docs.set(code, body); for (const c of clients.get(code) ?? []) c.write(`data: ${JSON.stringify({ json: body })}\n\n`); res.writeHead(200); res.end('ok'); });
    return;
  }
  res.writeHead(404); res.end();
}).listen(8799, '127.0.0.1', () => console.log('fake cloud on 8799'));
