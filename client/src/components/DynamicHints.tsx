import { useState } from 'react';
import { Lightbulb, Lock, Unlock, AlertTriangle, CheckCircle2 } from 'lucide-react';
import { api, errMsg } from '../lib/api';
import { useToast } from './Toaster';
import { Button, cn, Badge } from './ui';

export interface HintItem {
  index: number;
  text?: string;
  unlocked: boolean;
  penaltyRate?: number;
}

export function DynamicHints({
  targetType,
  targetId,
  hints,
  onUnlocked,
}: {
  targetType: 'CHALLENGE' | 'LAB';
  targetId: string;
  hints: (string | HintItem)[];
  onUnlocked?: () => void;
}) {
  const { toast } = useToast();
  const [unlockingIndex, setUnlockingIndex] = useState<number | null>(null);

  if (!hints || !hints.length) return null;

  // Normalize hint items
  const normalizedHints: HintItem[] = hints.map((h, i) => {
    if (typeof h === 'string') {
      return { index: i, text: h, unlocked: true };
    }
    return h;
  });

  const unlock = async (index: number) => {
    setUnlockingIndex(index);
    try {
      const url =
        targetType === 'CHALLENGE'
          ? `/challenges/${targetId}/hints/${index}/unlock`
          : `/labs/${targetId}/hints/${index}/unlock`;

      const r = await api(url, { method: 'POST' });
      toast(`${index + 1}-maslahat ochildi (-${Math.round(r.penaltyRate * 100)}% XP jarima)`);
      onUnlocked?.();
    } catch (e) {
      toast(errMsg(e), 'error');
    } finally {
      setUnlockingIndex(null);
    }
  };

  const unlockedCount = normalizedHints.filter((h) => h.unlocked).length;

  return (
    <div className="space-y-2.5">
      <div className="flex items-center justify-between text-xs text-slate-400">
        <span className="flex items-center gap-1 font-semibold text-amber-300">
          <Lightbulb className="size-3.5" /> Ketma-ket maslahatlar ({unlockedCount}/{normalizedHints.length})
        </span>
        <span className="text-[11px] text-slate-500">
          Maslahat ochish XP bonusini kamaytiradi
        </span>
      </div>

      <div className="space-y-2">
        {normalizedHints.map((h, i) => {
          const isNextToUnlock = !h.unlocked && (i === 0 || normalizedHints[i - 1]?.unlocked);
          const penaltyPercent = Math.round((h.penaltyRate || (i === 0 ? 0.1 : 0.15)) * 100);

          if (h.unlocked) {
            return (
              <div
                key={i}
                className="flex items-start gap-2.5 rounded-xl bg-amber-500/10 p-3 text-sm text-amber-100 ring-1 ring-amber-500/20"
              >
                <div className="mt-0.5 grid size-5 shrink-0 place-items-center rounded-full bg-amber-500/20 text-amber-300">
                  <Unlock className="size-3" />
                </div>
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2">
                    <span className="text-xs font-bold text-amber-300">
                      {i + 1}-maslahat:
                    </span>
                    <Badge tone="amber" className="text-[10px]">
                      Ochilgan
                    </Badge>
                  </div>
                  <p className="mt-1 leading-relaxed text-amber-100/90">{h.text}</p>
                </div>
              </div>
            );
          }

          if (isNextToUnlock) {
            return (
              <div
                key={i}
                className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-ink-950 p-3 ring-1 ring-white/10"
              >
                <div className="flex items-center gap-2">
                  <div className="grid size-5 place-items-center rounded-full bg-slate-800 text-slate-400">
                    <Lock className="size-3" />
                  </div>
                  <div>
                    <span className="text-xs font-semibold text-slate-300">
                      {i + 1}-maslahat qulflangan
                    </span>
                    <span className="ml-2 text-[11px] text-rose-400">
                      -{penaltyPercent}% XP jarima
                    </span>
                  </div>
                </div>

                <Button
                  size="sm"
                  variant="secondary"
                  className="text-xs"
                  loading={unlockingIndex === i}
                  onClick={() => unlock(i)}
                >
                  <Unlock className="size-3 mr-1" /> {i + 1}-maslahatni ochish
                </Button>
              </div>
            );
          }

          // Future locked hint
          return (
            <div
              key={i}
              className="flex items-center justify-between rounded-xl bg-ink-950/40 p-2.5 text-xs text-slate-500 ring-1 ring-white/5 opacity-60"
            >
              <div className="flex items-center gap-2">
                <Lock className="size-3" />
                <span>{i + 1}-maslahat (avval {i}-maslahatni oching)</span>
              </div>
              <span className="text-[11px]">-{penaltyPercent}% XP</span>
            </div>
          );
        })}
      </div>
    </div>
  );
}
