import fs from 'node:fs';
import path from 'node:path';
import { randomUUID } from 'node:crypto';
import express from 'express';
import cors from 'cors';
import multer from 'multer';
import bcrypt from 'bcryptjs';
import { config } from './config.js';
import { col, connectMongo, nowIso, pingMongo, serialize, serializeAll } from './db.js';
import { authRequired, publicUser, signToken } from './auth.js';
import { encrypt } from './crypto.js';
import { fiscalSnapshot, isValidRfc, normalizeRfc, personTypeFromRfc } from './fiscal.js';
import { ticketPortals } from './catalog.js';
import { createProvider, deleteProvider, findProvider, listProviders, seedBuiltinProviders } from './providers.js';
import { extractTicket } from './ocr.js';
import { enqueue, startWorkerLoop } from './queue.js';

const app = express();
const upload = multer({
  dest: config.uploadDir,
  limits: { fileSize: 12 * 1024 * 1024 }
});

app.set('trust proxy', 1);
app.use(
  cors({
    origin: config.corsOrigin.includes('*') ? true : config.corsOrigin,
    credentials: true
  })
);
app.use(express.json({ limit: '2mb' }));
app.use('/uploads', express.static(config.uploadDir));
app.use('/files', authRequired, express.static(config.invoiceDir));

function ticketView(ticket) {
  const row = serialize(ticket);
  if (!row) return null;
  return { ...row, extracted: row.extracted || {} };
}

async function seedEnvCredentials(userId) {
  if (!config.credentialsJson) return;
  const existing = await col('credentials').countDocuments({ user_id: userId });
  if (existing > 0) return;
  let dict;
  try {
    dict = JSON.parse(config.credentialsJson);
  } catch {
    return;
  }
  const docs = [];
  for (const [provider, value] of Object.entries(dict)) {
    if (!value?.username || !value?.password) continue;
    docs.push({
      _id: randomUUID(),
      user_id: userId,
      provider,
      label: provider,
      username: value.username,
      secret_encrypted: encrypt(value.password),
      extra: {},
      created_at: nowIso()
    });
  }
  if (docs.length) await col('credentials').insertMany(docs);
}

app.get('/health', async (_req, res) => {
  const mongo = await pingMongo().catch(() => false);
  res.status(mongo ? 200 : 503).json({ ok: mongo, mongo, fiscal: fiscalSnapshot() });
});

app.get('/meta', (_req, res) => {
  res.json({ fiscal: fiscalSnapshot(), ticketPortals });
});

app.get('/providers', authRequired, async (req, res) => {
  res.json(await listProviders(req.user.id));
});

app.post('/providers', authRequired, async (req, res) => {
  try {
    const provider = await createProvider(req.user.id, req.body);
    res.json(provider);
  } catch (err) {
    res.status(err.status || 500).json({ error: err.message });
  }
});

app.delete('/providers/:id', authRequired, async (req, res) => {
  try {
    await deleteProvider(req.user.id, req.params.id);
    res.json({ ok: true });
  } catch (err) {
    res.status(err.status || 500).json({ error: err.message });
  }
});

app.post('/auth/register', async (req, res) => {
  const email = String(req.body.email || '')
    .trim()
    .toLowerCase();
  const password = String(req.body.password || '');
  if (!email.includes('@') || password.length < 8) {
    return res.status(400).json({ error: 'Email válido y contraseña de al menos 8 caracteres' });
  }
  const exists = await col('users').findOne({ email });
  if (exists) return res.status(409).json({ error: 'Ese email ya está registrado' });
  const user = { id: randomUUID(), email };
  await col('users').insertOne({
    _id: user.id,
    email,
    password_hash: bcrypt.hashSync(password, 10),
    created_at: nowIso()
  });
  await seedEnvCredentials(user.id);
  res.json({ token: signToken(user), user: publicUser(user) });
});

app.post('/auth/login', async (req, res) => {
  const email = String(req.body.email || '')
    .trim()
    .toLowerCase();
  const password = String(req.body.password || '');
  const user = serialize(await col('users').findOne({ email }));
  if (!user || !bcrypt.compareSync(password, user.password_hash)) {
    return res.status(401).json({ error: 'Email o contraseña incorrectos' });
  }
  await seedEnvCredentials(user.id);
  res.json({ token: signToken(user), user: publicUser(user) });
});

app.get('/me', authRequired, async (req, res) => {
  const rfcs = serializeAll(
    await col('rfcs').find({ user_id: req.user.id }).sort({ is_default: -1, created_at: 1 }).toArray()
  );
  res.json({ user: publicUser(req.user), rfcs, fiscal: fiscalSnapshot() });
});

