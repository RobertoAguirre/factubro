import fs from 'node:fs';
import path from 'node:path';
import { config } from '../../config.js';
import { clickFirst, fillFirst, folioSelectors, rfcSelectors } from '../helpers.js';

const captchaSelector = '[id*="captcha" i], [name*="captcha" i], [placeholder*="captcha" i], img[src*="captcha" i], iframe[src*="captcha" i]';

export async function runTicketAdapter({ page, ticket, rfc, extracted, log }) {
  const url = extracted.portalUrl || ticket.portal_url;
  if (!url) throw new Error('No hay URL de portal. Confirma el comercio o escribe la URL del ticket.');

  const filled = [];
  const missing = [];
  async function fill(label, selectors, value) {
    if (value == null || value === '') {
      await log(`${label}: sin dato`);
      return;
    }
    const ok = await fillFirst(page, selectors, value);
    (ok ? filled : missing).push(label);
    await log(ok ? `${label}: llenado con ${value}` : `${label}: no encontré el campo en el portal`);
  }

  await log(`Abriendo ${url}`);
  const response = await page.goto(url, { waitUntil: 'domcontentloaded' });
  await page.waitForTimeout(1500);
  await log(`Página abierta: ${page.url()} (HTTP ${response?.status() ?? 'sin respuesta'})`);

  await fill('Folio', folioSelectors(), extracted.folio);
  await fill('WebID', ['input[name*="web" i]', 'input[id*="web" i]', 'input[placeholder*="Web" i]'], extracted.webId);
  await fill('Estación', ['input[name*="estacion" i]', 'input[id*="estacion" i]'], extracted.station);
  await fill('Total', ['input[name*="total" i]', 'input[id*="total" i]', 'input[name*="importe" i]', 'input[placeholder*="total" i]'], extracted.total);
  await fill('Fecha', ['input[type="date"]', 'input[name*="fecha" i]'], extracted.date);
  const searched = await clickFirst(page, ['button:has-text("Continuar")', 'button:has-text("Buscar")', 'button:has-text("Validar")', 'input[type="submit"]']);
  await log(searched ? 'Botón de continuar: pulsado' : 'Botón de continuar: no encontrado');
  await page.waitForTimeout(1200);

  await fill('RFC', rfcSelectors(), rfc.rfc);
  await fill('Nombre', ['input[name*="razon" i]', 'input[name*="nombre" i]', 'input[id*="nombre" i]', 'input[placeholder*="razón" i]', 'input[placeholder*="nombre" i]'], rfc.legal_name);
  await fill('Código postal', ['input[name*="cp" i]', 'input[name*="postal" i]', 'input[id*="cp" i]', 'input[placeholder*="postal" i]'], rfc.postal_code);
  await fill('Régimen', ['input[name*="regimen" i]', 'select[name*="regimen" i]', 'input[id*="regimen" i]'], rfc.tax_regime);
  await fill('Uso CFDI', ['select[name*="uso" i]', 'input[name*="uso" i]', 'select[id*="uso" i]'], rfc.cfdi_use);
  await fill('Email', ['input[type="email"]', 'input[name*="mail" i]', 'input[name*="correo" i]'], ticket.email);

  const captcha = (await page.locator(captchaSelector).count()) > 0;
  await log(captcha ? 'Captcha: detectado' : 'Captcha: no detectado');

  await page.screenshot({ path: path.join(config.screenshotDir, `${ticket.id}.png`), fullPage: true });

  const downloadDir = path.join(config.invoiceDir, ticket.user_id, ticket.id);
  fs.mkdirSync(downloadDir, { recursive: true });

  const downloadPromise = page.waitForEvent('download', { timeout: 8000 }).catch(() => null);
  const submitted = await clickFirst(page, [
    'button:has-text("Facturar")',
    'button:has-text("Generar")',
    'button:has-text("Emitir")',
    'a:has-text("XML")',
    'a:has-text("PDF")',
    'button[type="submit"]'
  ]);
  await log(submitted ? 'Botón de facturar: pulsado' : 'Botón de facturar: no encontrado');
  const download = await downloadPromise;
  const files = [];
  if (download) {
    const dest = path.join(downloadDir, download.suggestedFilename());
    await download.saveAs(dest);
    files.push(dest);
    await log(`Descargado ${download.suggestedFilename()}`);
  }

  const after = path.join(config.screenshotDir, `${ticket.id}-final.png`);
  await page.screenshot({ path: after, fullPage: true });
  await log(`Página final: ${page.url()}`);

  const summary = [
    'No se descargó la factura.',
    `Llenado: ${filled.join(', ') || 'nada'}.`,
    missing.length ? `Campos no encontrados: ${missing.join(', ')}.` : '',
    captcha ? 'El portal pide captcha.' : '',
    submitted ? 'Se pulsó el botón de facturar: revisa el portal antes de reintentar.' : 'No se pulsó ningún botón de facturar.'
  ];

  return {
    files,
    screenshot: after,
    merchant: extracted.portalName || extracted.merchant,
    needsHuman: files.length === 0,
    message: files.length ? 'Factura descargada' : summary.filter(Boolean).join(' ')
  };
}
