import { Link } from 'react-router-dom';
import { Bar, BarChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { Users, ClipboardCheck, FlaskConical, Target, ArrowRight, Radio, ListChecks, Puzzle } from 'lucide-react';
import { useApi } from '../../lib/hooks';
import { useAuth } from '../../lib/auth';
import { Avatar, Badge, Button, Card, PageHeader, SEV_TONE, Spinner, Stat, fmtDate, SEV_LABEL } from '../../components/ui';

export default function MentorDashboard() {
  const { me } = useAuth();
  const a = useApi<any>('/admin/analytics');
  const reports = useApi<any[]>('/bounty/reports?status=SUBMITTED');
  const students = useApi<any[]>('/users/students');
  if (!a.data || !students.data) return <Spinner />;
  const d = a.data;
  const top = [...students.data].sort((x, y) => y.xp - x.xp).slice(0, 6);
  return (
    <div className="space-y-6">
      <PageHeader
        title={`Mentor paneli`}
        subtitle={`Xush kelibsiz, ${me?.user.username}. Guruhingiz natijalari quyida.`}
        actions={
          <>
            <Link to="/mentor/quizzes"><Button variant="secondary"><ListChecks className="size-4" /> Viktorina yaratish</Button></Link>
            <Link to="/mentor/competitions"><Button><Radio className="size-4" /> Musobaqa boshlash</Button></Link>
          </>
        }
      />
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <Stat label="Talabalar" value={d.users.STUDENT ?? 0} icon={<Users className="size-5" />} />
        <Stat label="Kutilayotgan hisobotlar" value={(d.reports.SUBMITTED ?? 0) + (d.reports.REVIEWING ?? 0)} icon={<ClipboardCheck className="size-5" />} tone="amber" />
        <Stat label="Faol labolar" value={d.activeLabs} icon={<FlaskConical className="size-5" />} tone="mint" />
        <Stat label="Flag aniqligi" value={`${d.submissions.correct + d.submissions.incorrect ? Math.round((d.submissions.correct / (d.submissions.correct + d.submissions.incorrect)) * 100) : 0}%`} icon={<Target className="size-5" />} tone="sky" sub={`${d.submissions.correct} ta to\'g\'ri yuborish`} />
      </div>
      <div className="grid gap-6 lg:grid-cols-3">
        <Card className="lg:col-span-2">
          <h3 className="mb-4 font-semibold text-white">Yechimlar va lab sessiyalari · 14 kun</h3>
          <div className="h-60">
            <ResponsiveContainer>
              <BarChart data={d.daily}>
                <XAxis dataKey="day" stroke="#475569" fontSize={11} tickLine={false} axisLine={false} />
                <YAxis stroke="#475569" fontSize={11} tickLine={false} axisLine={false} width={30} allowDecimals={false} />
                <Tooltip cursor={{ fill: 'rgba(255,255,255,0.03)' }} contentStyle={{ background: '#0e1430', border: '1px solid #2a3466', borderRadius: 12 }} />
                <Bar dataKey="solves" name="Yechimlar" fill="#a855f7" radius={[6, 6, 0, 0]} />
                <Bar dataKey="labs" name="Lab sessiyalari" fill="#10b981" radius={[6, 6, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </Card>
        <Card>
          <div className="mb-3 flex items-center justify-between">
            <h3 className="font-semibold text-white">Eng yaxshi talabalar</h3>
            <Link to="/mentor/students" className="text-xs font-semibold text-brand-400 hover:underline">Hammasi</Link>
          </div>
          <div className="space-y-2">
            {top.map((s, i) => (
              <Link key={s.id} to={`/u/${s.username}`} className="flex items-center gap-3 rounded-xl bg-ink-900/50 px-3 py-2 hover:bg-ink-800/60">
                <span className="w-4 text-xs font-bold text-slate-500">{i + 1}</span>
                <Avatar name={s.username} src={s.avatar} size={28} />
                <span className="flex-1 truncate text-sm font-semibold text-white">{s.username}</span>
                <span className="text-xs font-bold text-brand-300">{s.xp} XP</span>
              </Link>
            ))}
          </div>
        </Card>
      </div>
      <Card>
        <div className="mb-3 flex items-center justify-between">
          <h3 className="font-semibold text-white">Tekshiruvni kutayotgan hisobotlar</h3>
          <Link to="/mentor/reports"><Button size="sm" variant="secondary">Tekshiruv navbati <ArrowRight className="size-3.5" /></Button></Link>
        </div>
        {!reports.data?.length ? (
          <p className="text-sm text-slate-500">Navbat bo'sh. 🎉</p>
        ) : (
          <div className="grid gap-2 md:grid-cols-2">
            {reports.data.slice(0, 6).map((r) => (
              <Link to="/mentor/reports" key={r.id} className="flex items-center justify-between gap-3 rounded-xl bg-ink-900/50 px-3 py-2 hover:bg-ink-800/60">
                <div className="min-w-0">
                  <p className="truncate text-sm font-semibold text-white">{r.title}</p>
                  <p className="text-xs text-slate-500">{r.reporter.username} · {r.labProject.name} · {fmtDate(r.createdAt)}</p>
                </div>
                <Badge tone={SEV_TONE[r.severity]}>{SEV_LABEL[r.severity]}</Badge>
              </Link>
            ))}
          </div>
        )}
      </Card>
      <div className="grid gap-4 sm:grid-cols-3">
        {[
          ['/mentor/challenges', Puzzle, 'Topshiriq yaratish', 'Guruhingiz uchun o\'z flaglaringizni e\'lon qiling'],
          ['/mentor/groups', Users, 'Guruhlarni boshqarish', 'Talabalarni jamoalarga ajrating'],
          ['/mentor/analytics', Target, 'Chuqur tahlil', 'Qiynalayotgan talabalar va qiyin topshiriqlarni aniqlang'],
        ].map(([to, I, t, s]) => {
          const Icon = I as typeof Users;
          return (
            <Link key={to as string} to={to as string}>
              <Card hover className="flex items-center gap-3">
                <div className="grid size-10 place-items-center rounded-xl bg-brand-500/15 text-brand-300"><Icon className="size-5" /></div>
                <div><p className="font-semibold text-white">{t as string}</p><p className="text-xs text-slate-400">{s as string}</p></div>
              </Card>
            </Link>
          );
        })}
      </div>
    </div>
  );
}
