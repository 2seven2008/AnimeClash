import { ConflictException, UnauthorizedException } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { AuthService } from '../src/modules/auth/auth.service';

/** Model falso mínimo: guarda usuários em memória e simula o índice único de apelido. */
function fakeUsers(taken: string[] = []) {
  const docs: { _id: string; nickname: string; role: string; guest?: boolean; email?: string; passwordHash?: string }[] =
    taken.map((n, i) => ({ _id: `t${i}`, nickname: n, role: 'player' }));
  return {
    docs,
    exists: async (q: { nickname?: string }) => (docs.some((d) => d.nickname === q.nickname) ? { _id: 'x' } : null),
    create: async (d: { nickname: string; role: string; guest: boolean }) => {
      if (docs.some((x) => x.nickname === d.nickname)) throw Object.assign(new Error('dup'), { code: 11000 });
      const doc = { _id: `u${docs.length}`, ...d };
      docs.push(doc);
      return doc;
    },
    findOne: (q: { email: string }) => ({ select: async () => docs.find((d) => d.email === q.email) ?? null }),
  };
}

const jwt = new JwtService({ secret: 'z'.repeat(40) });

describe('AuthService.guest', () => {
  it('cria convidado como player e emite token válido', async () => {
    const users = fakeUsers();
    const svc = new AuthService(users as never, jwt);
    const res = await svc.guest({ nickname: 'Gojo_Fan' });
    expect(res.user.nickname).toBe('Gojo_Fan');
    const payload = await jwt.verifyAsync(res.accessToken);
    expect(payload.role).toBe('player');
    expect(users.docs[0]).toMatchObject({ guest: true, role: 'player' });
    expect(users.docs[0].email).toBeUndefined();
  });

  it('adiciona sufixo quando o apelido já existe', async () => {
    const svc = new AuthService(fakeUsers(['Gojo_Fan']) as never, jwt);
    const res = await svc.guest({ nickname: 'Gojo_Fan' });
    expect(res.user.nickname).toMatch(/^Gojo_Fan-\d{3,4}$/);
  });

  it('desiste com USER_EXISTS se todas as tentativas colidirem', async () => {
    const users = fakeUsers();
    users.exists = async () => ({ _id: 'x' });
    const svc = new AuthService(users as never, jwt);
    await expect(svc.guest({ nickname: 'Gojo_Fan' })).rejects.toBeInstanceOf(ConflictException);
  });

  it('convidado (sem senha) não consegue fazer login por senha', async () => {
    const users = fakeUsers();
    users.docs.push({ _id: 'g', nickname: 'g', role: 'player', guest: true, email: 'x@y.z' });
    const svc = new AuthService(users as never, jwt);
    await expect(svc.login({ email: 'x@y.z', password: 'qualquer' })).rejects.toBeInstanceOf(UnauthorizedException);
  });
});
