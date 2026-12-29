import { randomUUID } from 'node:crypto';
import { infraProviders } from './catalog.js';
import { col, nowIso, serialize, serializeAll } from './db.js';
import { discoverProviderUrls } from './discover.js';

export function isHttpUrl(value) {
  try {
    const url = new URL(String(value || ''));
    return url.protocol === 'http:' || url.protocol === 'https:';
  } catch {
    return false;
  }
}

export function slugify(name) {
  return String(name || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 40);
}

export async function seedBuiltinProviders() {
  for (const provider of infraProviders) {
    await col('providers').updateOne(
      { _id: provider.id },
      {
        $setOnInsert: {
          _id: provider.id,
          slug: provider.id,
          name: provider.name,
          loginUrl: provider.loginUrl,
          billingUrl: provider.billingUrl,
          builtin: true,
          user_id: null,
          created_at: nowIso()
        }
      },
      { upsert: true }
    );
  }
}

export async function listProviders(userId) {
  const rows = await col('providers')
    .find({ $or: [{ builtin: true }, { user_id: userId }] })
    .sort({ builtin: -1, name: 1 })
    .toArray();
  return serializeAll(rows);
}

export async function findProvider(userId, key) {
  if (!key) return null;
  return serialize(
    await col('providers').findOne({
      $or: [
        { _id: key, builtin: true },
        { slug: key, builtin: true },
        { _id: key, user_id: userId },
        { slug: key, user_id: userId }
      ]
    })
  );
}

function optionalUrl(value) {
  const text = String(value || '').trim();
  if (!text || text === 'https://...' || text === 'http://...') return '';
  return isHttpUrl(text) ? text : '';
}

export async function createProvider(userId, { name, loginUrl, billingUrl }) {
  const cleanName = String(name || '').trim();
  let login = optionalUrl(loginUrl);
  let billing = optionalUrl(billingUrl);
  if (!cleanName) {
    const error = new Error('El nombre del proveedor es obligatorio');
    error.status = 400;
    throw error;
  }

  if (!isHttpUrl(login) || !isHttpUrl(billing)) {
    const found = await discoverProviderUrls(cleanName);
    if (!isHttpUrl(login)) login = found.loginUrl || '';
    if (!isHttpUrl(billing)) billing = found.billingUrl || '';
  }

  if (!isHttpUrl(login) || !isHttpUrl(billing)) {
    const error = new Error('No encontré las URLs de login y facturación. Escríbelas a mano.');
    error.status = 400;
    throw error;
  }

  let slug = slugify(cleanName) || `proveedor-${Date.now()}`;
  const taken = await findProvider(userId, slug);
  if (taken) slug = `${slug}-${randomUUID().slice(0, 6)}`;

  const doc = {
    _id: randomUUID(),
    slug,
    name: cleanName,
    loginUrl: login,
    billingUrl: billing,
    builtin: false,
    user_id: userId,
    created_at: nowIso()
  };
  await col('providers').insertOne(doc);
  return serialize(doc);
}

export async function deleteProvider(userId, id) {
  const provider = serialize(await col('providers').findOne({ _id: id, user_id: userId, builtin: false }));
  if (!provider) {
    const error = new Error('Solo puedes borrar proveedores que tú creaste');
    error.status = 404;
    throw error;
  }
  await col('providers').deleteOne({ _id: id, user_id: userId, builtin: false });
  await col('credentials').deleteMany({ user_id: userId, provider: { $in: [provider.id, provider.slug] } });
  return provider;
}
