import { useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { ArrowLeft, Play, Target, StickyNote, ListOrdered, Lock, ExternalLink } from 'lucide-react';
import { useApi } from '../../lib/hooks';
import { api, errMsg } from '../../lib/api';
import { Button, Card, Select, Spinner } from '../../components/ui';
import { CompareView } from '../../components/sqllab/CodeView';
import { useToast } from '../../components/Toaster';
import { LabStatus } from './TeacherLabs';

export default function TeacherLabDetail() {
  const { key } = useParams();
  const nav = useNavigate();
  const { toast } = useToast();
  const { data: l, loading, error } = useApi<any>(`/teacher-labs/${key}`, [key]);
  const { data: list } = useApi<any>('/teacher-labs');
  const [groupId, setGroupId] = useState('');
  const [busy, setBusy] = useState(false);
  if (loading && !l) return <Spinner />;
  if (!l) return <p className="text-rose-300">{error}</p>;
  const active = list?.labs.find((x: any) => x.key === l.key)?.activeSessionId;

  const launch = async () => {
    setBusy(true);
    try {
      const s = await api<any>(`/teacher-labs/${l.key}/launch`, { method: 'POST', body: { groupId: groupId || null } });
      nav(`/teacher/labs/session/${s.id}`);
    } catch (e) {
      toast(errMsg(e), 'error');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-5">
      <Link to="/teacher/labs" className="inline-flex items-center gap-1 text-sm text-slate-400 hover:text-white"><ArrowLeft className="size-4" /> O'qituvchi labolari</Link>
      <Card className="relative overflow-hidden p-6">
        <div className="absolute -right-12 -top-12 size-48 rounded-full bg-amber-500/10 blur-3xl" />
        <div className="relative flex flex-wrap items-start gap-4">
          <div className="min-w-0 flex-1">
            <p className="text-xs font-semibold uppercase tracking-wider text-amber-300">O'qituvchi labi · {l.category} · OWASP {l.owasp}</p>
            <h1 className="mt-1 text-2xl font-extrabold text-white">{l.title}</h1>
            <p className="mt-1 max-w-3xl text-sm text-slate-300">{l.summary}</p>
          </div>
          <LabStatus l={l} />
        </div>
        {l.available && l.enabled ? (
          <div className="relative mt-5 flex flex-wrap items-end gap-3">
            {list?.groups?.length > 0 && (
              <label className="text-xs text-slate-400">
                Guruh (ixtiyoriy)
                <Select value={groupId} onChange={(e) => setGroupId(e.target.value)} className="mt-1 min-w-48">
                  <option value="">— guruhsiz —</option>
                  {list.groups.map((g: any) => <option key={g.id} value={g.id}>{g.name}</option>)}
                </Select>
              </label>
            )}
            <Button onClick={launch} loading={busy}><Play className="size-4" /> {active ? 'Yangi namoyish boshlash' : 'Namoyishni boshlash'}</Button>
            {active && <Link to={`/teacher/labs/session/${active}`} className="text-sm font-semibold text-amber-300 underline">Faol namoyishga qaytish</Link>}
            {l.studentLab && <Link to={l.studentLab} className="inline-flex items-center gap-1 text-sm text-slate-400 hover:text-white"><ExternalLink className="size-3.5" /> Talabalar labi</Link>}
          </div>
        ) : (
          <p className="relative mt-4 flex items-center gap-2 text-sm text-slate-400"><Lock className="size-4" />{l.available ? "Admin bu labni o'chirgan." : "Bu lab hali tayyor emas — namoyish dvigateli ishlab chiqilmoqda."}</p>
        )}
      </Card>

      {!l.available && l.planned?.length > 0 && (
        <Card>
          <h3 className="mb-2 font-semibold text-white">Rejalashtirilgan imkoniyatlar</h3>
          <ul className="space-y-1 text-sm text-slate-300">{l.planned.map((p: string) => <li key={p}>• {p}</li>)}</ul>
        </Card>
      )}

      {l.available && (
        <div className="grid gap-5 lg:grid-cols-2">
          <Card>
            <h3 className="mb-3 flex items-center gap-2 font-semibold text-white"><Target className="size-4 text-brand-400" /> Dars maqsadlari</h3>
            <ul className="space-y-1.5 text-sm text-slate-300">{l.objectives.map((o: string) => <li key={o}>• {o}</li>)}</ul>
            <h3 className="mb-3 mt-5 flex items-center gap-2 font-semibold text-white"><StickyNote className="size-4 text-amber-300" /> O'qituvchi uchun eslatmalar</h3>
            <ul className="space-y-1.5 text-sm text-slate-300">{l.notes.map((o: string) => <li key={o}>• {o}</li>)}</ul>
          </Card>
          <Card>
            <h3 className="mb-3 flex items-center gap-2 font-semibold text-white"><ListOrdered className="size-4 text-mint-400" /> Namoyish bosqichlari</h3>
            <ol className="space-y-2">
              {l.steps.map((s: any, i: number) => (
                <li key={i} className="rounded-xl bg-ink-900/50 px-3 py-2 ring-1 ring-white/5">
                  <p className="text-sm font-semibold text-white">{i + 1}. {s.title}</p>
                  <p className="text-xs text-slate-400">{s.teacher}</p>
                </li>
              ))}
            </ol>
          </Card>
          {l.code && (
            <Card className="lg:col-span-2">
              <h3 className="mb-3 font-semibold text-white">Kod inspektori</h3>
              <CompareView vulnerable={l.code.vulnerable} secure={l.code.secure} />
            </Card>
          )}
        </div>
      )}
    </div>
  );
}
