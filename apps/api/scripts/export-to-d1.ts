import { execFileSync } from 'node:child_process';
import { writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import mongoose from 'mongoose';

/**
 * Migração Mongo -> D1 (não apaga nada no Mongo).
 *
 *   MONGO_URI=... node apps/api/dist/scripts/export-to-d1.js [saida.sql]
 *   cd apps/worker && npx wrangler d1 execute anime-clash --local --file ../../d1-import.sql      (ou --remote)
 *   MONGO_URI=... node apps/api/dist/scripts/export-to-d1.js --verify [--remote]                  (confere contagens)
 *
 * Decisões: login agora é só convidado + admin por token, então todo usuário migrado vira 'player'
 * (contas com e-mail perdem o login por senha, mas mantêm apelido, histórico e ranking).
 * Um apelido "admin" antigo é renomeado porque o admin novo usa esse nome.
 */

const ATTRS = ['forca', 'velocidade', 'resistencia', 'inteligencia', 'habilidade'] as const;

/** Literal SQL seguro: texto entre aspas simples com '' de escape; número validado; NULL explícito. */
function lit(v: unknown): string {
  if (v === null || v === undefined) return 'NULL';
  if (typeof v === 'number') { if (!Number.isFinite(v)) throw new Error(`número inválido: ${v}`); return String(v); }
  if (typeof v === 'boolean') return v ? '1' : '0';
  return `'${String(v).replace(/'/g, "''")}'`;
}
const insert = (table: string, row: Record<string, unknown>) =>
  `INSERT INTO ${table} (${Object.keys(row).join(', ')}) VALUES (${Object.values(row).map(lit).join(', ')});`;
const ms = (d: unknown) => (d instanceof Date ? d.getTime() : typeof d === 'number' ? d : Date.now());

type Doc = Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any

async function readMongo() {
  const uri = process.env.MONGO_URI;
  if (!uri) throw new Error('MONGO_URI ausente');
  await mongoose.connect(uri);
  const col = (n: string) => mongoose.connection.collection(n).find({}).toArray() as Promise<Doc[]>;
  const [users, characters, configs, audits] = await Promise.all([col('users'), col('characters'), col('game_config'), col('match_audits')]);
  await mongoose.disconnect();
  return { users, characters, config: configs.find((c) => c.key === 'default') ?? null, audits };
}

function toSql(data: Awaited<ReturnType<typeof readMongo>>): { sql: string; counts: Record<string, number> } {
  const lines: string[] = ['-- Gerado por export-to-d1.ts a partir do MongoDB.'];
  const counts: Record<string, number> = { users: 0, characters: 0, game_config: 0, match_audits: 0, match_players: 0 };

  for (const u of data.users) {
    const id = String(u._id);
    const nickname = String(u.nickname).toLowerCase() === 'admin' ? `admin-${id.slice(-4)}` : u.nickname;
    lines.push(insert('users', { id, email: u.email ?? null, nickname, password_hash: null, role: 'player', guest: u.guest ? 1 : 0, created_at: ms(u.createdAt) }));
    counts.users++;
  }
  for (const c of data.characters) {
    const row: Record<string, unknown> = {
      id: String(c._id), name: c.name, anime: c.anime, description: c.description ?? '', image_url: c.imageUrl ?? null, image_license: c.imageLicense ?? null,
      rarity: c.rarity, tags: JSON.stringify(c.tags ?? []), categories: JSON.stringify(c.categories ?? []), status: c.status, version: c.version ?? 1,
      created_at: ms(c.createdAt), updated_at: ms(c.updatedAt),
    };
    for (const a of ATTRS) {
      const v = c.attributes?.[a];
      if (!Number.isInteger(v) || v < 0 || v > 100) throw new Error(`atributo inválido em ${c.name}: ${a}=${v}`);
      row[a] = v;
    }
    lines.push(insert('characters', row));
    counts.characters++;
  }
  if (data.config) {
    const { rarityWeights, rankThresholds, effects } = data.config;
    lines.push(insert('game_config', { key: 'default', value: JSON.stringify({ rarityWeights, rankThresholds, effects }) }));
    counts.game_config++;
  }
  for (const a of data.audits) {
    const { _id, __v, summary, createdAt, updatedAt, ...record } = a;
    const finishedAt = ms(a.finishedAt);
    lines.push(insert('match_audits', { match_id: a.matchId, code: a.code, record: JSON.stringify(record), finished_at: finishedAt }));
    counts.match_audits++;
    for (const p of summary ?? []) {
      lines.push(insert('match_players', { match_id: a.matchId, user_id: p.playerId, nickname: p.nickname, average: p.average, rank: p.rank, won: !!p.won, finished_at: finishedAt }));
      counts.match_players++;
    }
  }
  return { sql: lines.join('\n') + '\n', counts };
}

/** Compara as contagens do Mongo com as do D1 (via wrangler). Sai com erro se algo não bater. */
function verify(expected: Record<string, number>, remote: boolean) {
  const query = `SELECT ${Object.keys(expected).map((t) => `(SELECT COUNT(*) FROM ${t}) AS ${t}`).join(', ')}`;
  // Chama o wrangler pelo próprio Node (sem shell): a consulta chega inteira como um argumento, também no Windows.
  const worker = resolve(__dirname, '../../../worker');
  const wrangler = resolve(dirname(require.resolve('wrangler/package.json', { paths: [worker] })), 'bin', 'wrangler.js');
  const out = execFileSync(process.execPath, [wrangler, 'd1', 'execute', 'anime-clash', remote ? '--remote' : '--local', '--json', '--command', query], { cwd: worker, encoding: 'utf8' });
  const got = JSON.parse(out)[0].results[0] as Record<string, number>;
  let ok = true;
  for (const [t, n] of Object.entries(expected)) {
    const match = got[t] >= n; // >=: o D1 pode já ter linhas novas criadas depois da migração
    console.log(`${match ? 'OK ' : 'ERRO'} ${t}: Mongo ${n} / D1 ${got[t]}`);
    ok &&= match;
  }
  if (!ok) throw new Error('Contagens não batem. Não desligue o MongoDB.');
  console.log('Migração conferida.');
}

async function main() {
  const args = process.argv.slice(2);
  const data = await readMongo();
  const { sql, counts } = toSql(data);
  if (args.includes('--verify')) return verify(counts, args.includes('--remote'));
  const out = resolve(args.find((a) => !a.startsWith('--')) ?? 'd1-import.sql');
  writeFileSync(out, sql);
  console.log(`SQL gerado em ${out}`, counts);
}
main().catch((e) => { console.error(e.message); process.exit(1); });
