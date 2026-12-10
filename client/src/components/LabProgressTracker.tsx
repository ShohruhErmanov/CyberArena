import { useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
  CheckCircle2,
  Circle,
  Clock,
  Compass,
  FileCheck2,
  Flag,
  HelpCircle,
  Search,
  Sparkles,
  ChevronRight,
  ShieldCheck,
} from 'lucide-react';
import { Badge, Button, Card, cn } from './ui';
import { api, errMsg } from '../lib/api';
import { useToast } from './Toaster';

export interface StageInfo {
  key: string;
  title: string;
  description: string;
  completed: boolean;
  isCurrent: boolean;
}

const STAGE_ICONS: Record<string, any> = {
  INTRODUCTION: HelpCircle,
  EXPLORATION: Compass,
  INVESTIGATION: Search,
  EVIDENCE: FileCheck2,
  FLAG_SUBMISSION: Flag,
  COMPLETED: ShieldCheck,
};

export function LabProgressTracker({
  slug,
  progress,
  onStageChange,
}: {
  slug: string;
  progress: {
    currentStage: string;
    completedStages: string[];
    stages: StageInfo[];
    solvedCount?: number;
    totalChallenges?: number;
    hintsUnlocked?: number;
    evidenceCount?: number;
  } | null;
  onStageChange?: () => void;
}) {
  const { toast } = useToast();
  const [busy, setBusy] = useState(false);
  const [selectedStageKey, setSelectedStageKey] = useState<string | null>(null);

  if (!progress) return null;

  const stages = progress.stages || [];
  const currentStage = stages.find((s) => s.isCurrent) || stages[0];
  const activeDetail = stages.find((s) => s.key === (selectedStageKey || currentStage?.key)) || currentStage;

  const setStage = async (stageKey: string) => {
    setBusy(true);
    try {
      await api(`/labs/${slug}/progress/stage`, {
        method: 'POST',
        body: { stage: stageKey },
      });
      toast(`Bosqich yangilandi: ${stages.find((s) => s.key === stageKey)?.title}`);
      onStageChange?.();
    } catch (e) {
      toast(errMsg(e), 'error');
    } finally {
      setBusy(false);
    }
  };

  const completedCount = stages.filter((s) => s.completed).length;
  const percent = Math.round((completedCount / stages.length) * 100);

  return (
    <Card className="relative overflow-hidden border border-brand-500/20 bg-gradient-to-b from-brand-950/20 to-ink-900/60 p-4 sm:p-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <div className="grid size-9 place-items-center rounded-xl bg-brand-500/20 text-brand-400 ring-1 ring-brand-500/30">
            <Sparkles className="size-4" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h3 className="font-bold text-white">Lab Bosqichlari (Guided Lab 2.0)</h3>
              <Badge tone={completedCount === 6 ? 'green' : 'blue'}>
                {completedCount}/6 yakunlandi ({percent}%)
              </Badge>
            </div>
            <p className="text-xs text-slate-400">
              Joriy bosqich:{' '}
              <span className="font-semibold text-mint-400">{currentStage?.title}</span>
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 text-xs">
          {progress.hintsUnlocked !== undefined && progress.hintsUnlocked > 0 && (
            <Badge tone="amber">Maslahatlar: {progress.hintsUnlocked}</Badge>
          )}
          {progress.evidenceCount !== undefined && progress.evidenceCount > 0 && (
            <Badge tone="purple">Isbotlar: {progress.evidenceCount}</Badge>
          )}
          {progress.solvedCount !== undefined && (
            <Badge tone="green">
              Yechildi: {progress.solvedCount}/{progress.totalChallenges ?? 0}
            </Badge>
          )}
        </div>
      </div>

      {/* Progress Bar & Stage Nodes */}
      <div className="mt-5 grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-6">
        {stages.map((st, i) => {
          const Icon = STAGE_ICONS[st.key] || Circle;
          const isSelected = activeDetail.key === st.key;
          return (
            <button
              key={st.key}
              onClick={() => setSelectedStageKey(st.key)}
              className={cn(
                'group relative flex flex-col items-start gap-1.5 rounded-xl p-3 text-left transition cursor-pointer',
                isSelected ? 'bg-brand-500/15 ring-1 ring-brand-500/50' : 'bg-ink-950/50 hover:bg-ink-950/80 ring-1 ring-white/5',
                st.completed && 'border-mint-500/30',
              )}
            >
              <div className="flex w-full items-center justify-between">
                <div
                  className={cn(
                    'grid size-7 place-items-center rounded-lg text-xs font-semibold',
                    st.completed
                      ? 'bg-mint-500/20 text-mint-400 ring-1 ring-mint-500/30'
                      : st.isCurrent
                      ? 'bg-brand-500/30 text-brand-300 ring-1 ring-brand-400/50'
                      : 'bg-white/5 text-slate-400',
                  )}
                >
                  {st.completed ? <CheckCircle2 className="size-4" /> : <Icon className="size-3.5" />}
                </div>
                <span className="font-mono text-[10px] text-slate-500">0{i + 1}</span>
              </div>
              <p className={cn('text-xs font-semibold', st.isCurrent ? 'text-brand-300' : st.completed ? 'text-white' : 'text-slate-400')}>
                {st.title}
              </p>
            </button>
          );
        })}
      </div>

      {/* Active Stage Details & Actions */}
      <AnimatePresence mode="wait">
        <motion.div
          key={activeDetail.key}
          initial={{ opacity: 0, y: 4 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: -4 }}
          className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-xl bg-ink-950/70 p-3.5 ring-1 ring-white/10"
        >
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-2">
              <span className="text-xs font-bold uppercase tracking-wider text-brand-400">
                Bosqich tafsiloti:
              </span>
              <span className="text-sm font-semibold text-white">{activeDetail.title}</span>
              {activeDetail.completed && <Badge tone="green">Yakunlangan</Badge>}
              {activeDetail.isCurrent && <Badge tone="blue">Hozirgi bosqich</Badge>}
            </div>
            <p className="mt-1 text-xs text-slate-300">{activeDetail.description}</p>
          </div>

          <div className="flex items-center gap-2">
            {!activeDetail.isCurrent && (
              <Button
                size="sm"
                variant="secondary"
                loading={busy}
                onClick={() => setStage(activeDetail.key)}
              >
                Ushbu bosqichga o'tish <ChevronRight className="size-3.5" />
              </Button>
            )}
          </div>
        </motion.div>
      </AnimatePresence>
    </Card>
  );
}
