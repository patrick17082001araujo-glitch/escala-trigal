import puppeteer from 'puppeteer-core';
import { mkdir } from 'node:fs/promises';

const browser = await puppeteer.launch({
  executablePath: '/usr/local/bin/google-chrome',
  headless: true,
  args: ['--no-sandbox', '--disable-dev-shm-usage'],
});
const page = await browser.newPage();
await page.setViewport({ width: 412, height: 915, deviceScaleFactor: 1 });
await page.goto('http://127.0.0.1:5173/', { waitUntil: 'networkidle0' });
await page.waitForFunction(() => document.body.innerText.includes('Passo 1 de 5'));
await mkdir('/opt/cursor/artifacts', { recursive: true });
await page.screenshot({ path: '/opt/cursor/artifacts/passo-1-setores.png' });

await page.evaluate(() => {
  const button = [...document.querySelectorAll('button')].find((item) => item.textContent?.includes('Usar exemplo da Trigal'));
  button?.click();
});
await page.waitForFunction(() => document.body.innerText.includes('Produção/Padaria'));
await page.evaluate(() => {
  const button = [...document.querySelectorAll('button')].find((item) => item.textContent?.trim() === 'Continuar');
  button?.click();
});
await page.waitForFunction(() => document.body.innerText.includes('Domingo (extra)'));
await page.screenshot({ path: '/opt/cursor/artifacts/passo-2-horarios.png' });

async function clickContinuar() {
  await page.evaluate(() => {
    const buttons = [...document.querySelectorAll('button')].filter((item) => item.textContent?.trim() === 'Continuar');
    buttons[buttons.length - 1]?.click();
  });
}

for (let i = 0; i < 8; i += 1) {
  const step = await page.$eval('[data-screen="setup"]', (node) => node.getAttribute('data-step'));
  if (step === '3') break;
  await clickContinuar();
  await page.waitForFunction(() => true);
}
await page.waitForFunction(() => document.body.innerText.includes('Passo 3 de 5'));
await page.screenshot({ path: '/opt/cursor/artifacts/passo-3-pessoas.png' });
await clickContinuar();
await page.waitForFunction(() => document.body.innerText.includes('Passo 4 de 5'));
await page.screenshot({ path: '/opt/cursor/artifacts/passo-4-equipe.png' });
await clickContinuar();
await page.waitForFunction(() => document.body.innerText.includes('Está certo?'));
await page.screenshot({ path: '/opt/cursor/artifacts/passo-5-revisao.png' });
console.log('shots ok');
await browser.close();
