'use strict';

const { chromium } = require('playwright');
const fs = require('fs');

const baseUrl = process.env.FOUR_EYES_URL || 'http://localhost:4004';
const outputDir = process.env.DEMO_WORKDIR || '/tmp/four-eyes-demo';
const chromePath = '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';

async function pause(page, ms = 1000) {
  await page.waitForTimeout(ms);
}

async function smoothScroll(page, targetRatio) {
  await page.evaluate(async (ratio) => {
    const distance = Math.max(0, document.documentHeight || document.body.scrollHeight);
    const target = Math.floor(distance * ratio);
    window.scrollTo({ top: target, behavior: 'smooth' });
  }, targetRatio);
  await pause(page, 900);
}

async function main() {
  if (!fs.existsSync(chromePath)) throw new Error(`Google Chrome not found at ${chromePath}`);
  fs.mkdirSync(outputDir, { recursive: true });

  const browser = await chromium.launch({
    headless: false,
    executablePath: chromePath,
    args: ['--disable-infobars', '--no-first-run', '--no-default-browser-check'],
  });

  const context = await browser.newContext({
    viewport: { width: 1920, height: 1080 },
    screen: { width: 1920, height: 1080 },
    recordVideo: { dir: outputDir, size: { width: 1920, height: 1080 } },
  });
  const page = await context.newPage();

  await page.goto(baseUrl, { waitUntil: 'networkidle' });
  await pause(page, 1800);

  await page.getByRole('button', { name: 'Launch Four Eyes' }).click();
  await pause(page, 1500);
  await smoothScroll(page, 0.18);

  await page.getByRole('button', { name: /^03 Treasury$/ }).click();
  await pause(page, 1800);
  await smoothScroll(page, 0.16);

  await page.getByRole('button', { name: /^04 Vendors$/ }).click();
  await pause(page, 1600);
  await smoothScroll(page, 0.20);

  await page.getByRole('button', { name: /^05 Agent desk$/ }).click();
  await pause(page, 1300);
  await page.getByRole('button', { name: 'Process invoice' }).click();
  await pause(page, 500);
  await page.getByRole('button', { name: 'A clean invoice', exact: true }).click();
  await pause(page, 900);
  await page.getByRole('button', { name: 'Add and run both agents', exact: true }).click();
  await pause(page, 1800);

  await page.getByRole('button', { name: 'Payment approval' }).click();
  await pause(page, 1400);
  await smoothScroll(page, 0.20);

  await page.getByRole('button', { name: 'Agent desk' }).click();
  await pause(page, 1000);
  await page.getByRole('button', { name: 'Process invoice' }).click();
  await pause(page, 500);
  await page.getByRole('button', { name: 'Look-alike wallet', exact: true }).click();
  await pause(page, 900);
  await page.getByRole('button', { name: 'Add and run both agents' }).click();
  await pause(page, 1800);

  await page.getByRole('button', { name: 'Run both agents on every invoice' }).click();
  await pause(page, 3000);

  await page.getByRole('button', { name: 'Transactions & audit' }).click();
  await pause(page, 1300);
  await smoothScroll(page, 0.25);

  await page.goto('https://sepolia.etherscan.io/address/0x4F978c9265f9399732cECd7Bdf9b3BEf40b99621', { waitUntil: 'domcontentloaded' });
  await pause(page, 5000);

  await page.goto(baseUrl + '/#/landing', { waitUntil: 'networkidle' });
  await pause(page, 2200);

  await page.close();
  await context.close();
  await browser.close();

  const videos = fs.readdirSync(outputDir).filter((name) => name.endsWith('.webm')).map((name) => `${outputDir}/${name}`);
  if (!videos.length) throw new Error('Playwright did not create a browser recording');
  console.log(JSON.stringify({ recorded: videos.sort().at(-1) }));
}

main().catch((error) => {
  console.error(error.stack || error);
  process.exit(1);
});
