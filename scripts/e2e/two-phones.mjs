// Teste local com dois "celulares" e uma nuvem de mentira (scripts/e2e/fake-server.mjs).
// Uso: node scripts/e2e/two-phones.mjs <caminho do puppeteer-core> <url do app de teste>
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const puppeteer = require(process.argv[2]);
const APP = process.argv[3] ?? 'http://127.0.0.1:8800/';
const CODE = 'teste-local-0001';
const FAKE = 'http://127.0.0.1:8799';
const errors = [];
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const browser = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', headless: true, args: ['--no-sandbox', '--disable-dev-shm-usage'] });
async function phone(name) {
  const ctx = await browser.createBrowserContext();
  const page = await ctx.newPage();
  page.on('pageerror', (e) => errors.push(`${name} pageerror ${e}`));
  page.on('console', (m) => { if (m.type() === 'error' && !/fake|EventSource|ERR_/.test(m.text())) errors.push(`${name} console ${m.text()}`); });
  await page.setViewport({ width: 412, height: 915 });
  return page;
}
const text = (page) => page.evaluate(() => document.body.innerText);
async function waitText(page, needle, label, ms = 8000) {
  try { await page.waitForFunction((n) => document.body.innerText.includes(n), { timeout: ms }, needle); }
  catch { errors.push(`${label}: não apareceu "${needle}"`); }
}
async function click(page, label) {
  const ok = await page.evaluate((l) => { const b = [...document.querySelectorAll('button')].find((i) => i.textContent?.includes(l)); b?.click(); return Boolean(b); }, label);
  if (!ok) errors.push(`botão "${label}" não achado`);
}
async function yes(page) {
  try { await page.waitForSelector('.dialog button', { timeout: 5000 }); }
  catch { errors.push('sem caixa de pergunta. Tela: ' + (await text(page)).slice(0, 400).replace(/\n/g, ' | ')); return; }
  await page.evaluate(() => [...document.querySelectorAll('.dialog button')].find((i) => i.textContent?.trim() === 'Sim')?.click());
}

// Celular A: abre sem código
const a = await phone('A');
await a.goto(APP, { waitUntil: 'load' });
await waitText(a, 'Digite o código da padaria', 'A tela do código');
await a.type('input', 'curto');
await click(a, 'Entrar');
await waitText(a, 'pelo menos 12', 'A erro de código curto');
await a.$eval('input', (i) => { i.value = ''; });
await a.type('input', ` ${CODE.toUpperCase()} `);
await click(a, 'Entrar');
await a.waitForSelector('[data-screen="aba-hoje"]', { timeout: 8000 }).catch(() => errors.push('A: app não abriu depois do código'));
await waitText(a, 'Salvo na nuvem', 'A status inicial');
await click(a, 'Usar exemplo da Trigal');
await sleep(1500);
const cloud1 = await (await fetch(`${FAKE}/doc?code=${CODE}`)).text();
if (!cloud1.includes('"employees"')) errors.push('A: dados do exemplo não chegaram na nuvem');
await waitText(a, 'Salvo na nuvem', 'A salvo depois do exemplo');

// Celular B: abre pelo link com o código
const b = await phone('B');
await b.goto(`${APP}#codigo=${CODE}`, { waitUntil: 'load' });
await b.waitForSelector('[data-screen="aba-hoje"]', { timeout: 8000 }).catch(() => errors.push('B: app não abriu pelo link'));
const hash = await b.evaluate(() => location.hash);
if (hash) errors.push(`B: o endereço ainda tem ${hash}`);
const stored = await b.evaluate(() => localStorage.getItem('trigal-escala-codigo'));
if (stored !== CODE) errors.push(`B: código guardado = ${stored}`);
await waitText(b, 'Padeiro 1', 'B vê os dados do A');

// B acrescenta um setor, A recebe sozinho
await click(b, 'Setores e horários');
await b.waitForSelector('.field input', { timeout: 5000 }).catch(() => errors.push('B: sem campo de setor'));
await b.type('.field input', 'Confeitaria Teste');
await click(b, 'Acrescentar setor');
try {
  await a.waitForFunction(() => (localStorage.getItem('trigal-escala-v2') ?? '').includes('Confeitaria Teste'), { timeout: 10000 });
} catch { errors.push('A não recebeu o setor novo do B'); }
const cloud2 = await (await fetch(`${FAKE}/doc?code=${CODE}`)).text();
if (!cloud2.includes('Confeitaria Teste')) errors.push('nuvem sem o setor novo');

// Celular C: já tem dados diferentes no aparelho e entra no código existente
const c = await phone('C');
await c.goto(APP, { waitUntil: 'load' });
await c.evaluate((aJson) => {
  const db = JSON.parse(aJson);
  db.employees = db.employees.slice(0, 2);
  localStorage.setItem('trigal-escala-v2', JSON.stringify(db));
}, cloud2);
await c.goto(`${APP}#codigo=${CODE}`, { waitUntil: 'load' });
await c.reload({ waitUntil: 'load' });
await c.waitForSelector('[data-screen="aba-hoje"]', { timeout: 8000 }).catch(() => errors.push('C: app não abriu'));
await sleep(1200);
const backup = await c.evaluate(() => localStorage.getItem('trigal-escala-antes-da-nuvem'));
if (!backup) errors.push('C: não guardou cópia do celular antes de usar a nuvem');
const cloud3 = await (await fetch(`${FAKE}/doc?code=${CODE}`)).text();
if (cloud3 !== cloud2) errors.push('C: sobrescreveu a nuvem!');
try {
  await c.waitForFunction(() => (localStorage.getItem('trigal-escala-v2') ?? '').includes('Confeitaria Teste'), { timeout: 8000 });
} catch { errors.push('C não adotou os dados da nuvem'); }

// B sai do código
await click(b, 'Como é hoje');
await waitText(b, 'Sair deste código', 'B botão sair');
await click(b, 'Sair deste código');
await yes(b);
await waitText(b, 'Digite o código da padaria', 'B volta à tela do código');

await browser.close();
if (errors.length) { console.log('FALHAS:\n- ' + errors.join('\n- ')); process.exit(1); }
console.log('TUDO CERTO: código, link, tempo real, cópia de segurança e sair');
