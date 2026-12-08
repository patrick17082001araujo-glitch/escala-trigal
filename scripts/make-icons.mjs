import puppeteer from 'puppeteer-core';
import { copyFile } from 'node:fs/promises';

const browser = await puppeteer.launch({
  executablePath: '/usr/local/bin/google-chrome',
  headless: true,
  args: ['--no-sandbox', '--disable-dev-shm-usage'],
});
const page = await browser.newPage();
async function shoot(file, size, out) {
  await page.setViewport({ width: size, height: size, deviceScaleFactor: 1 });
  await page.goto(`file://${file}`, { waitUntil: 'load' });
  await page.screenshot({ path: out, clip: { x: 0, y: 0, width: size, height: size } });
}
const root = '/agent/repos/tmp-08f363cdbed2e15d';
await shoot(`${root}/scripts/icon-512.html`, 512, `${root}/public/icons/icon-512.png`);
await shoot(`${root}/scripts/icon-512.html`, 192, `${root}/public/icons/icon-192.png`);
await shoot(`${root}/scripts/icon-mask.html`, 512, `${root}/public/icons/icon-maskable-512.png`);
await copyFile(`${root}/public/icons/icon-192.png`, `${root}/public/apple-touch-icon.png`);
await browser.close();
console.log('icons ok');
