import { connectMongo, col, nowIso } from './db.js';
import { startWorkerLoop } from './queue.js';

await connectMongo();
await col('jobs').updateMany({ status: 'running' }, { $set: { status: 'queued', updated_at: nowIso() } });
console.log('FactuBro worker independiente');
startWorkerLoop();
