import puppeteer from 'puppeteer-core';
import { writeFile } from 'node:fs/promises';

const browser = await puppeteer.launch({
  executablePath: '/usr/local/bin/google-chrome',
  headless: true,
  args: ['--no-sandbox', '--disable-dev-shm-usage'],
});
const page = await browser.newPage();
const errors = [];
page.on('pageerror', (error) => errors.push(String(error)));
await page.setViewport({ width: 412, height: 915, deviceScaleFactor: 1 });
await page.goto('http://127.0.0.1:4173/', { waitUntil: 'networkidle0' });
await page.waitForSelector('[data-screen="hoje"]');
const sw = await page.evaluate(async () => {
  const ready = await Promise.race([
    navigator.serviceWorker.ready.then((reg) => reg.active?.scriptURL ?? 'sem ativo'),
    new Promise((resolve) => setTimeout(() => resolve('timeout'), 8000)),
  ]);
  return ready;
});
await page.evaluate(() => { window.print = () => undefined; });
await page.evaluate(() => {
  const button = [...document.querySelectorAll('button')].find((item) => item.textContent?.includes('Mais opções'));
  button?.click();
});
await page.waitForFunction(() => document.body.innerText.includes('Ver o mês'));
await page.evaluate(() => {
  const button = [...document.querySelectorAll('button')].find((item) => item.textContent?.includes('Ver o mês'));
  button?.click();
});
await page.waitForFunction(() => document.body.innerText.includes('Baixar planilha'));
await page.evaluate(() => { window.print = () => undefined; });
await page.evaluate(() => {
  const button = [...document.querySelectorAll('button')].find((item) => item.textContent?.trim() === 'Imprimir');
  button?.click();
});
await page.waitForFunction(() => (document.querySelector('#print-root')?.textContent ?? '').includes('M = manhã'));
await page.emulateMediaType('print');
const pdf = await page.pdf({ printBackground: true, preferCSSPageSize: true });
await writeFile('/tmp/escala-mes.pdf', pdf);
const pages = Buffer.from(pdf).toString('latin1').match(/\/Type\s*\/Page\b/g)?.length ?? 0;
const text = await page.evaluate(() => document.querySelector('#print-root')?.textContent ?? '');
if (!text.includes('Dias de folga')) errors.push('impressão sem dias de folga');
if (!text.includes('Padeiro 1')) errors.push('impressão sem nomes');
console.log(JSON.stringify({ sw, pages, errors, folga: text.includes('Dias de folga') }, null, 2));
await browser.close();
if (errors.length) process.exit(1);
