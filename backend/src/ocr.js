import fs from 'node:fs';
import path from 'node:path';
import { config } from './config.js';
import { matchPortal } from './catalog.js';

const PROMPT = `Eres un extractor de tickets fiscales mexicanos. Lee la imagen y responde SOLO JSON válido, sin markdown, con estas claves:
{
  "merchant": "nombre del comercio o gasolinera",
  "rfcEmisor": "RFC del emisor si aparece",
  "folio": "folio, referencia, codigo de factura o transaccion",
  "webId": "web id si aparece",
  "station": "numero de estacion si aparece",
  "date": "YYYY-MM-DD si se puede",
  "time": "HH:MM:SS si aparece",
  "total": numero o null,
  "payment": "efectivo|debito|credito|transferencia|otro",
  "portalUrl": "URL de facturacion impresa en el ticket si aparece",
  "rawText": "texto relevante del ticket"
}
Si un dato no está, usa null.`;

function mimeFromPath(filePath) {
  const ext = path.extname(filePath).toLowerCase();
  if (ext === '.png') return 'image/png';
  if (ext === '.webp') return 'image/webp';
  if (ext === '.gif') return 'image/gif';
  return 'image/jpeg';
}

function parseJson(text) {
  const cleaned = String(text || '')
    .replace(/^```json\s*/i, '')
    .replace(/^```\s*/i, '')
    .replace(/```$/, '')
    .trim();
  return JSON.parse(cleaned);
}

async function withGemini(filePath) {
  const bytes = fs.readFileSync(filePath).toString('base64');
  const url = `https://generativelanguage.googleapis.com/v1beta/models/${config.geminiModel}:generateContent?key=${config.geminiKey}`;
  const res = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      contents: [
        {
          parts: [
            { text: PROMPT },
            { inline_data: { mime_type: mimeFromPath(filePath), data: bytes } }
          ]
        }
      ]
    })
  });
  if (!res.ok) throw new Error(`Gemini ${res.status}: ${await res.text()}`);
  const data = await res.json();
  const text = data.candidates?.[0]?.content?.parts?.map((p) => p.text).join('\n') || '';
  return parseJson(text);
}

async function withOpenAI(filePath) {
  const bytes = fs.readFileSync(filePath).toString('base64');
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
          content: [
            { type: 'text', text: PROMPT },
            { type: 'image_url', image_url: { url: `data:${mimeFromPath(filePath)};base64,${bytes}` } }
          ]
        }
      ]
    })
  });
  if (!res.ok) throw new Error(`OpenAI ${res.status}: ${await res.text()}`);
  const data = await res.json();
  return parseJson(data.choices?.[0]?.message?.content || '{}');
}

export async function extractTicket(filePath) {
  let extracted = {
    merchant: null,
    rfcEmisor: null,
    folio: null,
    webId: null,
    station: null,
    date: null,
    time: null,
    total: null,
    payment: null,
    portalUrl: null,
    rawText: null,
    source: 'manual'
  };

  try {
    if (config.geminiKey) {
      extracted = { ...extracted, ...(await withGemini(filePath)), source: 'gemini' };
    } else if (config.openaiKey) {
      extracted = { ...extracted, ...(await withOpenAI(filePath)), source: 'openai' };
    }
  } catch (err) {
    extracted.ocrError = err.message;
  }

  const portal = matchPortal(`${extracted.merchant || ''} ${extracted.rawText || ''} ${extracted.portalUrl || ''}`);
  if (!extracted.portalUrl && portal) extracted.portalUrl = portal.url;
  extracted.portalId = portal?.id || null;
  extracted.portalName = portal?.name || extracted.merchant;
  extracted.deadlineHours = portal?.hours ?? null;
  extracted.ready = Boolean(extracted.folio && (extracted.portalUrl || extracted.merchant));
  return extracted;
}
