import { ATTRIBUTES, RoomView } from '@anime-rank/shared';
import { computeMatchResult } from '../src/domain/scoring/scoring';
import { verifyCommitment } from '../src/domain/draw/commit-reveal';
import { FAKE_DB, Harness, reqId, sleepMs, startedRoom, startHarness } from './helpers/e2e';

let h: Harness;
beforeAll(async () => { h = await startHarness(150); });
afterAll(async () => { await h.close(); });

const FORBIDDEN_KEYS = ['"attributes"', '"seed"', '"characterId"', '"value"', '"average"', '"rank"', '"pool"', '"weights"', '"drawLog"', '"seedHex"', '"sum"'];
const ATTR_WITH_NUMBER = /"(forca|velocidade|resistencia|inteligencia|habilidade)":\s*\d/;
const assertNoLeak = (payload: string) => {
  for (const k of FORBIDDEN_KEYS) expect(payload).not.toContain(k);
  expect(payload).not.toMatch(ATTR_WITH_NUMBER);
};

describe('fluxo completo + integridade', () => {
  it('2 jogadores jogam 5 rodadas; resultado calculado no servidor e verificável', async () => {
    const { clients: [a, b], res } = await startedRoom(h, ['fa', 'fb']);
    expect(res.ok).toBe(true);
    a.autoplay = true; b.autoplay = true;
    // dispara o autoplay para a rodada 1 (estado já chegou antes de ligar a flag)
    for (const c of [a, b]) { const v = c.last!; await c.place(v.me.draw!.drawId, v.me.freeSlots[0]); }

    const final = await a.waitFor((v) => v.phase === 'finished' && !!v.result);
    const result = final.result!;

    // 1) nenhum payload anterior ao fim vazou segredos
    for (const c of [a, b]) {
      for (const s of c.states.filter((x) => x.phase !== 'finished')) assertNoLeak(JSON.stringify(s));
      for (const ack of c.acks) assertNoLeak(ack);
    }
    // 2) valores revelados batem com o "banco" e o vencedor com o cálculo independente
    const byName = new Map([...FAKE_DB.values()].map((c) => [c.name, c]));
    for (const p of result.players) for (const attr of ATTRIBUTES) {
      expect(p.slots[attr].value).toBe(byName.get(p.slots[attr].character.name)!.attributes[attr]);
    }
    const expected = computeMatchResult(result.players.map((p) => ({ playerId: p.playerId, attributes: Object.fromEntries(ATTRIBUTES.map((k) => [k, p.slots[k].value])) as never })));
    expect(result.winnerIds.sort()).toEqual(expected.winnerIds.sort());
    // 3) commit-reveal confere
    expect(verifyCommitment(result.verification.commitment, result.verification.seed, result.verification.matchId)).toBe(true);
    // 4) compromisso público já existia durante a partida; semente não
    expect(a.states.find((s) => s.phase === 'playing')!.commitment).toBe(result.verification.commitment);
    // 5) personagens não se repetem entre os dois jogadores
    const names = result.players.flatMap((p) => ATTRIBUTES.map((k) => p.slots[k].character.name));
    expect(new Set(names).size).toBe(10);
    // 6) auditoria registrada uma vez
    await sleepMs(50);
    expect(h.audit).toHaveBeenCalledTimes(1);
  });

  it('o sorteio de um jogador nunca aparece nos payloads de outro', async () => {
    const { clients: [a, b] } = await startedRoom(h, ['xa', 'xb']);
    const drawsOfB = new Set<string>();
    b.socket.on('room:state', (v: RoomView) => v.me.draw && drawsOfB.add(v.me.draw.drawId));
    for (const c of [a, b]) { const v = c.last!; drawsOfB.add(b.last!.me.draw!.drawId); await c.place(v.me.draw!.drawId, v.me.freeSlots[0]); }
    await a.waitFor((v) => v.round === 2);
    for (const id of drawsOfB) expect(a.raw.join('')).not.toContain(id);
  });
});

