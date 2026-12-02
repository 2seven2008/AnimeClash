'use client';
import { errorMessage } from '@/lib/labels';
import { useGame } from '@/stores/game';

export function StatusBar() {
  const status = useGame((s) => s.status);
  const notice = useGame((s) => s.notice);
  const dismiss = useGame((s) => s.dismissNotice);
  const session = useGame((s) => s.session);
  return (
    <div aria-live="polite" className="fixed inset-x-0 top-0 z-50 flex flex-col items-center gap-2 p-3">
      {session && status === 'disconnected' && (
        <p className="panel !bg-marker text-black px-4 py-2 text-sm font-bold">Conexão perdida. Tentando reconectar… sua partida continua.</p>
      )}
      {notice && (
        <button onClick={dismiss} className="panel bg-panel2 px-4 py-2 text-sm font-bold">
          {notice === 'UNAUTHORIZED' ? errorMessage('UNAUTHORIZED') : notice} <span className="ml-2 underline">Fechar</span>
        </button>
      )}
    </div>
  );
}
