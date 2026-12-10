import { useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { motion, AnimatePresence } from 'framer-motion';
import { Flag, CheckCircle2, XCircle, BookOpen, ExternalLink, ShieldCheck, ChevronDown, ChevronUp } from 'lucide-react';
import { api, errMsg } from '../lib/api';
import { useAuth } from '../lib/auth';
import { Button, Input, Badge } from './ui';
import { useToast } from './Toaster';

export function FlagForm({ challengeId, solved, onSolved }: { challengeId: string; solved: boolean; onSolved?: () => void }) {
  const [flag, setFlag] = useState('');
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<null | {
    ok: boolean;
    text: string;
    xpAwarded?: number;
    baseXp?: number;
    penaltyXp?: number;
    hintsUsed?: number;
    feedback?: any;
    learningFeedback?: any;
  }>(null);
  const [showLearning, setShowLearning] = useState(false);
  const { refresh } = useAuth();
  const { toast } = useToast();

  if (solved)
    return (
      <div className="flex items-center gap-2 rounded-xl bg-mint-500/10 px-3 py-2 text-sm font-semibold text-mint-400 ring-1 ring-mint-500/20">
        <CheckCircle2 className="size-4" /> Yechildi — flag tasdiqlandi
      </div>
    );

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (!flag.trim()) return;
    setBusy(true);
    try {
      const r = await api(`/challenges/${challengeId}/submit`, { method: 'POST', body: { flag } });
      if (r.correct) {
        let msg = r.alreadySolved
          ? 'Allaqachon yechilgan'
          : `To'g'ri! +${r.xpAwarded} XP${r.firstBlood ? ' · Birinchi qon!' : ''}`;

        if (r.penaltyXp && r.penaltyXp > 0) {
          msg += ` (${r.baseXp} XP - ${r.penaltyXp} XP maslahat jarimasi)`;
        }

        setResult({
          ok: true,
          text: msg,
          xpAwarded: r.xpAwarded,
          baseXp: r.baseXp,
          penaltyXp: r.penaltyXp,
          hintsUsed: r.hintsUsed,
          learningFeedback: r.learningFeedback,
        });
        setShowLearning(true);
        toast(`Flag qabul qilindi: +${r.xpAwarded} XP`);
        await refresh();
        setTimeout(() => onSolved?.(), 1200);
      } else {
        setResult({
          ok: false,
          text: r.message || "Flag noto'g'ri. Izlanishda davom eting.",
          feedback: r.feedback,
        });
      }
    } catch (e) {
      setResult({ ok: false, text: errMsg(e) });
    } finally {
      setBusy(false);
    }
  };

  return (
    <form onSubmit={submit} className="space-y-2">
      <div className="flex gap-2">
        <div className="relative flex-1">
          <Flag className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-slate-500" />
          <Input value={flag} onChange={(e) => setFlag(e.target.value)} placeholder="CA{...}" className="pl-9 font-mono" />
        </div>
        <Button type="submit" loading={busy}>Yuborish</Button>
      </div>
      <p className="text-[11px] text-slate-500">
        Flag formati: <code className="font-mono text-mint-400">CA{'{'}...{'}'}</code> · faqat sizga tegishli.{' '}
        <Link to="/guide" className="font-semibold text-brand-400 hover:underline">Qanday topaman?</Link>
      </p>

      <AnimatePresence>
        {result && (
          <motion.div
            initial={{ opacity: 0, y: -4 }}
            animate={{ opacity: 1, y: 0, x: result.ok ? 0 : [0, -6, 6, -4, 4, 0] }}
            exit={{ opacity: 0 }}
            className="space-y-2 pt-1"
          >
            <div className={`flex items-center justify-between rounded-lg p-2.5 text-sm font-medium ${result.ok ? 'bg-mint-500/10 text-mint-300 ring-1 ring-mint-500/20' : 'bg-rose-500/10 text-rose-300 ring-1 ring-rose-500/20'}`}>
              <div className="flex items-center gap-1.5">
                {result.ok ? <CheckCircle2 className="size-4 text-mint-400" /> : <XCircle className="size-4 text-rose-400" />}
                <span>{result.text}</span>
              </div>
              {result.learningFeedback && (
                <button
                  type="button"
                  onClick={() => setShowLearning(!showLearning)}
                  className="inline-flex items-center gap-1 text-xs text-mint-400 hover:underline cursor-pointer"
                >
                  <BookOpen className="size-3" />
                  {showLearning ? 'Yopish' : "O'quv xulosasi"}
                  {showLearning ? <ChevronUp className="size-3" /> : <ChevronDown className="size-3" />}
                </button>
              )}
            </div>

            {/* Educational feedback on incorrect attempt */}
            {!result.ok && result.feedback && (
              <div className="rounded-lg bg-ink-950 p-3 ring-1 ring-white/10 text-xs text-slate-300 space-y-1.5">
                <p className="font-semibold text-amber-300 flex items-center gap-1">
                  💡 Yechish bo'yicha maslahatlar:
                </p>
                <ul className="space-y-1 text-slate-400 list-disc list-inside">
                  {result.feedback.tips?.map((t: string, i: number) => (
                    <li key={i}>{t}</li>
                  ))}
                </ul>
                {result.feedback.hintAdvice && (
                  <p className="text-amber-200/90 pt-1">{result.feedback.hintAdvice}</p>
                )}
              </div>
            )}

            {/* Learning Feedback Drawer on correct attempt */}
            {result.ok && result.learningFeedback && showLearning && (
              <motion.div
                initial={{ opacity: 0, height: 0 }}
                animate={{ opacity: 1, height: 'auto' }}
                className="rounded-xl bg-ink-950 p-4 ring-1 ring-white/10 text-xs space-y-2.5"
              >
                <div className="flex items-center justify-between border-b border-white/5 pb-2">
                  <span className="font-bold text-white flex items-center gap-1.5 text-sm">
                    <ShieldCheck className="size-4 text-mint-400" /> Zaiflik tahlili va o'rganish xulosasi
                  </span>
                  {result.learningFeedback.cwe && (
                    <Badge tone="purple">{result.learningFeedback.cwe}</Badge>
                  )}
                </div>

                <div>
                  <p className="font-semibold text-slate-400 uppercase tracking-wider text-[10px]">O'quv maqsadi:</p>
                  <p className="text-slate-200 mt-0.5">{result.learningFeedback.learningObjective}</p>
                </div>

                <div>
                  <p className="font-semibold text-slate-400 uppercase tracking-wider text-[10px]">Tuzatish (Remediation):</p>
                  <p className="text-slate-200 mt-0.5">{result.learningFeedback.remediation}</p>
                </div>

                {result.learningFeedback.resources?.length > 0 && (
                  <div>
                    <p className="font-semibold text-slate-400 uppercase tracking-wider text-[10px] mb-1">Tavsiya etilgan manbalar:</p>
                    <div className="space-y-1">
                      {result.learningFeedback.resources.map((res: any, idx: number) => (
                        <a
                          key={idx}
                          href={res.url}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="flex items-center justify-between rounded-lg bg-ink-900/80 p-2 text-slate-300 hover:text-white hover:bg-ink-900 ring-1 ring-white/5"
                        >
                          <span className="font-medium text-brand-300">{res.title}</span>
                          <ExternalLink className="size-3 text-slate-500" />
                        </a>
                      ))}
                    </div>
                  </div>
                )}
              </motion.div>
            )}
          </motion.div>
        )}
      </AnimatePresence>
    </form>
  );
}