describe('adulteração de requisições', () => {
  it('rejeita drawId forjado/alheio, atributo inválido, campos extras e payload malformado', async () => {
    const { clients: [a, b] } = await startedRoom(h, ['ta', 'tb']);
    const myDraw = a.last!.me.draw!.drawId, otherDraw = b.last!.me.draw!.drawId;
    expect(await a.place('ffffffffffffffff', 'forca')).toEqual({ ok: false, error: 'DRAW_MISMATCH' });
    expect(await a.place(otherDraw, 'forca')).toEqual({ ok: false, error: 'DRAW_MISMATCH' });
    expect(await a.place(myDraw, 'carisma')).toEqual({ ok: false, error: 'INVALID_ATTRIBUTE' });
    expect(await a.place(myDraw, '__proto__')).toEqual({ ok: false, error: 'INVALID_ATTRIBUTE' });
    expect(await a.emit('game:place', { requestId: reqId(), drawId: myDraw, attribute: 'forca', characterId: 'c001' })).toEqual({ ok: false, error: 'INVALID_PAYLOAD' });
    expect(await a.emit('game:place', { requestId: reqId(), drawId: myDraw })).toEqual({ ok: false, error: 'INVALID_PAYLOAD' });
    expect(await a.emit('game:place', 'lixo')).toEqual({ ok: false, error: 'INVALID_PAYLOAD' });
    expect(await a.emit('game:place', null)).toEqual({ ok: false, error: 'INVALID_PAYLOAD' });
    expect(await a.emit('room:create', { maxPlayers: 999 })).toEqual({ ok: false, error: 'INVALID_PAYLOAD' });
    expect((await a.place(myDraw, 'forca')).ok).toBe(true); // a jogada legítima continua válida
  });

  it('impede reuso de slot e jogada sem sorteio ativo; duplicata é idempotente', async () => {
    const { clients: [a, b] } = await startedRoom(h, ['sa', 'sb']);
    const d1 = a.last!.me.draw!.drawId, rid = reqId();
    expect((await a.place(d1, 'forca', rid)).ok).toBe(true);
    expect(await a.place(d1, 'velocidade')).toEqual({ ok: false, error: 'NO_ACTIVE_DRAW' });
    expect(await a.place(d1, 'forca', rid)).toMatchObject({ ok: true, duplicate: true });
    await b.place(b.last!.me.draw!.drawId, 'forca');
    const r2 = await a.waitFor((v) => v.round === 2);
    expect(r2.me.board.forca).not.toBeNull();
    expect(await a.place(r2.me.draw!.drawId, 'forca')).toEqual({ ok: false, error: 'SLOT_TAKEN' });
  });
});

describe('controle de acesso', () => {
  it('não-membros não leem nem alteram salas alheias', async () => {
    const { clients: [a, b], code } = await startedRoom(h, ['ca', 'cb'], { maxPlayers: 2, roundSeconds: null });
    const c = await h.client('cc');
    expect(await c.place('aaaaaaaaaaaa', 'forca')).toEqual({ ok: false, error: 'NO_ACTIVE_ROOM' });
    expect(await c.emit('room:start')).toEqual({ ok: false, error: 'NO_ACTIVE_ROOM' });
    expect(await c.emit('room:kick', { playerId: 'ca' })).toEqual({ ok: false, error: 'NO_ACTIVE_ROOM' });
    expect(await c.emit('room:join', { code })).toEqual({ ok: false, error: 'WRONG_PHASE' }); // partida em andamento
    expect(await c.emit('room:join', { code: 'ZZZZZZ' })).toEqual({ ok: false, error: 'ROOM_NOT_FOUND' });
    await c.emit('room:resync');
    await sleepMs(50);
    expect(c.states).toHaveLength(0); // nunca recebeu estado de sala alheia
    expect(c.raw.join('')).not.toContain(code);
    void a; void b;
  });

  it('sala cheia no lobby recusa novos jogadores', async () => {
    const [x, y, z] = await Promise.all(['la', 'lb', 'lc'].map((i) => h.client(i)));
    const { code } = (await x.emit<{ code: string }>('room:create', { maxPlayers: 2, roundSeconds: null })) as { code: string };
    expect((await y.emit('room:join', { code })).ok).toBe(true);
    expect(await z.emit('room:join', { code })).toEqual({ ok: false, error: 'ROOM_FULL' });
  });

  it('só o anfitrião inicia, expulsa e fecha; ninguém entra após o início', async () => {
    const [x, y, z] = await Promise.all(['ha', 'hb', 'hc'].map((i) => h.client(i)));
    const { code } = (await x.emit<{ code: string }>('room:create', { maxPlayers: 4, roundSeconds: null })) as { code: string };
    await y.emit('room:join', { code });
    expect(await y.emit('room:start')).toEqual({ ok: false, error: 'NOT_HOST' });
    expect(await y.emit('room:kick', { playerId: 'ha' })).toEqual({ ok: false, error: 'NOT_HOST' });
    expect(await y.emit('room:close')).toEqual({ ok: false, error: 'NOT_HOST' });
    expect(await x.emit('room:kick', { playerId: 'ha' })).toEqual({ ok: false, error: 'CANNOT_KICK_SELF' });
    expect((await x.emit('room:start')).ok).toBe(true);
    expect(await z.emit('room:join', { code })).toEqual({ ok: false, error: 'WRONG_PHASE' });
    expect(await x.emit('room:close')).toEqual({ ok: false, error: 'WRONG_PHASE' });
  });

  it('expulsão remove o jogador e o notifica; ele deixa de receber a sala', async () => {
    const [x, y] = await Promise.all(['ka', 'kb'].map((i) => h.client(i)));
    const { code } = (await x.emit<{ code: string }>('room:create', { maxPlayers: 4, roundSeconds: null })) as { code: string };
    await y.emit('room:join', { code });
    expect((await x.emit('room:kick', { playerId: 'kb' })).ok).toBe(true);
    await sleepMs(50);
    expect(y.closed.at(-1)).toMatchObject({ code, reason: 'kicked' });
    const before = y.states.length;
    await x.emit('room:close'); await sleepMs(50);
    expect(y.states.length).toBe(before);
  });

  it('token ausente ou inválido é desconectado', async () => {
    const bad = await h.client('zz', { token: 'invalido' }).catch(() => null);
    if (bad) { await sleepMs(100); expect(bad.socket.connected).toBe(false); expect(bad.exceptions[0]).toEqual({ error: 'UNAUTHORIZED' }); }
  });
});

