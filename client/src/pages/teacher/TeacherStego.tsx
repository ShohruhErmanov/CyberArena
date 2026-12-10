// Steganography Lab — o'qituvchi paneli: jonli namoyish, talabalar progressi va yakuniy hisobotlar.
import { useCallback, useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowLeft, Award, CheckCircle2, ClipboardCheck, ExternalLink, Maximize2, Minimize2, MonitorPlay, RotateCcw, ScanSearch, Users } from 'lucide-react';
import { useApi, useSocketEvent } from '../../lib/hooks';
import { api, errMsg } from '../../lib/api';
import { Avatar, Badge, Button, Card, DiffBadge, Empty, Label, Modal, PageHeader, Select, Tabs, Textarea, XpBar, cn, fmtDate } from '../../components/ui';
import { useToast } from '../../components/Toaster';
import { Loadable } from '../../components/stegolab/SampleTools';
import { Workspace } from '../../components/stegolab/Activity';
import type { ModuleState, StegoTool } from '../../lib/stego';

interface Report { id: string; username: string; title: string; explanation: string; status: string; feedback: string | null; reviewNotes: string | null; updatedAt: string; score: number | null }
interface Student {
  id: string; username: string; avatar: string | null; group: string | null; modulesCompleted: number; modules: ModuleState[];
  challenges: { slug: string; solved: boolean; attempts: number; bestScore: number; total: number }[];
  challengesSolved: number; xp: number; badge: boolean; started: boolean;
}
interface Panel {
  groups: { id: string; name: string }[];
  modules: { key: string; order: number; title: string }[];
  challenges: { slug: string; title: string; difficulty: string; solvedBy: number }[];
  students: Student[];
  reports: Report[];
}
type Tab = 'demo' | 'progress' | 'reports';
const STATUS: Record<string, [string, string]> = { SUBMITTED: ['Kutilmoqda', 'amber'], REVIEWED: ["Ko'rib chiqildi", 'blue'], APPROVED: ['Tasdiqlandi', 'green'], REJECTED: ['Qaytarildi', 'red'] };

const STEPS: { title: string; say: string; tools: StegoTool[]; samples: 'cover' | 'pair' | 'gallery' }[] = [
  { title: 'Bitta bit nimani o\'zgartiradi?', say: "180 ni 181 ga o'zgartiring va sinfdan so'rang: rang farqini kim ko'rdi? Keyin eng chapdagi bitni bosing.", tools: ['visualizer'], samples: 'cover' },
  { title: 'Xabarni yashirish va ajratish', say: "Sinf taklif qilgan qisqa so'zni yashiring, ikki rasmni solishtiring, so'ng ajratib oling. Toza namunada ajratgich nima deyishini ham ko'rsating.", tools: ['simulator'], samples: 'cover' },
  { title: 'Yuk qanday iz qoldiradi?', say: "A va B juftlikning LSB tekisligini yonma-yon oching. Keyin C ni ko'rsating: bu nega isbot emas?", tools: ['analysis'], samples: 'pair' },
  { title: 'Metadata nimani aytadi?', say: "hisobot-rasmi.jpg ning kengaytmasi va imzosini solishtiring. Metadatani kim o'zgartira olishini muhokama qiling.", tools: ['inspector', 'compare'], samples: 'gallery' },
];

