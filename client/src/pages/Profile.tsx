import { useState, type FormEvent } from 'react';
import { useParams } from 'react-router-dom';
import { Flag, Coins, Bug, Calendar, Save, KeyRound } from 'lucide-react';
import { useApi } from '../lib/hooks';
import { useAuth } from '../lib/auth';
import { api, errMsg } from '../lib/api';
import { Avatar, Badge, Button, Card, Input, Label, Spinner, Stat, Textarea, XpBar, fmtDate, ROLE_LABEL } from '../components/ui';
import { AchIcon } from '../components/icons';
import { useToast } from '../components/Toaster';

export default function Profile() {
  const { username } = useParams();
  const { me, refresh } = useAuth();
  const target = username ?? me!.user.username;
  const own = target === me?.user.username;
  const { data: p, loading, reload } = useApi<any>(`/users/profile/${target}`);
  const { toast } = useToast();
  const [edit, setEdit] = useState<{ avatar: string; bio: string } | null>(null);
  const [pw, setPw] = useState({ currentPassword: '', password: '' });

  if (loading || !p) return <Spinner />;
  const save = async (e: FormEvent) => {
    e.preventDefault();
    try {
      await api('/users/me', { method: 'PATCH', body: { avatar: edit!.avatar || null, bio: edit!.bio } });
      toast('Profil yangilandi');
      setEdit(null);
      reload();
      refresh();
    } catch (e) {
      toast(errMsg(e), 'error');
    }
  };
  const changePw = async (e: FormEvent) => {
    e.preventDefault();
    try {
      await api('/users/me', { method: 'PATCH', body: pw });
      toast('Parol o\'zgartirildi');
      setPw({ currentPassword: '', password: '' });
    } catch (e) {
      toast(errMsg(e), 'error');
    }
  };

  return (
    <div className="space-y-6">
      <Card className="relative overflow-hidden p-6">
        <div className="absolute inset-x-0 top-0 h-28 bg-gradient-to-r from-brand-600/30 via-fuchsia-600/10 to-mint-500/20" />
        <div className="relative flex flex-wrap items-end gap-5 pt-10">
          <Avatar name={p.username} src={p.avatar} size={96} />
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="text-3xl font-extrabold text-white">{p.username}</h1>
              <Badge tone="purple">{ROLE_LABEL[p.role]}</Badge>
              {p.group && <Badge tone="blue">{p.group}</Badge>}
            </div>
            <p className="text-sm text-slate-400">{p.levelInfo.level}-daraja · {p.levelInfo.name} · <Calendar className="inline size-3.5" /> qo'shilgan: {fmtDate(p.createdAt)}</p>
            {p.bio && <p className="mt-2 text-sm text-slate-300">{p.bio}</p>}
            <XpBar progress={p.levelInfo.progress} className="mt-3 max-w-md" />
          </div>
          {own && !edit && <Button variant="secondary" onClick={() => setEdit({ avatar: p.avatar ?? '', bio: p.bio ?? '' })}>Profilni tahrirlash</Button>}
        </div>
      </Card>

      {edit && (
        <Card>
          <form onSubmit={save} className="grid gap-4 md:grid-cols-2">
            <div><Label hint="https havola">Avatar rasmi havolasi</Label><Input value={edit.avatar} onChange={(e) => setEdit({ ...edit, avatar: e.target.value })} placeholder="https://…" type="url" /></div>
            <div className="md:row-span-2"><Label>O'zingiz haqingizda</Label><Textarea value={edit.bio} onChange={(e) => setEdit({ ...edit, bio: e.target.value })} maxLength={500} /></div>
            <div className="flex items-end gap-2"><Button type="submit"><Save className="size-4" /> Saqlash</Button><Button type="button" variant="ghost" onClick={() => setEdit(null)}>Bekor qilish</Button></div>
          </form>
        </Card>
      )}

      <div className="grid gap-4 sm:grid-cols-3">
        <Stat label="XP" value={p.xp.toLocaleString()} icon={<Flag className="size-5" />} />
        <Stat label="Bounty ballari" value={p.bountyPoints.toLocaleString()} icon={<Coins className="size-5" />} tone="mint" />
        <Stat label="Tasdiqlangan zaifliklar" value={p.verifiedVulns} icon={<Bug className="size-5" />} tone="amber" />
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        <Card>
          <h3 className="mb-3 font-semibold text-white">Yutuqlar ({p.achievements.length})</h3>
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
            {p.achievements.map((a: any) => (
              <div key={a.id} className="flex items-center gap-2 rounded-xl bg-ink-900/50 p-2.5 ring-1 ring-mint-500/20" title={a.description}>
                <AchIcon name={a.icon} className="size-5 text-mint-400" />
                <span className="text-xs font-semibold text-slate-200">{a.name}</span>
              </div>
            ))}
            {!p.achievements.length && <p className="text-sm text-slate-500">Hozircha yo'q.</p>}
          </div>
        </Card>
        <Card>
          <h3 className="mb-3 font-semibold text-white">Yechilgan topshiriqlar ({p.solved.length})</h3>
          <div className="max-h-72 space-y-1.5 overflow-y-auto">
            {p.solved.map((s: any, i: number) => (
              <div key={i} className="flex items-center justify-between rounded-lg bg-ink-900/50 px-3 py-2 text-sm">
                <span className="truncate text-slate-200">{s.reason.replace('Yechildi: ', '')}</span>
                <span className="shrink-0 text-xs text-brand-300">+{s.amount} XP</span>
              </div>
            ))}
            {!p.solved.length && <p className="text-sm text-slate-500">Hozircha hech narsa yechilmagan.</p>}
          </div>
        </Card>
      </div>

      {own && (
        <Card className="max-w-xl">
          <form onSubmit={changePw} className="space-y-3">
            <h3 className="flex items-center gap-2 font-semibold text-white"><KeyRound className="size-4 text-brand-400" /> Parolni o'zgartirish</h3>
            <Input type="password" placeholder="Joriy parol" value={pw.currentPassword} onChange={(e) => setPw({ ...pw, currentPassword: e.target.value })} required autoComplete="current-password" />
            <Input type="password" placeholder="Yangi parol (kamida 8 ta belgi)" value={pw.password} onChange={(e) => setPw({ ...pw, password: e.target.value })} required minLength={8} autoComplete="new-password" />
            <Button type="submit" variant="secondary">Parolni yangilash</Button>
          </form>
        </Card>
      )}
    </div>
  );
}
