import { env, runDurableObjectAlarm, SELF } from 'cloudflare:test';
import { ATTRIBUTES } from '@anime-rank/shared';
import { describe, expect, it } from 'vitest';
import { computeMatchResult } from '../../api/src/domain/scoring/scoring';
import { DEFAULT_RANK_THRESHOLDS } from '../../api/src/domain/defaults';
import { BASE, Client, createRoom, fastConfig, idOf, placeFirstFree, seedCharacters, tokenFor } from './helpers';

/** Dois jogadores numa sala já iniciada. */
async function startedMatch() {
  await seedCharacters(20);
  await fastConfig();
  const ta = await tokenFor('alice'), tb = await tokenFor('bob');
  const { body } = await createRoom(ta);
  const a = await Client.connect(`/ws/room/${body.code}`, ta);
  const b = await Client.connect(`/ws/room/${body.code}`, tb);
  await a.waitFor((c) => c.state?.players.length === 2);
  expect((await a.send('room:start')).ok).toBe(true);
  await a.waitFor((c) => !!c.state?.me.draw);
  await b.waitFor((c) => !!c.state?.me.draw);
  return { code: body.code!, a, b, ta, tb };
}

const SECRET_KEYS = ['"attributes"', '"seed"', '"seedHex"', '"value"', '"characterId"', '"pool"', '"weights"', '"average"'];

describe('partida com dois clientes conectados', () => {
  it('5 rodadas: o servidor calcula o resultado e nada secreto vaza antes do fim', async () => {
    const { code, a, b } = await startedMatch();
    for (let round = 1; round <= 5; round++) {
      await a.waitFor((c) => c.state?.round === round && !!c.state.me.draw);
      await b.waitFor((c) => c.state?.round === round && !!c.state.me.draw);
      expect((await placeFirstFree(a)).ok).toBe(true);
      expect((await placeFirstFree(b)).ok).toBe(true);
    }
    await a.waitFor((c) => !!c.state?.result);
    await b.waitFor((c) => !!c.state?.result);

    // Nenhuma mensagem anterior ao resultado carrega atributos, semente ou ids internos.
    for (const c of [a, b]) {
      const firstResult = c.raw.findIndex((m) => m.includes('"result":{'));
      for (const m of c.raw.slice(0, firstResult)) for (const k of SECRET_KEYS) expect(m).not.toContain(k);
    }

    // O resultado bate com os valores reais do D1 recalculados aqui.
    const result = a.state!.result!;
    const { results } = await env.DB.prepare(`SELECT name, ${ATTRIBUTES.join(', ')} FROM characters`).all<Record<string, number | string>>();
    const byName = new Map(results.map((r) => [r.name, r]));
    for (const p of result.players) for (const attr of ATTRIBUTES) expect(p.slots[attr].value).toBe(Number(byName.get(p.slots[attr].character.name)![attr]));
    const expected = computeMatchResult(result.players.map((p) => ({ playerId: p.playerId, attributes: Object.fromEntries(ATTRIBUTES.map((k) => [k, p.slots[k].value])) as never })), DEFAULT_RANK_THRESHOLDS);
    expect(result.winnerIds).toEqual(expected.winnerIds);

    // Auditoria gravada no D1.
    const audit = await env.DB.prepare('SELECT code FROM match_audits').first<{ code: string }>();
    expect(audit?.code).toBe(code);
    expect((await env.DB.prepare('SELECT COUNT(*) AS n FROM match_players').first<{ n: number }>())?.n).toBe(2);
  });

  it('escolha antes da roleta parar é recusada (efeitos padrão: contagem + roleta)', async () => {
    await seedCharacters(20); // sem fastConfig: contagem de 5 s e roleta de 3 s
    const ta = await tokenFor('alice'), tb = await tokenFor('bob');
    const { body } = await createRoom(ta);
    const a = await Client.connect(`/ws/room/${body.code}`, ta);
    await Client.connect(`/ws/room/${body.code}`, tb);
    await a.waitFor((c) => c.state?.players.length === 2);
    await a.send('room:start');
    await a.waitFor((c) => !!c.state?.me.draw);
    expect(a.state!.timeline!.opensAt - a.state!.timeline!.countdownEndsAt!).toBe(3000);
    expect(await placeFirstFree(a)).toMatchObject({ ok: false, error: 'ROUND_NOT_OPEN' });
  });
});

