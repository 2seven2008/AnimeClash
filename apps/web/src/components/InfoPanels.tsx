'use client';
import { useEffect, useState } from 'react';
import { api, HistoryItem, LeaderRow } from '@/lib/api';
import { useGame } from '@/stores/game';
import { RankStamp } from './RankStamp';
import { RankLetter } from '@anime-rank/shared';

type Tab = 'profile' | 'history' | 'ranking';

function useFetch<T>(load: (token: string) => Promise<T>) {
  const token = useGame((s) => s.session?.accessToken);
  const [data, setData] = useState<T | null>(null);
  const [failed, setFailed] = useState(false);
  useEffect(() => { if (!token) return; setData(null); setFailed(false); load(token).then(setData).catch(() => setFailed(true)); /* eslint-disable-next-line */ }, [token]);
  return { data, failed };
}

const Empty = ({ children }: { children: React.ReactNode }) => <p className="py-6 text-center text-sm text-ink/65">{children}</p>;

function History() {
  const me = useGame((s) => s.session!.user.id);
  const { data, failed } = useFetch<HistoryItem[]>(api.history);
  if (failed) return <Empty>Não foi possível carregar o histórico.</Empty>;
  if (!data) return <Empty>Carregando…</Empty>;
  if (!data.length) return <Empty>Você ainda não terminou nenhuma partida. Crie uma sala e chame os amigos.</Empty>;
  return (
    <ul className="flex flex-col gap-2">
      {data.map((m) => {
        const mine = m.summary.find((s) => s.playerId === me);
        return (
          <li key={m.matchId} className="flex items-center justify-between gap-3 rounded-lg border-2 border-white/10 bg-panel2 p-3">
            <div className="min-w-0">
              <p className="truncate text-sm font-bold">{mine?.won ? 'Vitória' : m.summary.some((s) => s.won) ? 'Derrota' : 'Empate'} contra {m.summary.filter((s) => s.playerId !== me).map((s) => s.nickname).join(', ') || '—'}</p>
              <p className="text-xs text-ink/60">{new Date(m.finishedAt).toLocaleString('pt-BR')} · média {mine?.average.toFixed(2)}</p>
            </div>
            {mine && <RankStamp rank={mine.rank as RankLetter} />}
          </li>
        );
      })}
    </ul>
  );
}

function Profile() {
  const user = useGame((s) => s.session!.user);
  const { data, failed } = useFetch<HistoryItem[]>(api.history);
  if (failed) return <Empty>Não foi possível carregar o perfil.</Empty>;
  if (!data) return <Empty>Carregando…</Empty>;
  const mine = data.map((m) => m.summary.find((s) => s.playerId === user.id)).filter(Boolean) as HistoryItem['summary'];
  const wins = mine.filter((s) => s.won).length;
  const order: RankLetter[] = ['E', 'D', 'C', 'B', 'A', 'S', 'SS'];
  const best = mine.reduce<RankLetter | null>((b, s) => (!b || order.indexOf(s.rank as RankLetter) > order.indexOf(b) ? (s.rank as RankLetter) : b), null);
  const avg = mine.length ? mine.reduce((n, s) => n + s.average, 0) / mine.length : 0;
  return (
    <div className="flex flex-col gap-3">
      <p className="font-display text-2xl">{user.nickname}</p>
      {mine.length === 0 ? <Empty>Jogue sua primeira partida para ver estatísticas.</Empty> : (
        <dl className="grid grid-cols-2 gap-3 text-sm">
          <div className="rounded-lg border-2 border-white/10 bg-panel2 p-3"><dt className="text-ink/65">Partidas</dt><dd className="font-display text-2xl">{mine.length}</dd></div>
          <div className="rounded-lg border-2 border-white/10 bg-panel2 p-3"><dt className="text-ink/65">Vitórias</dt><dd className="font-display text-2xl">{wins}</dd></div>
          <div className="rounded-lg border-2 border-white/10 bg-panel2 p-3"><dt className="text-ink/65">Média geral</dt><dd className="font-display text-2xl">{avg.toFixed(1)}</dd></div>
          <div className="rounded-lg border-2 border-white/10 bg-panel2 p-3"><dt className="text-ink/65">Melhor rank</dt><dd className="mt-1">{best && <RankStamp rank={best} />}</dd></div>
        </dl>
      )}
    </div>
  );
}

function Ranking() {
  const me = useGame((s) => s.session!.user.id);
  const { data, failed } = useFetch<LeaderRow[]>(api.leaderboard);
  if (failed) return <Empty>Não foi possível carregar o ranking.</Empty>;
  if (!data) return <Empty>Carregando…</Empty>;
  if (!data.length) return <Empty>O ranking começa na primeira partida concluída.</Empty>;
  return (
    <ol className="flex flex-col gap-2">
      {data.map((r, i) => (
        <li key={r.playerId} className={`flex items-center justify-between rounded-lg border-2 border-white/10 p-3 ${r.playerId === me ? 'bg-marker text-table [&_*]:text-table' : 'bg-panel2'}`}>
          <span className="flex items-center gap-3"><span className="w-7 font-display text-lg">{i + 1}</span><span className="font-bold">{r.nickname}</span></span>
          <span className="text-xs text-ink/70">{r.wins} {r.wins === 1 ? 'vitória' : 'vitórias'} · {r.games} {r.games === 1 ? 'partida' : 'partidas'} · média {r.avg}</span>
        </li>
      ))}
    </ol>
  );
}

export type InfoTab = Tab;

/** Abas de perfil/histórico/ranking. Usado dentro da gaveta do menu inicial. */
export function InfoPanels({ initial = 'profile' }: { initial?: Tab }) {
  const [tab, setTab] = useState<Tab>(initial);
  useEffect(() => setTab(initial), [initial]);
  const tabs: { id: Tab; label: string }[] = [{ id: 'profile', label: 'Perfil' }, { id: 'history', label: 'Histórico' }, { id: 'ranking', label: 'Ranking' }];
  return (
    <section aria-label="Perfil, histórico e ranking">
      <div role="tablist" className="mb-4 grid grid-cols-3 gap-1 rounded-xl bg-black/40 p-1">
        {tabs.map((t) => (
          <button key={t.id} role="tab" aria-selected={tab === t.id} onClick={() => setTab(t.id)}
            className={`rounded-lg px-2 py-2 text-sm font-black uppercase ${tab === t.id ? 'bg-marker text-table' : 'text-ink/70 hover:text-ink'}`}>{t.label}</button>
        ))}
      </div>
      <div role="tabpanel">
        {tab === 'profile' && <Profile />}{tab === 'history' && <History />}{tab === 'ranking' && <Ranking />}
      </div>
    </section>
  );
}
