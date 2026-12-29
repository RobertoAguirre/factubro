import { config } from './config.js';

const RETRYABLE = [429, 500, 502, 503, 504];
const TIMEOUT_MS = 120000;

async function post(name, url, headers, body) {
  for (let attempt = 1; ; attempt += 1) {
    const res = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', ...headers },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(TIMEOUT_MS)
    });
    if (res.ok) return res.json();
    if (attempt === 3 || !RETRYABLE.includes(res.status)) {
      throw new Error(`${name} ${res.status}: ${(await res.text()).slice(0, 300)}`);
    }
    await new Promise((resolve) => setTimeout(resolve, attempt * 3000));
  }
}

async function deepinfra(parts, { schema }) {
  const content = parts.map((part) =>
    part.image
      ? { type: 'image_url', image_url: { url: `data:${part.mimeType};base64,${part.image.toString('base64')}` } }
      : { type: 'text', text: part.text }
  );
  const body = {
    model: config.deepinfraModel,
    max_tokens: 8000,
    reasoning_effort: 'low',
    messages: [{ role: 'user', content }]
  };
  if (schema) body.response_format = { type: 'json_schema', json_schema: { name: 'respuesta', schema } };
  const url = 'https://api.deepinfra.com/v1/openai/chat/completions';
  const data = await post('DeepInfra', url, { Authorization: `Bearer ${config.deepinfraKey}` }, body);
  return data.choices?.[0]?.message?.content || '';
}

async function deepseek(parts, { schema, search }) {
  const content = parts.map((part) =>
    part.image
      ? { type: 'input_image', image_url: `data:${part.mimeType};base64,${part.image.toString('base64')}` }
      : { type: 'input_text', text: part.text }
  );
  const body = {
    model: search ? 'deepseek-v4-pro' : config.deepseekModel,
    reasoning: { effort: search ? 'none' : 'low' },
    input: [{ role: 'user', content }]
  };
  if (schema) body.text = { format: { type: 'json_schema', name: 'respuesta', schema } };
  if (search) body.tools = [{ type: 'web_search' }];
  const data = await post('DeepSeek', 'https://api.deepseek.com/responses', { Authorization: `Bearer ${config.deepseekKey}` }, body);
  return (data.output || [])
    .filter((item) => item.type === 'message')
    .flatMap((item) => item.content)
    .map((item) => item.text || '')
    .join('');
}

async function gemini(parts, { schema, search }) {
  const body = {
    contents: [
      {
        role: 'user',
        parts: parts.map((part) =>
          part.image ? { inline_data: { mime_type: part.mimeType, data: part.image.toString('base64') } } : { text: part.text }
        )
      }
    ]
  };
  if (schema) body.generationConfig = { responseMimeType: 'application/json', responseSchema: schema };
  if (search) body.tools = [{ google_search: {} }];
  const url = `https://generativelanguage.googleapis.com/v1beta/models/${config.geminiModel}:generateContent`;
  const data = await post('Gemini', url, { 'x-goog-api-key': config.geminiKey }, body);
  return (data.candidates?.[0]?.content?.parts || [])
    .filter((part) => part.text && !part.thought)
    .map((part) => part.text)
    .join('');
}

// parts: [{ text }] o [{ image: Buffer, mimeType }]. Con schema devuelve un objeto; sin él, texto.
export async function askAI(parts, options = {}) {
  const providers = [
    config.deepinfraKey && !options.search && deepinfra, // no ofrece búsqueda web
    config.deepseekKey && deepseek,
    config.geminiKey && gemini
  ].filter(Boolean);
  if (!providers.length) throw new Error('Falta DEEPINFRA_API_KEY (no busca en internet), DEEPSEEK_API_KEY o GEMINI_API_KEY');
  const errors = [];
  for (const ask of providers) {
    try {
      const text = await ask(parts, options);
      if (!text) throw new Error(`${ask.name} no devolvió respuesta`);
      return options.schema ? JSON.parse(text) : text;
    } catch (err) {
      errors.push(err.message);
    }
  }
  throw new Error(errors.join(' | '));
}
