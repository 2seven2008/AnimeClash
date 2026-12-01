'use client';
import { ATTRIBUTES, EVENTS, RoomView } from '@anime-rank/shared';
import { motion, useReducedMotion } from 'framer-motion';
import { useEffect, useState } from 'react';
import { ATTR_COLOR, ATTR_LABEL, RARITY_LABEL } from '@/lib/labels';
import { verifyCommitment } from '@/lib/verify';
import { useGame } from '@/stores/game';
import { Avatar } from './Avatar';
import { CountUp } from './CountUp';
import { Logo } from './Logo';
import { RankStamp } from './RankStamp';
import { ResultsVs } from './ResultsVs';

const ROW_MS = 900;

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

export function Results({ room }: { room: RoomView }) {
  const request = useGame((s) => s.request);
  const result = room.result!;
  const { step, skip } = useRevealStep(ATTRIBUTES.length + 2); // 5 linhas + média/rank + veredito
  const [verified, setVerified] = useState<boolean | null>(null);
  const me = room.me.id;
  const winners = result.players.filter((p) => result.winnerIds.includes(p.playerId));
  const iWon = !result.isDraw && result.winnerIds.includes(me);

  return (
    <main className={`mx-auto flex min-h-screen flex-col gap-6 px-3 py-6 sm:px-6 ${result.players.length === 2 ? 'max-w-7xl' : 'max-w-5xl'}`}>
      <header className="flex items-center justify-between"><Logo size="sm" /><button className="btn-ghost px-3 py-1 text-sm" onClick={skip} disabled={step >= ATTRIBUTES.length + 2}>Pular animação</button></header>

      {result.players.length === 2 ? (
        <ResultsVs players={result.players} meId={me} winnerIds={result.winnerIds} step={step} />
      ) : (
      <section className="panel overflow-hidden" aria-label="Comparação dos jogadores">
        <div className="overflow-x-auto">
          <table className="w-full min-w-[34rem] border-collapse text-left">
            <thead>
              <tr className="border-b-[3px] border-ink">
                <th className="sticky left-0 bg-panel p-3 font-display text-lg">Atributo</th>
                {result.players.map((p) => (
                  <th key={p.playerId} className="p-3">
                    <span className="flex items-center gap-2"><Avatar name={p.nickname} size={30} /><span className="font-bold">{p.nickname}{p.playerId === me ? ' (você)' : ''}</span></span>
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {ATTRIBUTES.map((a, i) => (
                <tr key={a} className="border-b-2 border-white/10 align-top">
                  <th scope="row" className="sticky left-0 bg-panel p-3 font-bold" style={{ color: ATTR_COLOR[a] }}>{ATTR_LABEL[a]}</th>
                  {result.players.map((p) => {
                    const cell = p.slots[a];
                    const won = p.categoriesWon.includes(a);
                    return (
                      <td key={p.playerId} className={`p-3 ${i < step && won ? 'bg-marker/90 text-table [&_*]:text-table' : ''}`}>
                        {i < step ? (
                          <>
                            <span className="block font-display text-3xl"><CountUp to={cell.value} /></span>
                            <span className={`rarity-${cell.character.rarity} mt-0.5 flex items-center gap-1.5 text-xs`}>
                              <span className="h-3 w-3 shrink-0 rounded-full border-2 border-ink" style={{ background: 'var(--rc)' }} aria-label={RARITY_LABEL[cell.character.rarity]} />
                              <span className="truncate font-bold">{cell.character.name}</span>
                            </span>
                            <span className="block truncate text-xs text-ink/60">{cell.character.anime}</span>
                          </>
                        ) : <span className="font-display text-3xl text-ink/20" aria-label="Oculto">??</span>}
                      </td>
                    );
                  })}
                </tr>
              ))}
              <tr className="bg-white/5">
                <th scope="row" className="sticky left-0 bg-panel p-3 font-display text-lg">Média</th>
                {result.players.map((p) => (
                  <td key={p.playerId} className="p-3">
                    {step > ATTRIBUTES.length - 1 ? (
                      <span className="flex items-center gap-3">
                        <span className="font-display text-3xl"><CountUp to={p.average} decimals={2} ms={900} /></span>
                        <RankStamp rank={p.rank} delay={0.5} />
                      </span>
                    ) : <span className="font-display text-3xl text-ink/20">—</span>}
                    {step > ATTRIBUTES.length - 1 && <span className="mt-1 block text-xs text-ink/65">{p.categoriesWon.length} {p.categoriesWon.length === 1 ? 'categoria vencida' : 'categorias vencidas'}</span>}
                  </td>
                ))}
              </tr>
            </tbody>
          </table>
        </div>
      </section>
      )}

      {step >= ATTRIBUTES.length + 2 && (
        <motion.section initial={{ y: 16, opacity: 0 }} animate={{ y: 0, opacity: 1 }} className={`panel p-6 text-center ${iWon ? 'border-marker shadow-[0_0_40px_rgb(var(--accent-rgb)/.35)]' : ''}`} aria-live="polite">
          <p className="font-display text-3xl sm:text-5xl">
            {result.isDraw ? `Empate entre ${winners.map((w) => w.nickname).join(' e ')}` : iWon ? 'Você venceu!' : `${winners[0].nickname} venceu`}
          </p>
          <p className="mt-2 text-sm text-ink/70">Maior média; em caso de empate, mais categorias vencidas.</p>
          <div className="mt-5 flex flex-wrap justify-center gap-3">
            <button className="btn-primary" onClick={() => request(EVENTS.roomLeave)}>Voltar ao início</button>
          </div>
        </motion.section>
      )}

      <details className="panel p-4 text-sm">
        <summary className="cursor-pointer font-bold">Verificar que o sorteio foi justo</summary>
        <div className="mt-3 flex flex-col gap-2 break-all text-xs">
          <p>O selo abaixo foi mostrado antes do início. Agora a semente foi revelada: se o selo bater com ela, os sorteios não foram alterados.</p>
          <p><b>Partida:</b> {result.verification.matchId}</p>
          <p><b>Selo:</b> {result.verification.commitment}</p>
          <p><b>Semente:</b> {result.verification.seed}</p>
          <div className="flex items-center gap-3">
            <button className="btn-ghost px-3 py-1" onClick={async () => setVerified(await verifyCommitment(result.verification.commitment, result.verification.seed, result.verification.matchId))}>Verificar no meu navegador</button>
            {verified !== null && <span role="status" className={`font-bold ${verified ? 'text-rarity-incomum' : 'text-danger'}`}>{verified ? 'Confere: selo e semente correspondem.' : 'Não confere!'}</span>}
          </div>
        </div>
      </details>
    </main>
  );
}