describe('configurações da sala', () => {
  it('só o anfitrião altera, apenas no lobby e com valores válidos', async () => {
    const [x, y] = await Promise.all(['sx', 'sy'].map((i) => h.client(i)));
    const { code } = (await x.emit<{ code: string }>('room:create', { maxPlayers: 4, roundSeconds: null })) as { code: string };
    await y.emit('room:join', { code });
    expect(await y.emit('room:settings', { maxPlayers: 6, roundSeconds: 30 })).toEqual({ ok: false, error: 'NOT_HOST' });
    expect(await x.emit('room:settings', { maxPlayers: 99, roundSeconds: 30 })).toEqual({ ok: false, error: 'INVALID_PAYLOAD' });
    expect((await x.emit('room:settings', { maxPlayers: 6, roundSeconds: 30 })).ok).toBe(true);
    expect((await y.waitFor((v) => v.settings.maxPlayers === 6)).settings).toEqual({ maxPlayers: 6, roundSeconds: 30 });
    await x.emit('room:start'); await x.waitFor((v) => v.phase === 'playing');
    expect(await x.emit('room:settings', { maxPlayers: 8, roundSeconds: null })).toEqual({ ok: false, error: 'WRONG_PHASE' });
  });
});

describe('concorrência', () => {
  it('30 jogadas simultâneas com o mesmo sorteio (2 abas): exatamente 1 vale', async () => {
    const { clients: [a] } = await startedRoom(h, ['qa', 'qb']);
    const tab2 = await h.client('qa');
    const drawId = a.last!.me.draw!.drawId;
    const results = await Promise.all(Array.from({ length: 30 }, (_, i) => (i % 2 ? tab2 : a).place(drawId, ATTRIBUTES[i % 5])));
    expect(results.filter((r) => r.ok)).toHaveLength(1);
    const v = await a.waitFor((s) => Object.values(s.me.board).filter(Boolean).length === 1);
    expect(Object.values(v.me.board).filter(Boolean)).toHaveLength(1);
  });

  it('6 jogadores entrando ao mesmo tempo numa sala de 4: ninguém passa da lotação', async () => {
    const host = await h.client('ra');
    const { code } = (await host.emit<{ code: string }>('room:create', { maxPlayers: 4, roundSeconds: null })) as { code: string };
    const joiners = await Promise.all(['rb', 'rc', 'rd', 're', 'rf', 'rg'].map((i) => h.client(i)));
    const res = await Promise.all(joiners.map((c) => c.emit('room:join', { code })));
    expect(res.filter((r) => r.ok)).toHaveLength(3);
    expect(res.filter((r) => !r.ok).every((r) => r.error === 'ROOM_FULL')).toBe(true);
    const v = await host.waitFor((s) => s.players.length === 4);
    expect(v.players).toHaveLength(4);
  });

  it('dois anfitriões criando salas ao mesmo tempo obtêm códigos distintos', async () => {
    const cs = await Promise.all(['ea', 'eb', 'ec', 'ed'].map((i) => h.client(i)));
    const codes = (await Promise.all(cs.map((c) => c.emit<{ code: string }>('room:create', { maxPlayers: 2, roundSeconds: null })))).map((r) => (r as { code: string }).code);
    expect(new Set(codes).size).toBe(4);
  });
});

