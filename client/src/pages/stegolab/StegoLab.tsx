import { Link } from 'react-router-dom';
import { motion } from 'framer-motion';
import { ArrowRight, Award, BookOpen, CheckCircle2, Circle, ClipboardCheck, Clock, Gift, Lightbulb, Lock, Presentation, ScanSearch, ShieldCheck, Target } from 'lucide-react';
import { useApi } from '../../lib/hooks';
import { useAuth } from '../../lib/auth';
import { Badge, Card, DiffBadge, PageHeader, Stat, XpBar, cn } from '../../components/ui';
import { Loadable } from '../../components/stegolab/SampleTools';
import { FINAL_REPORT_SLUG, type Overview } from '../../lib/stego';

const LEVELS = [
  { d: 'EASY', title: 'Oson' },
  { d: 'MEDIUM', title: "O'rta" },
  { d: 'HARD', title: 'Murakkab' },
];
const PRIMARY = 'inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-brand-600 to-brand-500 px-5 py-2.5 text-sm font-semibold text-white shadow-lg shadow-brand-600/25 hover:brightness-110';

export default function StegoLab() {
  const st = useApi<Overview>('/stego-lab/overview');
  return <Loadable state={st}>{(d) => <View d={d} />}</Loadable>;
}

function View({ d }: { d: Overview }) {
  const { me } = useAuth();
  const staff = me?.user.role !== 'STUDENT';
  const { lab, modules, moduleStates, exercises, progress, rewards } = d;
  const state = new Map(moduleStates.map((m) => [m.key, m]));
  const modulesDone = moduleStates.filter((m) => m.completed).length;
  // Progress qadamlari: har bir vazifa, viktorina va topshiriq bitta qadam.
  const steps = moduleStates.reduce((a, m) => a + m.tasksTotal + 1, 0) + exercises.length;
  const doneSteps = moduleStates.reduce((a, m) => a + m.tasksDone + (m.quizPassed ? 1 : 0), 0) + progress.exercisesSolved;
  const ratio = doneSteps / steps;
  const xpTotal = exercises.reduce((a, e) => a + e.xpReward, 0) + rewards.bonusXp;
  const next = modules.find((m) => !state.get(m.key)?.completed);
  const nextChallenge = exercises.find((e) => !e.solved);
  const report = exercises.find((e) => e.slug === FINAL_REPORT_SLUG);
  const investigationDone = exercises.some((e) => e.slug === 'stego-investigation' && e.solved);
  const checklist = [
    { label: `6 modulni yakunlash (${modulesDone}/${modules.length})`, done: modulesDone === modules.length },
    { label: 'SecureTech ekspertizasini bajarish', done: investigationDone },
    { label: "Yakuniy hisobotni topshirish (kamida 70/100)", done: !!report?.solved },
    { label: `Barcha topshiriqlarni yechish (${progress.exercisesSolved}/${progress.exercisesTotal})`, done: progress.exercisesSolved === progress.exercisesTotal },
  ];

  return (
    <div className="space-y-6">
      <PageHeader
        icon={<ScanSearch className="size-5" />}
        title={lab.name}
        subtitle={lab.tagline}
        actions={staff && <Link to="/teacher/stego" className="inline-flex items-center gap-2 rounded-xl bg-ink-700/70 px-4 py-2 text-sm font-semibold text-slate-100 ring-1 ring-white/10 hover:bg-ink-600/80"><Presentation className="size-4" /> O'qituvchi paneli</Link>}
      />
      {staff && <p className="rounded-xl bg-amber-500/10 px-4 py-3 text-sm text-amber-100 ring-1 ring-amber-500/25">Namoyish rejimi: vazifa va topshiriqlarni ko'rsatishingiz mumkin, natija va XP saqlanmaydi.</p>}

      <Card className="relative overflow-hidden p-6">
        <div className="absolute -right-16 -top-16 size-56 rounded-full bg-brand-600/15 blur-3xl" />
        <div className="relative grid gap-6 lg:grid-cols-3">
          <div className="lg:col-span-2">
            <div className="flex flex-wrap gap-1.5">
              <Badge tone="purple">Raqamli ekspertiza</Badge>
              <Badge tone="blue">Osondan murakkabgacha</Badge>
              <Badge tone="green"><ShieldCheck className="size-3" /> Faqat sintetik rasmlar</Badge>
            </div>
            <p className="mt-3 text-sm leading-relaxed text-slate-300">{lab.description}</p>
            {next ? (
              <Link to={`/stego-lab/modules/${next.key}`} className={cn(PRIMARY, 'mt-4')}>{doneSteps ? 'Davom etish' : 'Boshlash'}: {next.order}. {next.title} <ArrowRight className="size-4" /></Link>
            ) : nextChallenge ? (
              <Link to={`/stego-lab/challenges/${nextChallenge.slug}`} className={cn(PRIMARY, 'mt-4')}>Keyingi topshiriq: {nextChallenge.title} <ArrowRight className="size-4" /></Link>
            ) : null}
          </div>
          <div className="rounded-2xl bg-ink-900/70 p-4 ring-1 ring-white/5">
            <p className="text-xs font-semibold uppercase tracking-wider text-slate-400">Umumiy progress</p>
            <p className="mt-1 text-3xl font-extrabold text-white">{Math.round(ratio * 100)}%</p>
            <div role="progressbar" aria-label="Lab progressi" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(ratio * 100)}><XpBar progress={ratio} className="mt-2 h-2.5" /></div>
            <p className="mt-3 text-xs text-slate-400">{doneSteps}/{steps} qadam: vazifalar, viktorinalar va topshiriqlar</p>
          </div>
        </div>
      </Card>

      <div className="grid gap-4 sm:grid-cols-3">
        <Stat label="Modullar" value={`${modulesDone}/${modules.length}`} icon={<BookOpen className="size-5" />} />
        <Stat label="Topshiriqlar" value={`${progress.exercisesSolved}/${progress.exercisesTotal}`} icon={<Target className="size-5" />} tone="mint" />
        <Stat label="Labdagi jami XP" value={xpTotal} icon={<Gift className="size-5" />} tone="amber" sub="Maslahat ishlatilsa, topshiriq XP kamayadi" />
      </div>

      <div className="grid gap-6 lg:grid-cols-5">
        <section className="space-y-3 lg:col-span-3" aria-labelledby="stego-modules">
          <h2 id="stego-modules" className="flex items-center gap-2 text-lg font-bold text-white"><BookOpen className="size-5 text-brand-400" /> O'quv modullari</h2>
          {modules.map((m, i) => {
            const s = state.get(m.key)!;
            return (
              <motion.div key={m.key} initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: i * 0.03 }}>
                <Link to={`/stego-lab/modules/${m.key}`}>
                  <Card hover className={cn('flex items-center gap-4 p-4', s.completed && 'ring-1 ring-mint-500/25')}>
                    <div className={cn('grid size-10 shrink-0 place-items-center rounded-xl text-sm font-extrabold', s.completed ? 'bg-mint-500/20 text-mint-400' : 'bg-brand-500/15 text-brand-300')}>
                      {s.completed ? <CheckCircle2 className="size-5" aria-label="Yakunlangan" /> : m.order}
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2"><p className="font-semibold text-white">{m.title}</p><DiffBadge d={s.difficulty} /></div>
                      <p className="line-clamp-2 text-xs text-slate-400">{m.summary}</p>
                      <p className="mt-1 flex flex-wrap gap-x-3 text-xs text-slate-500">
                        <span className="inline-flex items-center gap-1"><Clock className="size-3" /> ~{s.durationMin} daq</span>
                        <span>Vazifalar {s.tasksDone}/{s.tasksTotal}</span>
                        <span>Viktorina {m.bestScore}/{m.quizTotal}</span>
                      </p>
                    </div>
                    <ArrowRight className="size-4 shrink-0 text-slate-500" />
                  </Card>
                </Link>
              </motion.div>
            );
          })}
        </section>

        <div className="space-y-4 lg:col-span-2">
          <Card>
            <h2 className="mb-3 flex items-center gap-2 font-semibold text-white"><Target className="size-4 text-brand-400" /> Topshiriqlar</h2>
            <div className="space-y-4">
              {LEVELS.map((l) => (
                <div key={l.d}>
                  <p className="mb-1.5 text-xs font-semibold text-slate-400">{l.title}</p>
                  <div className="space-y-1.5">
                    {exercises.filter((e) => e.difficulty === l.d).map((e) => (
                      <Link key={e.slug} to={`/stego-lab/challenges/${e.slug}`} className="flex items-center gap-2.5 rounded-xl bg-ink-900/50 px-3 py-2 ring-1 ring-white/5 transition hover:ring-brand-500/30">
                        {e.solved ? <CheckCircle2 className="size-4 shrink-0 text-mint-400" aria-label="Yechilgan" /> : e.slug === FINAL_REPORT_SLUG && !investigationDone && !staff ? <Lock className="size-4 shrink-0 text-slate-500" aria-label="Yopiq" /> : <Circle className="size-4 shrink-0 text-slate-600" aria-label="Yechilmagan" />}
                        <span className="min-w-0 flex-1 text-sm text-slate-200">{e.title}</span>
                        <span className="shrink-0 text-xs font-bold text-brand-300">{e.xpReward} XP</span>
                      </Link>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          </Card>

          <Card className={cn('ring-1', rewards.badgeEarned ? 'ring-mint-500/30' : 'ring-amber-500/20')}>
            <h2 className="mb-1 flex items-center gap-2 font-semibold text-white"><ClipboardCheck className="size-4 text-amber-300" /> Yakuniy baholash</h2>
            <p className="text-sm text-slate-400">SecureTech ishini oxiriga yetkazing va ekspert hisobotini topshiring.</p>
            <ul className="mt-3 space-y-1.5 text-sm">
              {checklist.map((c) => (
                <li key={c.label} className={cn('flex gap-2', c.done ? 'text-mint-200' : 'text-slate-300')}>
                  {c.done ? <CheckCircle2 className="mt-0.5 size-4 shrink-0 text-mint-400" aria-label="Bajarildi" /> : <Circle className="mt-0.5 size-4 shrink-0 text-slate-600" aria-label="Bajarilmagan" />}{c.label}
                </li>
              ))}
            </ul>
            <div className="mt-4 flex items-center gap-3 rounded-xl bg-ink-950/60 p-3 ring-1 ring-white/10">
              <Award className={cn('size-8 shrink-0', rewards.badgeEarned ? 'text-mint-400' : 'text-slate-600')} />
              <div>
                <p className="text-sm font-bold text-white">STEGO DETECTIVE</p>
                <p className="text-xs text-slate-400">{rewards.badgeEarned ? "Nishon qo'lga kiritildi" : "To'rtala shart bajarilganda beriladi"}</p>
              </div>
            </div>
            <p className="mt-2 text-xs text-slate-400">Barcha modullar uchun bonus: <b className="text-amber-200">+{rewards.bonusXp} XP</b>{rewards.bonusAwarded && ' — berildi'}</p>
          </Card>

          <Card>
            <h2 className="mb-2 flex items-center gap-2 font-semibold text-white"><Lightbulb className="size-4 text-amber-300" /> Qanday o'tish kerak</h2>
            <ol className="space-y-1.5 text-sm text-slate-300">{lab.hints.map((h, i) => <li key={i} className="flex gap-2"><span className="text-xs font-bold text-amber-300">{i + 1}.</span>{h}</li>)}</ol>
          </Card>
        </div>
      </div>
    </div>
  );
}
