import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import {
  Play,
  ExternalLink,
  RotateCcw,
  Square,
  Clock,
  Lightbulb,
  BookOpen,
  Code2,
  Wrench,
  Target,
  ShieldAlert,
  ShieldCheck,
  ArrowLeft,
  Lock,
  FileCheck2,
} from 'lucide-react';
import { useApi } from '../../lib/hooks';
import { api, errMsg } from '../../lib/api';
import { useAuth } from '../../lib/auth';
import { Badge, Button, Card, DiffBadge, Spinner, Tabs, cn } from '../../components/ui';
import { LabIcon } from '../../components/icons';
import { FlagForm } from '../../components/FlagForm';
import { LabOnboarding } from '../../components/LabOnboarding';
import { LabProgressTracker } from '../../components/LabProgressTracker';
import { DynamicHints } from '../../components/DynamicHints';
import { ContextualTools } from '../../components/ContextualTools';
import { EvidenceSection } from '../../components/EvidenceSection';
import { useToast } from '../../components/Toaster';

function Countdown({ to }: { to: string }) {
  const [now, setNow] = useState(Date.now());
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, []);
  const ms = Math.max(0, new Date(to).getTime() - now);
  const m = Math.floor(ms / 60000);
  const s = Math.floor((ms % 60000) / 1000);
  return <span className={cn('font-mono tabular-nums', m < 5 && 'text-rose-300')}>{String(m).padStart(2, '0')}:{String(s).padStart(2, '0')}</span>;
}

export function Hints({ hints }: { hints: string[] }) {
  const [shown, setShown] = useState(0);
  if (!hints.length) return null;
  return (
    <div className="space-y-1.5">
      {hints.slice(0, shown).map((h, i) => (
        <p key={i} className="flex gap-2 rounded-lg bg-amber-500/10 px-3 py-2 text-sm text-amber-200 ring-1 ring-amber-500/20">
          <Lightbulb className="mt-0.5 size-4 shrink-0" /> {h}
        </p>
      ))}
      {shown < hints.length && (
        <button onClick={() => setShown(shown + 1)} className="flex items-center gap-1.5 text-xs font-semibold text-amber-300 hover:underline cursor-pointer">
          <Lightbulb className="size-3.5" /> {shown + 1}/{hints.length}-maslahatni ko'rsatish
        </button>
      )}
    </div>
  );
}

