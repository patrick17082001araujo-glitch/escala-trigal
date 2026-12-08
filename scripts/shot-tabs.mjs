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
await page.waitForFunction(() => document.body.innerText.includes('Como é hoje'));
await page.evaluate(() => {
  const button = [...document.querySelectorAll('button')].find((item) => item.textContent?.includes('Usar exemplo da Trigal'));
  button?.click();
});
await page.waitForFunction(() => document.body.innerText.includes('Padeiro 1'));
await mkdir('/opt/cursor/artifacts', { recursive: true });
await page.screenshot({ path: '/opt/cursor/artifacts/aba-1-como-e-hoje.png' });

async function clickTab(label) {
  await page.evaluate((text) => {
    const button = [...document.querySelectorAll('nav button')].find((item) => item.textContent?.includes(text));
    button?.click();
  }, label);
}

await clickTab('Nova escala');
await page.waitForFunction(() => document.body.innerText.includes('Nova escala 5x2'));
await page.screenshot({ path: '/opt/cursor/artifacts/aba-2-nova-escala.png' });

await page.evaluate(() => {
  const button = [...document.querySelectorAll('button')].find((item) => item.textContent?.includes('Padeiro 1'));
  button?.click();
});
await page.waitForFunction(() => document.body.innerText.includes('Trabalha?'));
await page.screenshot({ path: '/opt/cursor/artifacts/aba-2-editor-dias.png' });
await page.evaluate(() => {
  const button = [...document.querySelectorAll('button')].find((item) => item.textContent?.trim() === 'Voltar');
  button?.click();
});

await clickTab('Escala da semana');
await page.waitForFunction(() => document.body.innerText.includes('Manhã'));
await page.screenshot({ path: '/opt/cursor/artifacts/aba-3-escala.png' });

await clickTab('Custos');
await page.waitForFunction(() => document.body.innerText.includes('contador'));
await page.screenshot({ path: '/opt/cursor/artifacts/aba-4-custos.png' });
console.log('tabs ok');
await browser.close();