app.get('/rfcs', authRequired, async (req, res) => {
  res.json(
    serializeAll(await col('rfcs').find({ user_id: req.user.id }).sort({ is_default: -1, created_at: 1 }).toArray())
  );
});

app.post('/rfcs', authRequired, async (req, res) => {
  const rfc = normalizeRfc(req.body.rfc);
  if (!isValidRfc(rfc)) return res.status(400).json({ error: 'RFC inválido' });
  const legalName = String(req.body.legal_name || '').trim();
  const taxRegime = String(req.body.tax_regime || '').trim();
  const postalCode = String(req.body.postal_code || '').trim();
  if (!legalName || !taxRegime || !/^\d{5}$/.test(postalCode)) {
    return res.status(400).json({ error: 'Nombre, régimen y CP de 5 dígitos son obligatorios' });
  }
  const count = await col('rfcs').countDocuments({ user_id: req.user.id });
  const isDefault = Boolean(req.body.is_default || count === 0);
  if (isDefault) await col('rfcs').updateMany({ user_id: req.user.id }, { $set: { is_default: false } });
  const row = {
    _id: randomUUID(),
    user_id: req.user.id,
    rfc,
    legal_name: legalName,
    tax_regime: taxRegime,
    postal_code: postalCode,
    cfdi_use: String(req.body.cfdi_use || 'G03'),
    person_type: personTypeFromRfc(rfc),
    is_default: isDefault,
    created_at: nowIso()
  };
  try {
    await col('rfcs').insertOne(row);
  } catch {
    return res.status(409).json({ error: 'Ese RFC ya está dado de alta' });
  }
  res.json(serialize(row));
});

app.delete('/rfcs/:id', authRequired, async (req, res) => {
  await col('rfcs').deleteOne({ _id: req.params.id, user_id: req.user.id });
  res.json({ ok: true });
});

app.get('/credentials', authRequired, async (req, res) => {
  const rows = serializeAll(await col('credentials').find({ user_id: req.user.id }).sort({ created_at: 1 }).toArray());
  res.json(rows.map(({ secret_encrypted, ...rest }) => rest));
});

app.post('/credentials', authRequired, async (req, res) => {
  const provider = String(req.body.provider || '').trim();
  const username = String(req.body.username || '').trim();
  const password = String(req.body.password || '');
  if (!provider || !username || !password) return res.status(400).json({ error: 'Proveedor, usuario y contraseña' });
  const known = await findProvider(req.user.id, provider);
  if (!known) return res.status(400).json({ error: 'Ese proveedor no está en tu catálogo' });
  const row = {
    _id: randomUUID(),
    user_id: req.user.id,
    provider,
    label: String(req.body.label || known.name),
    username,
    secret_encrypted: encrypt(password),
    extra: req.body.extra || {},
    created_at: nowIso()
  };
  await col('credentials').insertOne(row);
  res.json({ id: row._id, provider: row.provider, label: row.label, username: row.username });
});

app.delete('/credentials/:id', authRequired, async (req, res) => {
  await col('credentials').deleteOne({ _id: req.params.id, user_id: req.user.id });
  res.json({ ok: true });
});

app.get('/tickets', authRequired, async (req, res) => {
  const rows = await col('tickets').find({ user_id: req.user.id }).sort({ created_at: -1 }).toArray();
  res.json(rows.map(ticketView));
});

app.get('/tickets/:id', authRequired, async (req, res) => {
  const ticket = ticketView(await col('tickets').findOne({ _id: req.params.id, user_id: req.user.id }));
  if (!ticket) return res.status(404).json({ error: 'Ticket no encontrado' });
  const job = serialize(await col('jobs').find({ ref_id: ticket.id }).sort({ created_at: -1 }).limit(1).next());
  res.json({ ...ticket, job });
});

app.get('/tickets/:id/screenshot/:kind', authRequired, async (req, res) => {
  const ticket = await col('tickets').findOne({ _id: req.params.id, user_id: req.user.id });
  if (!ticket) return res.status(404).json({ error: 'Ticket no encontrado' });
  const suffix = { antes: '', final: '-final', pregunta: '-pregunta' }[req.params.kind];
  if (suffix === undefined) return res.status(404).json({ error: 'Captura no disponible' });
  const file = path.join(config.screenshotDir, `${ticket._id}${suffix}.png`);
  if (!fs.existsSync(file)) return res.status(404).json({ error: 'Captura no disponible' });
  res.set('Cache-Control', 'no-store');
  res.sendFile(file);
});

