'use client';
import { ATTRIBUTES, EVENTS, ResultPlayerView, RoomView } from '@anime-rank/shared';
import { motion, useReducedMotion } from 'framer-motion';
import { useEffect, useState } from 'react';
import { ATTR_LABEL } from '@/lib/labels';
import { sfx } from '@/lib/sfx';
import { verifyCommitment } from '@/lib/verify';
import { useGame } from '@/stores/game';
import { CountUp } from './CountUp';
import { Thumb } from './Match';
import { RankStamp } from './RankStamp';
import { SettingsButton } from './Settings';

const ROW_MS = 900;
const ROWS = ATTRIBUTES.length;
const TOTAL = ROWS + 2; // 5 linhas + média/rank + veredito

/** Revela linha a linha (5 atributos), depois média + rank, depois o veredito. */
function useRevealStep(total: number) {
  const reduce = useReducedMotion();
  const [step, setStep] = useState(reduce ? total : 0);
  useEffect(() => {
    if (reduce || step >= total) return;
    const id = setTimeout(() => setStep((s) => s + 1), step === 0 ? 500 : ROW_MS);
    return () => clearTimeout(id);
  }, [step, total, reduce]);
  return { step, skip: () => setStep(total) };
}

/** "º" em Inter: a Bangers não tem esse caractere. */
const Ord = () => <span style={{ fontFamily: 'Inter, sans-serif', fontWeight: 900, fontSize: '.6em', verticalAlign: '.5em' }}>º</span>;

