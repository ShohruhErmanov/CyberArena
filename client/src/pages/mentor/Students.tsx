import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Users, Search } from 'lucide-react';
import { useApi } from '../../lib/hooks';
import { Avatar, Badge, Card, Input, PageHeader, Select, Spinner, XpBar, fmtDate } from '../../components/ui';

export default function Students() {
  const { data, loading } = useApi<any[]>('/users/students');
  const groups = useApi<any[]>('/users/groups');
  const [q, setQ] = useState('');
  const [g, setG] = useState('');
  if (loading || !data) return <Spinner />;
  const list = data.filter((s) => (!q || s.username.toLowerCase().includes(q.toLowerCase()) || s.email.includes(q.toLowerCase())) && (!g || s.group?.id === g));
  return (
    <div>
      <PageHeader icon={<Users className="size-5" />} title="Talabalar" subtitle={`${data.length} ta talaba ro\'yxatda`} />
      <div className="mb-4 flex flex-wrap gap-3">
        <div className="relative w-64">
          <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-slate-500" />
          <Input placeholder="Talabani qidirish…" className="pl-9" value={q} onChange={(e) => setQ(e.target.value)} />
        </div>
        <Select className="w-52" value={g} onChange={(e) => setG(e.target.value)}>
          <option value="">Barcha guruhlar</option>
          {groups.data?.map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}
        </Select>
      </div>
      <Card className="overflow-x-auto p-0">
        <table className="w-full min-w-[860px] text-sm">
          <thead>
            <tr className="border-b border-white/5 text-left text-[11px] uppercase tracking-wider text-slate-500">
              <th className="px-5 py-3">Talaba</th><th>Guruh</th><th className="w-48">Daraja</th><th className="text-right">XP</th><th className="text-right">Bounty</th><th className="text-right">Yechilgan</th><th className="text-right">Hisobotlar</th><th className="px-5 text-right">So'nggi faollik</th>
            </tr>
          </thead>
          <tbody>
            {list.map((s) => (
              <tr key={s.id} className="border-b border-white/5 last:border-0 hover:bg-white/[0.02]">
                <td className="px-5 py-3">
                  <Link to={`/u/${s.username}`} className="flex items-center gap-2.5">
                    <Avatar name={s.username} src={s.avatar} size={32} />
                    <div><p className="font-semibold text-white">{s.username} {!s.isActive && <Badge tone="red">bloklangan</Badge>}</p><p className="text-xs text-slate-500">{s.email}</p></div>
                  </Link>
                </td>
                <td>{s.group ? <Badge tone="blue">{s.group.name}</Badge> : <span className="text-slate-600">—</span>}</td>
                <td className="pr-4"><p className="mb-1 text-xs text-slate-400">{s.level.level}-daraja · {s.level.name}</p><XpBar progress={s.level.progress} className="h-1.5" /></td>
                <td className="text-right font-semibold tabular-nums text-brand-300">{s.xp}</td>
                <td className="text-right tabular-nums text-mint-400">{s.bountyPoints}</td>
                <td className="text-right tabular-nums">{s.solved}</td>
                <td className="text-right tabular-nums">{s.reports}</td>
                <td className="px-5 text-right text-xs text-slate-400">{s.lastActivity ? fmtDate(s.lastActivity) : 'hech qachon'}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </Card>
    </div>
  );
}
