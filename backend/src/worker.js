import { connectMongo } from './db.js';
import { startWorkerLoop } from './queue.js';

await connectMongo();
console.log('FactuBro worker independiente');
startWorkerLoop();
