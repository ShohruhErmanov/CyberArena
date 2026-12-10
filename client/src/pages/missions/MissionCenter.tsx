import { Link, useParams } from 'react-router-dom';
import { motion } from 'framer-motion';
import { Target, Lock, CheckCircle2, PlayCircle, Clock, Award, FolderOpen, Lightbulb, Percent, Zap, CalendarClock, FileText, ArrowRight, ShieldCheck } from 'lucide-react';
import { useApi } from '../../lib/hooks';
import { Badge, Card, Empty, PageHeader, Spinner, Stat, XpBar, cn, fmtDate } from '../../components/ui';

export const MDIFF: Record<string, { label: string; tone: string }> = {
  EASY: { label: 'Oson', tone: 'green' },
  MEDIUM: { label: "O'rta", tone: 'amber' },
  COMPLEX: { label: 'Murakkab', tone: 'red' },
};
const STATE: Record<string, { label: string; tone: string; icon: typeof Lock }> = {
  locked: { label: 'Qulflangan', tone: 'slate', icon: Lock },
  available: { label: 'Ochiq', tone: 'blue', icon: PlayCircle },
  active: { label: 'Davom etmoqda', tone: 'amber', icon: PlayCircle },
  completed: { label: 'Yakunlangan', tone: 'green', icon: CheckCircle2 },
};

function Deadline({ a }: { a: { deadline: string | null } | null }) {
  if (!a) return null;
  if (!a.deadline) return <Badge tone="purple"><CalendarClock className="size-3" /> Tayinlangan</Badge>;
  const over = new Date(a.deadline) < new Date();
  return <Badge tone={over ? 'red' : 'purple'}><CalendarClock className="size-3" /> Muddat: {fmtDate(a.deadline)}</Badge>;
}

export default function MissionCenter() {
  const { slug } = useParams();
  const list = useApi<any[]>(slug ? null : '/missions/campaigns');
  if (slug) return <CampaignOverview slug={slug} />;
  if (list.loading && !list.data) return <Spinner />;
  if (!list.data) return <p className="text-rose-300">{list.error}</p>;
  if (list.data.length === 1) return <CampaignOverview slug={list.data[0].slug} />;
  return (
    <div className="space-y-6">
      <PageHeader icon={<Target className="size-5" />} title="Missiyalar markazi" subtitle="Hikoyaga asoslangan tergov kampaniyalari" />
      {!list.data.length && <Empty title="Hozircha nashr qilingan kampaniya yo'q" />}
      <div className="grid gap-4 md:grid-cols-2">
        {list.data.map((c) => (
          <Link key={c.id} to={`/missions/c/${c.slug}`}>
            <Card hover className="space-y-3 p-5">
              <div className="flex items-start justify-between gap-2"><h3 className="text-lg font-bold text-white">{c.title}</h3><Deadline a={c.assignment} /></div>
              <p className="text-sm text-slate-400">{c.tagline}</p>
              <XpBar progress={c.missionsTotal ? c.missionsCompleted / c.missionsTotal : 0} />
              <p className="text-xs text-slate-500">{c.missionsCompleted}/{c.missionsTotal} missiya · {c.xpEarned}/{c.xpTotal} XP</p>
            </Card>
          </Link>
        ))}
      </div>
    </div>
  );
}

