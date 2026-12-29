import dotenv from 'dotenv';
import { MongoClient } from 'mongodb';

dotenv.config();

const uri = process.env.MONGODB_URI;
if (!uri) {
  console.log('missing_uri');
  process.exit(1);
}

const client = new MongoClient(uri, { serverSelectionTimeoutMS: 12000 });
try {
  await client.connect();
  await client.db(process.env.MONGODB_DB || 'factubro').command({ ping: 1 });
  console.log('atlas_ok');
} catch (err) {
  const msg = String(err.message || err)
    .split('\n')[0]
    .replace(/mongodb(\+srv)?:\/\/\S+/g, '[uri]');
  console.log('atlas_fail', err.code || '', msg);
  process.exitCode = 1;
} finally {
  await client.close().catch(() => {});
}