describe('reconexão e desconexão', () => {
  it('reconectar a tempo restaura exatamente o mesmo estado (mesmo sorteio e tabuleiro)', async () => {
    const { clients: [a, b] } = await startedRoom(h, ['ua', 'ub']);
    const before = a.last!;
    a.socket.close();
    const seen = await b.waitFor((v) => v.players.find((p) => p.id === 'ua')?.connected === false);
    expect(seen.players.find((p) => p.id === 'ua')!.connected).toBe(false);
    const a2 = await h.client('ua');
    const after = await a2.waitFor((v) => v.phase === 'playing');
    expect(after.me.draw).toEqual(before.me.draw);
    expect(after.me.board).toEqual(before.me.board);
    const back = await b.waitFor((v) => v.players.find((p) => p.id === 'ua')?.connected === true);
    expect(back.players.find((p) => p.id === 'ua')!.connected).toBe(true);
  });

  it('quem não volta é jogado automaticamente e a partida termina para os outros', async () => {
    const { clients: [a, b] } = await startedRoom(h, ['wa', 'wb']);
    a.socket.close();
    b.autoplay = true;
    const v = b.last!; await b.place(v.me.draw!.drawId, v.me.freeSlots[0]);
    const final = await b.waitFor((s) => s.phase === 'finished' && !!s.result, 10000);
    expect(final.result!.players).toHaveLength(2);
    expect(final.players.find((p) => p.id === 'wa')!.connected).toBe(false);
  });

  it('recarregar a página: resync devolve a sala ativa; sair limpa a associação', async () => {
    const { clients: [a], code } = await startedRoom(h, ['va', 'vb']);
    const a2 = await h.client('va');
    await a2.emit('room:resync');
    expect((await a2.waitFor((s) => s.code === code)).code).toBe(code);
    a.socket.close(); a2.socket.close();
  });

  it('não é possível entrar em duas partidas ao mesmo tempo', async () => {
    const { clients: [a] } = await startedRoom(h, ['da', 'db']);
    expect(await a.emit('room:create', { maxPlayers: 2, roundSeconds: null })).toEqual({ ok: false, error: 'ALREADY_IN_ROOM' });
  });
});

describe('matchmaking', () => {
  it('dois jogadores na fila entram numa partida pública iniciada automaticamente', async () => {
    const [p, q] = await Promise.all(['ma', 'mb'].map((i) => h.client(i)));
    await p.emit('queue:join'); await q.emit('queue:join');
    const [vp, vq] = await Promise.all([p, q].map((c) => c.waitFor((s) => s.phase === 'playing')));
    expect(vp.code).toBe(vq.code);
    expect(vp.me.draw).not.toBeNull();
  });
  it('sair da fila antes do pareamento cancela', async () => {
    const [p, q] = await Promise.all(['na', 'nb'].map((i) => h.client(i)));
    await p.emit('queue:join'); await p.emit('queue:leave'); await q.emit('queue:join');
    await sleepMs(150);
    expect(p.states).toHaveLength(0); expect(q.states).toHaveLength(0);
    await q.emit('queue:leave');
  });
});

describe('abuso', () => {
  it('rate limit por conexão bloqueia flood', async () => {
    const c = await h.client('fl');
    const res = await Promise.all(Array.from({ length: 80 }, () => c.emit('room:resync')));
    expect(res.some((r) => !r.ok && r.error === 'RATE_LIMITED')).toBe(true);
  });
});
