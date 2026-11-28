'use client';
import { useState } from 'react';
import { api, ApiError } from '@/lib/api';
import { errorMessage } from '@/lib/labels';
import { useGame } from '@/stores/game';

type Mode = 'guest' | 'login' | 'register';
const TITLE: Record<Mode, string> = { guest: 'Jogar agora', login: 'Entrar', register: 'Criar conta' };

export function AuthPanel({ initialMode = 'guest', bare = false }: { initialMode?: Mode; bare?: boolean }) {
  const setSession = useGame((s) => s.setSession);
  const [mode, setMode] = useState<Mode>(initialMode);
  const [email, setEmail] = useState('');
  const [nickname, setNickname] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function submit(e: React.FormEvent) {
    e.preventDefault(); setBusy(true); setError(null);
    try {
      setSession(
        mode === 'guest' ? await api.guest(nickname)
          : mode === 'login' ? await api.login(email, password)
          : await api.register(email, nickname, password),
      );
    } catch (err) { setError(errorMessage(err instanceof ApiError ? err.code : 'UNKNOWN')); }
    finally { setBusy(false); }
  }

  const switchTo = (m: Mode) => { setMode(m); setError(null); };

  return (
    <form onSubmit={submit} className={`flex flex-col gap-4 ${bare ? '' : 'panel p-6'}`} aria-label={TITLE[mode]}>
      {!bare && <h2 className="font-display text-2xl">{TITLE[mode]}</h2>}
      {mode === 'guest' && <p className="text-sm">Escolha um apelido e entre como convidado. Sem e-mail, sem senha.</p>}
      {mode !== 'guest' && (
        <label className="flex flex-col gap-1 text-sm font-bold">E-mail
          <input className="field" type="email" autoComplete="email" required value={email} onChange={(e) => setEmail(e.target.value)} />
        </label>
      )}
      {mode !== 'login' && (
        <label className="flex flex-col gap-1 text-sm font-bold">Apelido ({mode === 'guest' ? '3 a 20' : '3 a 24'} letras, números, _ ou -)
          <input className="field" required minLength={3} maxLength={mode === 'guest' ? 20 : 24} pattern="[\w\-]+" autoComplete="nickname" value={nickname} onChange={(e) => setNickname(e.target.value)} />
        </label>
      )}
      {mode !== 'guest' && (
        <label className="flex flex-col gap-1 text-sm font-bold">Senha {mode === 'register' && '(mínimo 8 caracteres)'}
          <input className="field" type="password" required minLength={mode === 'register' ? 8 : 1} autoComplete={mode === 'login' ? 'current-password' : 'new-password'} value={password} onChange={(e) => setPassword(e.target.value)} />
        </label>
      )}
      <p className="min-h-5 text-sm font-bold text-danger" role="alert">{error}</p>
      <button className="btn-game g-yellow h-14 text-lg" disabled={busy}>{busy ? 'Aguarde…' : TITLE[mode]}</button>
      <div className="flex flex-wrap justify-center gap-x-4 gap-y-1 text-sm font-bold">
        {mode !== 'guest' && <button type="button" className="underline" onClick={() => switchTo('guest')}>Jogar como convidado</button>}
        {mode !== 'login' && <button type="button" className="underline" onClick={() => switchTo('login')}>Já tenho conta</button>}
        {mode !== 'register' && <button type="button" className="underline" onClick={() => switchTo('register')}>Criar conta</button>}
      </div>
    </form>
  );
}
