'use client';
import { ATTRIBUTES, Attribute, EVENTS, PlacedCharacter, PlayerView, RARITIES, Rarity, RoomView, effectOf } from '@anime-rank/shared';
import { motion, useReducedMotion } from 'framer-motion';
import { useEffect, useRef, useState } from 'react';
import { useServerNow } from '@/lib/clock';
import { ATTR_LABEL, RARITY_LABEL, errorMessage } from '@/lib/labels';
import { newId } from '@/lib/id';
import { sfx } from '@/lib/sfx';
import { useGame } from '@/stores/game';
import { CardBack, CharacterCard } from './CharacterCard';
import { BigCountdown, ContainerBurst, SlotReel } from './Effects';
import { Matchup } from './Matchup';
import { SettingsButton } from './Settings';

/** Quanto tempo o "VALENDO!" fica na tela depois do 1. */
const GO_MS = 700;
/** Onomatopeia que aparece ao lado da carta, por raridade. */
const FX: Record<Rarity, string> = { comum: '', incomum: 'BAM!', raro: 'DON!', epico: 'ZAAN!', lendario: 'DOGOOO!!', mitico: 'GOGOGO!!', secreto: '!!!!!' };
const tier = (r: Rarity) => RARITIES.indexOf(r);

/** Foto do personagem; se não houver ou falhar, a inicial. */
function Photo({ c }: { c: PlacedCharacter }) {
  const [failedUrl, setFailedUrl] = useState<string | null>(null);
  return c.imageUrl && failedUrl !== c.imageUrl
    // eslint-disable-next-line @next/next/no-img-element
    ? <img src={c.imageUrl} alt="" referrerPolicy="no-referrer" onError={() => setFailedUrl(c.imageUrl)} />
    : <span className="font-manga">{c.name.slice(0, 1)}</span>;
}

/** Miniatura do personagem que o jogador girou nesta rodada, com a moldura de raridade do tema. */
export function MiniCard({ c }: { c: PlacedCharacter | null }) {
  if (!c) return <div className="mg-mini mg-mini-back" aria-label="Oculto"><span className="font-manga">?</span></div>;
  return (
    // a moldura do tema vale para ".rarity-x .card-frame", por isso a raridade fica no elemento de fora
    <div className={`shrink-0 rarity-${c.rarity}`}>
      <div className="card-frame mg-mini">
        <div className="mg-mini-face"><Photo c={c} /><i>{RARITY_LABEL[c.rarity]}</i></div>
      </div>
    </div>
  );
}

/** Fotinha do personagem nas linhas da ficha, com borda na cor da raridade. */
export function Thumb({ c }: { c: PlacedCharacter }) {
  return <span className={`mg-thumb rarity-${c.rarity}`} title={RARITY_LABEL[c.rarity]} aria-label={RARITY_LABEL[c.rarity]}><Photo c={c} /></span>;
}

interface BoxProps {
  p: PlayerView;
  me: boolean;
  /** Personagem girado nesta rodada (null = ainda oculto). */
  rolled: PlacedCharacter | null;
  status: string;
  selected?: Attribute | null;
  canChoose?: boolean;
  onSelect?: (a: Attribute) => void;
}

/** Ficha de um jogador: o que ele girou e onde colocou cada personagem. A sua é clicável. */
function PlayerBox({ p, me, rolled, status, selected = null, canChoose = false, onSelect }: BoxProps) {
  return (
    <section className={`mg-box ${me ? 'mg-box-me' : ''}`} aria-label={`Ficha de ${p.nickname}`}>
      <header className="mg-box-cap font-manga">
        <span className="truncate">@{p.nickname}</span>
        {p.isHost && <span title="Anfitrião" aria-label="Anfitrião">★</span>}
        {me && <em>você</em>}
      </header>
      <div className="mg-box-top">
        <MiniCard c={rolled} />
        <div className="min-w-0">
          <span className="mg-lbl">GIROU</span>
          <b className="font-manga block truncate text-xl leading-tight">{rolled ? rolled.name : '???'}</b>
          {rolled && <span className={`rarity-${rolled.rarity} mg-rar`} style={{ color: 'var(--rc)' }}>{RARITY_LABEL[rolled.rarity]}</span>}
          <span className={`mg-status ${p.placedThisRound ? 'mg-status-ok' : ''} ${!p.connected ? 'mg-status-off' : ''}`}>{status}</span>
        </div>
      </div>
      <ul className="mg-rows">
        {ATTRIBUTES.map((a, i) => {
          const placed = p.board[a];
          const isSel = selected === a;
          const inner = (
            <>
              <span className="mg-row-l font-manga">{ATTR_LABEL[a]}</span>
              <span key={placed?.name ?? 'vazio'} className={`mg-row-v ${placed ? 'mg-ink' : ''}`}>
                {placed
                  ? <><Thumb c={placed} />{placed.name}</>
                  : isSel && rolled ? `${rolled.name}?` : '?'}
              </span>
            </>
          );
          if (!me || !onSelect) return <li key={a}><div className={`mg-row ${placed ? 'mg-row-filled' : ''}`}>{inner}</div></li>;
          return (
            <li key={a}>
              <button type="button" className={`mg-row ${placed ? 'mg-row-filled' : ''} ${isSel ? 'mg-row-sel' : ''}`}
                disabled={!canChoose || !!placed} aria-pressed={isSel} title={`Tecla ${i + 1}`}
                onPointerEnter={() => canChoose && !placed && sfx('hover')} onClick={() => onSelect(a)}>
                {inner}
              </button>
            </li>
          );
        })}
      </ul>
    </section>
  );
}

