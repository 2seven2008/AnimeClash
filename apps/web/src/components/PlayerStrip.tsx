import { PlayerView, TOTAL_ROUNDS } from '@anime-rank/shared';
import { Avatar } from './Avatar';

export function PlayerStrip({ players, meId, playing }: { players: PlayerView[]; meId: string; playing: boolean }) {
  return (
    <ul className="flex flex-wrap gap-3" aria-label="Jogadores">
      {players.map((p) => (
        <li key={p.id} className="panel flex items-center gap-3 px-3 py-2">
          <Avatar name={p.nickname} size={34} muted={!p.connected} />
          <div>
            <p className="text-sm font-bold leading-tight">{p.nickname}{p.id === meId ? ' (você)' : ''}{p.isHost ? ' ★' : ''}</p>
            <div className="mt-1 flex items-center gap-2">
              <span className="flex gap-1" aria-label={`${p.filled} de ${TOTAL_ROUNDS} atributos preenchidos`}>
                {Array.from({ length: TOTAL_ROUNDS }, (_, i) => <span key={i} className={`h-2.5 w-4 rounded-sm border-2 border-ink ${i < p.filled ? 'bg-ink' : 'bg-white'}`} />)}
              </span>
              <span className="text-xs font-bold text-ink/70">
                {!p.connected ? 'offline' : playing ? (p.placedThisRound ? 'escolheu' : 'pensando…') : 'na sala'}
              </span>
            </div>
          </div>
        </li>
      ))}
    </ul>
  );
}
