import { useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { ArrowLeft, BarChart3, FileText, Layers, Pencil, Plus, Send, Trash2, Users, AlertTriangle, CheckCircle2 } from 'lucide-react';
import { useApi } from '../../lib/hooks';
import { api, errMsg } from '../../lib/api';
import { useAuth } from '../../lib/auth';
import { Badge, Button, Card, Empty, Input, Label, Modal, Select, Spinner, Tabs, Textarea, cn, fmtDate } from '../../components/ui';
import { useToast } from '../../components/Toaster';
import { CSTATUS } from './MissionManage';
import { MDIFF } from './MissionCenter';

type Tab = 'content' | 'assign' | 'analytics' | 'reports';

export default function CampaignManage() {
  const { id } = useParams();
  const { data, loading, error, reload } = useApi<any>(`/missions/manage/campaigns/${id}`, [id]);
  const [tab, setTab] = useState<Tab>('content');
  if (loading && !data) return <Spinner />;
  if (!data) return <p className="text-rose-300">{error}</p>;
  return (
    <div className="space-y-5">
      <Link to="/missions/manage" className="inline-flex items-center gap-1.5 text-sm text-slate-400 hover:text-white"><ArrowLeft className="size-4" /> Missiyalar boshqaruvi</Link>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-white">{data.title}</h1>
          <p className="text-sm text-slate-400">{data.tagline}</p>
        </div>
        <Badge tone={CSTATUS[data.status].tone}>{CSTATUS[data.status].label}</Badge>
      </div>
      <Tabs<Tab>
        value={tab}
        onChange={setTab}
        tabs={[
          { value: 'content', label: 'Kontent', icon: <Layers className="size-4" /> },
          { value: 'assign', label: 'Tayinlash', icon: <Users className="size-4" /> },
          { value: 'analytics', label: 'Tahlil', icon: <BarChart3 className="size-4" /> },
          { value: 'reports', label: 'Hisobotlar', icon: <FileText className="size-4" /> },
        ]}
      />
      {tab === 'content' && <ContentTab c={data} reload={reload} />}
      {tab === 'assign' && <AssignTab c={data} reload={reload} />}
      {tab === 'analytics' && <AnalyticsTab id={data.id} groups={data.groups} />}
      {tab === 'reports' && <ReportsTab id={data.id} groups={data.groups} />}
    </div>
  );
}

// ---------------------------------------------------------------------------
function ContentTab({ c, reload }: { c: any; reload: () => void }) {
  const { me } = useAuth();
  const isAdmin = me?.user.role === 'ADMIN';
  const mine = c.ownerId === me?.user.id;
  const { toast } = useToast();
  const [info, setInfo] = useState({ title: c.title, tagline: c.tagline, story: c.story });
  const [editing, setEditing] = useState<any | null>(null);
  const [busy, setBusy] = useState(false);

  const setStatus = async (status: string) => {
    setBusy(true);
    try {
      await api(`/missions/manage/campaigns/${c.id}/status`, { method: 'POST', body: { status } });
      toast(`Holat: ${CSTATUS[status].label}`, 'success');
      reload();
    } catch (e) {
      toast(errMsg(e), 'error');
    } finally {
      setBusy(false);
    }
  };
  const saveInfo = async () => {
    try {
      await api(`/missions/manage/campaigns/${c.id}`, { method: 'PATCH', body: info });
      toast('Saqlandi', 'success');
      reload();
    } catch (e) {
      toast(errMsg(e), 'error');
    }
  };
  // Holat tugmalari faqat backend ruxsat beradigan o'tishlar uchun ko'rsatiladi.
  const actions: { to: string; label: string }[] = [];
  if (isAdmin) {
    for (const s of ['DRAFT', 'REVIEW', 'PUBLISHED', 'ARCHIVED']) if (s !== c.status) actions.push({ to: s, label: CSTATUS[s].label });
  } else if (mine && c.status === 'DRAFT') actions.push({ to: 'REVIEW', label: "Ko'rib chiqishga yuborish" });
  else if (mine && c.status === 'REVIEW') actions.push({ to: 'DRAFT', label: 'Qoralamaga qaytarish' });

  return (
    <div className="space-y-5">
      <Card className="flex flex-wrap items-center gap-2 p-4">
        <span className="text-sm text-slate-400">Holatni o'zgartirish:</span>
        {actions.length ? actions.map((a) => <Button key={a.to} size="sm" variant={a.to === 'ARCHIVED' ? 'danger' : a.to === 'PUBLISHED' ? 'success' : 'secondary'} loading={busy} onClick={() => setStatus(a.to)}>{a.label}</Button>) : <span className="text-sm text-slate-500">Bu kampaniya holatini faqat admin o'zgartiradi.</span>}
      </Card>

      {c.canEdit ? (
        <Card className="space-y-3 p-5">
          <div><Label>Nomi</Label><Input value={info.title} onChange={(e) => setInfo({ ...info, title: e.target.value })} maxLength={160} /></div>
          <div><Label>Qisqa tavsif</Label><Input value={info.tagline} onChange={(e) => setInfo({ ...info, tagline: e.target.value })} maxLength={240} /></div>
          <div><Label>Hikoya</Label><Textarea rows={4} value={info.story} onChange={(e) => setInfo({ ...info, story: e.target.value })} maxLength={5000} /></div>
          <Button size="sm" onClick={saveInfo}>Saqlash</Button>
        </Card>
      ) : (
        <Card className="p-5 text-sm leading-relaxed text-slate-300">{c.story}</Card>
      )}

      <div className="flex items-center justify-between">
        <h2 className="text-sm font-semibold uppercase tracking-wider text-slate-400">Missiyalar ({c.missions.length})</h2>
        {c.canEdit && <Button size="sm" onClick={() => setEditing({})}><Plus className="size-4" /> Missiya qo'shish</Button>}
      </div>
      {!c.missions.length && <Empty title="Hali missiya yo'q" />}
      <div className="space-y-2">
        {c.missions.map((m: any) => (
          <Card key={m.id} className="flex flex-wrap items-center justify-between gap-3 p-4">
            <div className="min-w-0">
              <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">{m.order}-missiya · {m.category}</p>
              <p className="font-semibold text-white">{m.title}</p>
              <p className="text-xs text-slate-500">{m.stages.length} bosqich · {m.stages.reduce((a: number, s: any) => a + s.tasks.length, 0)} vazifa · {m.hints.length} maslahat · jarima {m.hintPenaltyPct}%</p>
            </div>
            <div className="flex items-center gap-2">
              <Badge tone={MDIFF[m.difficulty]?.tone}>{MDIFF[m.difficulty]?.label ?? m.difficulty}</Badge>
              <Badge tone="amber">{m.xpReward} XP</Badge>
              <Button size="sm" variant="ghost" onClick={() => setEditing(m)}><Pencil className="size-4" /> {c.canEdit ? 'Tahrirlash' : "Ko'rish"}</Button>
            </div>
          </Card>
        ))}
      </div>
      {editing && <MissionEditor campaignId={c.id} mission={editing} readOnly={!c.canEdit} isAdmin={isAdmin} onClose={() => setEditing(null)} onSaved={() => { setEditing(null); reload(); }} />}
    </div>
  );
}

const TEMPLATE_STAGES = [
  {
    key: 'stage-1',
    title: '1-bosqich',
    intro: 'Bosqich tavsifi',
    tasks: [
      {
        key: 'task-1', type: 'mcq', multiple: false, title: 'Savol', instructions: "Ko'rsatma", outcome: 'Kutilgan natija',
        choices: [{ id: 'a', label: 'Variant A' }, { id: 'b', label: 'Variant B' }], correct: ['a'], explanation: "To'g'ri javobdan keyin ko'rsatiladigan izoh",
      },
    ],
  },
];

function MissionEditor({ campaignId, mission, readOnly, isAdmin, onClose, onSaved }: { campaignId: string; mission: any; readOnly: boolean; isAdmin: boolean; onClose: () => void; onSaved: () => void }) {
  const isNew = !mission.id;
  const [f, setF] = useState({
    title: mission.title ?? '', difficulty: mission.difficulty ?? 'EASY', category: mission.category ?? '', estimatedMin: mission.estimatedMin ?? 15,
    story: mission.story ?? '', briefing: mission.briefing ?? '', xpReward: mission.xpReward ?? 100, hintPenaltyPct: mission.hintPenaltyPct ?? 10, terminalScenario: mission.terminalScenario ?? '',
  });
  const [json, setJson] = useState({
    objectives: JSON.stringify(mission.objectives ?? ['Maqsad'], null, 2),
    stages: JSON.stringify(mission.stages ?? TEMPLATE_STAGES, null, 2),
    hints: JSON.stringify(mission.hints ?? ['1-maslahat', '2-maslahat', '3-maslahat'], null, 2),
    discoveries: JSON.stringify(mission.discoveries ?? [], null, 2),
  });
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const { toast } = useToast();
  const save = async () => {
    setErr(null);
    let parsed: Record<string, unknown>;
    try {
      parsed = Object.fromEntries(Object.entries(json).map(([k, v]) => [k, JSON.parse(v)]));
    } catch (e) {
      return setErr(`JSON xatosi: ${(e as Error).message}`);
    }
    setBusy(true);
    try {
      const body = { ...f, estimatedMin: Number(f.estimatedMin), xpReward: Number(f.xpReward), hintPenaltyPct: Number(f.hintPenaltyPct), terminalScenario: f.terminalScenario || null, ...parsed };
      await api(isNew ? `/missions/manage/campaigns/${campaignId}/missions` : `/missions/manage/missions/${mission.id}`, { method: isNew ? 'POST' : 'PATCH', body });
      toast('Missiya saqlandi', 'success');
      onSaved();
    } catch (e) {
      setErr(errMsg(e));
    } finally {
      setBusy(false);
    }
  };
  return (
    <Modal open onClose={onClose} title={isNew ? 'Yangi missiya' : mission.title} wide>
      <fieldset disabled={readOnly} className="max-h-[70vh] space-y-3 overflow-y-auto pr-1">
        <div className="grid gap-3 sm:grid-cols-2">
          <div><Label>Nomi</Label><Input value={f.title} onChange={(e) => setF({ ...f, title: e.target.value })} /></div>
          <div><Label>Kategoriya</Label><Input value={f.category} onChange={(e) => setF({ ...f, category: e.target.value })} /></div>
          <div><Label>Qiyinlik</Label><Select value={f.difficulty} onChange={(e) => setF({ ...f, difficulty: e.target.value })}><option value="EASY">Oson</option><option value="MEDIUM">O'rta</option><option value="COMPLEX">Murakkab</option></Select></div>
          <div><Label>Taxminiy vaqt (daq)</Label><Input type="number" min={5} max={240} value={f.estimatedMin} onChange={(e) => setF({ ...f, estimatedMin: e.target.value as any })} /></div>
          <div><Label hint={isAdmin ? '0–2000' : 'mentor uchun ≤300'}>XP mukofot</Label><Input type="number" min={0} max={isAdmin ? 2000 : 300} value={f.xpReward} onChange={(e) => setF({ ...f, xpReward: e.target.value as any })} /></div>
          <div><Label hint="0–30% (jami ≤50%)">Maslahat jarimasi</Label><Input type="number" min={0} max={30} value={f.hintPenaltyPct} onChange={(e) => setF({ ...f, hintPenaltyPct: e.target.value as any })} /></div>
        </div>
        <div><Label hint="faqat 'terminal' turidagi vazifalar uchun">Linux terminal ssenariysi</Label><Select value={f.terminalScenario} onChange={(e) => setF({ ...f, terminalScenario: e.target.value })}><option value="">Yo'q</option>{['gs-orientation', 'gs-log-hunter', 'gs-permissions', 'gs-persistence', 'gs-closure'].map((s) => <option key={s} value={s}>{s}</option>)}</Select></div>
        <div><Label>Hikoya</Label><Textarea rows={2} value={f.story} onChange={(e) => setF({ ...f, story: e.target.value })} /></div>
        <div><Label>Brifing</Label><Textarea rows={4} value={f.briefing} onChange={(e) => setF({ ...f, briefing: e.target.value })} /></div>
        {(['objectives', 'hints', 'discoveries', 'stages'] as const).map((k) => (
          <div key={k}>
            <Label hint={k === 'stages' ? "vazifa turlari: mcq, quiz, flag, log, code, evidence, config, defense, report — javob kalitlari faqat serverda saqlanadi" : 'JSON'}>
              {{ objectives: 'Maqsadlar', hints: 'Maslahatlar (ko\'pi bilan 3)', discoveries: 'Topilmalar (keyingi missiyaga o\'tadi)', stages: 'Bosqichlar va vazifalar' }[k]}
            </Label>
            <Textarea rows={k === 'stages' ? 14 : 4} value={json[k]} onChange={(e) => setJson({ ...json, [k]: e.target.value })} className="font-mono text-xs" spellCheck={false} />
          </div>
        ))}
      </fieldset>
      {err && <p className="mt-3 flex items-start gap-2 rounded-lg border border-rose-500/30 bg-rose-500/10 p-2.5 text-sm text-rose-200"><AlertTriangle className="mt-0.5 size-4 shrink-0" /> {err}</p>}
      {!readOnly && <div className="mt-4 flex justify-end"><Button loading={busy} onClick={save}>Saqlash</Button></div>}
    </Modal>
  );
}

// ---------------------------------------------------------------------------
function AssignTab({ c, reload }: { c: any; reload: () => void }) {
  const [groupId, setGroupId] = useState('');
  const [deadline, setDeadline] = useState('');
  const [busy, setBusy] = useState(false);
  const { toast } = useToast();
  const assign = async () => {
    setBusy(true);
    try {
      await api(`/missions/manage/campaigns/${c.id}/assign`, { method: 'POST', body: { groupId, deadline: deadline ? new Date(deadline).toISOString() : null } });
      toast('Kampaniya guruhga tayinlandi', 'success');
      setGroupId('');
      setDeadline('');
      reload();
    } catch (e) {
      toast(errMsg(e), 'error');
    } finally {
      setBusy(false);
    }
  };
  const remove = async (aid: string) => {
    try {
      await api(`/missions/manage/assignments/${aid}`, { method: 'DELETE' });
      toast('Tayinlov olib tashlandi', 'success');
      reload();
    } catch (e) {
      toast(errMsg(e), 'error');
    }
  };
  const mineIds = new Set(c.groups.map((g: any) => g.id));
  return (
    <div className="space-y-5">
      {c.status !== 'PUBLISHED' ? (
        <Card className="p-4 text-sm text-amber-200">Faqat nashr qilingan kampaniyani guruhga tayinlash mumkin.</Card>
      ) : !c.groups.length ? (
        <Card className="p-4 text-sm text-slate-400">Sizga biriktirilgan guruh yo'q.</Card>
      ) : (
        <Card className="flex flex-wrap items-end gap-3 p-4">
          <div className="min-w-48 flex-1"><Label>Guruh</Label><Select value={groupId} onChange={(e) => setGroupId(e.target.value)}><option value="">Tanlang</option>{c.groups.map((g: any) => <option key={g.id} value={g.id}>{g.name}</option>)}</Select></div>
          <div><Label hint="ixtiyoriy">Muddat</Label><Input type="datetime-local" value={deadline} onChange={(e) => setDeadline(e.target.value)} /></div>
          <Button loading={busy} disabled={!groupId} onClick={assign}><Send className="size-4" /> Tayinlash</Button>
        </Card>
      )}
      <div className="space-y-2">
        {!c.assignments.length && <Empty title="Hali tayinlanmagan" />}
        {c.assignments.map((a: any) => (
          <Card key={a.id} className="flex items-center justify-between gap-3 p-4">
            <div>
              <p className="font-semibold text-white">{a.group.name}</p>
              <p className="text-xs text-slate-500">{a.deadline ? `Muddat: ${fmtDate(a.deadline)}` : 'Muddatsiz'} · tayinlangan {fmtDate(a.createdAt)}</p>
            </div>
            {mineIds.has(a.group.id) && <Button size="sm" variant="ghost" onClick={() => remove(a.id)}><Trash2 className="size-4" /> Olib tashlash</Button>}
          </Card>
        ))}
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
function GroupFilter({ groups, value, onChange }: { groups: any[]; value: string; onChange: (v: string) => void }) {
  return (
    <Select value={value} onChange={(e) => onChange(e.target.value)} className="w-56">
      <option value="">Barcha talabalarim</option>
      {groups.map((g) => <option key={g.id} value={g.id}>{g.name}</option>)}
    </Select>
  );
}

function AnalyticsTab({ id, groups }: { id: string; groups: any[] }) {
  const [groupId, setGroupId] = useState('');
  const { data, loading, error } = useApi<any>(`/missions/manage/campaigns/${id}/analytics${groupId ? `?groupId=${groupId}` : ''}`, [groupId]);
  if (loading && !data) return <Spinner />;
  if (!data) return <p className="text-rose-300">{error}</p>;
  return (
    <div className="space-y-5">
      <GroupFilter groups={groups} value={groupId} onChange={setGroupId} />
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {data.missions.map((m: any) => (
          <Card key={m.id} className="space-y-2 p-4">
            <p className="text-sm font-semibold text-white">{m.order}. {m.title}</p>
            <div className="h-2 overflow-hidden rounded-full bg-white/5"><div className="h-full bg-emerald-400" style={{ width: `${m.completionRate}%` }} /></div>
            <p className="text-xs text-slate-400">Yakunlagan: {m.completed}/{data.students.length} ({m.completionRate}%) · boshlagan: {m.started}</p>
            <p className="text-xs text-slate-500">Muvaffaqiyat: {m.successRate === null ? '—' : `${m.successRate}%`} · o'rtacha maslahat: {m.avgHints}</p>
          </Card>
        ))}
      </div>

      <Card className="overflow-x-auto p-0">
        <table className="w-full text-left text-sm">
          <thead className="bg-white/5 text-xs uppercase tracking-wider text-slate-400">
            <tr><th className="p-3">Talaba</th><th className="p-3">Missiyalar</th><th className="p-3">Joriy</th><th className="p-3">XP</th><th className="p-3">Maslahat</th><th className="p-3">Muvaffaqiyat</th><th className="p-3">Hisobot</th></tr>
          </thead>
          <tbody>
            {!data.students.length && <tr><td colSpan={7} className="p-4 text-center text-slate-500">Talabalar yo'q</td></tr>}
            {data.students.map((s: any) => (
              <tr key={s.id} className={cn('border-t border-white/5', s.struggling.length && 'bg-rose-500/[0.04]')}>
                <td className="p-3 font-medium text-white">{s.username}{s.struggling.length > 0 && <AlertTriangle className="ml-1.5 inline size-3.5 text-rose-300" />}</td>
                <td className="p-3">{s.completed}/{s.total}</td>
                <td className="p-3 text-slate-400">{s.current ? `${s.current.order}. ${s.current.title}` : <span className="text-emerald-300">Yakunlagan</span>}</td>
                <td className="p-3">{s.xp}</td>
                <td className="p-3">{s.hints}</td>
                <td className="p-3">{s.successRate === null ? '—' : `${s.successRate}%`}</td>
                <td className="p-3">{s.report ? <Badge tone={s.report.status === 'REVIEWED' ? 'green' : 'amber'}>{s.report.status === 'REVIEWED' ? `Baholangan ${s.report.mentorScore}` : `Kutilmoqda (${s.report.totalScore})`}</Badge> : '—'}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </Card>

      <div className="grid gap-5 lg:grid-cols-2">
        <Card className="space-y-2 p-4">
          <p className="flex items-center gap-2 font-semibold text-white"><AlertTriangle className="size-4 text-rose-300" /> Qiynalayotgan talabalar</p>
          {!data.struggling.length && <p className="text-sm text-slate-500">Hozircha yo'q.</p>}
          {data.struggling.map((s: any) => <p key={s.id} className="text-sm text-slate-300"><b className="text-white">{s.username}</b>: {s.struggling.join(', ')}</p>)}
        </Card>
        <Card className="space-y-2 p-4">
          <p className="font-semibold text-white">Keng tarqalgan noto'g'ri javoblar</p>
          {!data.commonMistakes.length && <p className="text-sm text-slate-500">Hozircha ma'lumot yo'q.</p>}
          {data.commonMistakes.map((x: any, i: number) => (
            <div key={i} className="flex items-start justify-between gap-3 border-t border-white/5 pt-2 text-sm first:border-0 first:pt-0">
              <span><span className="text-xs text-slate-500">{x.mission} · {x.task}</span><span className="block text-slate-300">{x.answer}</span></span>
              <Badge tone="red">{x.count}×</Badge>
            </div>
          ))}
        </Card>
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
function ReportsTab({ id, groups }: { id: string; groups: any[] }) {
  const [groupId, setGroupId] = useState('');
  const { data, loading, error, reload } = useApi<any>(`/missions/manage/campaigns/${id}/analytics${groupId ? `?groupId=${groupId}` : ''}`, [groupId]);
  const [open, setOpen] = useState<string | null>(null);
  if (loading && !data) return <Spinner />;
  if (!data) return <p className="text-rose-300">{error}</p>;
  return (
    <div className="space-y-4">
      <GroupFilter groups={groups} value={groupId} onChange={setGroupId} />
      {!data.reports.length && <Empty title="Hali yakuniy hisobot topshirilmagan" />}
      {data.reports.map((r: any) => (
        <Card key={r.id} className="flex flex-wrap items-center justify-between gap-3 p-4">
          <div>
            <p className="font-semibold text-white">{r.username}</p>
            <p className="text-xs text-slate-500">Topshirilgan: {fmtDate(r.submittedAt)} · avtomatik ball {r.totalScore}/100</p>
          </div>
          <div className="flex items-center gap-2">
            {r.status === 'REVIEWED' ? <Badge tone="green"><CheckCircle2 className="size-3" /> {r.mentorScore}/100</Badge> : <Badge tone="amber">Baholash kutilmoqda</Badge>}
            <Button size="sm" variant="secondary" onClick={() => setOpen(r.id)}>{r.status === 'REVIEWED' ? "Ko'rish" : 'Baholash'}</Button>
          </div>
        </Card>
      ))}
      {open && <ReportReview id={open} onClose={() => setOpen(null)} onSaved={() => { setOpen(null); reload(); }} />}
    </div>
  );
}

function ReportReview({ id, onClose, onSaved }: { id: string; onClose: () => void; onSaved: () => void }) {
  const { data, loading, error } = useApi<any>(`/missions/manage/reports/${id}`, [id]);
  const [score, setScore] = useState<string>('');
  const [feedback, setFeedback] = useState('');
  const [busy, setBusy] = useState(false);
  const { toast } = useToast();
  const label = (list: any[] | undefined, x: string) => list?.find((o) => o.id === x)?.label ?? x;
  const submit = async () => {
    setBusy(true);
    try {
      await api(`/missions/manage/reports/${id}/review`, { method: 'POST', body: { mentorScore: Number(score), feedback } });
      toast('Baho saqlandi', 'success');
      onSaved();
    } catch (e) {
      toast(errMsg(e), 'error');
    } finally {
      setBusy(false);
    }
  };
  return (
    <Modal open onClose={onClose} title="Yakuniy hisobot" wide>
      {loading && !data ? <Spinner /> : !data ? <p className="text-rose-300">{error}</p> : (
        <div className="max-h-[75vh] space-y-4 overflow-y-auto pr-1 text-sm">
          <p className="text-slate-400"><b className="text-white">{data.username}</b> · {data.mission} · {fmtDate(data.submittedAt)}</p>
          <div className="rounded-lg border border-white/10 p-3">
            <p className="mb-2 font-semibold text-white">Avtomatik baholash: {data.totalScore}/100</p>
            {data.autoScore.map((c: any) => <p key={c.key} className="flex justify-between gap-3 text-slate-300"><span>{c.label} <span className="text-xs text-slate-500">— {c.feedback}</span></span><span className="font-mono">{c.score}/{c.max}</span></p>)}
          </div>
          <div className="space-y-1">
            <p><b className="text-slate-400">Sabab:</b> <span className="text-slate-200">{label(data.labels?.causes, data.content.cause)}</span></p>
            <p><b className="text-slate-400">Dalillar:</b> <span className="text-slate-200">{data.content.evidence.map((x: string) => label(data.labels?.evidence, x)).join('; ') || '—'}</span></p>
            <p><b className="text-slate-400">Xavflar:</b> <span className="text-slate-200">{Object.entries(data.content.risks).map(([k, v]) => `${data.labels?.risks.find((r: any) => r.key === k)?.label ?? k}: ${v}`).join('; ') || '—'}</span></p>
            <p><b className="text-slate-400">Tavsiyalar:</b> <span className="text-slate-200">{data.content.recommendations.map((x: string) => label(data.labels?.recommendations, x)).join('; ') || '—'}</span></p>
          </div>
          {(data.labels?.sections ?? []).map((s: any) => (
            <div key={s.key}><p className="font-semibold text-slate-300">{s.label}</p><p className="whitespace-pre-line rounded-lg bg-white/[0.03] p-2.5 text-slate-200">{data.content.sections[s.key] || '—'}</p></div>
          ))}
          {data.status === 'REVIEWED' ? (
            <div className="rounded-lg border border-emerald-500/30 bg-emerald-500/10 p-3"><p className="font-semibold text-emerald-200">Mentor bahosi: {data.mentorScore}/100</p><p className="mt-1 whitespace-pre-line text-slate-200">{data.feedback}</p></div>
          ) : (
            <div className="space-y-2 border-t border-white/10 pt-3">
              <div className="w-32"><Label>Baho (0–100)</Label><Input type="number" min={0} max={100} value={score} onChange={(e) => setScore(e.target.value)} /></div>
              <div><Label>Fikr-mulohaza</Label><Textarea rows={4} value={feedback} onChange={(e) => setFeedback(e.target.value)} maxLength={3000} /></div>
              <Button loading={busy} disabled={score === '' || Number(score) < 0 || Number(score) > 100 || feedback.trim().length < 3} onClick={submit}>Bahoni saqlash</Button>
            </div>
          )}
        </div>
      )}
    </Modal>
  );
}
