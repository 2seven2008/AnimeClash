"use client";
import Link from "next/link";
import { useState } from "react";
import { AdminPanel } from "@/components/admin/AdminPanel";
import { Logo } from "@/components/Logo";
import { SettingsButton } from "@/components/Settings";
import { api, ApiError } from "@/lib/api";
import { errorMessage } from "@/lib/labels";
import { useGame } from "@/stores/game";

/** Entrada do admin: usuário e senha (segredos ADMIN_USERNAME / ADMIN_PASSWORD do servidor). */
function AdminLogin() {
  const setSession = useGame((s) => s.setSession);
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      setSession(await api.adminLogin(username.trim(), password));
      setPassword("");
    } catch (err) {
      setError(errorMessage(err instanceof ApiError ? err.code : "UNKNOWN"));
    } finally {
      setBusy(false);
    }
  }
  return (
    <form onSubmit={submit} className="panel flex flex-col gap-4 p-6" aria-label="Entrar como admin">
      <h2 className="text-xl font-black">Entrar como admin</h2>
      <label className="flex flex-col gap-1 text-sm font-bold">
        Usuário
        <input className="field" autoComplete="username" required maxLength={64} value={username} onChange={(e) => setUsername(e.target.value)} />
      </label>
      <label className="flex flex-col gap-1 text-sm font-bold">
        Senha
        <input className="field" type="password" autoComplete="current-password" required maxLength={256} value={password} onChange={(e) => setPassword(e.target.value)} />
      </label>
      <p className="min-h-5 text-sm font-bold text-danger" role="alert">{error}</p>
      <button className="btn-primary" disabled={busy || !username.trim() || !password}>{busy ? "Entrando…" : "Entrar"}</button>
    </form>
  );
}

/**
 * Painel administrativo. O papel na sessão só decide o que MOSTRAR;
 * toda chamada /api/admin/* é autorizada de novo no servidor.
 */
export default function AdminPage() {
  const { hydrated, session, logout } = useGame();
  const isAdmin = session?.user.role === "admin";

  return (
    <main className="mx-auto flex min-h-screen max-w-7xl flex-col gap-6 px-3 py-6 sm:px-6">
      <header className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <Logo size="sm" />
          <span className="rounded-md bg-marker px-2 py-0.5 text-xs font-black uppercase text-black">
            Admin
          </span>
        </div>
        <div className="flex items-center gap-2">
          {session && (
            <span className="text-sm text-ink/70">{session.user.nickname}</span>
          )}
          {session && (
            <button className="btn-ghost px-3 py-1.5 text-xs" onClick={logout}>
              Sair
            </button>
          )}
          <Link href="/" className="btn-ghost px-3 py-1.5 text-xs">
            Voltar ao jogo
          </Link>
          <SettingsButton />
        </div>
      </header>

      {!hydrated ? (
        <div className="panel h-64 animate-pulse" aria-label="Carregando" />
      ) : isAdmin ? (
        <AdminPanel />
      ) : (
        <div className="mx-auto flex w-full max-w-md flex-col gap-4">
          <div className="panel p-5 text-sm">
            <p className="font-bold">
              {session
                ? "Você está jogando como convidado."
                : "Entre com o token de admin."}
            </p>
          </div>
          <AdminLogin />
        </div>
      )}
    </main>
  );
}
