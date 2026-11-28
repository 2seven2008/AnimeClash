import mongoose from "mongoose";
import { ATTRIBUTES, RARITIES } from "@anime-rank/shared";

/**
 * SOMENTE DESENVOLVIMENTO: cria personagens-modelo para testar o jogo.
 * Os nomes e valores são fictícios e NÃO representam personagens reais.
 * Para cadastrar os personagens verdadeiros use /admin/characters (veja docs/BALANCEAMENTO.md).
 */

async function main() {
  if (process.env.NODE_ENV === "production")
    throw new Error("seed-dev não roda em produção");
  const uri = process.env.MONGO_URI;
  if (!uri) throw new Error("MONGO_URI ausente");
  await mongoose.connect(uri);
  const col = mongoose.connection.collection("characters");
  const ops = Array.from({ length: 60 }, (_, i) => {
    const attributes = Object.fromEntries(
      ATTRIBUTES.map((a, j) => [a, (i * 13 + j * 17 + 5) % 101]),
    );
    return {
      updateOne: {
        filter: {
          name: `Personagem modelo ${i + 1}`,
          anime: "Obra de exemplo",
        },
        update: {
          $setOnInsert: {
            description: "Personagem fictício de desenvolvimento.",
            imageUrl: null,
            imageLicense: null,
            rarity: RARITIES[i % 6],
            tags: ["dev"],
            categories: ["dev"],
            status: "approved",
            version: 1,
            attributes,
            createdAt: new Date(),
            updatedAt: new Date(),
          },
        },
        upsert: true,
      },
    };
  });
  const res = await col.bulkWrite(ops);
  console.log(`Personagens-modelo inseridos: ${res.upsertedCount}`);
  await mongoose.disconnect();
}
main().catch((e) => {
  console.error(e.message);
  process.exit(1);
});