describe('cliente malicioso', () => {
  it('não forja sorteio, campos, eventos nem identidade', async () => {
    const { code, a, b, ta } = await startedMatch();
    const bobId = await idOf('bob');
    const attr = a.state!.me.freeSlots[0];
    expect(await a.send('game:place', { requestId: 'req-forjado-1', drawId: b.state!.me.draw!.drawId, attribute: attr })).toMatchObject({ ok: false, error: 'DRAW_MISMATCH' });
    expect(await a.send('game:place', { requestId: 'req-forjado-2', drawId: a.state!.me.draw!.drawId, attribute: 'carisma' })).toMatchObject({ ok: false, error: 'INVALID_ATTRIBUTE' });
    expect(await a.send('game:place', { requestId: 'req-forjado-3', drawId: a.state!.me.draw!.drawId, attribute: attr, characterId: 'c1' })).toMatchObject({ ok: false, error: 'INVALID_PAYLOAD' });
    expect(await a.send('admin:reveal')).toMatchObject({ ok: false, error: 'UNKNOWN_EVENT' });
    expect(await b.send('room:start')).toMatchObject({ ok: false, error: 'NOT_HOST' });

    // Cabeçalho X-User-Id enviado pelo cliente é ignorado: a identidade vem só do token.
    const spoof = await Client.connect(`/ws/room/${code}`, ta, { 'X-User-Id': bobId, 'X-User-Nick': 'bob' });
    await spoof.waitFor((c) => !!c.state);
    expect(spoof.state!.me.id).toBe(await idOf('alice'));
  });

  it('sem token, token adulterado, origem estranha e mensagem gigante são barrados', async () => {
    const { code, a, ta } = await startedMatch();
    const anon = await Client.connect(`/ws/room/${code}`, null);
    await anon.waitFor((c) => !!c.closed);
    expect(anon.closed!.reason).toBe('UNAUTHORIZED');

    const tampered = ta.slice(0, -2) + (ta.endsWith('AA') ? 'BB' : 'AA');
    const bad = await Client.connect(`/ws/room/${code}`, tampered);
    await bad.waitFor((c) => !!c.closed);
    expect(bad.closed!.reason).toBe('UNAUTHORIZED');

    const res = await SELF.fetch(`${BASE}/ws/room/${code}`, { headers: { Upgrade: 'websocket', Authorization: `Bearer ${ta}`, Origin: 'https://evil.example' } });
    expect(res.status).toBe(403);

    a.ws.send(JSON.stringify({ id: 'x', t: 'room:resync', d: 'a'.repeat(5000) }));
    await a.waitFor((c) => !!c.closed);
    expect(a.closed!.code).toBe(1009);
  });

  it('não-membro não entra depois do início e não cria segunda sala', async () => {
    const { code, ta } = await startedMatch();
    const carol = await Client.connect(`/ws/room/${code}`, await tokenFor('carol'));
    await carol.waitFor((c) => !!c.closed);
    expect(carol.closed!.reason).toBe('WRONG_PHASE');
    expect((await createRoom(ta)).body.error).toBe('ALREADY_IN_ROOM');
  });
});

describe('duplicidade e concorrência', () => {
  it('mesmo requestId é idempotente; 10 jogadas simultâneas do mesmo sorteio: só 1 vale', async () => {
    const { a, b } = await startedMatch();
    const first = await placeFirstFree(a, 'pedido-repetido');
    const again = await a.send('game:place', { requestId: 'pedido-repetido', drawId: 'qualquer-coisa', attribute: 'forca' });
    expect(first.ok).toBe(true);
    expect(again).toMatchObject({ ok: true, duplicate: true });

    const draw = b.state!.me.draw!.drawId;
    const attempts = await Promise.all(Array.from({ length: 10 }, (_, i) => b.send('game:place', { requestId: `paralelo-${i}`, drawId: draw, attribute: ATTRIBUTES[i % 5] })));
    expect(attempts.filter((r) => r.ok).length).toBe(1);
  });
});

describe('reconexão e recuperação', () => {
  it('reconectar devolve o mesmo sorteio e tabuleiro', async () => {
    const { code, b, tb } = await startedMatch();
    const before = b.state!.me.draw!.drawId;
    b.close();
    const b2 = await Client.connect(`/ws/room/${code}`, tb);
    await b2.waitFor((c) => !!c.state);
    expect(b2.state!.me.draw!.drawId).toBe(before);
    expect(b2.state!.players.length).toBe(2);
    const res = await SELF.fetch(`${BASE}/api/me/active-room`, { headers: { Authorization: `Bearer ${tb}` } });
    expect(await res.json()).toEqual({ code });
  });

  it('quem não volta é jogado automaticamente pelo alarme do DO', async () => {
    const { code, a, b } = await startedMatch();
    b.close();
    await a.waitFor((c) => c.state!.players.find((p) => p.nickname === 'bob')!.connected === false);
    // Tolerância de teste = 1 s: o alarme real do DO dispara sozinho e joga por ele.
    await a.waitFor((c) => c.state!.players.find((p) => p.nickname === 'bob')!.placedThisRound, 4000);
    expect(await runDurableObjectAlarm(env.ROOMS.get(env.ROOMS.idFromName(code)))).toBe(false); // nada pendente
  });
});

describe('matchmaking', () => {
  it('dois jogadores na fila caem na mesma partida já iniciada', async () => {
    await seedCharacters(20);
    await fastConfig();
    const tAna = await tokenFor('ana');
    const q1 = await Client.connect('/ws/queue', tAna);
    const q2 = await Client.connect('/ws/queue', await tokenFor('beto'));
    const matched = (c: Client) => c.raw.map((m) => JSON.parse(m)).find((m) => m.t === 'queue:matched');
    await q1.waitFor((c) => !!matched(c));
    await q2.waitFor((c) => !!matched(c));
    const code = matched(q1).d.code;
    expect(matched(q2).d.code).toBe(code);
    const room = await Client.connect(`/ws/room/${code}`, tAna);
    await room.waitFor((c) => c.state?.phase === 'playing');
  });
});
