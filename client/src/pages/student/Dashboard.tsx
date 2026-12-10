import { Link } from 'react-router-dom';
import { useState } from 'react';
import { Area, AreaChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { Flag, Coins, Trophy, Target, FlaskConical, ArrowRight, Swords, Bug, Clock, HelpCircle, Play, KeyRound, Send, X } from 'lucide-react';
import { useApi } from '../../lib/hooks';
import { useAuth } from '../../lib/auth';
import { Card, Spinner, Stat, XpBar, Button, Badge, fmtDate, Empty } from '../../components/ui';
import { AchIcon, LabIcon } from '../../components/icons';

function FirstSteps() {
  const [hidden, setHidden] = useState(() => {
    try {
      return localStorage.getItem('ca_dashboard_first_steps') === 'hidden';
    } catch {
      return false;
    }
  });
  if (hidden) return null;
  const hide = () => {
    setHidden(true);
    try {
      localStorage.setItem('ca_dashboard_first_steps', 'hidden');
    } catch {
      /* ignore */
    }
  };
  const steps = [
    { icon: HelpCircle, text: 'Qo‘llanmani o‘qing' },
    { icon: Play, text: 'Labni ishga tushiring' },
    { icon: KeyRound, text: 'Zaiflikni toping va flagni oling' },
    { icon: Send, text: 'Flagni yuboring va XP oling' },
  ];
  return (
    <Card className="relative overflow-hidden ring-1 ring-brand-500/25">
      <div className="absolute -right-16 -top-16 size-56 rounded-full bg-brand-600/15 blur-3xl" />
      <button onClick={hide} className="absolute right-3 top-3 cursor-pointer rounded-lg p-1 text-slate-500 hover:bg-white/5 hover:text-slate-300" aria-label="Yopish">
        <X className="size-4" />
      </button>
      <div className="relative flex flex-wrap items-start justify-between gap-4 pr-6">
        <div className="min-w-0 flex-1">
          <h2 className="flex items-center gap-2 font-bold text-white"><span className="grid size-7 place-items-center rounded-lg bg-brand-600/20 text-brand-300"><HelpCircle className="size-4" /></span> Birinchi qadamlar</h2>
          <p className="mt-1.5 text-sm text-slate-300">Hali biror topshiriq yechmadingiz. Boshlashdan oldin qisqa qo‘llanma bilan tanishing — keyin labga kiring.</p>
          <div className="mt-3 flex flex-wrap gap-2">
            {steps.map((s, i) => (
              <span key={s.text} className="flex items-center gap-1.5 rounded-lg bg-ink-900/70 px-2.5 py-1.5 text-xs font-medium text-slate-300 ring-1 ring-white/5">
                <s.icon className="size-3.5 text-brand-300" /> {i + 1}. {s.text}
              </span>
            ))}
          </div>
        </div>
        <div className="flex shrink-0 flex-wrap gap-2">
          <Link to="/guide"><Button variant="secondary"><HelpCircle className="size-4" /> Qo‘llanma</Button></Link>
          <Link to="/labs"><Button><FlaskConical className="size-4" /> Birinchi lab</Button></Link>
        </div>
      </div>
    </Card>
  );
}

export default function StudentDashboard() {
  const { me } = useAuth();
  const { data, loading } = useApi<any>('/users/me/dashboard', [me?.profile?.xp]);
  const labs = useApi<any[]>('/labs');
  if (loading || !data) return <Spinner />;
  const lvl = data.profile.levelInfo;
  return (
    <div className="space-y-6">
      <Card className="relative overflow-hidden p-6 md:p-8">
        <div className="absolute -right-20 -top-20 size-72 rounded-full bg-brand-600/20 blur-3xl" />
        <div className="absolute -bottom-24 right-40 size-60 rounded-full bg-mint-500/10 blur-3xl" />
        <div className="relative flex flex-wrap items-center justify-between gap-6">
          <div className="min-w-0 flex-1">
            <p className="text-sm text-slate-400">Xush kelibsiz,</p>
            <h1 className="text-3xl font-extrabold tracking-tight text-white">{me?.user.username} <span className="animate-float inline-block">⚡</span></h1>
            <div className="mt-4 max-w-lg">
              <div className="mb-1.5 flex justify-between text-sm">
                <span className="font-semibold text-brand-300">{lvl.level}-daraja · {lvl.name}</span>
                <span className="text-slate-400">{lvl.next ? `${data.profile.xp} / ${lvl.next.minXp} XP` : 'MAKS'}</span>
              </div>
              <XpBar progress={lvl.progress} className="h-3" />
              {lvl.next && <p className="mt-1.5 text-xs text-slate-500">«{lvl.next.name}» darajasigacha {lvl.next.minXp - data.profile.xp} XP</p>}
            </div>
          </div>
          <div className="flex gap-3">
            <Link to="/labs"><Button size="lg"><FlaskConical className="size-4" /> Labolarga kirish</Button></Link>
            <Link to="/battle"><Button size="lg" variant="secondary"><Swords className="size-4" /> Jonli jang</Button></Link>
          </div>
        </div>
      </Card>

      {data.solvedCount === 0 && <FirstSteps />}

      {data.activeSession && (
        <Card className="flex flex-wrap items-center justify-between gap-3 border-mint-500/30">
          <div className="flex items-center gap-3">
            <span className="relative flex size-3"><span className="absolute inline-flex size-full animate-ping rounded-full bg-mint-400 opacity-75" /><span className="relative inline-flex size-3 rounded-full bg-mint-500" /></span>
            <p className="text-sm text-slate-200">Faol lab: <b>{data.activeSession.project.name}</b> <span className="text-slate-500">· tugash vaqti {fmtDate(data.activeSession.expiresAt)}</span></p>
          </div>
          <Link to={`/labs/${data.activeSession.project.slug}`}><Button size="sm" variant="success">Davom etish <ArrowRight className="size-3.5" /></Button></Link>
        </Card>
      )}

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <Stat label="Jami XP" value={data.profile.xp.toLocaleString()} icon={<Flag className="size-5" />} />
        <Stat label="Bounty ballari" value={data.profile.bountyPoints.toLocaleString()} icon={<Coins className="size-5" />} tone="mint" />
        <Stat label="Umumiy o'rin" value={`#${data.rank}`} icon={<Trophy className="size-5" />} tone="amber" />
        <Stat label="Topshiriqlar" value={`${data.solvedCount}/${data.totalChallenges}`} icon={<Target className="size-5" />} tone="sky" sub={`${data.reports.REWARDED ?? 0} ta bounty mukofotlangan`} />
      </div>

      <div className="grid gap-6 lg:grid-cols-3">
        <Card className="lg:col-span-2">
          <h3 className="mb-4 font-semibold text-white">XP faolligi · so'nggi 14 kun</h3>
          <div className="h-56">
            <ResponsiveContainer>
              <AreaChart data={data.daily}>
                <defs>
                  <linearGradient id="xpg" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="#a855f7" stopOpacity={0.5} />
                    <stop offset="100%" stopColor="#a855f7" stopOpacity={0} />
                  </linearGradient>
                </defs>
                <XAxis dataKey="day" stroke="#475569" fontSize={11} tickLine={false} axisLine={false} />
                <YAxis stroke="#475569" fontSize={11} tickLine={false} axisLine={false} width={36} />
                <Tooltip contentStyle={{ background: '#0e1430', border: '1px solid #2a3466', borderRadius: 12 }} />
                <Area type="monotone" dataKey="xp" stroke="#c084fc" strokeWidth={2} fill="url(#xpg)" />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </Card>
        <Card>
          <h3 className="mb-3 font-semibold text-white">So'nggi faollik</h3>
          {data.recentXp.length === 0 ? (
            <Empty icon={<Clock className="size-8" />} title="Hozircha XP yo'q">Birinchi topshiriqni yeching!</Empty>
          ) : (
            <div className="space-y-2">
              {data.recentXp.map((x: any) => (
                <div key={x.id} className="flex items-center justify-between gap-2 rounded-xl bg-ink-900/50 px-3 py-2">
                  <div className="min-w-0">
                    <p className="truncate text-sm text-slate-200">{x.reason}</p>
                    <p className="text-[11px] text-slate-500">{fmtDate(x.createdAt)}</p>
                  </div>
                  <Badge tone={x.amount >= 0 ? 'green' : 'red'}>{x.amount >= 0 ? '+' : ''}{x.amount} XP</Badge>
                </div>
              ))}
            </div>
          )}
        </Card>
      </div>

      <div className="grid gap-6 lg:grid-cols-3">
        <Card className="lg:col-span-2">
          <div className="mb-4 flex items-center justify-between">
            <h3 className="font-semibold text-white">Lab bo'yicha natijalar</h3>
            <Link to="/labs" className="text-xs font-semibold text-brand-400 hover:underline">Barcha labolar</Link>
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            {labs.data?.map((l) => (
              <Link key={l.id} to={`/labs/${l.slug}`} className="flex items-center gap-3 rounded-xl bg-ink-900/50 p-3 ring-1 ring-white/5 transition hover:ring-brand-500/30">
                <div className="grid size-10 place-items-center rounded-lg bg-brand-500/10 text-brand-300"><LabIcon slug={l.slug} className="size-5" /></div>
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-semibold text-white">{l.name}</p>
                  <XpBar progress={l.challengeCount ? l.solvedCount / l.challengeCount : 0} className="mt-1.5 h-1.5" />
                </div>
                <span className="text-xs text-slate-400">{l.solvedCount}/{l.challengeCount}</span>
              </Link>
            ))}
          </div>
        </Card>
        <Card>
          <div className="mb-3 flex items-center justify-between">
            <h3 className="font-semibold text-white">Yutuqlar</h3>
            <Link to="/achievements" className="text-xs font-semibold text-brand-400 hover:underline">Hammasi</Link>
          </div>
          {data.achievements.length === 0 ? (
            <Empty icon={<Bug className="size-8" />} title="Hali yutuq yo'q" />
          ) : (
            <div className="grid grid-cols-3 gap-2">
              {data.achievements.map((a: any) => (
                <div key={a.id} title={a.description} className="flex flex-col items-center gap-1 rounded-xl bg-gradient-to-b from-mint-500/10 to-transparent p-3 text-center ring-1 ring-mint-500/20">
                  <AchIcon name={a.icon} className="size-6 text-mint-400" />
                  <p className="text-[11px] font-semibold leading-tight text-slate-200">{a.name}</p>
                </div>
              ))}
            </div>
          )}
        </Card>
      </div>
    </div>
  );
}
