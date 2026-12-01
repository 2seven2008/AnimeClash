'use client';
import { Attribute, EVENTS, PlacedCharacter, PlayerView, RoomView, effectOf } from '@anime-rank/shared';
import { motion, useReducedMotion } from 'framer-motion';
import { useEffect, useState } from 'react';
import { useServerNow } from '@/lib/clock';
import { ATTR_LABEL, errorMessage } from '@/lib/labels';
import { newId } from '@/lib/id';
import { useGame } from '@/stores/game';
import { Avatar } from './Avatar';
import { CardBack, CharacterCard } from './CharacterCard';
import { Countdown } from './Countdown';
import { BigCountdown, ContainerBurst, SlotReel } from './Effects';
import { Matchup } from './Matchup';
import { SlotSheet } from './SlotSheet';

const CARD_W = 'w-36 sm:w-44 xl:w-60 short:w-28';
/** Quanto tempo o "VALENDO!" fica na tela depois do 1. */
const GO_MS = 700;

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
      {me && <span className="hidden shrink-0 rounded-md bg-marker px-1.5 py-0.5 text-[10px] font-black uppercase text-table sm:inline">você</span>}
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
  const now = useServerNow(100);
  const [selected, setSelected] = useState<Attribute | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const opponents = room.players.filter((p) => p.id !== room.me.id);
  const [focusId, setFocusId] = useState<string | null>(null);
  const draw = room.me.draw;
  const mePlayer = room.players.find((p) => p.id === room.me.id)!;
  const opp = opponents.find((p) => p.id === focusId) ?? opponents[0];
  const fx = room.effects;
  const tl = room.timeline;

  // nova rodada => limpa a seleção
  useEffect(() => { setSelected(null); setError(null); }, [draw?.drawId]);

  // ---- fases da rodada, todas derivadas dos horários do servidor ----
  const countdownEnd = tl?.countdownEndsAt ?? null;
  const inCountdown = countdownEnd !== null && now < countdownEnd;
  const showGo = countdownEnd !== null && now < countdownEnd + GO_MS;
  const rolling = !!tl && fx.rouletteEnabled && now >= tl.rollStartsAt && now < tl.rollEndsAt;
  const open = !tl || now >= tl.opensAt;
  const burstActive = (c: PlacedCharacter) =>
    !!tl && effectOf(fx, c.rarity) === 'container' && now >= tl.rollEndsAt && now < tl.rollEndsAt + fx.containerMs;
  const shake = fx.screenShake && !reduce && !!draw && burstActive(draw) && now < tl!.rollEndsAt + 600;

  async function confirm() {
    if (!draw || !selected || busy || !open) return;
    setBusy(true); setError(null);
    const ack = await request(EVENTS.gamePlace, { requestId: newId(), drawId: draw.drawId, attribute: selected });
    setBusy(false);
    if (!ack.ok) setError(errorMessage(ack.error));
  }

  /** Carta de um jogador conforme a fase: verso na contagem, roleta, depois a carta (com container se for raridade alta). */
  function cardFor(c: PlacedCharacter, ownerId: string) {
    if (inCountdown) return <CardBack label="?" />;
    if (rolling && tl) {
      return <SlotReel key={`reel-${room.round}-${ownerId}`} items={fx.rouletteItems} durationMs={tl.rollEndsAt - now} />;
    }
    const card = <CharacterCard key={`${ownerId}-${room.round}`} c={c} reveal />;
    // "brilho": só os raios atrás da carta; "container": clarão, partículas e tempo extra.
    if (effectOf(fx, c.rarity) !== 'none') {
      return <ContainerBurst key={`burst-${ownerId}-${room.round}`} c={c} active={burstActive(c)} particles={fx.particles}>{card}</ContainerBurst>;
    }
    return card;
  }

  const waiting = room.players.filter((p) => !p.placedThisRound && p.connected).length;
  const myCard = draw
    ? cardFor(draw, room.me.id)
    : <CardBack label={room.round >= room.totalRounds && waiting === 0 ? 'Calculando…' : `Aguardando ${waiting}…`} />;
  const oppCard = !opp ? null : opp.current
    ? cardFor(opp.current, opp.id)
    : <CardBack label={opp.placedThisRound ? 'Escolheu' : 'Aguardando'} />;

  const buttonLabel = busy ? 'Enviando…'
    : !draw ? 'Escolha enviada'
    : inCountdown ? 'Prepare-se…'
    : !open ? 'Sorteando…'
    : selected ? `Confirmar em ${ATTR_LABEL[selected]}` : 'Escolha um atributo';

  // Antes da 1ª rodada (fila ou sala privada): mostra quem vai se enfrentar durante a contagem inicial.
  if (inCountdown) return <Matchup players={room.players} meId={room.me.id} msLeft={countdownEnd! - now} />;

  return (
    <motion.main
      className="mx-auto flex min-h-screen max-w-7xl flex-col items-center gap-4 px-3 pb-8 pt-5 sm:gap-6 sm:px-6 short:gap-2 short:pb-3 short:pt-2"
      animate={shake ? { x: [0, -12, 11, -9, 7, -4, 2, 0] } : { x: 0 }}
      transition={{ duration: 0.5 }}
    >
      {showGo && countdownEnd !== null && <BigCountdown msLeft={countdownEnd - now} />}

      <header className="flex flex-col items-center gap-2">
        <Countdown endsAt={room.roundEndsAt} cap={room.settings.roundSeconds} />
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
      <section aria-label="Arena" className="grid w-full grid-cols-2 items-center gap-x-3 gap-y-6 lg:grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] lg:gap-x-6 short:grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] short:gap-x-3 short:gap-y-0">
        <div className="order-2 min-w-0 lg:order-1 short:order-1">
          {!inCountdown && (
            <SlotSheet label="Seus atributos" side="left" intro={fx.buttonsIntro} board={room.me.board} selected={selected} canChoose={!!draw && !busy && open} onSelect={setSelected} />
          )}
        </div>

        <div className="order-1 col-span-2 flex items-start justify-center gap-2 sm:gap-4 lg:order-2 lg:col-span-1 xl:gap-6 short:order-2 short:col-span-1 short:gap-2">
          <PlayerCard p={mePlayer} me card={myCard} />
          <motion.span
            aria-hidden
            className="vs-text mt-14 select-none text-5xl sm:mt-20 sm:text-7xl xl:mt-28 xl:text-9xl short:mt-12 short:text-4xl"
            initial={reduce ? false : { scale: 0.4, rotate: -12, opacity: 0 }}
            animate={{ scale: 1, rotate: -6, opacity: 1 }}
            transition={{ type: 'spring', stiffness: 260, damping: 14 }}
          >
            VS
          </motion.span>
          {opp && <PlayerCard p={opp} me={false} card={oppCard} />}
        </div>

        <div className="order-3 min-w-0">
          {opp && !inCountdown && <SlotSheet label={`Atributos de ${opp.nickname}`} side="right" intro={fx.buttonsIntro} board={opp.board} />}
        </div>
      </section>

      <div className="flex w-full max-w-md flex-col items-center gap-2">
        <button type="button" className="btn-primary w-full text-lg" disabled={!draw || !selected || busy || !open} onClick={confirm}>
          {buttonLabel}
        </button>
        <p className="min-h-5 text-center text-sm font-bold text-danger" role="alert">{error}</p>
        <p className="text-center text-xs font-semibold text-ink/60 short:hidden">Toque numa caixa <b className="text-ink">?</b> do seu lado. A escolha é definitiva depois de confirmada; os números só aparecem no fim.</p>
      </div>

      {room.commitment && (
        <p className="short:hidden max-w-3xl break-all text-center text-[10px] text-ink/40">Selo da partida (garante que os sorteios não foram alterados): {room.commitment}</p>
      )}
    </motion.main>
  );
}
