import { Link } from 'react-router-dom';
import { Area, AreaChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { Users, Server, Gift, ScrollText, Settings, ShieldCheck, FlaskConical, Coins } from 'lucide-react';
import { useApi } from '../../lib/hooks';
import { Badge, Card, PageHeader, Spinner, Stat, fmtDate, SESSION_LABEL } from '../../components/ui';

export default function AdminDashboard() {
  const a = useApi<any>('/admin/analytics');
  const audit = useApi<any[]>('/users/admin/audit');
  const sessions = useApi<any[]>('/admin/lab-sessions');
  if (!a.data) return <Spinner />;
  const d = a.data;
  return (
    <div className="space-y-6">
      <PageHeader icon={<ShieldCheck className="size-5" />} title="Admin boshqaruv markazi" subtitle="Platforma holati, foydalanuvchilar, labolar va xavfsizlik hodisalari." />
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <Stat label="Foydalanuvchilar" value={Object.values(d.users as Record<string, number>).reduce((x, y) => x + y, 0)} icon={<Users className="size-5" />} sub={`${d.users.ADMIN ?? 0} admin · ${d.users.MENTOR ?? 0} mentor · ${d.users.STUDENT ?? 0} talaba`} />
        <Stat label="Ishlayotgan labolar" value={d.activeLabs} icon={<FlaskConical className="size-5" />} tone="mint" />
        <Stat label="Berilgan bounty ballari" value={d.totalBounty.toLocaleString()} icon={<Coins className="size-5" />} tone="amber" />
        <Stat label="Berilgan XP" value={d.totalXp.toLocaleString()} icon={<Gift className="size-5" />} tone="sky" />
      </div>
      <div className="grid gap-6 lg:grid-cols-3">
        <Card className="lg:col-span-2">
          <h3 className="mb-4 font-semibold text-white">Kunlik lab sessiyalari</h3>
          <div className="h-56">
            <ResponsiveContainer>
              <AreaChart data={d.daily}>
                <defs><linearGradient id="lg" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stopColor="#10b981" stopOpacity={0.5} /><stop offset="100%" stopColor="#10b981" stopOpacity={0} /></linearGradient></defs>
                <XAxis dataKey="day" stroke="#475569" fontSize={11} tickLine={false} axisLine={false} />
                <YAxis stroke="#475569" fontSize={11} tickLine={false} axisLine={false} width={30} allowDecimals={false} />
                <Tooltip contentStyle={{ background: '#0e1430', border: '1px solid #2a3466', borderRadius: 12 }} />
                <Area type="monotone" dataKey="labs" name="Lab sessiyalari" stroke="#34d399" strokeWidth={2} fill="url(#lg)" />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </Card>
        <Card>
          <h3 className="mb-3 font-semibold text-white">Tezkor amallar</h3>
          <div className="grid gap-2">
            {[
              ['/admin/users', Users, 'Foydalanuvchilar va rollar'],
              ['/admin/labs', Server, 'Labolar va faol sessiyalar'],
              ['/admin/rewards', Gift, 'Mukofotlar jurnali'],
              ['/admin/settings', Settings, 'Platforma sozlamalari'],
              ['/admin/audit', ScrollText, 'Audit jurnali'],
            ].map(([to, I, l]) => {
              const Icon = I as typeof Users;
              return (
                <Link key={to as string} to={to as string} className="flex items-center gap-3 rounded-xl bg-ink-900/50 px-3 py-2.5 text-sm text-slate-200 ring-1 ring-white/5 hover:ring-brand-500/30">
                  <Icon className="size-4 text-brand-300" /> {l as string}
                </Link>
              );
            })}
          </div>
        </Card>
      </div>
      <div className="grid gap-6 lg:grid-cols-2">
        <Card>
          <h3 className="mb-3 font-semibold text-white">So'nggi lab sessiyalari</h3>
          <div className="space-y-1.5">
            {sessions.data?.slice(0, 8).map((s) => (
              <div key={s.id} className="flex items-center justify-between rounded-lg bg-ink-900/50 px-3 py-2 text-sm">
                <span className="text-slate-200">{s.user.username} · {s.project.name}</span>
                <Badge tone={s.status === 'RUNNING' ? 'green' : s.status === 'FAILED' ? 'red' : 'slate'}>{SESSION_LABEL[s.status]}</Badge>
              </div>
            ))}
          </div>
        </Card>
        <Card>
          <h3 className="mb-3 font-semibold text-white">So'nggi audit hodisalari</h3>
          <div className="space-y-1.5">
            {audit.data?.slice(0, 8).map((l) => (
              <div key={l.id} className="flex items-center justify-between gap-2 rounded-lg bg-ink-900/50 px-3 py-2 text-sm">
                <span className="truncate"><span className="font-mono text-xs text-brand-300">{l.action}</span> <span className="text-slate-400">· {l.actor?.username ?? 'tizim'}</span></span>
                <span className="shrink-0 text-xs text-slate-500">{fmtDate(l.createdAt)}</span>
              </div>
            ))}
          </div>
        </Card>
      </div>
    </div>
  );
}
