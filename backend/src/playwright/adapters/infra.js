import fs from 'node:fs';
import path from 'node:path';
import { config } from '../../config.js';
import { providerById } from '../../catalog.js';
import { clickFirst, fillFirst } from '../helpers.js';

export async function runInfraAdapter({ page, credential, secret, log }) {
  const provider = providerById(credential.provider);
  if (!provider) throw new Error(`Proveedor no soportado: ${credential.provider}`);

  log(`Entrando a ${provider.name}`);
  await page.goto(provider.loginUrl, { waitUntil: 'domcontentloaded' });
  await page.waitForTimeout(1200);

  await fillFirst(page, ['input[type="email"]', 'input[name="email"]', 'input[name="username"]', 'input[id*="email" i]', 'input[id*="user" i]'], credential.username);
  await clickFirst(page, ['button:has-text("Continue")', 'button:has-text("Continuar")', 'button:has-text("Next")', 'button[type="submit"]']);
  await page.waitForTimeout(800);
  await fillFirst(page, ['input[type="password"]', 'input[name="password"]'], secret);
  await clickFirst(page, ['button[type="submit"]', 'button:has-text("Sign in")', 'button:has-text("Log in")', 'button:has-text("Iniciar")']);
  await page.waitForTimeout(2500);

  log(`Abriendo facturación de ${provider.name}`);
  await page.goto(provider.billingUrl, { waitUntil: 'domcontentloaded' });
  await page.waitForTimeout(2000);

  const dir = path.join(config.invoiceDir, credential.user_id, `infra-${credential.provider}-${Date.now()}`);
  fs.mkdirSync(dir, { recursive: true });
  const shot = path.join(dir, 'billing.png');
  await page.screenshot({ path: shot, fullPage: true });

  const files = [shot];
  const links = page.locator('a:has-text("Invoice"), a:has-text("invoice"), a:has-text("Factura"), a:has-text("Download"), a:has-text("PDF")');
  const count = Math.min(await links.count(), 8);
  for (let i = 0; i < count; i += 1) {
    const downloadPromise = page.waitForEvent('download', { timeout: 5000 }).catch(() => null);
    try {
      await links.nth(i).click({ timeout: 2500 });
    } catch {
      continue;
    }
    const download = await downloadPromise;
    if (download) {
      const dest = path.join(dir, download.suggestedFilename());
      await download.saveAs(dest);
      files.push(dest);
      log(`Descargado ${dest}`);
    }
  }

  return {
    files,
    screenshot: shot,
    merchant: provider.name,
    needsHuman: files.length <= 1,
    message:
      files.length <= 1
        ? `${provider.name}: se abrió facturación y se guardó captura. Si pide 2FA o captcha, hay que completar ese paso.`
        : `${provider.name}: invoices descargados`
  };
}