function Demo() {
  const [step, setStep] = useState(0);
  const [round, setRound] = useState(0);
  const [projector, setProjector] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  const { toast } = useToast();
  useEffect(() => {
    const onFs = () => { if (!document.fullscreenElement) setProjector(false); };
    document.addEventListener('fullscreenchange', onFs);
    return () => document.removeEventListener('fullscreenchange', onFs);
  }, []);
  const toggle = async () => {
    if (projector) {
      if (document.fullscreenElement) await document.exitFullscreen().catch(() => {});
      setProjector(false);
    } else {
      setProjector(true);
      await root.current?.requestFullscreen?.().catch(() => {});
    }
  };
  const s = STEPS[step];
  return (
    <div ref={root} className={cn('space-y-4', projector && 'fixed inset-0 z-[60] overflow-auto bg-ink-950 p-6 text-[1.06rem]')}>
      <Card className="space-y-3">
        <div className="flex flex-wrap items-center gap-2">
          <Badge tone="amber">Namoyish rejimi</Badge>
          <span className="text-xs text-slate-400">Natija, XP va progress saqlanmaydi</span>
          <span className="flex-1" />
          <Button size="sm" variant="secondary" onClick={toggle}>{projector ? <Minimize2 className="size-4" /> : <Maximize2 className="size-4" />} {projector ? 'Chiqish' : 'Proyektor rejimi'}</Button>
          <Button size="sm" variant="secondary" onClick={() => { setStep(0); setRound((r) => r + 1); toast("Namoyish boshlang'ich holatga qaytarildi", 'success'); }}><RotateCcw className="size-4" /> Qayta tiklash</Button>
        </div>
        <div className="grid gap-2 sm:grid-cols-2 xl:grid-cols-4">
          {STEPS.map((x, i) => (
            <button key={x.title} type="button" aria-pressed={i === step} onClick={() => setStep(i)} className={cn('cursor-pointer rounded-xl px-3 py-2.5 text-left text-sm font-semibold ring-1 transition focus-visible:outline-2 focus-visible:outline-brand-400', i === step ? 'bg-brand-600/25 text-white ring-brand-500/50' : 'bg-ink-950/60 text-slate-300 ring-white/10 hover:ring-white/25')}>
              {i + 1}. {x.title}
            </button>
          ))}
        </div>
        {!projector && <p className="text-sm text-slate-300"><b className="text-amber-200">O'qituvchiga:</b> {s.say}</p>}
      </Card>
      <Card><Workspace key={`${step}-${round}`} tools={s.tools} samples={s.samples} /></Card>
    </div>
  );
}

function Progress({ d }: { d: Panel }) {
  const [open, setOpen] = useState<Student | null>(null);
  if (!d.students.length) return <Card><Empty icon={<Users className="size-8" />} title="Talabalar topilmadi">Guruhingizga talaba biriktirilganda progress shu yerda ko'rinadi.</Empty></Card>;
  return (
    <div className="space-y-5">
      <Card>
        <h2 className="mb-3 font-semibold text-white">Topshiriqlar bo'yicha natija</h2>
        <ul className="grid gap-x-8 gap-y-3 md:grid-cols-2">
          {d.challenges.map((c) => (
            <li key={c.slug}>
              <div className="mb-1 flex items-center gap-2 text-sm"><span className="min-w-0 flex-1 truncate text-slate-200">{c.title}</span><DiffBadge d={c.difficulty} /><span className="font-mono text-xs text-slate-300">{c.solvedBy}/{d.students.length}</span></div>
              <div className="h-1.5 overflow-hidden rounded-full bg-ink-700"><div className="h-full rounded-full bg-brand-400" style={{ width: `${(c.solvedBy / d.students.length) * 100}%` }} /></div>
            </li>
          ))}
        </ul>
      </Card>
      <Card className="overflow-x-auto">
        <table className="w-full min-w-[680px] text-sm">
          <thead><tr className="border-b border-white/10 text-left text-xs text-slate-500"><th className="py-2 pr-3">Talaba</th><th className="pr-3">Guruh</th><th className="pr-3">Modullar</th><th className="pr-3">Topshiriqlar</th><th className="pr-3">Lab XP</th><th className="pr-3">Nishon</th><th><span className="sr-only">Amal</span></th></tr></thead>
          <tbody>
            {d.students.map((s) => (
              <tr key={s.id} className="border-b border-white/5 last:border-0">
                <td className="py-2.5 pr-3"><span className="flex items-center gap-2"><Avatar name={s.username} src={s.avatar} size={28} /><span className="font-semibold text-white">{s.username}</span></span></td>
                <td className="pr-3 text-slate-400">{s.group ?? '—'}</td>
                <td className="pr-3"><span className="flex items-center gap-2"><XpBar progress={s.modulesCompleted / d.modules.length} className="w-20" /><span className="font-mono text-xs text-slate-200">{s.modulesCompleted}/{d.modules.length}</span></span></td>
                <td className="pr-3 font-mono text-slate-200">{s.challengesSolved}/{d.challenges.length}</td>
                <td className="pr-3 font-mono text-slate-200">{s.xp}</td>
                <td className="pr-3">{s.badge ? <Badge tone="green"><Award className="size-3" /> Olingan</Badge> : <span className="text-slate-500">—</span>}</td>
                <td className="text-right">{s.started ? <Button size="sm" variant="secondary" onClick={() => setOpen(s)}>Batafsil</Button> : <span className="text-xs text-slate-500">Boshlamagan</span>}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </Card>
      <Modal open={!!open} onClose={() => setOpen(null)} title={open ? `${open.username} — lab progressi` : ''} wide>
        {open && (
          <div className="grid gap-5 md:grid-cols-2">
            <div>
              <h3 className="mb-2 text-sm font-semibold text-white">Modullar</h3>
              <ul className="space-y-1.5 text-sm">
                {d.modules.map((m, i) => {
                  const st = open.modules[i];
                  return <li key={m.key} className="rounded-lg bg-ink-950/60 px-3 py-2 ring-1 ring-white/10"><span className="flex items-center gap-2 text-slate-200">{st.completed && <CheckCircle2 className="size-4 shrink-0 text-mint-400" aria-label="Yakunlangan" />}{m.order}. {m.title}</span><span className="text-xs text-slate-400">Vazifalar {st.tasksDone}/{st.tasksTotal} · Viktorina {st.quizPassed ? "o'tilgan" : "o'tilmagan"}</span></li>;
                })}
              </ul>
            </div>
            <div>
              <h3 className="mb-2 text-sm font-semibold text-white">Topshiriqlar</h3>
              <ul className="space-y-1.5 text-sm">
                {d.challenges.map((c, i) => {
                  const r = open.challenges[i];
                  return <li key={c.slug} className="rounded-lg bg-ink-950/60 px-3 py-2 ring-1 ring-white/10"><span className="flex items-center gap-2 text-slate-200">{r.solved && <CheckCircle2 className="size-4 shrink-0 text-mint-400" aria-label="Yechilgan" />}{c.title}</span><span className="text-xs text-slate-400">{r.attempts ? `${r.attempts} urinish · natija ${r.bestScore}/${r.total}` : 'Urinish yo\'q'}</span></li>;
                })}
              </ul>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
}

function Reports({ d, reload }: { d: Panel; reload: () => void }) {
  const [sel, setSel] = useState<Report | null>(null);
  const [feedback, setFeedback] = useState('');
  const [busy, setBusy] = useState<string | null>(null);
  const { toast } = useToast();
  const review = async (status: 'APPROVED' | 'REJECTED') => {
    if (!sel) return;
    setBusy(status);
    try {
      await api(`/evidence/${sel.id}/review`, { method: 'POST', body: { status, feedback: feedback.trim() || undefined, reviewNotes: sel.reviewNotes ?? undefined } });
      toast(status === 'APPROVED' ? 'Hisobot tasdiqlandi' : 'Hisobot qayta ishlashga qaytarildi', 'success');
      setSel(null);
      reload();
    } catch (e) {
      toast(errMsg(e), 'error');
    } finally {
      setBusy(null);
    }
  };
  if (!d.reports.length) return <Card><Empty icon={<ClipboardCheck className="size-8" />} title="Hisobotlar hali yo'q">Talaba SecureTech hisobotini yuborganda shu yerda paydo bo'ladi.</Empty></Card>;
  return (
    <div className="grid gap-3">
      {d.reports.map((r) => (
        <Card key={r.id} className="flex flex-wrap items-center gap-3 p-4">
          <Avatar name={r.username} />
          <div className="min-w-0 flex-1"><p className="font-semibold text-white">{r.username}</p><p className="text-xs text-slate-400">{fmtDate(r.updatedAt)}</p></div>
          <span className="text-sm text-slate-300">Avtomatik baho: <b className="font-mono text-white">{r.score ?? '—'}/100</b></span>
          <Badge tone={STATUS[r.status]?.[1]}>{STATUS[r.status]?.[0] ?? r.status}</Badge>
          <Button size="sm" variant="secondary" onClick={() => { setSel(r); setFeedback(r.feedback ?? ''); }}>Ochish</Button>
        </Card>
      ))}
      <Modal open={!!sel} onClose={() => setSel(null)} title={sel ? `${sel.username} — ekspertiza hisoboti` : ''} wide>
        {sel && (
          <div className="space-y-4">
            <pre className="whitespace-pre-wrap break-words rounded-xl bg-ink-950 p-4 font-sans text-sm text-slate-200 ring-1 ring-white/10">{sel.explanation}</pre>
            <div><Label>Talabaga fikr</Label><Textarea aria-label="Talabaga fikr" value={feedback} maxLength={2000} onChange={(e) => setFeedback(e.target.value)} placeholder="Nima yaxshi, nimani kuchaytirish kerak?" /></div>
            <div className="flex flex-wrap justify-end gap-2"><Button variant="danger" loading={busy === 'REJECTED'} disabled={!!busy} onClick={() => review('REJECTED')}>Qayta ishlashga qaytarish</Button><Button variant="success" loading={busy === 'APPROVED'} disabled={!!busy} onClick={() => review('APPROVED')}>Tasdiqlash</Button></div>
          </div>
        )}
      </Modal>
    </div>
  );
}

export default function TeacherStego() {
  const [tab, setTab] = useState<Tab>('demo');
  const [groupId, setGroupId] = useState('');
  const st = useApi<Panel>(`/stego-lab/instructor/overview${groupId ? `?groupId=${encodeURIComponent(groupId)}` : ''}`);
  useSocketEvent('evidence:new', useCallback(() => { st.reload(); }, [st.reload]));
  const waiting = st.data?.reports.filter((r) => r.status === 'SUBMITTED').length ?? 0;
  return (
    <div className="space-y-5">
      <Link to="/teacher/labs" className="inline-flex items-center gap-1 text-sm text-slate-400 hover:text-white"><ArrowLeft className="size-4" /> O'qituvchi labolari</Link>
      <PageHeader icon={<ScanSearch className="size-5" />} title="Steganography Lab — o'qituvchi paneli" subtitle="Darsda namoyish qiling, guruh progressini kuzating va hisobotlarni baholang."
        actions={<Link to="/stego-lab" className="inline-flex items-center gap-2 rounded-xl bg-ink-700/70 px-4 py-2 text-sm font-semibold text-slate-100 ring-1 ring-white/10 hover:bg-ink-600/80"><ExternalLink className="size-4" /> Talabalar labi</Link>} />
      <div className="flex flex-wrap items-center gap-3">
        <Tabs value={tab} onChange={setTab} tabs={[
          { value: 'demo', label: 'Namoyish', icon: <MonitorPlay className="size-3.5" /> },
          { value: 'progress', label: 'Talabalar progressi', icon: <Users className="size-3.5" /> },
          { value: 'reports', label: waiting ? `Hisobotlar (${waiting} ta yangi)` : 'Hisobotlar', icon: <ClipboardCheck className="size-3.5" /> },
        ]} />
        {tab !== 'demo' && !!st.data?.groups.length && (
          <Select aria-label="Guruh bo'yicha filtr" value={groupId} onChange={(e) => setGroupId(e.target.value)} className="w-auto min-w-48">
            <option value="">Barcha guruhlar</option>
            {st.data.groups.map((g) => <option key={g.id} value={g.id}>{g.name}</option>)}
          </Select>
        )}
      </div>
      {tab === 'demo' ? <Demo /> : <Loadable state={st}>{(d) => (tab === 'progress' ? <Progress d={d} /> : <Reports d={d} reload={st.reload} />)}</Loadable>}
    </div>
  );
}
