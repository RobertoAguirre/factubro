import fs from 'node:fs';
import path from 'node:path';
import { randomUUID } from 'node:crypto';
import express from 'express';
import cors from 'cors';
import multer from 'multer';
import bcrypt from 'bcryptjs';
import { config } from './config.js';
import { db, nowIso } from './db.js';
import { authRequired, publicUser, signToken } from './auth.js';
import { encrypt } from './crypto.js';
import { fiscalSnapshot, isValidRfc, normalizeRfc, personTypeFromRfc } from './fiscal.js';
import { infraProviders, ticketPortals } from './catalog.js';
import { extractTicket } from './ocr.js';
import { enqueue, startWorkerLoop } from './queue.js';

const app = express();
const upload = multer({
  dest: config.uploadDir,
  limits: { fileSize: 12 * 1024 * 1024 }
});

app.use(cors({ origin: config.corsOrigin, credentials: true }));
app.use(express.json({ limit: '2mb' }));
app.use('/uploads', express.static(config.uploadDir));
app.use('/files', authRequired, express.static(config.invoiceDir));

function seedEnvCredentials(userId) {
  if (!config.credentialsJson) return;
  const existing = db.prepare('SELECT COUNT(*) AS n FROM credentials WHERE user_id = ?').get(userId);
  if (existing.n > 0) return;
  let dict;
  try {
    dict = JSON.parse(config.credentialsJson);
  } catch {
    return;
  }
  const insert = db.prepare(
    `INSERT INTO credentials (id, user_id, provider, label, username, secret_encrypted, extra_json, created_at)
     VALUES (?, ?, ?, ?, ?, ?, '{}', ?)`
  );
  for (const [provider, value] of Object.entries(dict)) {
    if (!value?.username || !value?.password) continue;
    insert.run(randomUUID(), userId, provider, provider, value.username, encrypt(value.password), nowIso());
  }
}

app.get('/health', (_req, res) => {
  res.json({ ok: true, fiscal: fiscalSnapshot() });
});

app.get('/meta', (_req, res) => {
  res.json({ fiscal: fiscalSnapshot(), ticketPortals, infraProviders });
});

app.post('/auth/register', (req, res) => {
  const email = String(req.body.email || '')
    .trim()
    .toLowerCase();
  const password = String(req.body.password || '');
  if (!email.includes('@') || password.length < 8) {
    return res.status(400).json({ error: 'Email válido y contraseña de al menos 8 caracteres' });
  }
  const exists = db.prepare('SELECT id FROM users WHERE email = ?').get(email);
  if (exists) return res.status(409).json({ error: 'Ese email ya está registrado' });
  const user = { id: randomUUID(), email };
  db.prepare('INSERT INTO users (id, email, password_hash, created_at) VALUES (?, ?, ?, ?)').run(
    user.id,
    email,
    bcrypt.hashSync(password, 10),
    nowIso()
  );
  seedEnvCredentials(user.id);
  res.json({ token: signToken(user), user: publicUser(user) });
});

app.post('/auth/login', (req, res) => {
  const email = String(req.body.email || '')
    .trim()
    .toLowerCase();
  const password = String(req.body.password || '');
  const user = db.prepare('SELECT * FROM users WHERE email = ?').get(email);
  if (!user || !bcrypt.compareSync(password, user.password_hash)) {
    return res.status(401).json({ error: 'Email o contraseña incorrectos' });
  }
  seedEnvCredentials(user.id);
  res.json({ token: signToken(user), user: publicUser(user) });
});

app.get('/me', authRequired, (req, res) => {
  const rfcs = db.prepare('SELECT * FROM rfcs WHERE user_id = ? ORDER BY is_default DESC, created_at').all(req.user.id);
  res.json({ user: publicUser(req.user), rfcs, fiscal: fiscalSnapshot() });
});

app.get('/rfcs', authRequired, (req, res) => {
  res.json(db.prepare('SELECT * FROM rfcs WHERE user_id = ? ORDER BY is_default DESC, created_at').all(req.user.id));
});

