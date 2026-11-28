import { DomainError } from '../src/domain/errors';
import { PlayerBoard } from '../src/domain/match/player-board';

const code = (fn: () => unknown) => { try { fn(); } catch (e) { return (e as DomainError).code; } return null; };

describe('PlayerBoard', () => {
  it('fluxo completo: 5 personagens em 5 atributos', () => {
    const b = new PlayerBoard();
    ['forca', 'velocidade', 'resistencia', 'inteligencia', 'habilidade'].forEach((attr, i) => {
      b.receiveDraw({ drawId: `d${i}`, characterId: `c${i}` });
      b.place(`r${i}`, `d${i}`, attr);
    });
    expect(b.isComplete).toBe(true);
    expect(code(() => b.receiveDraw({ drawId: 'x', characterId: 'y' }))).toBe('BOARD_COMPLETE');
  });
  it('impede dois personagens no mesmo atributo', () => {
    const b = new PlayerBoard();
    b.receiveDraw({ drawId: 'd1', characterId: 'c1' }); b.place('r1', 'd1', 'forca');
    b.receiveDraw({ drawId: 'd2', characterId: 'c2' });
    expect(code(() => b.place('r2', 'd2', 'forca'))).toBe('SLOT_TAKEN');
    expect(b.activeDraw?.drawId).toBe('d2'); // sorteio continua ativo
  });
  it('impede reutilizar personagem', () => {
    const b = new PlayerBoard();
    b.receiveDraw({ drawId: 'd1', characterId: 'c1' }); b.place('r1', 'd1', 'forca');
    expect(code(() => b.receiveDraw({ drawId: 'd2', characterId: 'c1' }))).toBe('CHARACTER_ALREADY_USED');
  });
  it('impede escolher personagem que não foi sorteado para o jogador', () => {
    const b = new PlayerBoard();
    expect(code(() => b.place('r1', 'forjado', 'forca'))).toBe('NO_ACTIVE_DRAW');
    b.receiveDraw({ drawId: 'd1', characterId: 'c1' });
    expect(code(() => b.place('r1', 'forjado', 'forca'))).toBe('DRAW_MISMATCH');
  });
  it('rejeita atributo inexistente e segundo sorteio com um ativo', () => {
    const b = new PlayerBoard();
    b.receiveDraw({ drawId: 'd1', characterId: 'c1' });
    expect(code(() => b.place('r1', 'd1', 'carisma'))).toBe('INVALID_ATTRIBUTE');
    expect(code(() => b.place('r1', 'd1', '__proto__'))).toBe('INVALID_ATTRIBUTE');
    expect(code(() => b.receiveDraw({ drawId: 'd2', characterId: 'c2' }))).toBe('DRAW_ALREADY_ACTIVE');
  });
  it('é idempotente por requestId (duplicatas não colocam duas vezes)', () => {
    const b = new PlayerBoard();
    b.receiveDraw({ drawId: 'd1', characterId: 'c1' });
    const first = b.place('r1', 'd1', 'forca'), again = b.place('r1', 'd1', 'forca');
    expect(first.duplicate).toBe(false); expect(again.duplicate).toBe(true);
    expect(b.freeSlots()).toHaveLength(4);
  });
  it('concorrência: 50 requisições simultâneas com o mesmo draw resultam em 1 colocação', async () => {
    const b = new PlayerBoard();
    b.receiveDraw({ drawId: 'd1', characterId: 'c1' });
    const attrs = ['forca', 'velocidade', 'resistencia', 'inteligencia', 'habilidade'];
    const results = await Promise.allSettled(Array.from({ length: 50 }, (_, i) => Promise.resolve().then(() => b.place(`r${i}`, 'd1', attrs[i % 5]))));
    expect(results.filter((r) => r.status === 'fulfilled')).toHaveLength(1);
    expect(b.freeSlots()).toHaveLength(4);
    expect([...b.usedIds]).toEqual(['c1']);
  });
});
