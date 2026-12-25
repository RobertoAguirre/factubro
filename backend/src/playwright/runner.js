import { chromium } from 'playwright';
import { config } from '../config.js';
import { runTicketAdapter } from './adapters/ticket.js';
import { runInfraAdapter } from './adapters/infra.js';

export async function withBrowser(fn) {
  const browser = await chromium.launch({ headless: config.playwrightHeadless });
  const context = await browser.newContext({
    acceptDownloads: true,
    locale: 'es-MX',
    timezoneId: config.tz,
    viewport: { width: 1360, height: 900 }
  });
  context.setDefaultTimeout(config.playwrightTimeout);
  const page = await context.newPage();
  try {
    return await fn({ browser, context, page });
  } finally {
    await browser.close();
  }
}

export async function runTicketJob(payload) {
  return withBrowser(({ page }) => runTicketAdapter({ page, ...payload }));
}

export async function runInfraJob(payload) {
  return withBrowser(({ page }) => runInfraAdapter({ page, ...payload }));
}
