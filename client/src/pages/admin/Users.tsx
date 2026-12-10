import { useState, type FormEvent } from 'react';
import { Users, UserPlus, Search, Sparkles, KeyRound, Copy, Check } from 'lucide-react';
import { useApi } from '../../lib/hooks';
import { useAuth } from '../../lib/auth';
import { api, errMsg } from '../../lib/api';
import { Avatar, Badge, Button, Card, Input, Label, Modal, PageHeader, Select, Spinner, fmtDate } from '../../components/ui';
import { useToast } from '../../components/Toaster';

export default function AdminUsers() {
  const { me } = useAuth();
  const { data, loading, reload } = useApi<any[]>('/users/admin/users');
  const groups = useApi<any[]>('/users/groups');
  const [q, setQ] = useState('');
  const [role, setRole] = useState('');
  const [create, setCreate] = useState(false);
  const [xpUser, setXpUser] = useState<any>(null);
  const [resetUser, setResetUser] = useState<any>(null);
  const [newPw, setNewPw] = useState('');
  const [result, setResult] = useState<{ username: string; temporaryPassword: string } | null>(null);
  const [copied, setCopied] = useState(false);
  const [busy, setBusy] = useState(false);
  const [f, setF] = useState({ email: '', username: '', password: '', role: 'STUDENT', groupId: '' });
  const [xp, setXp] = useState({ amount: 50, reason: '' });
  const { toast } = useToast();

  const patch = async (id: string, body: object, msg: string) => {
    try {
      await api(`/users/admin/users/${id}`, { method: 'PATCH', body });
      toast(msg);
      reload();
    } catch (e) {
      toast(errMsg(e), 'error');
    }
  };
  const submit = async (e: FormEvent) => {
    e.preventDefault();
    try {
      await api('/users/admin/users', { method: 'POST', body: { ...f, groupId: f.groupId || null } });
      toast('Foydalanuvchi yaratildi');
      setCreate(false);
      setF({ email: '', username: '', password: '', role: 'STUDENT', groupId: '' });
      reload();
    } catch (e) {
      toast(errMsg(e), 'error');
    }
  };
  const adjust = async (e: FormEvent) => {
    e.preventDefault();
    try {
      await api(`/users/admin/users/${xpUser.id}/xp`, { method: 'POST', body: xp });
      toast('XP o\'zgartirildi');
      setXpUser(null);
      reload();
    } catch (e) {
      toast(errMsg(e), 'error');
    }
  };

  if (loading || !data) return <Spinner />;
  const list = data.filter((u) => (!q || `${u.username} ${u.email}`.toLowerCase().includes(q.toLowerCase())) && (!role || u.role === role));
  return (
    <div>
      <PageHeader icon={<Users className="size-5" />} title="Foydalanuvchilar" subtitle="Akkauntlar, rollar, mentorlar va kirish huquqlarini boshqaring." actions={<Button onClick={() => setCreate(true)}><UserPlus className="size-4" /> Yangi foydalanuvchi</Button>} />
      <div className="mb-4 flex flex-wrap gap-3">
        <div className="relative w-64"><Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-slate-500" /><Input className="pl-9" placeholder="Qidirish…" value={q} onChange={(e) => setQ(e.target.value)} /></div>
        <Select className="w-44" value={role} onChange={(e) => setRole(e.target.value)}><option value="">Barcha rollar</option><option value="ADMIN">Admin</option><option value="MENTOR">Mentor</option><option value="STUDENT">Talaba</option></Select>
      </div>
      <Card className="overflow-x-auto p-0">
        <table className="w-full min-w-[900px] text-sm">
          <thead><tr className="border-b border-white/5 text-left text-[11px] uppercase tracking-wider text-slate-500"><th className="px-5 py-3">Foydalanuvchi</th><th>Rol</th><th>Guruh</th><th className="text-right">XP</th><th>Holat</th><th>So'nggi kirish</th><th className="px-5 text-right">Amallar</th></tr></thead>
          <tbody>
            {list.map((u) => (
              <tr key={u.id} className="border-b border-white/5 last:border-0">
                <td className="px-5 py-3"><div className="flex items-center gap-2.5"><Avatar name={u.username} src={u.avatar} size={32} /><div><p className="font-semibold text-white">{u.username}</p><p className="text-xs text-slate-500">{u.email}</p></div></div></td>
                <td>
                  <Select className="w-32 py-1.5 text-xs" value={u.role} disabled={u.id === me?.user.id} onChange={(e) => patch(u.id, { role: e.target.value }, 'Rol yangilandi')}>
                    <option value="ADMIN">Admin</option><option value="MENTOR">Mentor</option><option value="STUDENT">Talaba</option>
                  </Select>
                </td>
                <td>
                  <Select className="w-40 py-1.5 text-xs" value={u.groupId ?? ''} onChange={(e) => patch(u.id, { groupId: e.target.value || null }, 'Guruh yangilandi')}>
                    <option value="">—</option>
                    {groups.data?.map((g) => <option key={g.id} value={g.id}>{g.name}</option>)}
                  </Select>
                </td>
                <td className="text-right tabular-nums text-brand-300">{u.profile?.xp ?? 0}</td>
                <td className="pl-4"><Badge tone={u.isActive ? 'green' : 'red'}>{u.isActive ? 'Faol' : 'Bloklangan'}</Badge></td>
                <td className="text-xs text-slate-400">{u.lastLoginAt ? fmtDate(u.lastLoginAt) : 'hech qachon'}</td>
                <td className="px-5 text-right">
                  <div className="flex justify-end gap-1">
                    {u.role === 'STUDENT' && <Button size="sm" variant="ghost" onClick={() => { setXpUser(u); setXp({ amount: 50, reason: '' }); }} title="XP ni o'zgartirish"><Sparkles className="size-3.5" /></Button>}
                    {u.id !== me?.user.id && <Button size="sm" variant="ghost" onClick={() => { setResetUser(u); setNewPw(''); setResult(null); setCopied(false); }} title="Parolni tiklash"><KeyRound className="size-3.5" /></Button>}
                    {u.id !== me?.user.id && (
                      <Button size="sm" variant={u.isActive ? 'ghost' : 'secondary'} onClick={() => patch(u.id, { isActive: !u.isActive }, u.isActive ? 'Foydalanuvchi bloklandi' : 'Foydalanuvchi faollashtirildi')}>{u.isActive ? 'Bloklash' : 'Faollashtirish'}</Button>
                    )}
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </Card>
      <Modal open={create} onClose={() => setCreate(false)} title="Foydalanuvchi yaratish">
        <form onSubmit={submit} className="space-y-3">
          <div><Label>Email</Label><Input type="email" value={f.email} onChange={(e) => setF({ ...f, email: e.target.value })} required /></div>
          <div><Label>Foydalanuvchi nomi</Label><Input value={f.username} onChange={(e) => setF({ ...f, username: e.target.value })} required pattern="[a-zA-Z0-9_]{3,24}" /></div>
          <div><Label hint="kamida 8 ta belgi">Boshlang'ich parol</Label><Input type="password" value={f.password} onChange={(e) => setF({ ...f, password: e.target.value })} required minLength={8} autoComplete="new-password" /></div>
          <div className="grid grid-cols-2 gap-3">
            <div><Label>Rol</Label><Select value={f.role} onChange={(e) => setF({ ...f, role: e.target.value })}><option value="STUDENT">Talaba</option><option value="MENTOR">Mentor</option><option value="ADMIN">Admin</option></Select></div>
            <div><Label>Guruh</Label><Select value={f.groupId} onChange={(e) => setF({ ...f, groupId: e.target.value })}><option value="">—</option>{groups.data?.map((g) => <option key={g.id} value={g.id}>{g.name}</option>)}</Select></div>
          </div>
          <Button type="submit" className="w-full">Yaratish</Button>
        </form>
      </Modal>
      <Modal open={!!resetUser} onClose={() => setResetUser(null)} title={`Parolni tiklash · ${resetUser?.username ?? ''}`}>
        {result ? (
          <div className="space-y-3">
            <p className="text-sm text-slate-300"><b className="text-white">{result.username}</b> uchun yangi vaqtinchalik parol tayyor. Uni o'quvchiga bering — u shu parol bilan kiradi va o'z profilidan o'zgartiradi.</p>
            <div className="flex items-center gap-2 rounded-xl bg-ink-900/70 p-3 ring-1 ring-mint-500/25">
              <code className="flex-1 break-all font-mono text-lg text-mint-300">{result.temporaryPassword}</code>
              <Button size="sm" variant="secondary" onClick={() => { navigator.clipboard?.writeText(result.temporaryPassword); setCopied(true); toast('Nusxalandi'); }}>{copied ? <Check className="size-4" /> : <Copy className="size-4" />}</Button>
            </div>
            <p className="text-xs text-amber-300/90">Bu parol faqat hozir ko'rsatiladi. Oynani yopsangiz, uni qayta ko'rib bo'lmaydi.</p>
            <Button className="w-full" onClick={() => setResetUser(null)}>Yopish</Button>
          </div>
        ) : (
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              setBusy(true);
              try {
                const r = await api(`/users/admin/users/${resetUser.id}/reset-password`, { method: 'POST', body: newPw.trim() ? { password: newPw.trim() } : {} });
                setResult(r);
                toast('Parol tiklandi');
              } catch (err) {
                toast(errMsg(err), 'error');
              } finally {
                setBusy(false);
              }
            }}
            className="space-y-3"
          >
            <p className="text-sm text-slate-400">Bo'sh qoldirsangiz, tizim tasodifiy vaqtinchalik parol hosil qiladi (tavsiya etiladi). Yoki o'zingiz parol kiriting.</p>
            <div><Label hint="ixtiyoriy, kamida 8 ta belgi">Yangi parol</Label><Input value={newPw} onChange={(e) => setNewPw(e.target.value)} placeholder="Avtomatik yaratish uchun bo'sh qoldiring" minLength={newPw ? 8 : undefined} autoComplete="new-password" /></div>
            <Button type="submit" className="w-full" loading={busy}><KeyRound className="size-4" /> Parolni tiklash</Button>
          </form>
        )}
      </Modal>
      <Modal open={!!xpUser} onClose={() => setXpUser(null)} title={`XP ni o\'zgartirish · ${xpUser?.username ?? ''}`}>
        <form onSubmit={adjust} className="space-y-3">
          <div><Label hint="ayirish uchun manfiy son">Miqdor</Label><Input type="number" value={xp.amount} onChange={(e) => setXp({ ...xp, amount: Number(e.target.value) })} min={-5000} max={5000} /></div>
          <div><Label>Sabab (jurnalga yoziladi)</Label><Input value={xp.reason} onChange={(e) => setXp({ ...xp, reason: e.target.value })} required minLength={3} /></div>
          <Button type="submit" className="w-full">Qo'llash</Button>
        </form>
      </Modal>
    </div>
  );
}
