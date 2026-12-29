import { connectMongo, col, nowIso } from './db.js';
import { seedBuiltinProviders } from './providers.js';
import { startWorkerLoop } from './queue.js';

await connectMongo();
await seedBuiltinProviders();
await col('jobs').updateMany({ status: 'running' }, { $set: { status: 'queued', updated_at: nowIso() } });
console.log('FactuBro worker independiente');
startWorkerLoop();
