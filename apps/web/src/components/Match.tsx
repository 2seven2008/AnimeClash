'use client';
import { Attribute, EVENTS, RoomView } from '@anime-rank/shared';
import { AnimatePresence } from 'framer-motion';
import { useEffect, useState } from 'react';
import { ATTR_LABEL, errorMessage } from '@/lib/labels';
import { newId } from '@/lib/id';
import { useGame } from '@/stores/game';
import { CardBack, CharacterCard } from './CharacterCard';
import { Countdown } from './Countdown';
import { Logo } from './Logo';
import { PlayerStrip } from './PlayerStrip';
import { SlotSheet } from './SlotSheet';

function RoundPips({ round, total }: { round: number; total: number }) {
  return (
    <div className="flex items-center gap-2" role="img" aria-label={`Rodada ${round} de ${total}`}>
      {Array.from({ length: total }, (_, i) => (
        <span key={i} className={`h-4 w-4 rounded-full border-[3px] border-ink ${i + 1 < round ? 'bg-ink' : i + 1 === round ? 'bg-marker' : 'bg-white'}`} />
      ))}
    </div>
  );
}

export function Match({ room }: { room: RoomView }) {
  const request = useGame((s) => s.request);
  const [selected, setSelected] = useState<Attribute | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const draw = room.me.draw;

  // nova rodada => limpa a seleção
  useEffect(() => { setSelected(null); setError(null); }, [draw?.drawId]);

  async function confirm() {
    if (!draw || !selected || busy) return;
    setBusy(true); setError(null);
    const ack = await request(EVENTS.gamePlace, { requestId: newId(), drawId: draw.drawId, attribute: selected });
    setBusy(false);
    if (!ack.ok) setError(errorMessage(ack.error));
  }

  const waiting = room.players.filter((p) => !p.placedThisRound && p.connected).length;

  return (
    <main className="mx-auto flex min-h-screen max-w-5xl flex-col gap-5 px-4 pb-10 pt-6">
      <header className="flex flex-wrap items-center justify-between gap-4">
        <Logo size="sm" />
        <RoundPips round={room.round} total={room.totalRounds} />
        <Countdown endsAt={room.roundEndsAt} />
      </header>

      <div className="grid gap-6 lg:grid-cols-[1fr_1.1fr]">
        <section aria-label="Personagem da rodada" className="panel flex min-h-[28rem] flex-col items-center justify-center gap-5 p-6">
          <AnimatePresence mode="wait">
            {draw ? (
              <div key={draw.drawId} className="flex flex-col items-center gap-4">
                <CharacterCard c={draw} reveal />
                <p className="max-w-xs text-center text-sm text-ink/70">Os números ficam ocultos até o fim. Decida pelo que você sabe sobre ele.</p>
              </div>
            ) : (
              <div key="wait" className="flex flex-col items-center gap-4 text-center">
                <CardBack tilt={-4} />
                <p className="font-display text-xl">Escolha enviada</p>
                <p className="text-sm text-ink/70" aria-live="polite">
                  {room.round >= room.totalRounds && waiting === 0 ? 'Calculando o resultado…' : `Aguardando ${waiting} ${waiting === 1 ? 'jogador' : 'jogadores'}…`}
                </p>
              </div>
            )}
          </AnimatePresence>
        </section>

        <section aria-label="Ficha de atributos" className="flex flex-col gap-4">
          <h2 className="font-display text-2xl">Onde ele entra?</h2>
          <SlotSheet board={room.me.board} selected={selected} canChoose={!!draw && !busy} onSelect={setSelected} />
          <div className="flex flex-col gap-2">
            <button type="button" className="btn-primary w-full text-lg" disabled={!draw || !selected || busy} onClick={confirm}>
              {busy ? 'Enviando…' : selected ? `Confirmar em ${ATTR_LABEL[selected]}` : 'Escolha um atributo'}
            </button>
            <p className="min-h-5 text-center text-sm font-bold text-danger" role="alert">{error}</p>
            <p className="text-center text-xs text-ink/60">A escolha é definitiva depois de confirmada.</p>
          </div>
        </section>
      </div>

      <PlayerStrip players={room.players} meId={room.me.id} playing />
      {room.commitment && (
        <p className="break-all text-xs text-ink/55">Selo da partida (garante que os sorteios não foram alterados): {room.commitment}</p>
      )}
    </main>
  );
}
