import { createContext, useCallback, useContext, useState, type ReactNode } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { CheckCircle2, AlertTriangle, Info, Trophy, Sparkles } from 'lucide-react';
import { useSocketEvent } from '../lib/hooks';
import { useAuth } from '../lib/auth';
import { AchIcon } from './icons';

type Toast = { id: number; kind: 'success' | 'error' | 'info'; text: string };
const Ctx = createContext<{ toast: (text: string, kind?: Toast['kind']) => void }>(null!);
export const useToast = () => useContext(Ctx);

export function ToastProvider({ children }: { children: ReactNode }) {
  const [toasts, setToasts] = useState<Toast[]>([]);
  type Cel = { type: 'level' | 'achievement'; title: string; sub: string; icon?: string };
  const [queue, setQueue] = useState<Cel[]>([]);
  const celebration = queue[0] ?? null;
  const setCelebration = useCallback((c: Cel | null) => setQueue((q) => (c ? [...q, c] : q.slice(1))), []);
  const { refresh, me } = useAuth();

  const toast = useCallback((text: string, kind: Toast['kind'] = 'success') => {
    const id = Date.now() + Math.random();
    setToasts((t) => [...t, { id, kind, text }]);
    setTimeout(() => setToasts((t) => t.filter((x) => x.id !== id)), 4000);
  }, []);

  useSocketEvent(
    'xp',
    useCallback(() => {
      refresh();
    }, [refresh]),
  );
  useSocketEvent(
    'levelup',
    useCallback((d: { level: number; name: string }) => setCelebration({ type: 'level', title: `${d.level}-daraja`, sub: d.name }), [setCelebration]),
  );
  useSocketEvent(
    'achievement',
    useCallback((d: { name: string; description: string; icon: string }) => setCelebration({ type: 'achievement', title: d.name, sub: d.description, icon: d.icon }), [setCelebration]),
  );
  useSocketEvent(
    'notification',
    useCallback((n: { type: string; title: string }) => {
      if (n.type !== 'ACHIEVEMENT' && n.type !== 'LEVEL_UP') toast(n.title, 'info');
    }, [toast]),
  );
  void me;

  return (
    <Ctx.Provider value={{ toast }}>
      {children}
      <div className="pointer-events-none fixed bottom-4 right-4 z-[60] flex w-80 flex-col gap-2">
        <AnimatePresence>
          {toasts.map((t) => (
            <motion.div
              key={t.id}
              layout
              initial={{ opacity: 0, x: 40 }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0, x: 40 }}
              className="glass pointer-events-auto flex items-start gap-3 rounded-xl p-3 text-sm shadow-xl"
            >
              {t.kind === 'success' ? <CheckCircle2 className="size-5 shrink-0 text-mint-400" /> : t.kind === 'error' ? <AlertTriangle className="size-5 shrink-0 text-rose-400" /> : <Info className="size-5 shrink-0 text-sky-400" />}
              <span className="text-slate-200">{t.text}</span>
            </motion.div>
          ))}
        </AnimatePresence>
      </div>
      <AnimatePresence>
        {celebration && (
          <motion.div
            className="fixed inset-0 z-[70] grid place-items-center bg-black/60 backdrop-blur-sm"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={() => setCelebration(null)}
          >
            <motion.div
              key={celebration.title + queue.length}
              initial={{ scale: 0.5, rotate: -8 }}
              animate={{ scale: 1, rotate: 0 }}
              exit={{ scale: 0.8, opacity: 0 }}
              transition={{ type: 'spring', stiffness: 200, damping: 14 }}
              className="glass relative w-[340px] overflow-hidden rounded-3xl p-8 text-center shadow-2xl shadow-brand-600/30"
            >
              <div className="absolute inset-0 -z-10 bg-gradient-to-br from-brand-600/30 via-transparent to-mint-500/20" />
              <motion.div animate={{ rotate: 360 }} transition={{ repeat: Infinity, duration: 8, ease: 'linear' }} className="mx-auto mb-4 grid size-24 place-items-center rounded-full bg-gradient-to-br from-brand-500 to-mint-400 p-1">
                <div className="grid size-full place-items-center rounded-full bg-ink-900">
                  {celebration.type === 'level' ? <Sparkles className="size-10 text-brand-300" /> : celebration.icon ? <AchIcon name={celebration.icon} className="size-10 text-mint-400" /> : <Trophy className="size-10 text-amber-300" />}
                </div>
              </motion.div>
              <p className="text-xs font-bold uppercase tracking-[0.3em] text-mint-400">{celebration.type === 'level' ? 'Yangi daraja!' : 'Yutuq qo\'lga kiritildi'}</p>
              <h2 className="mt-2 text-3xl font-extrabold text-white">{celebration.title}</h2>
              <p className="mt-2 text-sm text-slate-300">{celebration.sub}</p>
              <p className="mt-6 text-xs text-slate-500">Davom etish uchun istalgan joyni bosing</p>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </Ctx.Provider>
  );
}
