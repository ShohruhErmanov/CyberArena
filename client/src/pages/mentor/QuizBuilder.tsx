import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { ListChecks, Plus, Trash2, Pencil, Radio, CheckCircle2 } from 'lucide-react';
import { useApi } from '../../lib/hooks';
import { api, errMsg } from '../../lib/api';
import { Badge, Button, Card, Empty, Input, Label, PageHeader, Spinner, cn } from '../../components/ui';
import { OPTION_SHAPES } from '../../components/BattleBits';
import { useToast } from '../../components/Toaster';

type Q = { text: string; options: string[]; correctIndex: number; timeLimitSec: number; points: number };
const newQ = (): Q => ({ text: '', options: ['', '', '', ''], correctIndex: 0, timeLimitSec: 20, points: 1000 });

export default function QuizBuilder() {
  const { data, loading, reload } = useApi<any[]>('/quizzes');
  const [edit, setEdit] = useState<{ id?: string; title: string; description: string; questions: Q[] } | null>(null);
  const [busy, setBusy] = useState(false);
  const { toast } = useToast();
  const nav = useNavigate();

  const save = async () => {
    if (!edit) return;
    setBusy(true);
    const body = {
      title: edit.title,
      description: edit.description || undefined,
      questions: edit.questions.map((q) => {
        const opts = q.options.map((o, i) => ({ o: o.trim(), i })).filter((x) => x.o);
        return { text: q.text, options: opts.map((x) => x.o), correctIndex: Math.max(0, opts.findIndex((x) => x.i === q.correctIndex)), timeLimitSec: q.timeLimitSec, points: q.points };
      }),
    };
    try {
      await api(edit.id ? `/quizzes/${edit.id}` : '/quizzes', { method: edit.id ? 'PUT' : 'POST', body });
      toast('Viktorina saqlandi');
      setEdit(null);
      reload();
    } catch (e) {
      toast(errMsg(e), 'error');
    } finally {
      setBusy(false);
    }
  };
  const launch = async (quizId: string) => {
    try {
      const c = await api('/competitions', { method: 'POST', body: { quizId } });
      nav(`/mentor/competitions/${c.id}/host`);
    } catch (e) {
      toast(errMsg(e), 'error');
    }
  };
  const setQ = (i: number, patch: Partial<Q>) => setEdit((e) => e && { ...e, questions: e.questions.map((q, j) => (j === i ? { ...q, ...patch } : q)) });

  if (loading || !data) return <Spinner />;
  if (edit)
    return (
      <div className="mx-auto max-w-4xl space-y-4">
        <PageHeader icon={<ListChecks className="size-5" />} title={edit.id ? 'Viktorinani tahrirlash' : 'Yangi viktorina'} actions={<><Button variant="ghost" onClick={() => setEdit(null)}>Bekor qilish</Button><Button loading={busy} onClick={save}>Saqlash</Button></>} />
        <Card className="grid gap-4 sm:grid-cols-2">
          <div><Label>Nomi</Label><Input value={edit.title} onChange={(e) => setEdit({ ...edit, title: e.target.value })} /></div>
          <div><Label>Tavsif</Label><Input value={edit.description} onChange={(e) => setEdit({ ...edit, description: e.target.value })} /></div>
        </Card>
        {edit.questions.map((q, i) => (
          <Card key={i}>
            <div className="mb-3 flex items-center justify-between">
              <Badge tone="purple">{i + 1}-savol</Badge>
              <div className="flex items-center gap-2">
                <Input type="number" min={5} max={120} value={q.timeLimitSec} onChange={(e) => setQ(i, { timeLimitSec: Number(e.target.value) })} className="w-24" title="Soniya" />
                <span className="text-xs text-slate-500">soniya</span>
                <Button size="sm" variant="ghost" onClick={() => setEdit({ ...edit, questions: edit.questions.filter((_, j) => j !== i) })} disabled={edit.questions.length === 1}><Trash2 className="size-4" /></Button>
              </div>
            </div>
            <Input value={q.text} onChange={(e) => setQ(i, { text: e.target.value })} placeholder="Savol matni" className="mb-3 text-base font-semibold" />
            <div className="grid gap-2 sm:grid-cols-2">
              {q.options.map((o, j) => (
                <div key={j} className={cn('flex items-center gap-2 rounded-xl p-1.5 ring-1', q.correctIndex === j ? 'bg-mint-500/10 ring-mint-500/40' : 'ring-white/5')}>
                  <button type="button" onClick={() => setQ(i, { correctIndex: j })} className={cn('grid size-8 shrink-0 place-items-center rounded-lg text-sm cursor-pointer', q.correctIndex === j ? 'bg-mint-500 text-ink-950' : 'bg-ink-800 text-slate-400')} title="To'g'ri javob deb belgilash">
                    {q.correctIndex === j ? <CheckCircle2 className="size-4" /> : OPTION_SHAPES[j]}
                  </button>
                  <Input value={o} onChange={(e) => setQ(i, { options: q.options.map((x, k) => (k === j ? e.target.value : x)) })} placeholder={`${j + 1}-variant${j > 1 ? ' (ixtiyoriy)' : ''}`} />
                </div>
              ))}
            </div>
          </Card>
        ))}
        <Button variant="secondary" onClick={() => setEdit({ ...edit, questions: [...edit.questions, newQ()] })}><Plus className="size-4" /> Savol qo'shish</Button>
      </div>
    );

  return (
    <div>
      <PageHeader icon={<ListChecks className="size-5" />} title="Viktorina yaratish" subtitle="Kahoot uslubidagi viktorinalar tuzing va ularni jonli musobaqa sifatida boshlang." actions={<Button onClick={() => setEdit({ title: '', description: '', questions: [newQ()] })}><Plus className="size-4" /> Yangi viktorina</Button>} />
      {!data.length ? <Card><Empty icon={<ListChecks className="size-8" />} title="Hozircha viktorinalar yo'q" /></Card> : (
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {data.map((qz) => (
            <Card key={qz.id} hover>
              <h3 className="text-lg font-bold text-white">{qz.title}</h3>
              <p className="text-sm text-slate-400">{qz.description || 'Tavsif yo\'q'}</p>
              <div className="mt-3 flex flex-wrap gap-1.5">
                <Badge tone="purple">{qz.questions.length} ta savol</Badge>
                <Badge tone="slate">muallif: {qz.createdBy.username}</Badge>
                <Badge tone="slate">{qz._count.competitions} marta o'tkazilgan</Badge>
              </div>
              <div className="mt-4 flex gap-2">
                <Button size="sm" onClick={() => launch(qz.id)}><Radio className="size-3.5" /> Jonli boshlash</Button>
                <Button size="sm" variant="secondary" onClick={() => setEdit({ id: qz.id, title: qz.title, description: qz.description ?? '', questions: qz.questions.map((q: any) => ({ ...q, options: [...q.options, '', '', ''].slice(0, 4) })) })}><Pencil className="size-3.5" /> Tahrirlash</Button>
                <Button size="sm" variant="ghost" onClick={async () => { if (!confirm('Viktorinani o\'chirasizmi?')) return; await api(`/quizzes/${qz.id}`, { method: 'DELETE' }); reload(); }}><Trash2 className="size-3.5" /></Button>
              </div>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}
