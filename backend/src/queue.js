import fs from 'node:fs';
import path from 'node:path';
import { randomUUID } from 'node:crypto';
import { config } from './config.js';
import { col, nowIso, serialize } from './db.js';
import { decrypt } from './crypto.js';
import { findProvider } from './providers.js';
import { runInfraJob, runTicketJob } from './playwright/runner.js';

const ANSWER_TIMEOUT_MS = 10 * 60 * 1000;
let running = false;

async function appendLog(jobId, line) {
  const job = await col('jobs').findOne({ _id: jobId });
  const log = `${job?.log || ''}${new Date().toISOString()} ${line}\n`;
  await col('jobs').updateOne({ _id: jobId }, { $set: { log, updated_at: nowIso() } });
}

async function setStatus(jobId, status, error = null) {
  await col('jobs').updateOne({ _id: jobId }, { $set: { status, error, updated_at: nowIso() } });
}

async function saveInvoice({ userId, rfcId, jobId, source, merchant, files, total }) {
  const xml = files.find((f) => f.toLowerCase().endsWith('.xml')) || null;
  const pdf = files.find((f) => f.toLowerCase().endsWith('.pdf')) || files.find((f) => f.toLowerCase().endsWith('.png')) || null;
  const id = randomUUID();
  await col('invoices').insertOne({
    _id: id,
    user_id: userId,
    rfc_id: rfcId || null,
    job_id: jobId,
    source,
    merchant: merchant || null,
    uuid: null,
    xml_path: xml,
    pdf_path: pdf,
    total: total ?? null,
    issued_at: nowIso(),
    created_at: nowIso()
  });
  return id;
}

async function askUser(ticketId, { text, image }) {
  fs.writeFileSync(path.join(config.screenshotDir, `${ticketId}-pregunta.png`), image);
  await col('tickets').updateOne(
    { _id: ticketId },
    { $set: { status: 'waiting_user', question: { id: randomUUID(), text, answer: null } } }
  );
  const deadline = Date.now() + ANSWER_TIMEOUT_MS;
  try {
    while (Date.now() < deadline) {
      await new Promise((resolve) => setTimeout(resolve, 2000));
      const answer = (await col('tickets').findOne({ _id: ticketId }))?.question?.answer;
      if (answer) return answer;
    }
    throw Object.assign(new Error('El portal pidió un dato y no hubo respuesta a tiempo. Vuelve a intentar.'), { stop: true });
  } finally {
    await col('tickets').updateOne({ _id: ticketId }, { $set: { status: 'processing' }, $unset: { question: '' } });
  }
}

async function processTicket(job) {
  const ticket = serialize(await col('tickets').findOne({ _id: job.ref_id }));
  if (!ticket) throw new Error('Ticket no encontrado');
  if (ticket.submitted_at) {
    throw new Error('El intento se interrumpió después de pulsar facturar. Revisa tu correo o el portal antes de reintentar.');
  }
  const rfc = serialize(await col('rfcs').findOne({ _id: ticket.rfc_id }));
  if (!rfc) throw new Error('Selecciona un RFC antes de facturar');
  const user = serialize(await col('users').findOne({ _id: ticket.user_id }));
  const extracted = ticket.extracted || {};
  const log = (line) => appendLog(job.id, line);

  await col('tickets').updateOne({ _id: ticket.id }, { $set: { status: 'processing' } });
  const result = await runTicketJob({
    ticket: { ...ticket, email: user.email },
    rfc,
    extracted,
    log,
    ask: (question) => askUser(ticket.id, question),
    onSubmit: () => col('tickets').updateOne({ _id: ticket.id }, { $set: { submitted_at: nowIso() } })
  });

  if (result.files.length) {
    await saveInvoice({
      userId: ticket.user_id,
      rfcId: ticket.rfc_id,
      jobId: job.id,
      source: 'ticket',
      merchant: result.merchant,
      files: result.files,
      total: extracted.total
    });
    await col('tickets').updateOne({ _id: ticket.id }, { $set: { status: 'done', notes: result.message } });
  } else {
    const status = result.issued ? 'issued' : 'needs_review';
    await col('tickets').updateOne({ _id: ticket.id }, { $set: { status, notes: result.message } });
  }
  return result;
}

async function processInfra(job) {
  const creds = (await col('credentials').find({ user_id: job.user_id }).toArray()).map(serialize);
  if (!creds.length) throw new Error('No hay credenciales de infraestructura');
  const log = (line) => appendLog(job.id, line);
  const summaries = [];

  for (const credential of creds) {
    try {
      const secret = decrypt(credential.secret_encrypted);
      const provider = await findProvider(job.user_id, credential.provider);
      if (!provider) throw new Error(`Proveedor no está en el catálogo: ${credential.provider}`);
      const result = await runInfraJob({ credential, secret, provider, log });
      if (result.files.some((f) => /\.(pdf|xml|zip)$/i.test(f))) {
        await saveInvoice({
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
      await log(`${credential.provider}: ${err.message}`);
      summaries.push(`${credential.provider}: ${err.message}`);
    }
  }
  return { message: summaries.join(' | ') };
}

export async function tickQueue() {
  if (running) return;
  const job = serialize(await col('jobs').find({ status: 'queued' }).sort({ created_at: 1 }).limit(1).next());
  if (!job) return;
  running = true;
  await setStatus(job.id, 'running');
  await appendLog(job.id, 'Worker tomó el trabajo');
  try {
    const result = job.type === 'infra' ? await processInfra(job) : await processTicket(job);
    await appendLog(job.id, result.message || 'Listo');
    await setStatus(job.id, 'done');
  } catch (err) {
    await appendLog(job.id, err.message);
    await setStatus(job.id, 'failed', err.message);
    if (job.type === 'ticket' && job.ref_id) {
      await col('tickets').updateOne({ _id: job.ref_id }, { $set: { status: 'failed', notes: err.message } });
    }
  } finally {
    running = false;
  }
}

export async function enqueue({ userId, type, refId }) {
  const id = randomUUID();
  const now = nowIso();
  await col('jobs').insertOne({
    _id: id,
    user_id: userId,
    type,
    ref_id: refId || null,
    status: 'queued',
    log: '',
    error: null,
    created_at: now,
    updated_at: now
  });
  return serialize(await col('jobs').findOne({ _id: id }));
}

export function startWorkerLoop() {
  fs.mkdirSync(config.screenshotDir, { recursive: true });
  setInterval(() => {
    tickQueue().catch((err) => console.error('worker', err));
  }, 1500);
  console.log('Worker Playwright en marcha');
}
