import { infraProviders } from './catalog.js';
import { config } from './config.js';

function isHttpUrl(value) {
  try {
    const url = new URL(String(value || ''));
    return url.protocol === 'http:' || url.protocol === 'https:';
  } catch {
    return false;
  }
}

const KNOWN = {
  render: {
    loginUrl: 'https://dashboard.render.com/login',
    billingUrl: 'https://dashboard.render.com/billing'
  },
  cursor: {
    loginUrl: 'https://cursor.com/login',
    billingUrl: 'https://cursor.com/settings'
  },
  openai: {
    loginUrl: 'https://platform.openai.com/login',
    billingUrl: 'https://platform.openai.com/settings/organization/billing'
  },
  anthropic: {
    loginUrl: 'https://console.anthropic.com/login',
    billingUrl: 'https://console.anthropic.com/settings/billing'
  },
  netlify: {
    loginUrl: 'https://app.netlify.com/login',
    billingUrl: 'https://app.netlify.com/user/billing'
  },
  railway: {
    loginUrl: 'https://railway.com/login',
    billingUrl: 'https://railway.com/account/billing'
  },
  mongodb: {
    loginUrl: 'https://account.mongodb.com/account/login',
    billingUrl: 'https://cloud.mongodb.com/v2#/billing'
  },
  atlas: {
    loginUrl: 'https://account.mongodb.com/account/login',
    billingUrl: 'https://cloud.mongodb.com/v2#/billing'
  }
};

function parseJson(text) {
  const cleaned = String(text || '')
    .replace(/^```json\s*/i, '')
    .replace(/^```\s*/i, '')
    .replace(/```$/, '')
    .trim();
  return JSON.parse(cleaned);
}

function knownFor(name) {
  const key = String(name || '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '');
  const builtin = infraProviders.find((p) => {
    const id = String(p.id || '').replace(/[^a-z0-9]+/g, '');
    const label = String(p.name || '')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '');
    return key === id || key === label || (id.length >= 4 && key.includes(id));
  });
  if (builtin) return { loginUrl: builtin.loginUrl, billingUrl: builtin.billingUrl };
  if (KNOWN[key]) return KNOWN[key];
  for (const [known, urls] of Object.entries(KNOWN)) {
    if (known.length >= 4 && key.includes(known)) return urls;
  }
  return null;
}

async function withGemini(name) {
  const url = `https://generativelanguage.googleapis.com/v1beta/models/${config.geminiModel}:generateContent?key=${config.geminiKey}`;
  const res = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      contents: [
        {
          parts: [
            {
              text: `Eres un asistente que encuentra URLs oficiales de proveedores cloud/SaaS.
Proveedor: ${name}
Responde SOLO JSON válido:
{"loginUrl":"https://...","billingUrl":"https://..."}
loginUrl debe ser la página oficial de inicio de sesión.
billingUrl debe ser la página oficial de facturas, billing o invoices.
Si no estás seguro, usa null.`
            }
          ]
        }
      ]
    })
  });
  if (!res.ok) throw new Error(`Gemini ${res.status}`);
  const data = await res.json();
  const text = data.candidates?.[0]?.content?.parts?.map((p) => p.text).join('\n') || '';
  return parseJson(text);
}

async function withOpenAI(name) {
  const res = await fetch('https://api.openai.com/v1/chat/completions', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${config.openaiKey}`,
      'Content-Type': 'application/json'
    },
    body: JSON.stringify({
      model: config.openaiModel,
      response_format: { type: 'json_object' },
      messages: [
        {
          role: 'user',
          content: `Devuelve JSON {"loginUrl":"","billingUrl":""} con las URLs oficiales de login y facturación de ${name}.`
        }
      ]
    })
  });
  if (!res.ok) throw new Error(`OpenAI ${res.status}`);
  const data = await res.json();
  return parseJson(data.choices?.[0]?.message?.content || '{}');
}

function relatedHost(url, name) {
  try {
    const host = new URL(url).hostname.toLowerCase().replace(/^www\./, '');
    const key = String(name || '')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '');
    if (key.length < 3) return false;
    return host.replace(/[^a-z0-9]+/g, '').includes(key.slice(0, Math.min(key.length, 8)));
  } catch {
    return false;
  }
}

function pickUrl(urls, name, hints) {
  const clean = urls.filter((url) => isHttpUrl(url) && relatedHost(url, name));
  return clean.find((url) => hints.some((hint) => url.toLowerCase().includes(hint))) || clean[0] || null;
}

async function searchLinks(query) {
  const res = await fetch(`https://html.duckduckgo.com/html/?q=${encodeURIComponent(query)}`, {
    headers: { 'User-Agent': 'Mozilla/5.0 FactuBro' }
  });
  if (!res.ok) return [];
  const html = await res.text();
  return [...html.matchAll(/uddg=([^&"]+)/g)]
    .map((match) => {
      try {
        return decodeURIComponent(match[1]);
      } catch {
        return '';
      }
    })
    .filter(isHttpUrl);
}

async function withSearch(name) {
  const [loginLinks, billingLinks] = await Promise.all([
    searchLinks(`${name} official login`),
    searchLinks(`${name} billing invoices`)
  ]);
  return {
    loginUrl: pickUrl(loginLinks, name, ['login', 'signin', 'sign-in', 'auth']),
    billingUrl: pickUrl(billingLinks, name, ['billing', 'invoice', 'invoices', 'factura', 'payment'])
  };
}

function validPair(found) {
  return {
    loginUrl: isHttpUrl(found?.loginUrl) ? found.loginUrl : null,
    billingUrl: isHttpUrl(found?.billingUrl) ? found.billingUrl : null
  };
}

export async function discoverProviderUrls(name) {
  const known = knownFor(name);
  if (known) return known;

  let found = { loginUrl: null, billingUrl: null };
  try {
    if (config.geminiKey) found = validPair(await withGemini(name));
    else if (config.openaiKey) found = validPair(await withOpenAI(name));
  } catch {
    found = { loginUrl: null, billingUrl: null };
  }

  if (!found.loginUrl || !found.billingUrl) {
    try {
      const searched = validPair(await withSearch(name));
      found = {
        loginUrl: found.loginUrl || searched.loginUrl,
        billingUrl: found.billingUrl || searched.billingUrl
      };
    } catch {
      // keep AI result
    }
  }

  return found;
}
