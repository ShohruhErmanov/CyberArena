import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Target, Plus, Users, Layers } from 'lucide-react';
import { useApi } from '../../lib/hooks';
import { api, errMsg } from '../../lib/api';
import { useAuth } from '../../lib/auth';
import { Badge, Button, Card, Empty, Input, Label, Modal, PageHeader, Spinner, Textarea } from '../../components/ui';
import { useToast } from '../../components/Toaster';

export const CSTATUS: Record<string, { label: string; tone: string }> = {
  DRAFT: { label: 'Qoralama', tone: 'slate' },
  REVIEW: { label: "Ko'rib chiqishda", tone: 'amber' },
  PUBLISHED: { label: 'Nashr qilingan', tone: 'green' },
  ARCHIVED: { label: 'Arxivlangan', tone: 'red' },
};

export default function MissionManage() {
  const { data, loading, error, reload } = useApi<any>('/missions/manage/campaigns');
  const { me } = useAuth();
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState({ title: '', tagline: '', story: '' });
  const [busy, setBusy] = useState(false);
  const { toast } = useToast();
  const nav = useNavigate();
  if (loading && !data) return <Spinner />;
  if (!data) return <p className="text-rose-300">{error}</p>;

  const create = async () => {
    setBusy(true);
    try {
      const c = await api<any>('/missions/manage/campaigns', { method: 'POST', body: form });
      toast('Qoralama yaratildi', 'success');
      reload();
      nav(`/missions/manage/${c.id}`);
    } catch (e) {
      toast(errMsg(e), 'error');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-6">
      <PageHeader
        icon={<Target className="size-5" />}
        title="Missiyalar boshqaruvi"
        subtitle={me?.user.role === 'ADMIN' ? "Kampaniyalarni yaratish, ko'rib chiqish, nashr qilish va arxivlash" : "Kampaniyalarni guruhlaringizga tayinlash, natijalarni kuzatish va hisobotlarni baholash"}
        actions={<Button onClick={() => setOpen(true)}><Plus className="size-4" /> Yangi kampaniya</Button>}
      />
      <Card className="p-4 text-sm text-slate-400">
        Hayot sikli: <Badge tone="slate">Qoralama</Badge> → <Badge tone="amber">Ko'rib chiqishda</Badge> → <Badge tone="green">Nashr qilingan</Badge> → <Badge tone="red">Arxivlangan</Badge>.
        {' '}Mentorlar o'z qoralamalarini yaratib, ko'rib chiqishga yuboradi; nashr va arxivlashni admin bajaradi. Faqat nashr qilingan kampaniya talabalarga ko'rinadi va guruhga tayinlanadi.
      </Card>
      {!data.campaigns.length && <Empty title="Kampaniyalar yo'q" />}
      <div className="grid gap-4 md:grid-cols-2">
        {data.campaigns.map((c: any) => (
          <Link key={c.id} to={`/missions/manage/${c.id}`}>
            <Card hover className="h-full space-y-2 p-5">
              <div className="flex items-start justify-between gap-2">
                <h3 className="text-lg font-bold text-white">{c.title}</h3>
                <Badge tone={CSTATUS[c.status].tone}>{CSTATUS[c.status].label}</Badge>
              </div>
              <p className="text-sm text-slate-400">{c.tagline || '—'}</p>
              <div className="flex flex-wrap gap-x-4 text-xs text-slate-500">
                <span className="inline-flex items-center gap-1"><Layers className="size-3" /> {c.missions} missiya</span>
                <span className="inline-flex items-center gap-1"><Users className="size-3" /> {c.assignments} guruhga tayinlangan</span>
                <span>Muallif: {c.owner ?? 'Platforma'}{c.mine ? ' (siz)' : ''}</span>
              </div>
            </Card>
          </Link>
        ))}
      </div>
      <Modal open={open} onClose={() => setOpen(false)} title="Yangi kampaniya (qoralama)">
        <div className="space-y-3">
          <div><Label>Nomi</Label><Input value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} maxLength={160} /></div>
          <div><Label>Qisqa tavsif</Label><Input value={form.tagline} onChange={(e) => setForm({ ...form, tagline: e.target.value })} maxLength={240} /></div>
          <div><Label hint="kamida 10 belgi">Hikoya</Label><Textarea rows={5} value={form.story} onChange={(e) => setForm({ ...form, story: e.target.value })} maxLength={5000} /></div>
          <Button loading={busy} disabled={form.title.trim().length < 3 || form.story.trim().length < 10} onClick={create}>Yaratish</Button>
        </div>
      </Modal>
    </div>
  );
}