app.post('/rfcs', authRequired, (req, res) => {
  const rfc = normalizeRfc(req.body.rfc);
  if (!isValidRfc(rfc)) return res.status(400).json({ error: 'RFC inválido' });
  const legalName = String(req.body.legal_name || '').trim();
  const taxRegime = String(req.body.tax_regime || '').trim();
  const postalCode = String(req.body.postal_code || '').trim();
  if (!legalName || !taxRegime || !/^\d{5}$/.test(postalCode)) {
    return res.status(400).json({ error: 'Nombre, régimen y CP de 5 dígitos son obligatorios' });
  }
  const count = db.prepare('SELECT COUNT(*) AS n FROM rfcs WHERE user_id = ?').get(req.user.id).n;
  const isDefault = req.body.is_default || count === 0 ? 1 : 0;
  if (isDefault) db.prepare('UPDATE rfcs SET is_default = 0 WHERE user_id = ?').run(req.user.id);
  const row = {
    id: randomUUID(),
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
    db.prepare(
      `INSERT INTO rfcs (id, user_id, rfc, legal_name, tax_regime, postal_code, cfdi_use, person_type, is_default, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    ).run(row.id, row.user_id, row.rfc, row.legal_name, row.tax_regime, row.postal_code, row.cfdi_use, row.person_type, row.is_default, row.created_at);
  } catch {
    return res.status(409).json({ error: 'Ese RFC ya está dado de alta' });
  }
  res.json(row);
});

app.delete('/rfcs/:id', authRequired, (req, res) => {
  db.prepare('DELETE FROM rfcs WHERE id = ? AND user_id = ?').run(req.params.id, req.user.id);
  res.json({ ok: true });
});

app.get('/credentials', authRequired, (req, res) => {
  const rows = db
    .prepare('SELECT id, provider, label, username, extra_json, created_at FROM credentials WHERE user_id = ? ORDER BY created_at')
    .all(req.user.id);
  res.json(rows);
});

app.post('/credentials', authRequired, (req, res) => {
  const provider = String(req.body.provider || '').trim();
  const username = String(req.body.username || '').trim();
  const password = String(req.body.password || '');
  if (!provider || !username || !password) return res.status(400).json({ error: 'Proveedor, usuario y contraseña' });
  const row = {
    id: randomUUID(),
    user_id: req.user.id,
    provider,
    label: String(req.body.label || provider),
    username,
    secret_encrypted: encrypt(password),
    extra_json: JSON.stringify(req.body.extra || {}),
    created_at: nowIso()
  };
  db.prepare(
    `INSERT INTO credentials (id, user_id, provider, label, username, secret_encrypted, extra_json, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
  ).run(row.id, row.user_id, row.provider, row.label, row.username, row.secret_encrypted, row.extra_json, row.created_at);
  res.json({ id: row.id, provider: row.provider, label: row.label, username: row.username });
});

app.delete('/credentials/:id', authRequired, (req, res) => {
  db.prepare('DELETE FROM credentials WHERE id = ? AND user_id = ?').run(req.params.id, req.user.id);
  res.json({ ok: true });
});

app.get('/tickets', authRequired, (req, res) => {
  const rows = db.prepare('SELECT * FROM tickets WHERE user_id = ? ORDER BY created_at DESC').all(req.user.id);
  res.json(rows.map((t) => ({ ...t, extracted: JSON.parse(t.extracted_json || '{}') })));
});

app.get('/tickets/:id', authRequired, (req, res) => {
  const ticket = db.prepare('SELECT * FROM tickets WHERE id = ? AND user_id = ?').get(req.params.id, req.user.id);
  if (!ticket) return res.status(404).json({ error: 'Ticket no encontrado' });
  const job = db.prepare('SELECT * FROM jobs WHERE ref_id = ? ORDER BY created_at DESC LIMIT 1').get(ticket.id);
  res.json({ ...ticket, extracted: JSON.parse(ticket.extracted_json || '{}'), job });
});

app.post('/tickets', authRequired, upload.single('photo'), async (req, res) => {
  if (!req.file) return res.status(400).json({ error: 'Sube una foto del ticket' });
  const ext = path.extname(req.file.originalname || '').toLowerCase() || '.jpg';
  const filename = `${req.file.filename}${ext}`;
  const dest = path.join(config.uploadDir, filename);
  fs.renameSync(req.file.path, dest);

  let rfcId = req.body.rfc_id || null;
  if (!rfcId) {
    rfcId = db.prepare('SELECT id FROM rfcs WHERE user_id = ? AND is_default = 1').get(req.user.id)?.id || null;
  }

  const extracted = await extractTicket(dest);
  const ticket = {
    id: randomUUID(),
    user_id: req.user.id,
    rfc_id: rfcId,
    image_path: filename,
    merchant: extracted.portalName || extracted.merchant,
    portal_url: extracted.portalUrl,
    extracted_json: JSON.stringify(extracted),
    status: extracted.ready && rfcId ? 'queued' : 'needs_review',
    notes: extracted.ocrError || (rfcId ? null : 'Agrega un RFC para facturar'),
    created_at: nowIso()
  };
  db.prepare(
    `INSERT INTO tickets (id, user_id, rfc_id, image_path, merchant, portal_url, extracted_json, status, notes, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
  ).run(
    ticket.id,
    ticket.user_id,
    ticket.rfc_id,
    ticket.image_path,
    ticket.merchant,
    ticket.portal_url,
    ticket.extracted_json,
    ticket.status,
    ticket.notes,
    ticket.created_at
  );

  let job = null;
  if (ticket.status === 'queued') job = enqueue({ userId: req.user.id, type: 'ticket', refId: ticket.id });
  res.json({ ...ticket, extracted, job });
});

app.post('/tickets/:id/confirm', authRequired, (req, res) => {
  const ticket = db.prepare('SELECT * FROM tickets WHERE id = ? AND user_id = ?').get(req.params.id, req.user.id);
  if (!ticket) return res.status(404).json({ error: 'Ticket no encontrado' });
  const extracted = { ...JSON.parse(ticket.extracted_json || '{}'), ...req.body.extracted };
  const rfcId = req.body.rfc_id || ticket.rfc_id;
  if (!rfcId) return res.status(400).json({ error: 'Elige un RFC' });
  db.prepare(
    `UPDATE tickets SET rfc_id = ?, merchant = ?, portal_url = ?, extracted_json = ?, status = 'queued', notes = NULL WHERE id = ?`
  ).run(rfcId, extracted.portalName || extracted.merchant, extracted.portalUrl, JSON.stringify(extracted), ticket.id);
  const job = enqueue({ userId: req.user.id, type: 'ticket', refId: ticket.id });
  res.json({ ok: true, job });
});

app.post('/infra/run', authRequired, (req, res) => {
  const n = db.prepare('SELECT COUNT(*) AS n FROM credentials WHERE user_id = ?').get(req.user.id).n;
  if (!n) return res.status(400).json({ error: 'Guarda al menos una credencial de infraestructura' });
  const job = enqueue({ userId: req.user.id, type: 'infra', refId: null });
  res.json(job);
});

app.get('/jobs', authRequired, (req, res) => {
  res.json(db.prepare('SELECT * FROM jobs WHERE user_id = ? ORDER BY created_at DESC LIMIT 50').all(req.user.id));
});

app.get('/jobs/:id', authRequired, (req, res) => {
  const job = db.prepare('SELECT * FROM jobs WHERE id = ? AND user_id = ?').get(req.params.id, req.user.id);
  if (!job) return res.status(404).json({ error: 'Trabajo no encontrado' });
  res.json(job);
});

app.get('/invoices', authRequired, (req, res) => {
  res.json(db.prepare('SELECT * FROM invoices WHERE user_id = ? ORDER BY created_at DESC').all(req.user.id));
});

app.get('/invoices/:id/download/:kind', authRequired, (req, res) => {
  const invoice = db.prepare('SELECT * FROM invoices WHERE id = ? AND user_id = ?').get(req.params.id, req.user.id);
  if (!invoice) return res.status(404).json({ error: 'Factura no encontrada' });
  const file = req.params.kind === 'xml' ? invoice.xml_path : invoice.pdf_path;
  if (!file || !fs.existsSync(file)) return res.status(404).json({ error: 'Archivo no disponible' });
  res.download(file);
});

app.listen(config.port, () => {
  console.log(`FactuBro API en http://localhost:${config.port}`);
  if (process.env.WORKER_INLINE !== 'false') startWorkerLoop();
});
