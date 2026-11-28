import mongoose from 'mongoose';
import { hashPassword } from '../src/modules/auth/password';

/** Uso: MONGO_URI=... ADMIN_EMAIL=... ADMIN_NICKNAME=... ADMIN_PASSWORD=... npm run create-admin */
async function main() {
  const { MONGO_URI, ADMIN_EMAIL, ADMIN_NICKNAME, ADMIN_PASSWORD } = process.env;
  if (!MONGO_URI || !ADMIN_EMAIL || !ADMIN_NICKNAME || !ADMIN_PASSWORD) throw new Error('Variáveis obrigatórias ausentes');
  if (ADMIN_PASSWORD.length < 12) throw new Error('Senha de admin deve ter ao menos 12 caracteres');
  await mongoose.connect(MONGO_URI);
  await mongoose.connection.collection('users').updateOne(
    { email: ADMIN_EMAIL.toLowerCase() },
    {
      $set: { nickname: ADMIN_NICKNAME, passwordHash: await hashPassword(ADMIN_PASSWORD), role: 'admin', updatedAt: new Date() },
      $setOnInsert: { createdAt: new Date() },
    },
    { upsert: true },
  );
  await mongoose.disconnect();
  console.log('Admin criado/atualizado.');
}
main().catch((e) => { console.error(e.message); process.exit(1); });
