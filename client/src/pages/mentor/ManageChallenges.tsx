import { useState, type FormEvent } from 'react';
import { Puzzle, Plus, Archive, Pencil } from 'lucide-react';
import { useApi } from '../../lib/hooks';
import { api, errMsg } from '../../lib/api';
import { Badge, Button, Card, DiffBadge, Input, Label, Modal, PageHeader, Select, Spinner, Textarea, DIFF_LABEL, CH_STATUS_LABEL } from '../../components/ui';
import { useToast } from '../../components/Toaster';

const XP: Record<string, number> = { BEGINNER: 100, EASY: 150, MEDIUM: 300, HARD: 500, EXPERT: 800, ELITE: 1200 };
const blank = { id: '', title: '', description: '', category: '', difficulty: 'EASY', timeLimitMin: 60, hints: '', flag: '', projectId: '', status: 'VERIFIED', learningObjective: '', remediation: '', flagType: 'STATIC' };

export default function ManageChallenges() {
  const { data, loading, reload } = useApi<any[]>('/challenges');
  const labs = useApi<any[]>('/labs');
  const [form, setForm] = useState<typeof blank | null>(null);
  const [busy, setBusy] = useState(false);
  const { toast } = useToast();

  const save = async (e: FormEvent) => {
    e.preventDefault();
    if (!form) return;
    setBusy(true);
    const body: any = {
      title: form.title,
      description: form.description,
      category: form.category,
      difficulty: form.difficulty,
      timeLimitMin: Number(form.timeLimitMin),
      hints: form.hints.split('\n').map((h) => h.trim()).filter(Boolean),
      projectId: form.projectId || null,
      status: form.status,
      learningObjective: form.learningObjective || undefined,
      remediation: form.remediation || undefined,
    };
    if (form.flag) body.flag = form.flag;
    try {
      if (form.id) await api(`/challenges/${form.id}`, { method: 'PATCH', body });
      else await api('/challenges', { method: 'POST', body });
      toast(form.id ? 'Topshiriq yangilandi' : 'Topshiriq yaratildi');
      setForm(null);
      reload();
    } catch (e) {
      toast(errMsg(e), 'error');
    } finally {
      setBusy(false);
    }
  };

  if (loading || !data) return <Spinner />;
  return (
    <div>
      <PageHeader icon={<Puzzle className="size-5" />} title="Topshiriqlarni boshqarish" subtitle="XP qiyinlik darajasiga qarab belgilanadi. Lab topshiriqlarida har bir talabaga alohida flag beriladi." actions={<Button onClick={() => setForm({ ...blank })}><Plus className="size-4" /> Yangi topshiriq</Button>} />
      <Card className="overflow-x-auto p-0">
        <table className="w-full min-w-[820px] text-sm">
          <thead>
            <tr className="border-b border-white/5 text-left text-[11px] uppercase tracking-wider text-slate-500">
              <th className="px-5 py-3">Topshiriq</th><th>Lab</th><th>Qiyinlik</th><th>Flag</th><th>Holat</th><th className="text-right">Yechimlar</th><th className="px-5 text-right">Amallar</th>
            </tr>
          </thead>
          <tbody>
            {data.map((c) => (
              <tr key={c.id} className="border-b border-white/5 last:border-0 hover:bg-white/[0.02]">
                <td className="px-5 py-3"><p className="font-semibold text-white">{c.title}</p><p className="text-xs text-slate-500">{c.category} · {c.xpReward} XP · {c.timeLimitMin} daq</p></td>
                <td className="text-slate-300">{c.project?.name ?? '—'}</td>
                <td><DiffBadge d={c.difficulty} /></td>
                <td><Badge tone={c.flagType === 'DYNAMIC' ? 'purple' : 'slate'}>{c.flagType === 'DYNAMIC' ? 'Dinamik' : 'Statik'}</Badge></td>
                <td><Badge tone={c.status === 'VERIFIED' ? 'green' : 'amber'}>{CH_STATUS_LABEL[c.status]}</Badge></td>
                <td className="text-right tabular-nums">{c.solves}</td>
                <td className="px-5 text-right">
                  <div className="flex justify-end gap-1">
                    <Button size="sm" variant="ghost" onClick={() => setForm({ ...blank, ...c, projectId: c.projectId ?? '', hints: c.hints.join('\n'), flag: '', learningObjective: c.learningObjective ?? '', remediation: c.remediation ?? '' })}><Pencil className="size-3.5" /></Button>
                    <Button size="sm" variant="ghost" onClick={async () => { if (!confirm('Topshiriqni arxivlaysizmi?')) return; await api(`/challenges/${c.id}`, { method: 'DELETE' }); toast('Arxivlandi', 'info'); reload(); }}><Archive className="size-3.5" /></Button>
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </Card>

      <Modal open={!!form} onClose={() => setForm(null)} title={form?.id ? 'Topshiriqni tahrirlash' : 'Yangi topshiriq'} wide>
        {form && (
          <form onSubmit={save} className="grid gap-4 sm:grid-cols-2">
            <div className="sm:col-span-2"><Label>Nomi</Label><Input value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} required minLength={3} /></div>
            <div className="sm:col-span-2"><Label>Tavsif</Label><Textarea value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} required minLength={10} /></div>
            <div><Label>Toifa</Label><Input value={form.category} onChange={(e) => setForm({ ...form, category: e.target.value })} required placeholder="masalan: Kriptografiya" /></div>
            <div><Label hint={`${XP[form.difficulty]} XP`}>Qiyinlik</Label><Select value={form.difficulty} onChange={(e) => setForm({ ...form, difficulty: e.target.value })}>{Object.keys(XP).map((d) => <option key={d} value={d}>{DIFF_LABEL[d]}</option>)}</Select></div>
            <div><Label>Vaqt chegarasi (daqiqa)</Label><Input type="number" min={5} max={600} value={form.timeLimitMin} onChange={(e) => setForm({ ...form, timeLimitMin: Number(e.target.value) })} /></div>
            <div><Label>Bog'langan lab</Label><Select value={form.projectId} onChange={(e) => setForm({ ...form, projectId: e.target.value })}><option value="">Mustaqil</option>{labs.data?.map((l) => <option key={l.id} value={l.id}>{l.name}</option>)}</Select></div>
            {form.flagType !== 'DYNAMIC' && (
              <div><Label hint={form.id ? 'o\'zgartirmaslik uchun bo\'sh qoldiring' : 'xesh ko\'rinishida saqlanadi'}>Yakuniy flag</Label><Input value={form.flag} onChange={(e) => setForm({ ...form, flag: e.target.value })} required={!form.id} placeholder="CA{...}" className="font-mono" /></div>
            )}
            <div><Label>Tasdiqlash holati</Label><Select value={form.status} onChange={(e) => setForm({ ...form, status: e.target.value })}><option value="DRAFT">Qoralama</option><option value="VERIFIED">Tasdiqlangan</option><option value="ARCHIVED">Arxivlangan</option></Select></div>
            <div className="sm:col-span-2"><Label hint="har qatorda bittadan">Maslahatlar</Label><Textarea value={form.hints} onChange={(e) => setForm({ ...form, hints: e.target.value })} className="min-h-20" /></div>
            <div><Label>O'quv maqsadi</Label><Textarea value={form.learningObjective} onChange={(e) => setForm({ ...form, learningObjective: e.target.value })} className="min-h-16" /></div>
            <div><Label>Tuzatish usuli</Label><Textarea value={form.remediation} onChange={(e) => setForm({ ...form, remediation: e.target.value })} className="min-h-16" /></div>
            <div className="flex justify-end gap-2 sm:col-span-2"><Button type="button" variant="ghost" onClick={() => setForm(null)}>Bekor qilish</Button><Button type="submit" loading={busy}>Saqlash</Button></div>
          </form>
        )}
      </Modal>
    </div>
  );
}