function CampaignOverview({ slug }: { slug: string }) {
  const { data, loading, error } = useApi<any>(`/missions/campaigns/${slug}`, [slug]);
  if (loading && !data) return <Spinner />;
  if (!data) return <p className="text-rose-300">{error}</p>;
  const { campaign, missions, stats, caseFile, assignment } = data;
  const current = missions.find((m: any) => m.id === stats.currentMissionId);
  return (
    <div className="space-y-6">
      <Card className="relative overflow-hidden p-6 ring-1 ring-brand-500/20">
        <div className="absolute -right-16 -top-16 size-56 rounded-full bg-brand-500/15 blur-3xl pointer-events-none" />
        <div className="relative space-y-3">
          <div className="flex flex-wrap items-center gap-2">
            <Badge tone="purple"><Target className="size-3" /> Kampaniya</Badge>
            <Deadline a={assignment} />
            {stats.completed && <Badge tone="green"><CheckCircle2 className="size-3" /> Yakunlangan</Badge>}
          </div>
          <h1 className="text-2xl font-black tracking-tight text-white md:text-3xl">{campaign.title}</h1>
          <p className="text-sm font-medium text-brand-300">{campaign.tagline}</p>
          <p className="max-w-3xl text-sm leading-relaxed text-slate-300">{campaign.story}</p>
          <div className="max-w-xl pt-1">
            <XpBar progress={stats.completion / 100} />
            <p className="mt-1 text-xs text-slate-400">{stats.missionsCompleted}/{stats.missionsTotal} missiya yakunlandi · {stats.completion}%</p>
          </div>
          {current && (
            <Link to={`/missions/m/${current.id}`} className="inline-flex items-center gap-2 rounded-lg bg-brand-600 px-4 py-2 text-sm font-semibold text-white hover:bg-brand-500">
              {current.state === 'active' ? 'Davom ettirish' : 'Boshlash'}: {current.order}-missiya <ArrowRight className="size-4" />
            </Link>
          )}
        </div>
      </Card>

      {stats.completed && (
        <motion.div initial={{ opacity: 0, scale: 0.97 }} animate={{ opacity: 1, scale: 1 }}>
          <Card className="flex flex-wrap items-center gap-4 border-emerald-500/30 p-5 ring-1 ring-emerald-500/30">
            <div className="grid size-14 place-items-center rounded-2xl bg-emerald-500/15 text-emerald-300"><ShieldCheck className="size-8" /></div>
            <div className="min-w-0 flex-1">
              <p className="text-lg font-bold text-white">Kampaniya yakunlandi!</p>
              <p className="text-sm text-slate-300">SecureTech hodisasi yopildi. {stats.badge ? <>Nishon: <b className="text-emerald-300">{stats.badge.name}</b></> : null}</p>
            </div>
            <Link to="/achievements" className="text-sm font-semibold text-emerald-300 hover:underline">Yutuqlarni ko'rish →</Link>
          </Card>
        </motion.div>
      )}

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Stat label="XP" value={`${stats.xpEarned}/${stats.xpTotal}`} icon={<Zap className="size-5" />} />
        <Stat label="Aniqlik" value={stats.successRate === null ? '—' : `${stats.successRate}%`} icon={<Percent className="size-5" />} tone="mint" sub={`${stats.attempts} ta urinish`} />
        <Stat label="Maslahatlar" value={stats.hintsUsed} icon={<Lightbulb className="size-5" />} tone="amber" />
        <Stat
          label="Hisobot"
          value={!stats.report ? '—' : stats.report.status === 'REVIEWED' ? stats.report.mentorScore : stats.report.totalScore}
          sub={!stats.report ? 'Topshirilmagan' : stats.report.status === 'REVIEWED' ? 'Mentor bahosi /100' : 'Avto-ball, baholash kutilmoqda'}
          icon={<FileText className="size-5" />}
          tone="sky"
        />
      </div>

      <div className="grid gap-6 lg:grid-cols-[1fr_340px]">
        <div className="space-y-3">
          <h2 className="text-sm font-semibold uppercase tracking-wider text-slate-400">Kampaniya xronologiyasi</h2>
          <ol className="relative space-y-3 border-l border-white/10 pl-6">
            {missions.map((m: any, i: number) => {
              const st = STATE[m.state];
              const Icon = st.icon;
              const card = (
                <Card hover={m.state !== 'locked'} className={cn('p-4', m.state === 'locked' && 'opacity-60')}>
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">{m.order}-missiya · {m.category}</p>
                      <h3 className="font-bold text-white">{m.title}</h3>
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      <Badge tone={MDIFF[m.difficulty]?.tone}>{MDIFF[m.difficulty]?.label ?? m.difficulty}</Badge>
                      <Badge tone={st.tone}><Icon className="size-3" /> {st.label}</Badge>
                    </div>
                  </div>
                  <p className="mt-2 text-sm text-slate-400">{m.story}</p>
                  <div className="mt-3 flex flex-wrap gap-x-4 gap-y-1 text-xs text-slate-500">
                    <span className="inline-flex items-center gap-1"><Clock className="size-3" /> ~{m.estimatedMin} daq</span>
                    <span className="inline-flex items-center gap-1"><Zap className="size-3" /> {m.state === 'completed' ? `${m.xpAwarded}/${m.xpReward}` : m.xpReward} XP</span>
                    <span>{m.tasksSolved}/{m.tasksTotal} vazifa</span>
                    {m.hintsUsed > 0 && <span className="inline-flex items-center gap-1"><Lightbulb className="size-3" /> {m.hintsUsed} maslahat</span>}
                    {m.completedAt && <span>Yakunlangan: {fmtDate(m.completedAt)}</span>}
                  </div>
                  {m.state === 'locked' && <p className="mt-2 text-xs text-slate-500">Ochilishi uchun {missions[i - 1]?.order}-missiyani yakunlang.</p>}
                </Card>
              );
              return (
                <li key={m.id} className="relative">
                  <span className={cn('absolute -left-[33px] top-4 grid size-5 place-items-center rounded-full ring-4 ring-ink-950', m.state === 'completed' ? 'bg-emerald-500' : m.state === 'locked' ? 'bg-slate-700' : 'bg-brand-500')}>
                    <Icon className="size-3 text-white" />
                  </span>
                  {m.state === 'locked' ? card : <Link to={`/missions/m/${m.id}`}>{card}</Link>}
                </li>
              );
            })}
          </ol>
        </div>
        <CaseFile items={caseFile} />
      </div>
    </div>
  );
}

export function CaseFile({ items, title = 'Tergov dosyesi' }: { items: any[]; title?: string }) {
  return (
    <Card className="h-fit space-y-3 p-4 lg:sticky lg:top-4">
      <div className="flex items-center gap-2"><FolderOpen className="size-4 text-amber-300" /><h3 className="font-semibold text-white">{title}</h3><Badge tone="slate">{items.length}</Badge></div>
      {!items.length && <p className="text-sm text-slate-500">Missiyalarni yakunlaganingizda topilmalar shu yerga qo'shiladi.</p>}
      <ul className="space-y-2">
        {items.map((d) => (
          <li key={d.key} className="rounded-lg border border-white/10 bg-white/[0.02] p-2.5">
            <p className="text-[10px] font-semibold uppercase tracking-wider text-amber-300/80">{d.missionOrder}-missiya</p>
            <p className="text-sm font-medium text-white">{d.title}</p>
            <p className="mt-0.5 text-xs text-slate-400">{d.detail}</p>
          </li>
        ))}
      </ul>
      <p className="flex items-center gap-1.5 border-t border-white/5 pt-2 text-[11px] text-slate-500"><Award className="size-3" /> Barcha ma'lumotlar sintetik (fiktiv SecureTech).</p>
    </Card>
  );
}