/** Ficha final de um jogador: valores revelados linha a linha; destaque = categoria vencida. */
function ResultBox({ p, place, me, winner, step }: { p: ResultPlayerView; place: number; me: boolean; winner: boolean; step: number }) {
  const reduce = useReducedMotion();
  const show = step > ROWS - 1;
  return (
    <section className={`mg-box ${me ? 'mg-box-me' : ''}`} aria-label={`Resultado de ${p.nickname}`}>
      <header className="mg-box-cap font-manga">
        <span className="truncate">@{p.nickname}</span>
        {me && <em>você</em>}
      </header>
      {show && (
        <motion.span className={`mg-place font-manga ${winner ? 'mg-place-win' : ''}`} aria-label={`${place}º lugar`}
          initial={reduce ? false : { scale: 2.5, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} transition={{ type: 'spring', stiffness: 420, damping: 16, delay: 0.4 }}>
          {place}<Ord />
        </motion.span>
      )}
      <div className="mg-box-top">
        <div className="min-w-0 flex-1">
          <span className="mg-lbl">MÉDIA</span>
          <b className="font-manga block text-4xl leading-none">{show ? <CountUp to={p.average} decimals={2} ms={900} /> : '—'}</b>
          <span className="mg-lbl mt-1 block normal-case tracking-normal">
            {show ? `${p.categoriesWon.length} ${p.categoriesWon.length === 1 ? 'categoria vencida' : 'categorias vencidas'}` : ' '}
          </span>
        </div>
        <span className="h-14">{show && <RankStamp rank={p.rank} delay={0.5} />}</span>
      </div>
      <ul className="mg-rows">
        {ATTRIBUTES.map((a, i) => {
          const cell = p.slots[a];
          const shown = i < step;
          const won = shown && p.categoriesWon.includes(a);
          return (
            <li key={a}>
              <div className={`mg-row mg-row-filled ${won ? 'mg-row-won' : ''}`}>
                <span className="mg-row-l font-manga">{ATTR_LABEL[a]}</span>
                <span className="mg-row-v"><Thumb c={cell.character} />{cell.character.name}</span>
                <span className={`mg-row-n font-manga ${shown ? '' : 'mg-row-n-hid'}`} aria-label={shown ? `${cell.value}${won ? ', venceu' : ''}` : 'Oculto'}>
                  {shown ? <CountUp to={cell.value} /> : '??'}
                </span>
              </div>
            </li>
          );
        })}
      </ul>
    </section>
  );
}

export function Results({ room }: { room: RoomView }) {
  const request = useGame((s) => s.request);
  const reduce = useReducedMotion();
  const result = room.result!;
  const { step, skip } = useRevealStep(TOTAL);
  const [verified, setVerified] = useState<boolean | null>(null);
  const me = room.me.id;
  const winners = result.players.filter((p) => result.winnerIds.includes(p.playerId));
  const iWon = !result.isDraw && result.winnerIds.includes(me);
  const myPlace = result.players.findIndex((p) => p.playerId === me) + 1;
  const done = step >= TOTAL;

  // sons: um toque por linha, carimbo nas médias, fanfarra (ou não) no veredito
  useEffect(() => {
    if (step >= 1 && step <= ROWS) sfx('count', step - 1);
    else if (step === ROWS + 1) sfx('stamp');
    else if (step === TOTAL) sfx(iWon ? 'win' : 'lose');
  }, [step, iWon]);

  const verdict = result.isDraw ? 'EMPATE!' : iWon ? 'VITÓRIA!!' : <>{myPlace}<Ord /> LUGAR…</>;
  const sub = result.isDraw
    ? `Empate entre ${winners.map((w) => w.nickname).join(' e ')}`
    : iWon ? 'Você venceu a partida!' : `${winners[0].nickname} venceu`;

  return (
    <div className="manga-page">
      <main className="mx-auto flex max-w-6xl flex-col px-3 pb-10 pt-5 sm:px-5">
        <section className="mg-stage mg-stage-res" aria-live="polite">
          <div className="mg-tag font-manga">Resultado</div>
          <SettingsButton className="mg-gear" />
          <button type="button" className="mg-skip" onClick={skip} disabled={done}>Pular animação</button>
          <motion.h1 key={done ? 'v' : 'r'} className={`mg-verdict font-manga ${done && !iWon ? 'mg-verdict-lose' : ''}`}
            initial={reduce || !done ? false : { scale: 2.2, opacity: 0, rotate: -12 }} animate={{ scale: 1, opacity: 1, rotate: -4 }}
            transition={{ type: 'spring', stiffness: 320, damping: 14 }}>
            {done ? verdict : 'REVELANDO…'}
          </motion.h1>
          <p className="text-center font-extrabold">{done ? sub : 'Os valores secretos de cada atributo estão aparecendo.'}</p>
          {done && <p className="text-center text-sm text-ink/60">Maior média; em caso de empate, mais categorias vencidas.</p>}
          {done && (
            <div className="mt-2 flex flex-wrap items-center justify-center gap-4">
              {room.hostId === me
                ? <button type="button" className="mg-go font-manga" onClick={() => request(EVENTS.roomRematch)}>Jogar de novo!</button>
                : <p className="mg-narr !m-0 text-center">O anfitrião decide se jogam de novo nesta sala.</p>}
              <button type="button" className="btn-ghost" onClick={() => request(EVENTS.roomLeave)}>Voltar ao início</button>
            </div>
          )}
        </section>

        <div className="mg-players">
          {result.players.map((p, i) => (
            <ResultBox key={p.playerId} p={p} place={i + 1} me={p.playerId === me} winner={result.winnerIds.includes(p.playerId)} step={step} />
          ))}
        </div>

        <details className="mg-panel mt-8 p-4 text-sm">
          <summary className="cursor-pointer font-bold">Verificar que o sorteio foi justo</summary>
          <div className="mt-3 flex flex-col gap-2 break-all text-xs">
            <p>O selo abaixo foi mostrado antes do início. Agora a semente foi revelada: se o selo bater com ela, os sorteios não foram alterados.</p>
            <p><b>Partida:</b> {result.verification.matchId}</p>
            <p><b>Selo:</b> {result.verification.commitment}</p>
            <p><b>Semente:</b> {result.verification.seed}</p>
            <div className="flex items-center gap-3">
              <button className="mg-btn" onClick={async () => setVerified(await verifyCommitment(result.verification.commitment, result.verification.seed, result.verification.matchId))}>Verificar no meu navegador</button>
              {verified !== null && <span role="status" className={`font-bold ${verified ? 'text-green-700' : 'text-danger'}`}>{verified ? 'Confere: selo e semente correspondem.' : 'Não confere!'}</span>}
            </div>
          </div>
        </details>
      </main>
    </div>
  );
}
