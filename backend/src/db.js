import fs from 'node:fs';
import { MongoClient } from 'mongodb';
import { config } from './config.js';

fs.mkdirSync(config.uploadDir, { recursive: true });
fs.mkdirSync(config.invoiceDir, { recursive: true });
fs.mkdirSync(config.screenshotDir, { recursive: true });

let client;
let database;

export function nowIso() {
  return new Date().toISOString();
}

export function serialize(doc) {
  if (!doc) return null;
  const { _id, ...rest } = doc;
  return { id: rest.id || String(_id), ...rest };
}

export function serializeAll(docs) {
  return docs.map(serialize);
}

export async function connectMongo() {
  if (database) return database;
  if (!config.mongoUri) {
    throw new Error('Falta MONGODB_URI en backend/.env. Pega la URI de MongoDB Atlas.');
  }
  client = new MongoClient(config.mongoUri);
  await client.connect();
  database = client.db(config.mongoDb);
  await Promise.all([
    database.collection('users').createIndex({ email: 1 }, { unique: true }),
    database.collection('rfcs').createIndex({ user_id: 1, rfc: 1 }, { unique: true }),
    database.collection('rfcs').createIndex({ user_id: 1, is_default: -1 }),
    database.collection('credentials').createIndex({ user_id: 1 }),
    database.collection('providers').createIndex({ builtin: 1, name: 1 }),
    database.collection('providers').createIndex({ user_id: 1, slug: 1 }),
    database.collection('tickets').createIndex({ user_id: 1, created_at: -1 }),
    database.collection('jobs').createIndex({ status: 1, created_at: 1 }),
    database.collection('jobs').createIndex({ user_id: 1, created_at: -1 }),
    database.collection('invoices').createIndex({ user_id: 1, created_at: -1 })
  ]);
  return database;
}

export function col(name) {
  if (!database) throw new Error('MongoDB no está conectado');
  return database.collection(name);
}

export async function pingMongo() {
  if (!database) return false;
  await database.command({ ping: 1 });
  return true;
}
