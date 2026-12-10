import { useState, type FormEvent } from 'react';
import { UsersRound, Plus, Trash2, UserPlus, X } from 'lucide-react';
import { useApi } from '../../lib/hooks';
import { api, errMsg } from '../../lib/api';
import { Avatar, Button, Card, Empty, Input, PageHeader, Select, Spinner } from '../../components/ui';
import { useToast } from '../../components/Toaster';

export default function Groups() {
  const groups = useApi<any[]>('/users/groups');
  const students = useApi<any[]>('/users/students');
  const [name, setName] = useState('');
  const [adding, setAdding] = useState<Record<string, string>>({});
  const { toast } = useToast();

  const run = async (fn: () => Promise<unknown>, msg: string) => {
    try {
      await fn();
      toast(msg);
      groups.reload();
      students.reload();
    } catch (e) {
      toast(errMsg(e), 'error');
    }
  };
  const create = (e: FormEvent) => {
    e.preventDefault();
    run(() => api('/users/groups', { method: 'POST', body: { name } }), 'Guruh yaratildi').then(() => setName(''));
  };

  if (!groups.data || !students.data) return <Spinner />;
  return (
    <div>
      <PageHeader icon={<UsersRound className="size-5" />} title="Guruhlar" subtitle="Guruh reytingi uchun talabalarni guruhlarga ajrating." />
      <Card className="mb-6">
        <form onSubmit={create} className="flex flex-wrap gap-2">
          <Input className="max-w-xs" placeholder="Yangi guruh nomi" value={name} onChange={(e) => setName(e.target.value)} required minLength={2} />
          <Button type="submit"><Plus className="size-4" /> Guruh yaratish</Button>
        </form>
      </Card>
      {!groups.data.length ? <Card><Empty icon={<UsersRound className="size-8" />} title="Hozircha guruhlar yo'q" /></Card> : (
        <div className="grid gap-5 md:grid-cols-2 xl:grid-cols-3">
          {groups.data.map((g) => {
            const members = g.members.filter((m: any) => m.role === 'STUDENT');
            const available = students.data!.filter((s) => s.group?.id !== g.id);
            return (
              <Card key={g.id}>
                <div className="flex items-start justify-between">
                  <div>
                    <h3 className="text-lg font-bold text-white">{g.name}</h3>
                    <p className="text-xs text-slate-500">Mentor: {g.mentor?.username ?? '—'} · {members.length} ta talaba</p>
                  </div>
                  <button onClick={() => confirm(`${g.name} guruhini o\'chirasizmi?`) && run(() => api(`/users/groups/${g.id}`, { method: 'DELETE' }), 'Guruh o\'chirildi')} className="rounded-lg p-1.5 text-slate-500 hover:bg-rose-500/10 hover:text-rose-300 cursor-pointer" aria-label="Guruhni o'chirish">
                    <Trash2 className="size-4" />
                  </button>
                </div>
                <div className="mt-4 space-y-1.5">
                  {members.map((m: any) => (
                    <div key={m.id} className="flex items-center gap-2 rounded-lg bg-ink-900/50 px-2.5 py-1.5">
                      <Avatar name={m.username} size={24} />
                      <span className="flex-1 text-sm text-slate-200">{m.username}</span>
                      <button onClick={() => run(() => api(`/users/groups/${g.id}`, { method: 'PATCH', body: { removeUserIds: [m.id] } }), 'Olib tashlandi')} className="text-slate-500 hover:text-rose-300 cursor-pointer" aria-label="Olib tashlash"><X className="size-4" /></button>
                    </div>
                  ))}
                </div>
                <div className="mt-3 flex gap-2">
                  <Select value={adding[g.id] ?? ''} onChange={(e) => setAdding({ ...adding, [g.id]: e.target.value })}>
                    <option value="">Talaba qo'shish…</option>
                    {available.map((s) => <option key={s.id} value={s.id}>{s.username}{s.group ? ` (${s.group.name} guruhida)` : ''}</option>)}
                  </Select>
                  <Button size="sm" variant="secondary" disabled={!adding[g.id]} onClick={() => run(() => api(`/users/groups/${g.id}`, { method: 'PATCH', body: { addUserIds: [adding[g.id]] } }), 'Talaba qo\'shildi').then(() => setAdding({ ...adding, [g.id]: '' }))}>
                    <UserPlus className="size-4" />
                  </Button>
                </div>
              </Card>
            );
          })}
        </div>
      )}
    </div>
  );
}
