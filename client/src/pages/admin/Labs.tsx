import { Server, Power, Square, ShieldCheck } from 'lucide-react';
import { useApi } from '../../lib/hooks';
import { api, errMsg } from '../../lib/api';
import { Badge, Button, Card, DiffBadge, PageHeader, Spinner, fmtDate, SESSION_LABEL } from '../../components/ui';
import { LabIcon } from '../../components/icons';
import { useToast } from '../../components/Toaster';

export default function AdminLabs() {
  const labs = useApi<any[]>('/labs');
  const sessions = useApi<any[]>('/admin/lab-sessions');
  const { toast } = useToast();
  const run = async (fn: () => Promise<unknown>, msg: string) => {
    try {
      await fn();
      toast(msg);
      labs.reload();
      sessions.reload();
    } catch (e) {
      toast(errMsg(e), 'error');
    }
  };
  if (!labs.data) return <Spinner />;
  return (
    <div className="space-y-6">
      <PageHeader icon={<Server className="size-5" />} title="Laboratoriyalar" subtitle="Lab loyihalarini yoqing yoki o'chiring va ishlayotgan muhitlarni to'xtating." />
      <Card className="flex items-start gap-3 ring-1 ring-mint-500/20">
        <ShieldCheck className="mt-0.5 size-5 text-mint-400" />
        <p className="text-sm text-slate-300">Har bir sessiya internetga chiqishi yo'q ichki tarmoqdagi alohida konteynerda ishlaydi: CPU/RAM/jarayonlar soni cheklangan, fayl tizimi faqat o'qish uchun, barcha Linux imtiyozlari olib tashlangan. Sessiyalar vaqti tugaganda avtomatik o'chadi va faqat autentifikatsiyali lab shlyuzi orqali ochiladi.</p>
      </Card>
      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
        {labs.data.map((l) => (
          <Card key={l.id} className={l.isActive ? '' : 'opacity-60'}>
            <div className="flex items-start justify-between">
              <div className="flex items-center gap-3">
                <div className="grid size-10 place-items-center rounded-xl bg-brand-500/15 text-brand-300"><LabIcon slug={l.slug} className="size-5" /></div>
                <div><p className="font-bold text-white">{l.name}</p><p className="text-xs text-slate-500">{l.tagline}</p></div>
              </div>
              <DiffBadge d={l.difficulty} />
            </div>
            <p className="mt-3 text-xs text-slate-400">{l.challengeCount} ta topshiriq · {l.totalXp} XP</p>
            <div className="mt-4 flex items-center justify-between">
              <Badge tone={l.isActive ? 'green' : 'red'}>{l.isActive ? 'Yoqilgan' : 'O\'chirilgan'}</Badge>
              <Button size="sm" variant={l.isActive ? 'danger' : 'success'} onClick={() => run(() => api(`/admin/labs/${l.id}`, { method: 'PATCH', body: { isActive: !l.isActive } }), l.isActive ? 'Lab o\'chirildi' : 'Lab yoqildi')}>
                <Power className="size-3.5" /> {l.isActive ? 'O\'chirish' : 'Yoqish'}
              </Button>
            </div>
          </Card>
        ))}
      </div>
      <Card className="overflow-x-auto p-0">
        <h3 className="px-5 pt-5 font-semibold text-white">Lab sessiyalari</h3>
        <table className="mt-3 w-full min-w-[720px] text-sm">
          <thead><tr className="border-b border-white/5 text-left text-[11px] uppercase tracking-wider text-slate-500"><th className="px-5 py-3">Talaba</th><th>Lab</th><th>Drayver</th><th>Holat</th><th>Boshlangan</th><th>Tugaydi</th><th className="px-5 text-right">Amal</th></tr></thead>
          <tbody>
            {sessions.data?.map((s) => (
              <tr key={s.id} className="border-b border-white/5 last:border-0">
                <td className="px-5 py-2.5 text-white">{s.user.username}</td>
                <td className="text-slate-300">{s.project.name}</td>
                <td><Badge tone="slate">{s.driver}</Badge></td>
                <td><Badge tone={s.status === 'RUNNING' ? 'green' : s.status === 'FAILED' ? 'red' : 'slate'}>{SESSION_LABEL[s.status]}</Badge></td>
                <td className="text-xs text-slate-400">{fmtDate(s.createdAt)}</td>
                <td className="text-xs text-slate-400">{fmtDate(s.expiresAt)}</td>
                <td className="px-5 text-right">{s.status === 'RUNNING' && <Button size="sm" variant="danger" onClick={() => run(() => api(`/admin/lab-sessions/${s.id}`, { method: 'DELETE' }), 'Sessiya to\'xtatildi')}><Square className="size-3.5" /> To'xtatish</Button>}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </Card>
    </div>
  );
}
