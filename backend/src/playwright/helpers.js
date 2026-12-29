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
