// Teste local (nuvem de mentira): mudar nome e excluir pessoa, com recarregar e um segundo "celular".
// Uso: node scripts/e2e/rename-delete.mjs <puppeteer-core> <url do app de teste> [pasta de prints]
import { createRequire } from 'node:module';
const puppeteer = createRequire(import.meta.url)(process.argv[2]);
const APP = process.argv[3] ?? 'http://127.0.0.1:8800/';
const SHOTS = process.argv[4] ?? '/workspace/escala-app';
const CODE = 'teste-local-0002';
const FAKE = 'http://127.0.0.1:8799';
const errors = [];
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const cloud = async () => (await fetch(`${FAKE}/doc?code=${CODE}`)).text();

const browser = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', headless: true, args: ['--no-sandbox', '--disable-dev-shm-usage'] });
async function phone(name) {
  const ctx = await browser.createBrowserContext();
  const page = await ctx.newPage();
  page.on('pageerror', (e) => errors.push(`${name} pageerror ${e}`));
  await page.setViewport({ width: 412, height: 915, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
  return page;
}
const text = (p) => p.evaluate(() => document.body.innerText);
async function waitText(p, needle, label, ms = 8000) {
  try { await p.waitForFunction((n) => document.body.innerText.includes(n), { timeout: ms }, needle); return true; }
  catch { errors.push(`${label}: não apareceu "${needle}"`); return false; }
}
async function clickLabel(p, label, nth = 0) {
  const ok = await p.evaluate((l, n) => { const b = [...document.querySelectorAll('button')].filter((i) => i.getAttribute('aria-label') === l || i.textContent?.trim() === l); b[n]?.click(); return Boolean(b[n]); }, label, nth);
  if (!ok) errors.push(`botão "${label}" não achado`);
}
async function answer(p, yes) {
  try { await p.waitForSelector('.dialog button', { timeout: 5000 }); } catch { errors.push('sem caixa de pergunta'); return; }
  await p.evaluate((y) => [...document.querySelectorAll('.dialog button')].find((i) => i.textContent?.trim() === (y ? 'Sim' : 'Não'))?.click(), yes);
}
async function names(p) {
  return p.evaluate(() => [...document.querySelectorAll('.person-card .person-btn strong')].map((n) => n.textContent.trim()));
}
async function waitCloud(pred, label, ms = 8000) {
  const end = Date.now() + ms;
  while (Date.now() < end) { if (pred(await cloud())) return; await sleep(250); }
  errors.push(label);
}

// Celular A entra e usa o exemplo
const a = await phone('A');
await a.goto(`${APP}#codigo=${CODE}`, { waitUntil: 'load' });
await a.waitForSelector('[data-screen="aba-hoje"]', { timeout: 8000 });
await clickLabel(a, 'Usar exemplo da Trigal');
await waitCloud((c) => c.includes('Padeiro 1'), 'exemplo não subiu');
const before = await names(a);
console.log('pessoas:', before.join(', '));

// botões visíveis e grandes
const sizes = await a.evaluate(() => [...document.querySelectorAll('.person-card .person-actions .btn')].slice(0, 2).map((b) => { const r = b.getBoundingClientRect(); return { t: b.textContent.trim(), w: Math.round(r.width), h: Math.round(r.height), left: Math.round(r.left), right: Math.round(r.right) }; }));
console.log('botões:', JSON.stringify(sizes));
for (const s of sizes) if (s.h < 48 || s.left < 0 || s.right > 412) errors.push(`botão pequeno ou fora da tela: ${JSON.stringify(s)}`);
await a.screenshot({ path: `${SHOTS}/como-e-hoje-412x915.png` });

// Mudar nome na lista
await clickLabel(a, 'Mudar nome de Padeiro 1');
await a.waitForSelector('[data-screen="mudar-nome"] input', { timeout: 5000 });
const prefilled = await a.$eval('[data-screen="mudar-nome"] input', (i) => i.value);
if (prefilled !== 'Padeiro 1') errors.push(`campo não veio preenchido: ${prefilled}`);
await a.screenshot({ path: `${SHOTS}/mudar-nome-412x915.png` });
await a.$eval('[data-screen="mudar-nome"] input', (i) => { i.select(); });
await a.type('[data-screen="mudar-nome"] input', 'Maria do Pão');
await clickLabel(a, 'Salvar');
await waitText(a, 'Salvar esta mudança?', 'confirmação do nome');
await answer(a, true);
await waitText(a, 'Maria do Pão', 'nome novo na lista');
await waitCloud((c) => c.includes('Maria do Pão'), 'nome novo não foi para a nuvem');

// Recarrega
await a.reload({ waitUntil: 'load' });
await a.waitForSelector('[data-screen="aba-hoje"]');
await waitText(a, 'Maria do Pão', 'nome novo depois de recarregar');

// Outras abas
for (const tab of ['Nova escala 5x2', 'Escala da semana / mês']) {
  await clickLabel(a, tab);
  await sleep(500);
  await waitText(a, 'Maria do Pão', `nome novo em ${tab}`);
}
await clickLabel(a, 'Como é hoje');

// Segundo celular
const b = await phone('B');
await b.goto(`${APP}#codigo=${CODE}`, { waitUntil: 'load' });
await b.waitForSelector('[data-screen="aba-hoje"]', { timeout: 8000 });
await waitText(b, 'Maria do Pão', 'B vê o nome novo');

// No editor de 7 dias: mudar nome e excluir
await clickLabel(a, 'Ver os dias de Maria do Pão');
await a.waitForSelector('[data-screen="pessoa-dias"]');
const editorButtons = await a.evaluate(() => [...document.querySelectorAll('[data-screen="pessoa-dias"] .person-actions .btn')].map((x) => { const r = x.getBoundingClientRect(); return { t: x.textContent.trim(), top: Math.round(r.top), h: Math.round(r.height) }; }));
console.log('botões no editor:', JSON.stringify(editorButtons));
await a.screenshot({ path: `${SHOTS}/editor-pessoa-412x915.png` });
if (editorButtons.length !== 2) errors.push('editor sem os dois botões');

// Excluir pela lista: cancela primeiro
await clickLabel(a, 'Voltar');
await a.waitForSelector('[data-screen="aba-hoje"]');
const countBefore = (await names(a)).length;
await clickLabel(a, 'Excluir Padeiro 2');
await waitText(a, 'Excluir Padeiro 2 da escala?', 'pergunta de excluir');
await waitText(a, 'Isso apaga os horários dela em todos os celulares.', 'texto da pergunta');
await answer(a, false);
if ((await names(a)).length !== countBefore) errors.push('excluiu mesmo respondendo Não');

// Exclui de verdade
await clickLabel(a, 'Excluir Padeiro 2');
await answer(a, true);
await sleep(300);
await a.screenshot({ path: `${SHOTS}/desfazer-412x915.png` });
if ((await names(a)).includes('Padeiro 2')) errors.push('não excluiu');
await waitText(a, 'Desfazer', 'aviso de desfazer');
await waitCloud((c) => !JSON.parse(c).employees.some((e) => e.name === 'Padeiro 2'), 'exclusão não foi para a nuvem');
if ((await names(b)).includes('Padeiro 2')) errors.push('B ainda vê a pessoa excluída');

// Desfazer
await clickLabel(a, 'Desfazer');
await sleep(800);
if (!(await names(a)).includes('Padeiro 2')) errors.push('desfazer não trouxe a pessoa');
await waitCloud((c) => JSON.parse(c).employees.some((e) => e.name === 'Padeiro 2'), 'desfazer não foi para a nuvem');

// Exclui de novo e recarrega
await clickLabel(a, 'Excluir Padeiro 2');
await answer(a, true);
await waitCloud((c) => !JSON.parse(c).employees.some((e) => e.name === 'Padeiro 2'), 'segunda exclusão não foi para a nuvem');
await a.reload({ waitUntil: 'load' });
await a.waitForSelector('[data-screen="aba-hoje"]');
await sleep(1500);
if ((await names(a)).includes('Padeiro 2')) errors.push('pessoa excluída voltou depois de recarregar');
await b.reload({ waitUntil: 'load' });
await b.waitForSelector('[data-screen="aba-hoje"]');
await sleep(1500);
if ((await names(b)).includes('Padeiro 2')) errors.push('pessoa excluída voltou no segundo celular');
if (!(await names(a)).includes('Maria do Pão')) errors.push('nome novo sumiu depois de recarregar');

await browser.close();
if (errors.length) { console.log('FALHAS:\n- ' + errors.join('\n- ')); process.exit(1); }
console.log('TUDO CERTO: mudar nome e excluir, com recarregar, desfazer e segundo celular');
