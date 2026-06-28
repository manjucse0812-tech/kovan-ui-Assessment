import { Before, After, setDefaultTimeout } from '@cucumber/cucumber';
import { chromium, Browser, Page } from 'playwright';

setDefaultTimeout(60000);

let browser: Browser;
let page: Page;

Before(async function () {
  browser = await chromium.launch({
    headless: false,
    slowMo: 500,
    args: ['--start-maximized'],
  });
  const context = await browser.newContext({ viewport: null });
  page = await context.newPage();
});

After(async function () {
  await page?.close();
  await browser?.close();
});

export { page };