export function Match({ room }: { room: RoomView }) {
  const request = useGame((s) => s.request);
  const reduce = useReducedMotion();
  const now = useServerNow(100);
  const [selected, setSelected] = useState<Attribute | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const draw = room.me.draw;
  const fx = room.effects;
  const tl = room.timeline;
  const meId = room.me.id;
  // você primeiro, depois os outros na ordem da sala
  const players = [...room.players].sort((a, b) => Number(b.id === meId) - Number(a.id === meId));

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
  const hidden = inCountdown || rolling;

  // relógio da rodada: parado no valor cheio durante contagem/roleta
  const cap = room.settings.roundSeconds;
  const secLeft = room.roundEndsAt === null ? null : Math.min(Math.max(0, Math.ceil((room.roundEndsAt - now) / 1000)), cap ?? Infinity);
  const urgent = open && !!draw && secLeft !== null && secLeft <= 5;

  // O que cada jogador girou nesta rodada (continua visível depois que ele escolhe).
  const rolledRef = useRef<{ round: number; byId: Record<string, PlacedCharacter> }>({ round: 0, byId: {} });
  if (rolledRef.current.round !== room.round) rolledRef.current = { round: room.round, byId: {} };
  for (const p of room.players) if (p.current) rolledRef.current.byId[p.id] = p.current;
  if (draw) rolledRef.current.byId[meId] = draw;
  const rolledOf = (id: string) => (hidden ? null : rolledRef.current.byId[id] ?? null);

  // ---------------- sons ----------------
  // roleta: "páginas virando" cada vez mais devagar
  useEffect(() => {
    if (!rolling || !tl) return;
    const d = tl.rollEndsAt - now, n = 14;
    const ids = Array.from({ length: n }, (_, i) => setTimeout(() => sfx('tick'), d * Math.pow(i / n, 1.6)));
    return () => ids.forEach(clearTimeout);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [rolling]);
  // revelação da sua carta
  const revealed = useRef<string | null>(null);
  useEffect(() => {
    if (!open || hidden || !draw || revealed.current === draw.drawId) return;
    revealed.current = draw.drawId;
    sfx('reveal', tier(draw.rarity));
  }, [open, hidden, draw]);
  // outro jogador escolheu
  const othersDone = room.players.filter((p) => p.id !== meId && p.placedThisRound).length;
  const prevDone = useRef(othersDone);
  useEffect(() => { if (othersDone > prevDone.current) sfx('opp'); prevDone.current = othersDone; }, [othersDone]);
  // últimos segundos e tempo esgotado
  useEffect(() => {
    if (!open || !draw || secLeft === null) return;
    if (secLeft === 0) sfx('timeout'); else if (secLeft <= 5) sfx('urgent');
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [secLeft]);
  // contagem inicial: um toque por número e o taiko no "VALENDO!"
  const cdSec = inCountdown ? Math.ceil((countdownEnd! - now) / 1000) : null;
  const prevCd = useRef<number | null>(null);
  useEffect(() => {
    if (cdSec !== null) sfx('urgent'); else if (prevCd.current !== null) sfx('confirm');
    prevCd.current = cdSec;
  }, [cdSec]);

  const canChoose = !!draw && !busy && open;
  function choose(a: Attribute) {
    if (!canChoose || room.me.board[a]) return;
    setSelected(a); sfx('select');
  }
  async function confirm() {
    if (!draw || !selected || busy || !open) return;
    setBusy(true); setError(null);
    const ack = await request(EVENTS.gamePlace, { requestId: newId(), drawId: draw.drawId, attribute: selected });
    setBusy(false);
    if (!ack.ok) setError(errorMessage(ack.error)); else sfx('confirm');
  }
  // teclado: 1–5 escolhe, Enter confirma
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.target instanceof Element && e.target.closest('input,select,textarea,button')) return;
      const i = Number(e.key);
      if (i >= 1 && i <= ATTRIBUTES.length) choose(ATTRIBUTES[i - 1]);
      else if (e.key === 'Enter') void confirm();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  /** Sua carta conforme a fase: verso na contagem, roleta, depois a carta (com container se for raridade alta). */
  function myCard() {
    if (inCountdown) return <CardBack label="?" />;
    if (rolling && tl) return <SlotReel key={`reel-${room.round}`} items={fx.rouletteItems} durationMs={tl.rollEndsAt - now} />;
    if (!draw) {
      const waiting = room.players.filter((p) => !p.placedThisRound && p.connected).length;
      return <CardBack label={room.round >= room.totalRounds && waiting === 0 ? 'Calculando…' : `Aguardando ${waiting}…`} />;
    }
    const card = <CharacterCard key={`${meId}-${room.round}`} c={draw} reveal />;
    if (effectOf(fx, draw.rarity) !== 'none') {
      return <ContainerBurst key={`burst-${room.round}`} c={draw} active={burstActive(draw)} particles={fx.particles}>{card}</ContainerBurst>;
    }
    return card;
  }

  const statusOf = (p: PlayerView) =>
    !p.connected ? 'offline' : hidden ? 'girando…' : p.placedThisRound ? 'escolheu!' : 'pensando…';

  const buttonLabel = busy ? 'Enviando…'
    : !draw ? 'Escolha enviada'
    : !open ? 'Girando…'
    : selected ? `${ATTR_LABEL[selected]}, vai!` : 'Escolha um atributo';
  const narr = !draw ? 'Escolha enviada! Esperando os outros…'
    : hidden || !open ? 'Todos estão girando…'
    : <>Onde <em>{draw.name}</em> vai lutar? Escolha um atributo na sua ficha.</>;
  const onoma = draw && open && !hidden ? FX[draw.rarity] : '';

  // Antes da 1ª rodada (fila ou sala privada): mostra quem vai se enfrentar durante a contagem inicial.
  if (inCountdown) return <Matchup players={room.players} meId={meId} msLeft={countdownEnd! - now} />;

  return (
    <div className="manga-page">
      <motion.main
        className="mx-auto flex max-w-6xl flex-col px-3 pb-10 pt-5 sm:px-5"
        animate={shake ? { x: [0, -12, 11, -9, 7, -4, 2, 0] } : { x: 0 }}
        transition={{ duration: 0.5 }}
      >
        {showGo && countdownEnd !== null && <BigCountdown msLeft={countdownEnd - now} />}

        <section className="mg-stage" aria-label="Sua carta">
          <div className="mg-tag font-manga">Capítulo {room.round}<small> / {room.totalRounds}</small></div>
          <SettingsButton className="mg-gear" />
          <div className={`mg-burst ${urgent ? 'mg-urgent' : ''}`} role="timer" aria-label={secLeft === null ? 'Sem limite de tempo' : `${secLeft} segundos restantes`}>
            <b className="font-manga">{secLeft ?? '∞'}</b>
          </div>
          <p className="mg-narr">{narr}</p>
          <div className="mg-center">
            <div className="-rotate-2">{myCard()}</div>
            {onoma && (
              <motion.span key={draw!.drawId} aria-hidden className="mg-fx font-manga"
                initial={reduce ? false : { scale: 2.4, opacity: 0 }} animate={{ scale: 1, opacity: 1 }}
                transition={{ type: 'spring', stiffness: 400, damping: 14 }}>
                {onoma}
              </motion.span>
            )}
          </div>
          <button type="button" className="mg-go font-manga" disabled={!draw || !selected || busy || !open}
            onPointerEnter={() => selected && sfx('hover')} onClick={confirm}>
            {buttonLabel}
          </button>
        </section>

        <div className="mg-players">
          {players.map((p) => p.id === meId
            ? <PlayerBox key={p.id} p={p} me rolled={rolledOf(p.id)} status={statusOf(p)} selected={selected} canChoose={canChoose} onSelect={choose} />
            : <PlayerBox key={p.id} p={p} me={false} rolled={rolledOf(p.id)} status={statusOf(p)} />)}
        </div>

        <p className="mt-4 min-h-5 text-center text-sm font-bold text-danger" role="alert">{error}</p>
        <p className="text-center text-xs font-semibold text-ink/60 short:hidden">
          Toque num atributo da sua ficha (ou teclas 1–5). A escolha é definitiva depois de confirmada; os números só aparecem no fim.
        </p>
        {room.commitment && (
          <p className="mt-2 break-all text-center text-[10px] text-ink/40 short:hidden">Selo da partida (garante que os sorteios não foram alterados): {room.commitment}</p>
        )}
      </motion.main>
    </div>
  );
}
