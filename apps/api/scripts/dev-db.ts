import { mkdirSync } from 'node:fs';
import { resolve } from 'node:path';
import { MongoMemoryServer } from 'mongodb-memory-server';

/**
 * SOMENTE DESENVOLVIMENTO: sobe um MongoDB real local (sem Docker) em mongodb://127.0.0.1:27017.
 * Os dados ficam em apps/api/.dev-db e sobrevivem entre execuções.
 */
async function main() {
  const dbPath = resolve(__dirname, '..', '..', '.dev-db');
  mkdirSync(dbPath, { recursive: true });
  const server = await MongoMemoryServer.create({ instance: { port: 27017, dbPath, storageEngine: 'wiredTiger' } });
  console.log(`MongoDB de desenvolvimento em ${server.getUri()} (dados em ${dbPath}). Ctrl+C para parar.`);
  const stop = async () => { await server.stop({ doCleanup: false }); process.exit(0); };
  process.on('SIGINT', stop);
  process.on('SIGTERM', stop);
}
main().catch((e) => { console.error(e); process.exit(1); });
