import { useState } from 'react';
import { Gift } from 'lucide-react';
import { useApi } from '../../lib/hooks';
import { Badge, Card, PageHeader, SEV_TONE, Spinner, Tabs, fmtDate, SEV_LABEL } from '../../components/ui';

const SRC_TONE: Record<string, string> = { CHALLENGE: 'purple', BUG_BOUNTY: 'green', QUIZ: 'blue', ACHIEVEMENT: 'amber', ADMIN: 'red' };
const SRC_LABEL: Record<string, string> = { CHALLENGE: 'Topshiriq', BUG_BOUNTY: 'Bug bounty', QUIZ: 'Jonli jang', ACHIEVEMENT: 'Yutuq', ADMIN: 'Admin' };

export default function AdminRewards() {
  const { data, loading } = useApi<any>('/admin/rewards');
  const [tab, setTab] = useState<'bounty' | 'xp'>('bounty');
  if (loading || !data) return <Spinner />;
  return (
    <div>
      <PageHeader icon={<Gift className="size-5" />} title="Mukofotlar" subtitle="Bounty ballari va XP ning o'zgarmas jurnali. Har bir yozuv tasdiqlangan hodisaga bog'langan." />
      <div className="mb-4"><Tabs value={tab} onChange={setTab} tabs={[{ value: 'bounty', label: `Bounty mukofotlari (${data.bounty.length})` }, { value: 'xp', label: `XP jurnali (${data.xp.length})` }]} /></div>
      <Card className="overflow-x-auto p-0">
        {tab === 'bounty' ? (
          <table className="w-full min-w-[700px] text-sm">
            <thead><tr className="border-b border-white/5 text-left text-[11px] uppercase tracking-wider text-slate-500"><th className="px-5 py-3">Talaba</th><th>Hisobot</th><th>Xavf darajasi</th><th className="text-right">Bounty ballari</th><th className="text-right">Bonus XP</th><th className="px-5 text-right">Sana</th></tr></thead>
            <tbody>
              {data.bounty.map((r: any) => (
                <tr key={r.id} className="border-b border-white/5 last:border-0">
                  <td className="px-5 py-2.5 text-white">{r.user.username}</td>
                  <td className="text-slate-300">{r.report.title}</td>
                  <td><Badge tone={SEV_TONE[r.report.severity]}>{SEV_LABEL[r.report.severity]}</Badge></td>
                  <td className="text-right font-bold tabular-nums text-mint-400">{r.bountyPoints}</td>
                  <td className="text-right tabular-nums text-brand-300">{r.bonusXp}</td>
                  <td className="px-5 text-right text-xs text-slate-400">{fmtDate(r.createdAt)}</td>
                </tr>
              ))}
              {!data.bounty.length && <tr><td colSpan={6} className="p-8 text-center text-slate-500">Hozircha bounty mukofotlari yo'q</td></tr>}
            </tbody>
          </table>
        ) : (
          <table className="w-full min-w-[700px] text-sm">
            <thead><tr className="border-b border-white/5 text-left text-[11px] uppercase tracking-wider text-slate-500"><th className="px-5 py-3">Talaba</th><th>Manba</th><th>Sabab</th><th className="text-right">XP</th><th className="px-5 text-right">Sana</th></tr></thead>
            <tbody>
              {data.xp.map((t: any) => (
                <tr key={t.id} className="border-b border-white/5 last:border-0">
                  <td className="px-5 py-2.5 text-white">{t.user.username}</td>
                  <td><Badge tone={SRC_TONE[t.source]}>{SRC_LABEL[t.source]}</Badge></td>
                  <td className="text-slate-300">{t.reason}</td>
                  <td className={`text-right font-bold tabular-nums ${t.amount < 0 ? 'text-rose-300' : 'text-brand-300'}`}>{t.amount > 0 ? '+' : ''}{t.amount}</td>
                  <td className="px-5 text-right text-xs text-slate-400">{fmtDate(t.createdAt)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </Card>
    </div>
  );
}
