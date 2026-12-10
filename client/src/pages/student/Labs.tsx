import { Link } from 'react-router-dom';
import { useState } from 'react';
import { motion } from 'framer-motion';
import { FlaskConical, ArrowRight, CheckCircle2, HelpCircle, X, Play, Search, KeyRound, Send } from 'lucide-react';
import { useApi } from '../../lib/hooks';
import { Badge, Button, Card, DiffBadge, PageHeader, Spinner, XpBar } from '../../components/ui';
import { LabIcon } from '../../components/icons';

const MINI_STEPS = [
  { icon: Play, text: 'Labni boshlang' },
  { icon: Search, text: 'Zaiflikni izlang' },
  { icon: KeyRound, text: 'Flagni oling' },
  { icon: Send, text: 'Flagni yuboring' },
];

function GuideBanner() {
  const [hidden, setHidden] = useState(() => {
    try {
      return localStorage.getItem('ca_guide_banner') === 'hidden';
    } catch {
      return false;
    }
  });
  if (hidden) return null;
  const hide = () => {
    setHidden(true);
    try {
      localStorage.setItem('ca_guide_banner', 'hidden');
    } catch {
      /* ignore */
    }
  };
  return (
    <Card className="relative mb-6 overflow-hidden ring-1 ring-brand-500/25">
      <div className="absolute -right-16 -top-16 size-56 rounded-full bg-brand-600/15 blur-3xl" />
      <button onClick={hide} className="absolute right-3 top-3 cursor-pointer rounded-lg p-1 text-slate-500 hover:bg-white/5 hover:text-slate-300" aria-label="Yopish">
        <X className="size-4" />
      </button>
      <div className="relative flex flex-wrap items-start gap-4 pr-6">
        <div className="grid size-11 shrink-0 place-items-center rounded-xl bg-gradient-to-br from-brand-600/40 to-mint-500/20 text-mint-400 ring-1 ring-white/10">
          <HelpCircle className="size-5" />
        </div>
        <div className="min-w-0 flex-1">
          <h2 className="font-bold text-white">Birinchi marta lab ishlatyapsizmi?</h2>
          <p className="mt-1 text-sm text-slate-300">
            Zaiflik qidirishdan oldin qisqa qo‘llanmani o‘qing: labni qanday ochish, nimani izlash va topilgan flagni qanday topshirish.
          </p>
          <div className="mt-3 flex flex-wrap items-center gap-2">
            {MINI_STEPS.map((s, i) => (
              <span key={s.text} className="flex items-center gap-1.5 rounded-lg bg-ink-900/70 px-2.5 py-1.5 text-xs font-medium text-slate-300 ring-1 ring-white/5">
                <s.icon className="size-3.5 text-brand-300" /> {i + 1}. {s.text}
              </span>
            ))}
          </div>
        </div>
        <Link to="/guide" className="shrink-0">
          <Button><HelpCircle className="size-4" /> Qo‘llanmani o‘qish</Button>
        </Link>
      </div>
    </Card>
  );
}

export default function Labs() {
  const { data, loading } = useApi<any[]>('/labs');
  if (loading || !data) return <Spinner />;
  return (
    <div>
      <PageHeader icon={<FlaskConical className="size-5" />} title="Zaif laboratoriyalar" subtitle="Har bir lab sizning shaxsiy izolyatsiyalangan muhitingizda ishlaydi. Zaifliklarni toping, flaglarni qo'lga kiriting." actions={<Link to="/guide"><Button variant="secondary"><HelpCircle className="size-4" /> Qo'llanma</Button></Link>} />
      <GuideBanner />
      <div className="grid gap-5 md:grid-cols-2 xl:grid-cols-3">
        {data.map((l, i) => {
          const done = l.challengeCount > 0 && l.solvedCount === l.challengeCount;
          return (
            <motion.div key={l.id} initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: i * 0.05 }}>
              <Link to={l.slug === 'vulnsql' ? '/sql-lab' : l.slug === 'vulnxss' ? '/xss-lab' : l.slug === 'vulncsrf' ? '/csrf-lab' : l.slug === 'stegolab' ? '/stego-lab' : `/labs/${l.slug}`}>
                <Card hover className="group relative h-full overflow-hidden">
                  <div className="absolute -right-10 -top-10 size-40 rounded-full bg-brand-600/10 blur-2xl transition group-hover:bg-brand-600/20" />
                  <div className="relative flex items-start justify-between">
                    <div className="grid size-12 place-items-center rounded-2xl bg-gradient-to-br from-brand-600/30 to-mint-500/20 text-white ring-1 ring-white/10">
                      <LabIcon slug={l.slug} className="size-6" />
                    </div>
                    <div className="flex gap-1.5">
                      {!l.isActive && <Badge tone="red">O'chirilgan</Badge>}
                      {done && <Badge tone="green"><CheckCircle2 className="size-3" /> Bajarildi</Badge>}
                      <DiffBadge d={l.difficulty} />
                    </div>
                  </div>
                  <h3 className="relative mt-4 text-lg font-bold text-white">{l.name}</h3>
                  <p className="text-sm font-medium text-mint-400">{l.tagline}</p>
                  <p className="mt-2 line-clamp-2 text-sm text-slate-400">{l.description}</p>
                  <div className="mt-4 flex flex-wrap gap-1.5">
                    {l.vulnerabilities.slice(0, 4).map((v: string) => (
                      <Badge key={v} tone="slate">{v}</Badge>
                    ))}
                  </div>
                  <div className="mt-5">
                    <div className="mb-1.5 flex justify-between text-xs text-slate-400">
                      <span>{l.solvedCount}/{l.challengeCount} ta flag</span>
                      <span className="font-semibold text-brand-300">{l.totalXp} XP</span>
                    </div>
                    <XpBar progress={l.challengeCount ? l.solvedCount / l.challengeCount : 0} className="h-1.5" />
                  </div>
                  <p className="mt-4 flex items-center gap-1 text-sm font-semibold text-brand-400 transition group-hover:gap-2">Labni ochish <ArrowRight className="size-4" /></p>
                </Card>
              </Link>
            </motion.div>
          );
        })}
      </div>
    </div>
  );
}
