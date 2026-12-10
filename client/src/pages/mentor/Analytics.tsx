import { Bar, BarChart, Cell, Line, LineChart, Pie, PieChart, ResponsiveContainer, Tooltip, XAxis, YAxis, Legend } from 'recharts';
import { BarChart3, Users, Flag, Coins, FlaskConical } from 'lucide-react';
import { useApi } from '../../lib/hooks';
import { Card, DiffBadge, PageHeader, Spinner, Stat, STATUS_LABEL } from '../../components/ui';

const COLORS = ['#a855f7', '#10b981', '#38bdf8', '#f59e0b', '#f43f5e', '#c084fc', '#34d399', '#fb923c'];
const tip = { contentStyle: { background: '#0e1430', border: '1px solid #2a3466', borderRadius: 12 } };

export default function Analytics() {
  const { data: d, loading } = useApi<any>('/admin/analytics');
  if (loading || !d) return <Spinner />;
  const reportData = Object.entries(d.reports).map(([name, value]) => ({ name: STATUS_LABEL[name] ?? name, value }));
  return (
    <div className="space-y-6">
      <PageHeader icon={<BarChart3 className="size-5" />} title="Tahlil" subtitle="Platforma bo'yicha o'qish va musobaqa ko'rsatkichlari." />
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <Stat label="Foydalanuvchilar" value={Object.values(d.users as Record<string, number>).reduce((a, b) => a + b, 0)} icon={<Users className="size-5" />} sub={`${d.users.STUDENT ?? 0} talaba · ${d.users.MENTOR ?? 0} mentor`} />
        <Stat label="Berilgan XP" value={d.totalXp.toLocaleString()} icon={<Flag className="size-5" />} tone="sky" />
        <Stat label="To'langan bounty" value={d.totalBounty.toLocaleString()} icon={<Coins className="size-5" />} tone="mint" />
        <Stat label="Faol lab sessiyalari" value={d.activeLabs} icon={<FlaskConical className="size-5" />} tone="amber" />
      </div>
      <div className="grid gap-6 lg:grid-cols-2">
        <Card>
          <h3 className="mb-4 font-semibold text-white">Kunlik faollik</h3>
          <div className="h-64">
            <ResponsiveContainer>
              <LineChart data={d.daily}>
                <XAxis dataKey="day" stroke="#475569" fontSize={11} tickLine={false} axisLine={false} />
                <YAxis stroke="#475569" fontSize={11} tickLine={false} axisLine={false} width={30} allowDecimals={false} />
                <Tooltip {...tip} />
                <Legend wrapperStyle={{ fontSize: 12 }} />
                <Line type="monotone" dataKey="solves" name="Yechimlar" stroke="#a855f7" strokeWidth={2.5} dot={false} />
                <Line type="monotone" dataKey="labs" name="Lab sessiyalari" stroke="#10b981" strokeWidth={2.5} dot={false} />
              </LineChart>
            </ResponsiveContainer>
          </div>
        </Card>
        <Card>
          <h3 className="mb-4 font-semibold text-white">Toifalar bo'yicha yechimlar</h3>
          <div className="h-64">
            <ResponsiveContainer>
              <BarChart data={d.categories} layout="vertical" margin={{ left: 40 }}>
                <XAxis type="number" stroke="#475569" fontSize={11} allowDecimals={false} />
                <YAxis type="category" dataKey="category" stroke="#94a3b8" fontSize={11} width={140} tickLine={false} axisLine={false} />
                <Tooltip {...tip} cursor={{ fill: 'rgba(255,255,255,0.03)' }} />
                <Bar dataKey="solves" name="Yechimlar" radius={[0, 6, 6, 0]}>{d.categories.map((_: any, i: number) => <Cell key={i} fill={COLORS[i % COLORS.length]} />)}</Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        </Card>
        <Card>
          <h3 className="mb-4 font-semibold text-white">Hisobotlar holati</h3>
          <div className="h-64">
            {reportData.length ? (
              <ResponsiveContainer>
                <PieChart>
                  <Pie data={reportData} dataKey="value" nameKey="name" innerRadius={55} outerRadius={90} paddingAngle={3}>
                    {reportData.map((_, i) => <Cell key={i} fill={COLORS[i % COLORS.length]} stroke="none" />)}
                  </Pie>
                  <Tooltip {...tip} />
                  <Legend wrapperStyle={{ fontSize: 12 }} />
                </PieChart>
              </ResponsiveContainer>
            ) : <p className="pt-20 text-center text-sm text-slate-500">Hozircha hisobotlar yo'q</p>}
          </div>
        </Card>
        <Card>
          <h3 className="mb-4 font-semibold text-white">Flag yuborishlar</h3>
          <div className="flex h-64 flex-col justify-center gap-4">
            {[["To'g'ri", d.submissions.correct, 'bg-mint-500'], ["Noto'g'ri", d.submissions.incorrect, 'bg-rose-500']].map(([l, v, c]) => {
              const total = d.submissions.correct + d.submissions.incorrect || 1;
              return (
                <div key={l as string}>
                  <div className="mb-1 flex justify-between text-sm"><span className="text-slate-300">{l}</span><span className="font-bold text-white">{v as number}</span></div>
                  <div className="h-3 overflow-hidden rounded-full bg-ink-700"><div className={`h-full ${c}`} style={{ width: `${((v as number) / total) * 100}%` }} /></div>
                </div>
              );
            })}
          </div>
        </Card>
      </div>
      <Card className="overflow-x-auto p-0">
        <h3 className="px-5 pt-5 font-semibold text-white">Topshiriqlarning amaldagi qiyinligi</h3>
        <table className="mt-3 w-full min-w-[600px] text-sm">
          <thead><tr className="border-b border-white/5 text-left text-[11px] uppercase tracking-wider text-slate-500"><th className="px-5 py-3">Topshiriq</th><th>Qiyinlik</th><th className="text-right">Urinishlar</th><th className="text-right">Yechimlar</th><th className="px-5 text-right">Yechilish ulushi</th></tr></thead>
          <tbody>
            {d.challenges.map((c: any) => (
              <tr key={c.id} className="border-b border-white/5 last:border-0">
                <td className="px-5 py-2.5 text-white">{c.title}</td>
                <td><DiffBadge d={c.difficulty} /></td>
                <td className="text-right tabular-nums">{c.attempts}</td>
                <td className="text-right tabular-nums">{c.solves}</td>
                <td className="px-5 text-right tabular-nums text-mint-400">{c.attempts ? Math.round((c.solves / c.attempts) * 100) : 0}%</td>
              </tr>
            ))}
          </tbody>
        </table>
      </Card>
    </div>
  );
}
