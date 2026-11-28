import mongoose from 'mongoose';
import { ATTRIBUTES } from '@anime-rank/shared';
import { CATALOG } from './catalog-data';

/**
 * Carrega o catálogo inicial de personagens reais (pode rodar em produção).
 * Idempotente: só INSERE quem ainda não existe (nome + anime). Nunca sobrescreve edições feitas no painel de admin.
 * Uso: MONGO_URI=... node apps/api/dist/scripts/seed-catalog.js
 */
async function main() {
  const uri = process.env.MONGO_URI;
  if (!uri) throw new Error('MONGO_URI ausente');
  await mongoose.connect(uri);
  const now = new Date();
  const ops = Object.entries(CATALOG).flatMap(([anime, list]) =>
    list.map(({ name, rarity, stats }) => {
      if (stats.length !== ATTRIBUTES.length || stats.some((v) => !Number.isInteger(v) || v < 0 || v > 100)) {
        throw new Error(`Atributos inválidos: ${name} (${anime})`);
      }
      return {
        updateOne: {
          filter: { name, anime },
          update: {
            $setOnInsert: {
              description: '', imageUrl: null, imageLicense: null, rarity,
              tags: ['catalogo-inicial'], categories: [anime], status: 'approved', version: 1,
              attributes: Object.fromEntries(ATTRIBUTES.map((a, i) => [a, stats[i]])),
              createdAt: now, updatedAt: now,
            },
          },
          upsert: true,
        },
      };
    }),
  );
  const res = await mongoose.connection.collection('characters').bulkWrite(ops);
  console.log(`Catálogo: ${ops.length} personagens no arquivo, ${res.upsertedCount} novos inseridos.`);
  await mongoose.disconnect();
}
main().catch((e) => { console.error(e.message); process.exit(1); });
