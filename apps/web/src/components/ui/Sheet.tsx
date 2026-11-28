'use client';
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';
import { useEffect, useRef } from 'react';
import { Icon } from './Icon';

/**
 * Gaveta modal: sobe de baixo no celular, aparece centralizada em telas maiores.
 * Fecha com Esc, clique fora ou no X; devolve o foco ao fechar.
 */
export function Sheet({ open, onClose, title, children }: { open: boolean; onClose: () => void; title: string; children: React.ReactNode }) {
  const reduce = useReducedMotion();
  const panel = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const prev = document.activeElement as HTMLElement | null;
    panel.current?.focus();
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); };
    document.addEventListener('keydown', onKey);
    const overflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => { document.removeEventListener('keydown', onKey); document.body.style.overflow = overflow; prev?.focus(); };
  }, [open, onClose]);

  return (
    <AnimatePresence>
      {open && (
        <motion.div className="fixed inset-0 z-40 flex items-end justify-center sm:items-center sm:p-6" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
          <button aria-label="Fechar" className="absolute inset-0 bg-black/70 backdrop-blur-sm" onClick={onClose} />
          <motion.div
            ref={panel} tabIndex={-1} role="dialog" aria-modal="true" aria-label={title}
            className="safe-b relative flex max-h-[88dvh] w-full flex-col rounded-t-3xl border border-white/10 bg-panel p-5 shadow-panel-lg outline-none sm:max-w-lg sm:rounded-3xl"
            initial={reduce ? false : { y: 60, scale: 0.97, opacity: 0 }} animate={{ y: 0, scale: 1, opacity: 1 }} exit={{ y: 60, opacity: 0 }}
            transition={{ type: 'spring', stiffness: 380, damping: 32 }}
          >
            <span aria-hidden className="mx-auto -mt-2 mb-3 h-1.5 w-12 rounded-full bg-white/20 sm:hidden" />
            <div className="mb-4 flex items-center justify-between gap-3">
              <h2 className="text-2xl font-black uppercase italic">{title}</h2>
              <button onClick={onClose} className="rounded-full bg-white/10 p-2 hover:bg-white/20" aria-label="Fechar"><Icon name="close" className="h-5 w-5" /></button>
            </div>
            <div className="min-h-0 flex-1 overflow-y-auto pr-1">{children}</div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
