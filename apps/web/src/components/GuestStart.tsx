'use client';
import { motion, useReducedMotion } from 'framer-motion';
import { useState } from 'react';
import { api, ApiError } from '@/lib/api';
import { errorMessage } from '@/lib/labels';
import { useGame } from '@/stores/game';
import { AuthPanel } from './AuthPanel';
import { HowToPlay } from './HowToPlay';
import { Icon } from './ui/Icon';
import { Sheet } from './ui/Sheet';

const SUGGESTIONS = ['Shinobi', 'Pirata', 'Sayajin', 'Feiticeiro', 'Ninja', 'Hashira', 'Cacador', 'Alquimista'];
const randomNick = () => `${SUGGESTIONS[Math.floor(Math.random() * SUGGESTIONS.length)]}${Math.floor(100 + Math.random() * 900)}`;

/** Tela de entrada (sem sessão): só um apelido e um botão grande. Conta é opcional. */
export function GuestStart({ invite }: { invite: string | null }) {
  const setSession = useGame((s) => s.setSession);
  const reduce = useReducedMotion();
  const [nick, setNick] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [sheet, setSheet] = useState<null | 'login' | 'register' | 'help'>(null);

  async function play(e: React.FormEvent) {
    e.preventDefault(); setBusy(true); setError(null);
    try { setSession(await api.guest(nick)); }
    catch (err) { setError(errorMessage(err instanceof ApiError ? err.code : 'UNKNOWN')); }
    finally { setBusy(false); }
  }

  return (
    <>
      <motion.form onSubmit={play} className="flex flex-col gap-4 short:gap-2.5" aria-label="Jogar como convidado"
        initial={reduce ? false : { opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }}>
        {invite && (
          <p className="rounded-2xl border border-marker/50 bg-marker/10 px-4 py-3 text-center text-sm font-bold">
            Você foi convidado para a sala <span className="font-black tracking-widest text-marker">{invite}</span>!
          </p>
        )}
        <label htmlFor="nick" className="text-center text-lg font-black uppercase italic short:text-base">Qual é o seu apelido?</label>
        <div className="flex gap-2">
          <input id="nick" className="field h-14 text-center text-xl font-black" required minLength={3} maxLength={20} pattern="[\w\-]+" autoComplete="nickname"
            placeholder="ex.: Ninja123" value={nick} onChange={(e) => setNick(e.target.value.replace(/[^\w-]/g, ''))} />
          <button type="button" onClick={() => setNick(randomNick())} aria-label="Sortear apelido" title="Sortear apelido" className="btn-game g-purple h-14 w-14 shrink-0 px-0"><Icon name="dice" /></button>
        </div>
        <p className="min-h-5 text-center text-sm font-bold text-danger" role="alert">{error}</p>
        <button className="btn-game g-yellow h-20 text-3xl short:h-14 short:text-2xl sm:h-24 sm:text-4xl" disabled={busy || nick.length < 3}>
          <Icon name="play" filled className="h-8 w-8 sm:h-10 sm:w-10" />{busy ? '…' : invite ? 'Entrar' : 'Jogar'}
        </button>
        <p className="text-center text-xs text-ink/60">Sem e-mail, sem senha. Conta é opcional (guarda seu histórico em qualquer aparelho).</p>
        <div className="grid grid-cols-3 gap-3 short:gap-2">
          <button type="button" onClick={() => setSheet('help')} className="btn-game g-dark h-14 px-2 text-xs"><Icon name="help" className="h-5 w-5" />Como jogar</button>
          <button type="button" onClick={() => setSheet('login')} className="btn-game g-dark h-14 px-2 text-xs"><Icon name="user" className="h-5 w-5" />Entrar</button>
          <button type="button" onClick={() => setSheet('register')} className="btn-game g-dark h-14 px-2 text-xs"><Icon name="key" className="h-5 w-5" />Criar conta</button>
        </div>
      </motion.form>

      <Sheet open={sheet === 'help'} onClose={() => setSheet(null)} title="Como jogar"><HowToPlay /></Sheet>
      <Sheet open={sheet === 'login' || sheet === 'register'} onClose={() => setSheet(null)} title={sheet === 'register' ? 'Criar conta' : 'Entrar'}>
        {(sheet === 'login' || sheet === 'register') && <AuthPanel key={sheet} initialMode={sheet} bare />}
      </Sheet>
    </>
  );
}
