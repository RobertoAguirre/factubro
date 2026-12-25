import fs from 'node:fs';
import path from 'node:path';
import { randomUUID } from 'node:crypto';
import { db, nowIso } from './db.js';
import { decrypt } from './crypto.js';
import { runInfraJob, runTicketJob } from './playwright/runner.js';

let running = false;

function appendLog(jobId, line) {
  const job = db.prepare('SELECT log FROM jobs WHERE id = ?').get(jobId);
  const log = `${job?.log || ''}${new Date().toISOString()} ${line}\n`;
  db.prepare('UPDATE jobs SET log = ?, updated_at = ? WHERE id = ?').run(log, nowIso(), jobId);
}

function setStatus(jobId, status, error = null) {
  db.prepare('UPDATE jobs SET status = ?, error = ?, updated_at = ? WHERE id = ?').run(status, error, nowIso(), jobId);
}

function saveInvoice({ userId, rfcId, jobId, source, merchant, files, total }) {
  const xml = files.find((f) => f.toLowerCase().endsWith('.xml')) || null;
  const pdf = files.find((f) => f.toLowerCase().endsWith('.pdf')) || files.find((f) => f.toLowerCase().endsWith('.png')) || null;
  const id = randomUUID();
  db.prepare(
    `INSERT INTO invoices (id, user_id, rfc_id, job_id, source, merchant, uuid, xml_path, pdf_path, total, issued_at, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
  ).run(id, userId, rfcId || null, jobId, source, merchant || null, null, xml, pdf, total ?? null, nowIso(), nowIso());
  return id;
}

async function processTicket(job) {
  const ticket = db.prepare('SELECT * FROM tickets WHERE id = ?').get(job.ref_id);
  if (!ticket) throw new Error('Ticket no encontrado');
  const rfc = db.prepare('SELECT * FROM rfcs WHERE id = ?').get(ticket.rfc_id);
  if (!rfc) throw new Error('Selecciona un RFC antes de facturar');
  const user = db.prepare('SELECT email FROM users WHERE id = ?').get(ticket.user_id);
  const extracted = JSON.parse(ticket.extracted_json || '{}');
  const log = (line) => appendLog(job.id, line);

  db.prepare('UPDATE tickets SET status = ? WHERE id = ?').run('processing', ticket.id);
  const result = await runTicketJob({
    ticket: { ...ticket, email: user.email },
    rfc,
    extracted,
    log
  });

  if (result.files.length) {
    saveInvoice({
      userId: ticket.user_id,
      rfcId: ticket.rfc_id,
      jobId: job.id,
      source: 'ticket',
      merchant: result.merchant,
      files: result.files,
      total: extracted.total
    });
    db.prepare('UPDATE tickets SET status = ?, notes = ? WHERE id = ?').run('done', result.message, ticket.id);
  } else {
    db.prepare('UPDATE tickets SET status = ?, notes = ? WHERE id = ?').run('needs_review', result.message, ticket.id);
  }
  return result;
}

async function processInfra(job) {
  const creds = db.prepare('SELECT * FROM credentials WHERE user_id = ?').all(job.user_id);
  if (!creds.length) throw new Error('No hay credenciales de infraestructura');
  const log = (line) => appendLog(job.id, line);
  const summaries = [];

  for (const credential of creds) {
    try {
      const secret = decrypt(credential.secret_encrypted);
      const result = await runInfraJob({ credential, secret, log });
      if (result.files.some((f) => /\.(pdf|xml|zip)$/i.test(f))) {
        saveInvoice({
          userId: job.user_id,
          rfcId: null,
          jobId: job.id,
          source: 'infra',
          merchant: result.merchant,
          files: result.files
        });
      }
      summaries.push(result.message);
    } catch (err) {
      log(`${credential.provider}: ${err.message}`);
      summaries.push(`${credential.provider}: ${err.message}`);
    }
  }
  return { message: summaries.join(' | ') };
}

export async function tickQueue() {
  if (running) return;
  const job = db.prepare(`SELECT * FROM jobs WHERE status = 'queued' ORDER BY created_at ASC LIMIT 1`).get();
  if (!job) return;
  running = true;
  setStatus(job.id, 'running');
  appendLog(job.id, 'Worker tomó el trabajo');
  try {
    const result = job.type === 'infra' ? await processInfra(job) : await processTicket(job);
    appendLog(job.id, result.message || 'Listo');
    setStatus(job.id, 'done');
  } catch (err) {
    appendLog(job.id, err.message);
    setStatus(job.id, 'failed', err.message);
    if (job.type === 'ticket' && job.ref_id) {
      db.prepare('UPDATE tickets SET status = ?, notes = ? WHERE id = ?').run('failed', err.message, job.ref_id);
    }
  } finally {
    running = false;
  }
}

export function enqueue({ userId, type, refId }) {
  const id = randomUUID();
  const now = nowIso();
  db.prepare(
    `INSERT INTO jobs (id, user_id, type, ref_id, status, log, error, created_at, updated_at)
     VALUES (?, ?, ?, ?, 'queued', '', NULL, ?, ?)`
  ).run(id, userId, type, refId || null, now, now);
  return db.prepare('SELECT * FROM jobs WHERE id = ?').get(id);
}

export function startWorkerLoop() {
  fs.mkdirSync(path.resolve('screenshots'), { recursive: true });
  setInterval(() => {
    tickQueue().catch((err) => console.error('worker', err));
  }, 1500);
  console.log('Worker Playwright en marcha');
}
