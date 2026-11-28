import { GameConfigService } from '../src/modules/config/game-config.service';
import { DEFAULT_RARITY_WEIGHTS } from '../src/domain/defaults';

function makeService(stored: object | null = null) {
  const updateOne = jest.fn().mockResolvedValue({});
  const model = { findOne: () => ({ lean: async () => stored }), updateOne };
  return { svc: new GameConfigService(model as never), updateOne };
}

describe('GameConfigService', () => {
  it('usa defaults quando não há configuração salva', async () => {
    const { svc } = makeService();
    expect((await svc.get()).rarityWeights).toEqual(DEFAULT_RARITY_WEIGHTS);
  });
  it('aplica pesos do admin sem mudar código', async () => {
    const { svc, updateOne } = makeService();
    const next = await svc.update({ rarityWeights: { comum: 1, secreto: 9999 } });
    expect(next.rarityWeights.secreto).toBe(9999);
    expect(updateOne).toHaveBeenCalled();
  });
  it('rejeita raridade desconhecida, pesos inválidos e faixas inválidas (sem persistir)', async () => {
    const { svc, updateOne } = makeService();
    await expect(svc.update({ rarityWeights: { divino: 5 } as never })).rejects.toThrow();
    await expect(svc.update({ rarityWeights: { comum: -5 } })).rejects.toThrow();
    await expect(svc.update({ rankThresholds: [{ rank: 'S', min: 10 }] })).rejects.toThrow();
    await expect(svc.update({ rankThresholds: [{ rank: 'Z', min: 0 }] })).rejects.toThrow();
    expect(updateOne).not.toHaveBeenCalled();
  });
});
