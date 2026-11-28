'use client';
import { Attribute, EVENTS, PlayerView, RoomView } from '@anime-rank/shared';
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';
import { useEffect, useState } from 'react';
import { ATTR_LABEL, errorMessage } from '@/lib/labels';
import { newId } from '@/lib/id';
import { useGame } from '@/stores/game';
import { Avatar } from './Avatar';
import { CardBack, CharacterCard } from './CharacterCard';
import { Countdown } from './Countdown';
import { SlotSheet } from './SlotSheet';

const CARD_W = 'w-36 sm:w-44 xl:w-60';

function RoundPips({ round, total }: { round: number; total: number }) {
  return (
    <div className="flex items-center gap-1.5" role="img" aria-label={`Rodada ${round} de ${total}`}>
      {Array.from({ length: total }, (_, i) => (
        <span key={i} className={`h-2 w-7 rounded-full ${i + 1 < round ? 'bg-white' : i + 1 === round ? 'bg-marker' : 'bg-white/20'}`} />
      ))}
    </div>
  );
}

/** Etiqueta do jogador acima da carta: apelido, anfitrião e status da rodada. */
function NameTag({ p, me }: { p: PlayerView; me: boolean }) {
  const status = !p.connected ? 'offline' : p.placedThisRound ? 'escolheu' : 'pensando…';
  return (
    <div className="flex w-full min-w-0 items-center gap-1.5 rounded-lg bg-black/80 px-2 py-1.5 sm:gap-2 sm:px-3">
      <Avatar name={p.nickname} size={22} muted={!p.connected} />
      <span className="min-w-0 flex-1 truncate text-xs font-extrabold sm:text-sm" title={p.nickname}>@{p.nickname}</span>
      {p.isHost && <span title="Anfitrião" aria-label="Anfitrião" className="text-sm text-marker">★</span>}
      {me && <span className="hidden shrink-0 rounded-md sm:inline bg-marker px-1.5 py-0.5 text-[10px] font-black uppercase text-table">você</span>}
      <span className={`hidden shrink-0 rounded-md px-1.5 py-0.5 text-[10px] font-black uppercase xl:inline ${p.placedThisRound ? 'bg-rarity-incomum text-table' : !p.connected ? 'bg-danger text-white' : 'bg-white/15 text-ink'}`}>{status}</span>
    </div>
  );
}

function PlayerCard({ p, me, card }: { p: PlayerView; me: boolean; card: React.ReactNode }) {
  return (
    <div className={`flex ${CARD_W} min-w-0 flex-col items-center gap-2`}>
      <NameTag p={p} me={me} />
      {card}
    </div>
  );
}

export function Match({ room }: { room: RoomView }) {
  const request = useGame((s) => s.request);
  const reduce = useReducedMotion();
  const [selected, setSelected] = useState<Attribute | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const opponents = room.players.filter((p) => p.id !== room.me.id);
  const [focusId, setFocusId] = useState<string | null>(null);
  const draw = room.me.draw;
  const mePlayer = room.players.find((p) => p.id === room.me.id)!;
  const opp = opponents.find((p) => p.id === focusId) ?? opponents[0];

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
  const myCard = draw
    ? <CharacterCard key={draw.drawId} c={draw} reveal />
    : <CardBack label={room.round >= room.totalRounds && waiting === 0 ? 'Calculando…' : `Aguardando ${waiting}…`} />;
  const oppCard = !opp ? null : opp.current
    ? <CharacterCard key={`${opp.id}-${room.round}`} c={opp.current} reveal />
    : <CardBack label={opp.placedThisRound ? 'Escolheu' : 'Aguardando'} />;

  return (
    <main className="mx-auto flex min-h-screen max-w-7xl flex-col items-center gap-4 px-3 pb-8 pt-5 sm:gap-6 sm:px-6">
      <header className="flex flex-col items-center gap-2">
        <Countdown endsAt={room.roundEndsAt} />
        <RoundPips round={room.round} total={room.totalRounds} />
      </header>

      {opponents.length > 1 && (
        <nav aria-label="Adversário em destaque" className="flex flex-wrap justify-center gap-2">
          {opponents.map((p) => (
            <button key={p.id} onClick={() => setFocusId(p.id)}
              className={`rounded-lg px-3 py-1 text-xs font-extrabold ${p.id === opp?.id ? 'bg-marker text-table' : 'bg-black/70 text-ink'}`}>
              @{p.nickname} {p.placedThisRound ? '✓' : ''}
            </button>
          ))}
        </nav>
      )}

      {/* Arena: [seus atributos] [sua carta] VS [carta do adversário] [atributos dele] */}
      <section aria-label="Arena" className="grid w-full grid-cols-2 items-center gap-x-3 gap-y-6 lg:grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] lg:gap-x-6">
        <div className="order-2 min-w-0 lg:order-1">
          <SlotSheet label="Seus atributos" side="left" board={room.me.board} selected={selected} canChoose={!!draw && !busy} onSelect={setSelected} />
        </div>

        <div className="order-1 col-span-2 flex items-start justify-center gap-2 sm:gap-4 lg:order-2 lg:col-span-1 xl:gap-6">
          <PlayerCard p={mePlayer} me card={<AnimatePresence mode="wait">{myCard}</AnimatePresence>} />
          <motion.span
            aria-hidden
            className="vs-text mt-14 select-none text-5xl sm:mt-20 sm:text-7xl xl:mt-28 xl:text-9xl"
            initial={reduce ? false : { scale: 0.4, rotate: -12, opacity: 0 }}
            animate={{ scale: 1, rotate: -6, opacity: 1 }}
            transition={{ type: 'spring', stiffness: 260, damping: 14 }}
          >
            VS
          </motion.span>
          {opp && <PlayerCard p={opp} me={false} card={oppCard} />}
        </div>

        <div className="order-3 min-w-0">
          {opp && <SlotSheet label={`Atributos de ${opp.nickname}`} side="right" board={opp.board} />}
        </div>
      </section>

      <div className="flex w-full max-w-md flex-col items-center gap-2">
        <button type="button" className="btn-primary w-full text-lg" disabled={!draw || !selected || busy} onClick={confirm}>
          {busy ? 'Enviando…' : selected ? `Confirmar em ${ATTR_LABEL[selected]}` : draw ? 'Escolha um atributo' : 'Escolha enviada'}
        </button>
        <p className="min-h-5 text-center text-sm font-bold text-danger" role="alert">{error}</p>
        <p className="text-center text-xs font-semibold text-ink/60">Toque numa caixa <b className="text-ink">?</b> do seu lado. A escolha é definitiva depois de confirmada; os números só aparecem no fim.</p>
      </div>

      {room.commitment && (
        <p className="max-w-3xl break-all text-center text-[10px] text-ink/40">Selo da partida (garante que os sorteios não foram alterados): {room.commitment}</p>
      )}
    </main>
  );
}
