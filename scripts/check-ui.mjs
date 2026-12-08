import puppeteer from 'puppeteer-core';

const browser = await puppeteer.launch({
  executablePath: '/usr/local/bin/google-chrome',
  headless: true,
  args: ['--no-sandbox', '--disable-dev-shm-usage'],
});
const page = await browser.newPage();
const errors = [];
page.on('pageerror', (error) => errors.push(`pageerror ${error}`));
page.on('console', (message) => {
  if (message.type() === 'error') errors.push(`console ${message.text()}`);
});

async function clickText(text) {
  const ok = await page.evaluate((label) => {
    const button = [...document.querySelectorAll('button')].find((item) => item.textContent?.includes(label));
    button?.click();
    return Boolean(button);
  }, text);
  if (!ok) errors.push(`não achei o botão ${text}`);
}

await page.setViewport({ width: 412, height: 915, deviceScaleFactor: 1 });
await page.goto('http://127.0.0.1:5173/', { waitUntil: 'networkidle0' });
await page.waitForSelector('[data-screen="hoje"]');
const home = await page.evaluate(() => {
  const button = [...document.querySelectorAll('button')].find((item) => item.textContent?.includes('Ontem'));
  return {
    text: document.body.innerText,
    buttonHeight: button?.getBoundingClientRect().height ?? 0,
    bodySize: parseFloat(getComputedStyle(document.body).fontSize),
  };
});
if (home.buttonHeight < 56) errors.push(`botão Ontem com ${home.buttonHeight}px`);
if (home.bodySize < 19) errors.push(`fonte base ${home.bodySize}`);
if (!home.text.includes('Manhã') || !home.text.includes('Tarde')) errors.push('home sem manhã e tarde');
if (/jornada|rodízio|\bturno\b/i.test(home.text)) errors.push('palavra técnica na home');

await clickText('Funcionários');
await page.waitForFunction(() => document.body.innerText.includes('Toque no nome'));
await clickText('Padeiro 1');
await page.waitForSelector('input');
await page.$eval('input', (input) => {
  input.focus();
});
await page.locator('input').fill('Maria do Pão');
await clickText('Salvar');
await page.waitForSelector('#confirm-title');
const question = await page.$eval('#confirm-title', (node) => node.textContent);
if (question !== 'Salvar esta mudança?') errors.push(`confirmação: ${question}`);
await page.evaluate(() => {
  const button = [...document.querySelectorAll('.dialog button')].find((item) => item.textContent?.trim() === 'Sim');
  button?.click();
});
await page.waitForFunction(() => document.body.innerText.includes('Maria do Pão'));
await clickText('Hoje');
await page.waitForSelector('[data-screen="hoje"]');
const renamed = await page.evaluate(() => document.body.innerText.includes('Maria do Pão'));
if (!renamed) errors.push('nome novo não apareceu em Hoje');

await clickText('Semana');
await page.waitForFunction(() => document.body.innerText.includes('Segunda-feira'));
await clickText('Mais opções');
await page.waitForFunction(() => document.body.innerText.includes('Montar a escala'));
await clickText('Quantas pessoas faltam');
await page.waitForFunction(() => document.body.innerText.includes('Padeiro de manhã'));
const coverage = await page.evaluate(() => document.body.innerText);
if (!coverage.includes('16 horas')) errors.push('cobertura sem 16 horas');
if (!coverage.includes('meio período')) errors.push('cobertura sem meio período');
await clickText('Voltar');
await clickText('Custos do mês');
await page.waitForFunction(() => document.body.innerText.includes('contador'));
const cost = await page.evaluate(() => document.body.innerText);
if (!cost.includes('5.095')) errors.push(`custo sem 5.095: ${cost.slice(0, 400)}`);
if (!cost.includes('Simples Nacional')) errors.push('sem nota do Simples');

await clickText('Mais opções');
await clickText('Ver o mês');
await page.waitForFunction(() => document.body.innerText.includes('Baixar planilha'));
await page.evaluate(() => { window.print = () => undefined; });
await clickText('Imprimir');
await page.waitForFunction(() => (document.querySelector('#print-root')?.textContent ?? '').includes('M = manhã'));
const targets = await page.evaluate(() => {
  const buttons = [...document.querySelectorAll('button')];
  return buttons.filter((button) => button.getBoundingClientRect().height > 0 && button.getBoundingClientRect().height < 56).map((button) => button.textContent?.trim());
});
const tooSmall = targets.filter((label) => label && !label.includes('Fechar'));
if (tooSmall.length) errors.push(`botões baixos: ${tooSmall.join(' | ')}`);

console.log(errors.length ? `FALHAS\n${errors.join('\n')}` : 'FLUXO OK');
await browser.close();
if (errors.length) process.exit(1);