export default function LabDetail() {
  const { slug } = useParams();
  const { me } = useAuth();
  const { toast } = useToast();
  const { data: lab, loading, reload } = useApi<any>(`/labs/${slug}`);
  const { data: progress, reload: reloadProgress } = useApi<any>(`/labs/${slug}/progress`);
  const { data: evidenceList, reload: reloadEvidence } = useApi<any[]>(`/evidence?projectSlug=${slug}`);
  const [tab, setTab] = useState<'objective' | 'tools' | 'evidence' | 'code' | 'fix'>('objective');
  const [busy, setBusy] = useState<string | null>(null);

  if (loading || !lab) return <Spinner />;
  const session = lab.session;
  const solved = lab.challenges.filter((c: any) => c.solved).length;
  const isStudent = me?.user.role === 'STUDENT';

  // Open the tab synchronously (inside the click) so popup blockers allow it, then navigate it.
  let win: Window | null = null;
  const open = (url: string) => {
    if (win) {
      win.opener = null;
      win.location.href = url;
    } else window.open(url, '_blank', 'noopener');
  };
  const act = async (kind: 'start' | 'open' | 'reset' | 'stop') => {
    win = kind !== 'stop' ? window.open('', '_blank') : null;
    setBusy(kind);
    try {
      if (kind === 'start') {
        const r = await api(`/labs/${slug}/sessions`, { method: 'POST' });
        open(r.accessUrl);
        toast('Lab muhiti ishga tushirildi');
      } else if (kind === 'open') {
        open((await api(`/labs/sessions/${session.id}/access`, { method: 'POST' })).accessUrl);
      } else if (kind === 'reset') {
        const r = await api(`/labs/sessions/${session.id}/reset`, { method: 'POST' });
        toast('Muhit dastlabki holatiga qaytarildi');
        open(r.accessUrl);
      } else {
        await api(`/labs/sessions/${session.id}`, { method: 'DELETE' });
        toast('Lab to\'xtatildi', 'info');
      }
      await reload();
      await reloadProgress();
    } catch (e) {
      win?.close();
      toast(errMsg(e), 'error');
    } finally {
      setBusy(null);
    }
  };

  return (
    <div className="space-y-6">
      <Link to="/labs" className="inline-flex items-center gap-1 text-sm text-slate-400 hover:text-white">
        <ArrowLeft className="size-4" /> Barcha labolar
      </Link>

      {/* Preserve existing student onboarding */}
      <LabOnboarding key={lab.slug} slug={lab.slug} isStudent={isStudent} hasSession={!!session} solvedCount={solved} />

      {/* Guided Lab 2.0: 6-Stage Progress Tracker */}
      <LabProgressTracker slug={lab.slug} progress={progress} onStageChange={() => { reloadProgress(); reload(); }} />

      <div className="grid gap-6 lg:grid-cols-3">
        <Card className="relative overflow-hidden lg:col-span-2">
          <div className="absolute -right-16 -top-16 size-56 rounded-full bg-brand-600/15 blur-3xl" />
          <div className="relative flex flex-wrap items-start gap-4">
            <div className="grid size-14 place-items-center rounded-2xl bg-gradient-to-br from-brand-600/40 to-mint-500/20 ring-1 ring-white/10">
              <LabIcon slug={lab.slug} className="size-7 text-white" />
            </div>
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-2">
                <h1 className="text-2xl font-extrabold text-white">{lab.name}</h1>
                <DiffBadge d={lab.difficulty} />
              </div>
              <p className="font-medium text-mint-400">{lab.tagline}</p>
              <p className="mt-2 text-sm text-slate-300">{lab.description}</p>
              <div className="mt-3 flex flex-wrap gap-1.5">
                {lab.vulnerabilities.map((v: string) => (
                  <Badge key={v} tone="purple">
                    {v}
                  </Badge>
                ))}
              </div>
            </div>
          </div>
        </Card>

        <Card className={cn('flex flex-col', session && 'ring-1 ring-mint-500/30')}>
          <h3 className="flex items-center gap-2 font-semibold text-white">
            {session ? (
              <span className="relative flex size-2.5">
                <span className="absolute inline-flex size-full animate-ping rounded-full bg-mint-400 opacity-75" />
                <span className="relative inline-flex size-2.5 rounded-full bg-mint-500" />
              </span>
            ) : (
              <Lock className="size-4 text-slate-500" />
            )}
            {session ? 'Faol lab' : 'Lab muhiti'}
          </h3>
          {session ? (
            <>
              <div className="my-4 rounded-xl bg-ink-900/70 p-4 text-center ring-1 ring-white/5">
                <p className="text-xs uppercase tracking-wider text-slate-500">Qolgan vaqt</p>
                <p className="mt-1 flex items-center justify-center gap-2 text-3xl font-bold text-white">
                  <Clock className="size-6 text-mint-400" />
                  <Countdown to={session.expiresAt} />
                </p>
                <p className="mt-1 text-[11px] text-slate-500">
                  Izolyatsiyalangan muhit · {session.driver === 'docker' ? 'konteyner' : 'dev jarayon'}
                </p>
              </div>
              <div className="mt-auto grid gap-2">
                <Button variant="success" onClick={() => act('open')} loading={busy === 'open'}>
                  <ExternalLink className="size-4" /> Labni ochish
                </Button>
                <div className="grid grid-cols-2 gap-2">
                  <Button variant="secondary" onClick={() => act('reset')} loading={busy === 'reset'}>
                    <RotateCcw className="size-4" /> Qayta tiklash
                  </Button>
                  <Button variant="danger" onClick={() => act('stop')} loading={busy === 'stop'}>
                    <Square className="size-4" /> To'xtatish
                  </Button>
                </div>
              </div>
            </>
          ) : (
            <>
              <p className="my-4 text-sm text-slate-400">
                Internetga chiqishi yo'q, resurslari cheklangan shaxsiy nusxani ishga tushiring. U vaqti tugaganda avtomatik o'chadi va istalgan payt qayta tiklanishi mumkin.
              </p>
              <Button className="mt-auto" size="lg" onClick={() => act('start')} loading={busy === 'start'} disabled={!lab.isActive}>
                <Play className="size-4" /> Labni boshlash
              </Button>
              <p className="mt-2 text-center text-[11px] text-slate-500">
                Birinchi marta? Yuqoridagi <Link to="/guide" className="text-brand-400 hover:underline">qo‘llanma</Link> bilan tanishing.
              </p>
            </>
          )}
        </Card>
      </div>

      <div className="grid gap-6 lg:grid-cols-5">
        <div className="space-y-4 lg:col-span-3">
          <div className="flex items-center justify-between">
            <h2 className="flex items-center gap-2 text-lg font-bold text-white">
              <Target className="size-5 text-brand-400" /> Topshiriqlar
            </h2>
            <span className="text-sm text-slate-400">
              {solved}/{lab.challenges.length} yechildi
            </span>
          </div>
          {lab.challenges.map((c: any) => (
            <Card key={c.id} className={cn(c.solved && 'ring-1 ring-mint-500/25')}>
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div>
                  <Link to={`/challenges/${c.id}`} className="font-semibold text-white hover:text-brand-300">
                    {c.title}
                  </Link>
                  <div className="mt-1 flex flex-wrap gap-1.5">
                    <DiffBadge d={c.difficulty} />
                    <Badge tone="slate">{c.category}</Badge>
                    <Badge tone="slate">
                      <Clock className="size-3" />
                      {c.timeLimitMin} daq
                    </Badge>
                  </div>
                </div>
                <Badge tone="purple" className="text-xs">
                  {c.xpReward} XP
                </Badge>
              </div>
              <p className="mt-3 text-sm text-slate-300">{c.description}</p>

              {/* Guided Lab 2.0: Dynamic Progressive Hints with sequential unlocking & XP penalties */}
              <div className="mt-3">
                <DynamicHints
                  targetType="CHALLENGE"
                  targetId={c.id}
                  hints={c.hints}
                  onUnlocked={() => {
                    reload();
                    reloadProgress();
                  }}
                />
              </div>

              {/* Flag submission with Learning Feedback & XP penalties breakdown */}
              {isStudent && (
                <div className="mt-4">
                  <FlagForm
                    challengeId={c.id}
                    solved={c.solved}
                    onSolved={() => {
                      reload();
                      reloadProgress();
                      reloadEvidence();
                    }}
                  />
                </div>
              )}
            </Card>
          ))}
        </div>

        <div className="lg:col-span-2">
          <Card className="sticky top-20">
            <Tabs
              value={tab}
              onChange={setTab}
              tabs={[
                { value: 'objective', label: "O'rganish", icon: <BookOpen className="size-3.5" /> },
                { value: 'tools', label: 'Vositalar', icon: <Wrench className="size-3.5" /> },
                { value: 'evidence', label: 'Isbotlar', icon: <FileCheck2 className="size-3.5" /> },
                { value: 'code', label: 'Kod', icon: <Code2 className="size-3.5" /> },
                { value: 'fix', label: 'Tuzatish', icon: <Wrench className="size-3.5" /> },
              ]}
            />
            <div className="mt-4 text-sm">
              {tab === 'objective' && (
                <div className="space-y-4">
                  <div>
                    <h4 className="font-semibold text-white">O'quv maqsadi</h4>
                    <p className="mt-1 text-slate-300">{lab.learningObjective}</p>
                  </div>

                  {lab.hints && lab.hints.length > 0 && (
                    <div className="border-t border-white/5 pt-3">
                      <DynamicHints
                        targetType="LAB"
                        targetId={lab.slug}
                        hints={lab.hints}
                        onUnlocked={() => {
                          reload();
                          reloadProgress();
                        }}
                      />
                    </div>
                  )}

                  <p className="rounded-lg bg-sky-500/10 p-3 text-xs text-sky-200 ring-1 ring-sky-500/20">
                    Flaglardan tashqari biror narsa topdingizmi? Uni hujjatlashtiring va Bounty ballari uchun{' '}
                    <Link className="font-semibold underline" to="/bounty">
                      Bug Bounty
                    </Link>{' '}
                    orqali yuboring.
                  </p>
                </div>
              )}

              {tab === 'tools' && (
                <ContextualTools tools={lab.tools || []} />
              )}

              {tab === 'evidence' && (
                <EvidenceSection
                  projectId={lab.id}
                  slug={lab.slug}
                  challenges={lab.challenges}
                  evidenceList={evidenceList || []}
                  onReload={() => {
                    reloadEvidence();
                    reloadProgress();
                  }}
                />
              )}

              {tab === 'code' && (
                <div className="space-y-3">
                  <p className="flex items-center gap-1.5 font-semibold text-rose-300">
                    <ShieldAlert className="size-4" /> Zaif kod
                  </p>
                  <pre className="overflow-x-auto rounded-xl bg-ink-950 p-3 font-mono text-[12px] leading-relaxed text-rose-100/90 ring-1 ring-rose-500/20">
                    {lab.vulnerableCode}
                  </pre>
                  <p className="flex items-center gap-1.5 font-semibold text-mint-400">
                    <ShieldCheck className="size-4" /> Xavfsiz kod
                  </p>
                  <pre className="overflow-x-auto rounded-xl bg-ink-950 p-3 font-mono text-[12px] leading-relaxed text-emerald-100/90 ring-1 ring-mint-500/20">
                    {lab.secureCode}
                  </pre>
                </div>
              )}

              {tab === 'fix' && (
                <div className="space-y-2">
                  <h4 className="font-semibold text-white">Tuzatish bo'yicha qo'llanma</h4>
                  {lab.remediationGuide.split('\n').map((l: string, i: number) => (
                    <p key={i} className="text-slate-300">
                      {l}
                    </p>
                  ))}
                </div>
              )}
            </div>
          </Card>
        </div>
      </div>
    </div>
  );
}
