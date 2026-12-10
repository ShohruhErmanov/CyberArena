import { useEffect, useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { Crown } from 'lucide-react';
import { Avatar, cn } from './ui';

export const OPTION_STYLES = [
  'from-rose-600 to-rose-500 shadow-rose-600/30',
  'from-sky-600 to-sky-500 shadow-sky-600/30',
  'from-amber-500 to-amber-400 shadow-amber-500/30',
  'from-emerald-600 to-emerald-500 shadow-emerald-600/30',
];
export const OPTION_SHAPES = ['▲', '◆', '●', '■'];

export function TimerRing({ endsAt, total }: { endsAt: number; total: number }) {
  const [now, setNow] = useState(Date.now());
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 100);
    return () => clearInterval(t);
  }, []);
  const left = Math.max(0, (endsAt - now) / 1000);
  const pct = Math.min(1, left / total);
  const r = 28;
  const c = 2 * Math.PI * r;
  return (
    <div className="relative grid size-20 place-items-center">
      <svg className="absolute inset-0 -rotate-90" viewBox="0 0 64 64">
        <circle cx="32" cy="32" r={r} stroke="#1d2550" strokeWidth="5" fill="none" />
        <circle cx="32" cy="32" r={r} stroke={pct < 0.25 ? '#f43f5e' : '#a855f7'} strokeWidth="5" fill="none" strokeDasharray={c} strokeDashoffset={c * (1 - pct)} strokeLinecap="round" style={{ transition: 'stroke-dashoffset 0.1s linear' }} />
      </svg>
      <span className="text-2xl font-extrabold tabular-nums text-white">{Math.ceil(left)}</span>
    </div>
  );
}

export function LiveBoard({ rows, me, limit = 10 }: { rows: { userId: string; username: string; avatar?: string | null; score: number; correctCount?: number }[]; me?: string; limit?: number }) {
  return (
    <div className="space-y-1.5">
      <AnimatePresence initial={false}>
        {rows.slice(0, limit).map((r, i) => (
          <motion.div
            layout
            key={r.userId}
            initial={{ opacity: 0, x: -20 }}
            animate={{ opacity: 1, x: 0 }}
            exit={{ opacity: 0 }}
            transition={{ type: 'spring', stiffness: 300, damping: 30 }}
            className={cn('flex items-center gap-3 rounded-xl px-3 py-2 ring-1', r.userId === me ? 'bg-brand-600/25 ring-brand-500/40' : 'bg-ink-900/60 ring-white/5')}
          >
            <span className={cn('w-6 text-center text-sm font-extrabold', i === 0 ? 'text-amber-300' : i === 1 ? 'text-slate-300' : i === 2 ? 'text-orange-300' : 'text-slate-500')}>{i + 1}</span>
            <Avatar name={r.username} src={r.avatar} size={28} />
            <span className="flex-1 truncate text-sm font-semibold text-white">{r.username}</span>
            <motion.span key={r.score} initial={{ scale: 1.4, color: '#34d399' }} animate={{ scale: 1, color: '#ffffff' }} className="font-mono text-sm font-bold tabular-nums">
              {r.score.toLocaleString()}
            </motion.span>
          </motion.div>
        ))}
      </AnimatePresence>
    </div>
  );
}

export function Podium({ rows }: { rows: { userId: string; username: string; avatar?: string | null; score: number }[] }) {
  const order = [rows[1], rows[0], rows[2]];
  const heights = ['h-28', 'h-40', 'h-20'];
  const colors = ['from-slate-400/40', 'from-amber-400/50', 'from-orange-500/40'];
  const places = [2, 1, 3];
  return (
    <div className="flex items-end justify-center gap-3 pt-10">
      {order.map((r, i) =>
        r ? (
          <motion.div key={r.userId} initial={{ y: 80, opacity: 0 }} animate={{ y: 0, opacity: 1 }} transition={{ delay: [0.6, 1.2, 0.2][i], type: 'spring' }} className="flex w-28 flex-col items-center sm:w-36">
            {places[i] === 1 && <Crown className="mb-1 size-8 text-amber-300 drop-shadow-[0_0_12px_rgba(251,191,36,0.6)]" />}
            <Avatar name={r.username} src={r.avatar} size={places[i] === 1 ? 64 : 52} />
            <p className="mt-2 max-w-full truncate font-bold text-white">{r.username}</p>
            <p className="font-mono text-sm text-mint-400">{r.score.toLocaleString()}</p>
            <div className={cn('mt-2 flex w-full items-start justify-center rounded-t-2xl bg-gradient-to-b to-transparent pt-3 text-3xl font-extrabold text-white ring-1 ring-white/10', heights[i], colors[i])}>{places[i]}</div>
          </motion.div>
        ) : (
          <div key={i} className="w-28 sm:w-36" />
        ),
      )}
    </div>
  );
}
