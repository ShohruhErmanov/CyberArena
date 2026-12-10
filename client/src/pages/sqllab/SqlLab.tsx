import { Link } from 'react-router-dom';
import { motion } from 'framer-motion';
import { Database, BookOpen, CheckCircle2, Circle, GitCompare, Table2, Target, Clock, ArrowRight, ShieldCheck, Lightbulb, Bug } from 'lucide-react';
import { useApi } from '../../lib/hooks';
import { Badge, Card, DiffBadge, PageHeader, Spinner, Stat, XpBar, cn } from '../../components/ui';

export default function SqlLab() {
  const { data, loading, error } = useApi<any>('/sql-lab/overview');
  if (loading) return <Spinner />;
  if (!data) return <p className="text-rose-300">{error}</p>;
  const { lab, modules, exercises, progress } = data;
  const total = progress.modulesTotal + progress.exercisesTotal;
  const done = progress.modulesPassed + progress.exercisesSolved;
  const nextModule = modules.find((m: any) => !m.passed);
  const xpEarned = exercises.filter((e: any) => e.solved).reduce((a: number, e: any) => a + e.xpReward, 0);
  const xpTotal = exercises.reduce((a: number, e: any) => a + e.xpReward, 0);

  return (
    <div className="space-y-6">
      <PageHeader
        icon={<Database className="size-5" />}
        title={lab.name}
        subtitle={lab.tagline}
        actions={
          <>
            <Link to="/sql-lab/compare" className="inline-flex items-center gap-2 rounded-xl bg-ink-700/70 px-4 py-2 text-sm font-semibold text-slate-100 ring-1 ring-white/10 hover:bg-ink-600/80"><GitCompare className="size-4" /> Kod taqqoslash</Link>
            <Link to="/sql-lab/schema" className="inline-flex items-center gap-2 rounded-xl bg-ink-700/70 px-4 py-2 text-sm font-semibold text-slate-100 ring-1 ring-white/10 hover:bg-ink-600/80"><Table2 className="size-4" /> Ma'lumotlar bazasi</Link>
          </>
        }
      />

      <Card className="relative overflow-hidden p-6">
        <div className="absolute -right-16 -top-16 size-56 rounded-full bg-brand-600/15 blur-3xl" />
        <div className="relative grid gap-6 lg:grid-cols-3">
          <div className="lg:col-span-2">
            <div className="flex flex-wrap gap-1.5">
              <Badge tone="purple">OWASP A03: Injection</Badge>
              <Badge tone="blue">Boshlang'ichdan Ekspertgacha</Badge>
              <Badge tone="slate"><Clock className="size-3" /> 60–90 daqiqa</Badge>
              <Badge tone="green"><ShieldCheck className="size-3" /> Simulyatsiya: SQL bajarilmaydi</Badge>
            </div>
            <p className="mt-3 text-sm leading-relaxed text-slate-300">{lab.description}</p>
            {nextModule && (
              <Link to={`/sql-lab/modules/${nextModule.key}`} className="mt-4 inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-brand-600 to-brand-500 px-5 py-2.5 text-sm font-semibold text-white shadow-lg shadow-brand-600/25 hover:brightness-110">
                {progress.modulesPassed ? 'Davom etish' : 'Boshlash'}: {nextModule.order}. {nextModule.title} <ArrowRight className="size-4" />
              </Link>
            )}
          </div>
          <div className="rounded-2xl bg-ink-900/70 p-4 ring-1 ring-white/5">
            <p className="text-xs font-semibold uppercase tracking-wider text-slate-400">Umumiy progress</p>
            <p className="mt-1 text-3xl font-extrabold text-white">{Math.round((done / total) * 100)}%</p>
            <XpBar progress={done / total} className="mt-2 h-2.5" />
            <div className="mt-3 space-y-1 text-xs text-slate-400">
              <p>Modullar: <b className="text-white">{progress.modulesPassed}/{progress.modulesTotal}</b> viktorinadan o'tilgan</p>
              <p>Mashqlar: <b className="text-white">{progress.exercisesSolved}/{progress.exercisesTotal}</b> yechilgan</p>
            </div>
          </div>
        </div>
      </Card>

      <div className="grid gap-4 sm:grid-cols-3">
        <Stat label="Modullar" value={`${progress.modulesPassed}/${progress.modulesTotal}`} icon={<BookOpen className="size-5" />} />
        <Stat label="Mashqlar" value={`${progress.exercisesSolved}/${progress.exercisesTotal}`} icon={<Target className="size-5" />} tone="mint" />
        <Stat label="Olingan XP" value={`${xpEarned}/${xpTotal}`} icon={<CheckCircle2 className="size-5" />} tone="amber" sub="Maslahatlar ishlatilsa, jarima qo'llanadi" />
      </div>

      <div className="grid gap-6 lg:grid-cols-5">
        <div className="space-y-3 lg:col-span-3">
          <h2 className="flex items-center gap-2 text-lg font-bold text-white"><BookOpen className="size-5 text-brand-400" /> O'quv modullari</h2>
          {modules.map((m: any, i: number) => (
            <motion.div key={m.key} initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: i * 0.03 }}>
              <Link to={`/sql-lab/modules/${m.key}`}>
                <Card hover className={cn('flex items-center gap-4 p-4', m.passed && 'ring-1 ring-mint-500/25')}>
                  <div className={cn('grid size-10 shrink-0 place-items-center rounded-xl text-sm font-extrabold', m.passed ? 'bg-mint-500/20 text-mint-400' : 'bg-brand-500/15 text-brand-300')}>
                    {m.passed ? <CheckCircle2 className="size-5" /> : m.order}
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="font-semibold text-white">{m.title}</p>
                    <p className="truncate text-xs text-slate-400">{m.summary}</p>
                  </div>
                  <div className="hidden text-right text-xs sm:block">
                    <p className="text-slate-400">Viktorina</p>
                    <p className={m.passed ? 'font-bold text-mint-400' : 'text-slate-300'}>{m.bestScore}/{m.quizTotal}</p>
                  </div>
                  <ArrowRight className="size-4 text-slate-500" />
                </Card>
              </Link>
            </motion.div>
          ))}
        </div>

        <div className="space-y-4 lg:col-span-2">
          <Card>
            <h3 className="mb-3 flex items-center gap-2 font-semibold text-white"><Target className="size-4 text-brand-400" /> Amaliy mashqlar</h3>
            <div className="space-y-1.5">
              {exercises.map((e: any) => (
                <Link key={e.slug} to={`/sql-lab/exercises/${e.slug}`} className="flex items-center gap-2.5 rounded-xl bg-ink-900/50 px-3 py-2 ring-1 ring-white/5 transition hover:ring-brand-500/30">
                  {e.solved ? <CheckCircle2 className="size-4 shrink-0 text-mint-400" /> : <Circle className="size-4 shrink-0 text-slate-600" />}
                  <span className="min-w-0 flex-1 truncate text-sm text-slate-200">{e.title}</span>
                  <DiffBadge d={e.difficulty} />
                  <span className="w-14 text-right text-xs font-bold text-brand-300">{e.xpReward} XP</span>
                </Link>
              ))}
            </div>
          </Card>
          <Card>
            <h3 className="mb-2 flex items-center gap-2 font-semibold text-white"><Lightbulb className="size-4 text-amber-300" /> Qanday o'tish kerak</h3>
            <ol className="space-y-1.5 text-sm text-slate-300">
              {lab.hints.map((h: string, i: number) => (
                <li key={i} className="flex gap-2"><span className="text-xs font-bold text-amber-300">{i + 1}.</span>{h}</li>
              ))}
            </ol>
          </Card>
          <Card className="ring-1 ring-sky-500/20">
            <h3 className="mb-1 flex items-center gap-2 font-semibold text-white"><Bug className="size-4 text-sky-300" /> Hisobot yozish</h3>
            <p className="text-sm text-slate-400">Kod tahlilida zaiflik topdingizmi? Uni <Link to="/bounty" className="font-semibold text-sky-300 underline">Bug Bounty</Link> orqali yuboring: lab sifatida «VulnSQL»ni tanlang, komponent va asosiy sababni yozing. Mentor tasdiqlasa, Bounty ballari beriladi.</p>
          </Card>
        </div>
      </div>
    </div>
  );
}
