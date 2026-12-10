import { useState } from 'react';
import { Link } from 'react-router-dom';
import { AnimatePresence, motion } from 'framer-motion';
import { Play, Search, KeyRound, Send, ChevronDown, ArrowRight, HelpCircle, AlertTriangle, Wrench, Lightbulb, CheckCircle2 } from 'lucide-react';
import { Badge, Card, cn } from './ui';
import { LAB_GUIDES } from '../lib/labGuides';

const STEPS = [
  { icon: Play, title: 'Labni boshlang', text: '«Labni boshlash» tugmasi shaxsiy muhit yaratadi va yangi oynada ochadi.' },
  { icon: Search, title: 'Izlaning', text: 'Sahifalar, formalar, URL va so‘rovlarni o‘rganing — zaiflikni toping.' },
  { icon: KeyRound, title: 'Flagni oling', text: 'Zaiflik orqali CA{...} ko‘rinishidagi maxfiy matnni o‘qing.' },
  { icon: Send, title: 'Yuboring', text: 'Flagni topshiriq kartasidagi maydonga qo‘yib «Yuborish» ni bosing.' },
];

export function LabOnboarding({
  slug,
  isStudent,
  hasSession,
  solvedCount,
}: {
  slug: string;
  isStudent: boolean;
  hasSession: boolean;
  solvedCount: number;
}) {
  const guide = LAB_GUIDES[slug];
  const storageKey = `ca_labguide_${slug}`;
  const [open, setOpen] = useState<boolean>(() => {
    if (!isStudent || !guide) return false;
    if (hasSession || solvedCount > 0) return false;
    try {
      return localStorage.getItem(storageKey) !== 'closed';
    } catch {
      return true;
    }
  });

  if (!isStudent || !guide) return null;

  const toggle = () => {
    const next = !open;
    setOpen(next);
    try {
      localStorage.setItem(storageKey, next ? 'open' : 'closed');
    } catch {
      /* ignore */
    }
  };

  return (
    <Card className={cn('relative overflow-hidden', open ? 'ring-1 ring-brand-500/25' : 'ring-1 ring-white/5')}>
      <button onClick={toggle} className="flex w-full cursor-pointer items-center gap-3 text-left">
        <div className="grid size-10 shrink-0 place-items-center rounded-xl bg-gradient-to-br from-brand-600/30 to-mint-500/20 text-brand-300 ring-1 ring-white/10">
          <HelpCircle className="size-5" />
        </div>
        <div className="min-w-0 flex-1">
          <h3 className="font-semibold text-white">Bu labdan qanday foydalanaman?</h3>
          <p className="text-sm text-slate-400">4 qadam: boshlash → izlash → flag → topshirish</p>
        </div>
        <Badge tone="blue" className="hidden sm:inline-flex">Yangi boshlovchilar uchun</Badge>
        <ChevronDown className={cn('size-5 shrink-0 text-slate-400 transition', open && 'rotate-180')} />
      </button>

      <AnimatePresence initial={false}>
        {open && (
          <motion.div
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: 'auto', opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            transition={{ duration: 0.2 }}
            className="overflow-hidden"
          >
            <div className="mt-4 space-y-4 border-t border-white/5 pt-4">
              <div className="grid gap-2 sm:grid-cols-2">
                {STEPS.map((s, i) => (
                  <div key={s.title} className="flex gap-3 rounded-xl bg-ink-900/60 p-3 ring-1 ring-white/5">
                    <div className="grid size-8 shrink-0 place-items-center rounded-lg bg-brand-600/15 text-brand-300 ring-1 ring-brand-500/20">
                      <s.icon className="size-4" />
                    </div>
                    <div>
                      <p className="text-sm font-semibold text-white">{i + 1}. {s.title}</p>
                      <p className="mt-0.5 text-xs text-slate-400">{s.text}</p>
                    </div>
                  </div>
                ))}
              </div>

              <div className="rounded-xl bg-sky-500/5 p-3 ring-1 ring-sky-500/20">
                <p className="flex items-center gap-1.5 text-sm font-semibold text-sky-300"><Lightbulb className="size-4" /> Aynan shu labda birinchi qadam</p>
                <p className="mt-1 text-sm text-slate-300">{guide.firstStep}</p>
                <ul className="mt-2 space-y-1 text-xs text-slate-400">
                  {guide.focus.map((f) => <li key={f}>• {f}</li>)}
                </ul>
                <p className="mt-2 text-[11px] text-slate-500"><b className="text-slate-400">Vositalar:</b> {guide.tools.join(' · ')}</p>
              </div>

              <div className="grid gap-2 sm:grid-cols-2">
                <div className="rounded-xl bg-ink-950 p-3 ring-1 ring-white/10">
                  <p className="text-[11px] uppercase tracking-wider text-slate-500">Flag qanday ko‘rinadi</p>
                  <p className="mt-1 break-all font-mono text-sm text-mint-300">CA{'{'}...{'}'}</p>
                  <p className="mt-1 text-[11px] text-slate-500">Har bir talabaga alohida — taxmin qilib bo‘lmaydi.</p>
                </div>
                <div className="rounded-xl bg-amber-500/10 p-3 ring-1 ring-amber-500/20">
                  <p className="flex items-center gap-1.5 text-xs font-semibold text-amber-200"><AlertTriangle className="size-3.5" /> Ehtiyot bo‘ling</p>
                  <p className="mt-1 text-xs text-amber-100/80">{guide.watchOut}</p>
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="flex items-center gap-1.5 text-xs text-slate-500"><Wrench className="size-3.5" /> Yechgandan keyin himoya usulini ham ko‘rasiz.</p>
                <div className="flex flex-wrap gap-2">
                  <Link to="/guide" className="inline-flex items-center gap-1 text-xs font-semibold text-brand-400 hover:underline">
                    To‘liq qo‘llanma <ArrowRight className="size-3" />
                  </Link>
                  <button onClick={toggle} className="inline-flex cursor-pointer items-center gap-1 rounded-lg bg-mint-500/15 px-2.5 py-1 text-xs font-semibold text-mint-300 ring-1 ring-mint-500/25 hover:bg-mint-500/25">
                    <CheckCircle2 className="size-3.5" /> Tushundim
                  </button>
                </div>
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </Card>
  );
}
