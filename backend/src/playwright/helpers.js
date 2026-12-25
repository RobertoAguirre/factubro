export async function fillFirst(page, selectors, value) {
  if (value == null || value === '') return false;
  for (const selector of selectors) {
    const loc = page.locator(selector).first();
    if (await loc.count()) {
      try {
        await loc.fill(String(value), { timeout: 2500 });
        return true;
      } catch {
        try {
          await loc.click({ timeout: 1500 });
          await loc.fill(String(value), { timeout: 2500 });
          return true;
        } catch {
          /* try next */
        }
      }
    }
  }
  return false;
}

export async function clickFirst(page, selectors) {
  for (const selector of selectors) {
    const loc = page.locator(selector).first();
    if (await loc.count()) {
      try {
        await loc.click({ timeout: 2500 });
        return true;
      } catch {
        /* try next */
      }
    }
  }
  return false;
}

export function rfcSelectors() {
  return [
    'input[name*="rfc" i]',
    'input[id*="rfc" i]',
    'input[placeholder*="RFC" i]',
    '#rfc',
    'input[name="RFC"]'
  ];
}

export function folioSelectors() {
  return [
    'input[name*="folio" i]',
    'input[id*="folio" i]',
    'input[name*="referencia" i]',
    'input[id*="referencia" i]',
    'input[placeholder*="folio" i]',
    'input[placeholder*="referencia" i]',
    'input[name*="ticket" i]',
    'input[name*="codigo" i]'
  ];
}