app.post('/tickets', authRequired, upload.single('photo'), async (req, res) => {
  if (!req.file) return res.status(400).json({ error: 'Sube una foto del ticket' });
  const ext = path.extname(req.file.originalname || '').toLowerCase() || '.jpg';
  const filename = `${req.file.filename}${ext}`;
  const dest = path.join(config.uploadDir, filename);
  fs.renameSync(req.file.path, dest);

  let rfcId = req.body.rfc_id || null;
  if (!rfcId) {
    rfcId = (await col('rfcs').findOne({ user_id: req.user.id, is_default: true }))?._id || null;
  }

  const extracted = await extractTicket(dest);
  const ticket = {
    _id: randomUUID(),
    user_id: req.user.id,
    rfc_id: rfcId,
    image_path: filename,
    merchant: extracted.portalName || extracted.merchant,
    portal_url: extracted.portalUrl,
    extracted,
    status: extracted.ready && rfcId ? 'queued' : 'needs_review',
    notes: extracted.ocrError || (rfcId ? null : 'Agrega un RFC para facturar'),
    created_at: nowIso()
  };
  await col('tickets').insertOne(ticket);

  let job = null;
  if (ticket.status === 'queued') job = await enqueue({ userId: req.user.id, type: 'ticket', refId: ticket._id });
  res.json({ ...ticketView(ticket), job });
});

app.post('/tickets/:id/answer', authRequired, async (req, res) => {
  const answer = String(req.body.answer || '').trim();
  if (!answer) return res.status(400).json({ error: 'Escribe una respuesta' });
  const updated = await col('tickets').updateOne(
    { _id: req.params.id, user_id: req.user.id, 'question.id': String(req.body.question_id || '') },
    { $set: { 'question.answer': answer } }
  );
  if (!updated.matchedCount) return res.status(409).json({ error: 'Esa pregunta ya no está activa' });
  res.json({ ok: true });
});

app.post('/tickets/:id/confirm', authRequired, async (req, res) => {
  const ticket = serialize(await col('tickets').findOne({ _id: req.params.id, user_id: req.user.id }));
  if (!ticket) return res.status(404).json({ error: 'Ticket no encontrado' });
  if (!['needs_review', 'failed'].includes(ticket.status)) {
    return res.status(409).json({ error: 'Este ticket ya está en proceso o facturado' });
  }
  const extracted = { ...(ticket.extracted || {}), ...req.body.extracted };
  const rfcId = req.body.rfc_id || ticket.rfc_id;
  if (!rfcId) return res.status(400).json({ error: 'Elige un RFC' });
  await col('tickets').updateOne(
    { _id: ticket.id },
    {
      $set: {
        rfc_id: rfcId,
        merchant: extracted.portalName || extracted.merchant,
        portal_url: extracted.portalUrl,
        extracted,
        status: 'queued',
        notes: null,
        submitted_at: null
      }
    }
  );
  const job = await enqueue({ userId: req.user.id, type: 'ticket', refId: ticket.id });
  res.json({ ok: true, job });
});

app.post('/infra/run', authRequired, async (req, res) => {
  const n = await col('credentials').countDocuments({ user_id: req.user.id });
  if (!n) return res.status(400).json({ error: 'Guarda al menos una credencial de infraestructura' });
  const job = await enqueue({ userId: req.user.id, type: 'infra', refId: null });
  res.json(job);
});

app.get('/jobs', authRequired, async (req, res) => {
  res.json(serializeAll(await col('jobs').find({ user_id: req.user.id }).sort({ created_at: -1 }).limit(50).toArray()));
});

app.get('/jobs/:id', authRequired, async (req, res) => {
  const job = serialize(await col('jobs').findOne({ _id: req.params.id, user_id: req.user.id }));
  if (!job) return res.status(404).json({ error: 'Trabajo no encontrado' });
  res.json(job);
});

app.get('/invoices', authRequired, async (req, res) => {
  res.json(serializeAll(await col('invoices').find({ user_id: req.user.id }).sort({ created_at: -1 }).toArray()));
});

app.get('/invoices/:id/download/:kind', authRequired, async (req, res) => {
  const invoice = serialize(await col('invoices').findOne({ _id: req.params.id, user_id: req.user.id }));
  if (!invoice) return res.status(404).json({ error: 'Factura no encontrada' });
  const file = req.params.kind === 'xml' ? invoice.xml_path : invoice.pdf_path;
  if (!file || !fs.existsSync(file)) return res.status(404).json({ error: 'Archivo no disponible' });
  res.download(file);
});

app.use((err, _req, res, _next) => {
  console.error(err);
  res.status(500).json({ error: 'Error interno' });
});

await connectMongo();
await seedBuiltinProviders();
await col('jobs').updateMany({ status: 'running' }, { $set: { status: 'queued', updated_at: nowIso() } });
app.listen(config.port, config.host, () => {
  console.log(`FactuBro API en http://${config.host}:${config.port}`);
  console.log(`MongoDB Atlas: ${config.mongoDb}`);
  if (process.env.WORKER_INLINE !== 'false') startWorkerLoop();
});
