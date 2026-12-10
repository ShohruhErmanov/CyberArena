import { motion } from 'framer-motion';
import { Award, Lock } from 'lucide-react';
import { useApi } from '../../lib/hooks';
import { Card, PageHeader, Spinner, XpBar, fmtDate, cn } from '../../components/ui';
import { AchIcon } from '../../components/icons';

export default function Achievements() {
  const { data, loading } = useApi<any[]>('/users/achievements');
  const levels = useApi<any[]>('/users/levels');
  if (loading || !data) return <Spinner />;
  const got = data.filter((a) => a.unlocked).length;
  return (
    <div>
      <PageHeader icon={<Award className="size-5" />} title="Yutuqlar" subtitle={`${data.length} tadan ${got} tasi qo'lga kiritilgan`} />
      <Card className="mb-6">
        <XpBar progress={got / data.length} className="h-3" />
      </Card>
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5">
        {data.map((a, i) => (
          <motion.div key={a.id} initial={{ opacity: 0, scale: 0.9 }} animate={{ opacity: 1, scale: 1 }} transition={{ delay: i * 0.04 }}>
            <Card hover className={cn('h-full text-center', a.unlocked ? 'ring-1 ring-mint-500/30' : 'opacity-60')}>
              <div className={cn('mx-auto grid size-16 place-items-center rounded-2xl', a.unlocked ? 'bg-gradient-to-br from-mint-500/30 to-brand-600/30 shadow-lg shadow-mint-500/10' : 'bg-ink-800')}>
                {a.unlocked ? <AchIcon name={a.icon} className="size-8 text-mint-400" /> : <Lock className="size-6 text-slate-500" />}
              </div>
              <p className="mt-3 font-bold text-white">{a.name}</p>
              <p className="mt-1 text-xs text-slate-400">{a.description}</p>
              {a.xpBonus > 0 && <p className="mt-3 text-[11px] font-semibold text-brand-300">+{a.xpBonus} XP</p>}
              <p className="text-[10px] text-slate-500">{a.unlocked ? `Qo\'lga kiritildi: ${fmtDate(a.unlockedAt)}` : `${a.holders} ta talabada bor`}</p>
            </Card>
          </motion.div>
        ))}
      </div>
      <h2 className="mb-3 mt-10 text-lg font-bold text-white">Darajalar zinapoyasi</h2>
      <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-5">
        {levels.data?.map((l) => (
          <div key={l.level} className="glass rounded-xl p-3">
            <p className="text-xs text-slate-500">{l.level}-daraja</p>
            <p className="font-semibold text-white">{l.name}</p>
            <p className="text-xs text-brand-300">{l.minXp.toLocaleString()} XP</p>
          </div>
        ))}
      </div>
    </div>
  );
}
