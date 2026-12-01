/**
 * Busca na AniList, UMA vez, a imagem de cada personagem sem imagem e grava no D1 (image_url).
 * O jogo nunca chama a AniList: só exibe a URL salva. Nunca sobrescreve imagem já definida (admin).
 *   node scripts/fetch-images.mjs            (D1 local)
 *   node scripts/fetch-images.mjs --remote   (D1 de produção)
 */
import { execFileSync } from 'node:child_process';
import { writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { createRequire } from 'node:module';
import { resolveCharacter } from './anilist.mjs';

const remote = process.argv.includes('--remote');
const here = resolve(dirname(new URL(import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1')), '..');
const wrangler = join(dirname(createRequire(join(here, 'package.json')).resolve('wrangler/package.json')), 'bin', 'wrangler.js');
const d1 = (args) => execFileSync(process.execPath, [wrangler, 'd1', 'execute', 'anime-clash', remote ? '--remote' : '--local', ...args], { cwd: here, encoding: 'utf8' });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const lit = (s) => `'${String(s).replace(/'/g, "''")}'`;

// AniList: limite de 30 a 90 requisições/min. Uma a cada 2,1 s fica abaixo do limite mais baixo.
async function gql(query, variables) {
  for (let attempt = 1; attempt <= 3; attempt++) {
    await sleep(2100);
    try {
      const res = await fetch('https://graphql.anilist.co', {
        method: 'POST', signal: AbortSignal.timeout(15_000),
        headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
        body: JSON.stringify({ query, variables }),
      });
      if (res.status === 429) { await sleep(Number(res.headers.get('Retry-After') ?? 60) * 1000); continue; }
      if (res.status === 404) return null; // AniList responde 404 quando a busca não acha ninguém
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      return await res.json();
    } catch (e) { if (attempt === 3) throw e; }
  }
  throw new Error('limite de requisições da AniList');
}

const rows = JSON.parse(d1(['--json', '--command', 'SELECT id, name, anime FROM characters WHERE image_url IS NULL ORDER BY name']))[0].results;
console.log(`${rows.length} personagens sem imagem.`);
const updates = [], conferir = [], semImagem = [];
let falhasSeguidas = 0;
for (const row of rows) {
  try {
    const r = await resolveCharacter(row, gql);
    falhasSeguidas = 0;
    if (!r) { semImagem.push(row.name); continue; }
    if (!r.confirmed) conferir.push(`${row.name} (${row.anime}) -> AniList ${r.id}`);
    updates.push(`UPDATE characters SET image_url = ${lit(r.imageUrl)}, image_license = ${lit(`AniList (personagem ${r.id})`)}, updated_at = ${Date.now()} WHERE id = ${lit(row.id)} AND image_url IS NULL;`);
    console.log(`${r.confirmed ? 'ok ' : '?? '} ${row.name}`);
  } catch (e) {
    console.log(`ERRO ${row.name}: ${e.message}`);
    if (++falhasSeguidas >= 5) { console.log('AniList parece fora do ar: parando e gravando o que já foi encontrado.'); break; }
  }
}
if (updates.length) {
  const file = join(tmpdir(), `anime-clash-images-${Date.now()}.sql`);
  writeFileSync(file, updates.join('\n') + '\n');
  d1(['--file', file]);
}
console.log(`\nGravadas: ${updates.length}. Sem imagem: ${semImagem.length}${semImagem.length ? ` (${semImagem.join(', ')})` : ''}.`);
if (conferir.length) console.log(`Conferir no /admin (obra não confirmada):\n  ${conferir.join('\n  ')}`);
