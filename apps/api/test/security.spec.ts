import 'reflect-metadata';
import { ExecutionContext, ForbiddenException, UnauthorizedException } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { ATTRIBUTES } from '@anime-rank/shared';
import { AdminCharactersController } from '../src/modules/characters/admin-characters.controller';
import { toPublicCharacter } from '../src/modules/characters/character.mapper';
import { CharacterSchema } from '../src/modules/characters/character.schema';
import { JwtAuthGuard, RolesGuard } from '../src/modules/auth/auth.guard';
import { UserSchema } from '../src/modules/auth/user.schema';
import { hashPassword, verifyPassword } from '../src/modules/auth/password';

const ctx = (req: object, handler: object = {}, cls: object = {}) =>
  ({ switchToHttp: () => ({ getRequest: () => req }), getHandler: () => handler, getClass: () => cls }) as unknown as ExecutionContext;

describe('anti-vazamento de atributos secretos', () => {
  it('projeção pública usa allowlist e não contém nenhum atributo', () => {
    // Objeto "sujo": simula documento do banco com atributos acidentalmente carregados
    const dirty = { name: 'Gojo', anime: 'JJK', rarity: 'mitico', imageUrl: null, attributes: { forca: 99 }, forca: 99, characterId: 'x', _id: 'x' } as never;
    const pub = toPublicCharacter(dirty, 'draw-1');
    expect(Object.keys(pub).sort()).toEqual(['anime', 'drawId', 'imageUrl', 'name', 'rarity']);
    const json = JSON.stringify(pub);
    for (const a of ATTRIBUTES) expect(json).not.toContain(a);
    expect(json).not.toContain('attributes');
  });
  it('schema marca attributes como select:false', () => {
    expect((CharacterSchema.path('attributes') as unknown as { options: { select: boolean } }).options.select).toBe(false);
    expect((UserSchema.path('passwordHash') as unknown as { options: { select: boolean } }).options.select).toBe(false);
  });
  it('controller admin exige JWT + role admin', () => {
    expect(Reflect.getMetadata('__guards__', AdminCharactersController)).toEqual([JwtAuthGuard, RolesGuard]);
    expect(Reflect.getMetadata('roles', AdminCharactersController)).toEqual(['admin']);
  });
});

describe('guards', () => {
  it('JwtAuthGuard rejeita sem token, token inválido e aceita válido', async () => {
    const jwt = { verifyAsync: jest.fn(async (t: string) => { if (t !== 'ok') throw new Error('bad'); return { sub: '1', role: 'player' }; }) };
    const guard = new JwtAuthGuard(jwt as never);
    await expect(guard.canActivate(ctx({ headers: {} }))).rejects.toBeInstanceOf(UnauthorizedException);
    await expect(guard.canActivate(ctx({ headers: { authorization: 'Bearer nope' } }))).rejects.toBeInstanceOf(UnauthorizedException);
    const req: { headers: object; user?: unknown } = { headers: { authorization: 'Bearer ok' } };
    await expect(guard.canActivate(ctx(req))).resolves.toBe(true);
    expect(req.user).toEqual({ sub: '1', role: 'player' });
  });
  it('RolesGuard bloqueia player em rota admin e libera admin', () => {
    const guard = new RolesGuard(new Reflector());
    const handler = () => undefined;
    Reflect.defineMetadata('roles', ['admin'], handler);
    expect(() => guard.canActivate(ctx({ user: { sub: '1', role: 'player' } }, handler))).toThrow(ForbiddenException);
    expect(() => guard.canActivate(ctx({}, handler))).toThrow(ForbiddenException);
    expect(guard.canActivate(ctx({ user: { sub: '1', role: 'admin' } }, handler))).toBe(true);
  });
});

describe('senhas', () => {
  it('scrypt: verifica certa, rejeita errada, sal diferente por hash', async () => {
    const h1 = await hashPassword('senha-forte-123'), h2 = await hashPassword('senha-forte-123');
    expect(h1).not.toEqual(h2);
    expect(await verifyPassword('senha-forte-123', h1)).toBe(true);
    expect(await verifyPassword('errada', h1)).toBe(false);
    expect(await verifyPassword('x', 'formato-invalido')).toBe(false);
  });
});
