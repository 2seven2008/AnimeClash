'use client';
import Link from 'next/link';
import { AdminPanel } from '@/components/admin/AdminPanel';
import { AuthPanel } from '@/components/AuthPanel';
import { Logo } from '@/components/Logo';
import { roleOf } from '@/lib/api';
import { useGame } from '@/stores/game';

/**
 * Painel administrativo. O papel lido do token só decide o que mostrar;
 * toda chamada /admin/* é autorizada de novo no servidor.
 */
export default function AdminPage() {
  const { hydrated, session, logout } = useGame();
  const role = roleOf(session?.accessToken);

  return (
    <main className="mx-auto flex min-h-screen max-w-7xl flex-col gap-6 px-3 py-6 sm:px-6">
      <header className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3"><Logo size="sm" /><span className="rounded-md bg-marker px-2 py-0.5 text-xs font-black uppercase text-table">Admin</span></div>
        <div className="flex items-center gap-2">
          {session && <span className="text-sm text-ink/70">{session.user.nickname}</span>}
          {session && <button className="btn-ghost px-3 py-1.5 text-xs" onClick={logout}>Sair</button>}
          <Link href="/" className="btn-ghost px-3 py-1.5 text-xs">Voltar ao jogo</Link>
        </div>
      </header>

      {!hydrated ? <div className="panel h-64 animate-pulse" aria-label="Carregando" />
        : role === 'admin' ? <AdminPanel />
        : (
          <div className="mx-auto flex w-full max-w-md flex-col gap-4">
            <div className="panel p-5 text-sm">
              <p className="font-bold">{session ? 'Esta conta não é de administrador.' : 'Entre com uma conta de administrador.'}</p>
              <p className="mt-1 text-ink/65">Contas admin são criadas pelo script <code className="rounded bg-white/10 px-1">npm run create-admin -w @anime-rank/api</code>. Convidados não têm acesso.</p>
            </div>
            {session ? <button className="btn-ghost" onClick={logout}>Sair e entrar com outra conta</button> : <AuthPanel initialMode="login" />}
          </div>
        )}
    </main>
  );
}
