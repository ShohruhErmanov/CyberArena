import { useState, type FormEvent } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { motion } from 'framer-motion';
import { Shield, Terminal, Bug, Swords, Trophy } from 'lucide-react';
import { useAuth } from '../lib/auth';
import { errMsg } from '../lib/api';
import { Button, Input, Label } from '../components/ui';

export function AuthPage({ mode }: { mode: 'login' | 'register' }) {
  const { login, register } = useAuth();
  const nav = useNavigate();
  const [f, setF] = useState({ login: '', email: '', username: '', password: '' });
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setErr('');
    setBusy(true);
    try {
      if (mode === 'login') await login(f.login, f.password);
      else await register(f.email, f.username, f.password);
      nav('/');
    } catch (e) {
      setErr(errMsg(e));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="grid min-h-full lg:grid-cols-2">
      <div className="relative hidden overflow-hidden border-r border-white/5 bg-ink-900/40 p-12 lg:flex lg:flex-col lg:justify-between grid-bg">
        <div className="flex items-center gap-3">
          <div className="grid size-11 place-items-center rounded-xl bg-gradient-to-br from-brand-500 to-mint-500">
            <Shield className="size-6 text-ink-950" strokeWidth={2.5} />
          </div>
          <div>
            <p className="text-lg font-extrabold tracking-tight text-white">CYBERARENA</p>
            <p className="text-[11px] uppercase tracking-[0.25em] text-slate-500">IT Live Academy</p>
          </div>
        </div>
        <div>
          <motion.h1 initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} className="text-5xl font-extrabold leading-tight tracking-tight text-white">
            Buz. O'rgan.
            <br />
            <span className="text-gradient">Bellash. Yut.</span>
          </motion.h1>
          <p className="mt-4 max-w-md text-slate-400">Izolyatsiyalangan muhitlarda ataylab zaif qilingan ilovalarni buzing, topilmalaringiz haqida hisobot yozing va guruhdoshlaringiz bilan jonli bellashing.</p>
          <div className="mt-10 grid max-w-md grid-cols-2 gap-3">
            {[
              [Terminal, 'Izolyatsiyalangan labolar', '6 ta zaif ilova'],
              [Bug, 'Bug bounty', 'Mentor tekshiradi'],
              [Swords, 'Jonli janglar', 'Real vaqtdagi viktorinalar'],
              [Trophy, 'Reytinglar', 'XP va yutuqlar'],
            ].map(([I, t, s], i) => {
              const Icon = I as typeof Bug;
              return (
                <motion.div key={i} initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.1 * i }} className="glass rounded-xl p-4">
                  <Icon className="size-5 text-mint-400" />
                  <p className="mt-2 text-sm font-semibold text-white">{t as string}</p>
                  <p className="text-xs text-slate-500">{s as string}</p>
                </motion.div>
              );
            })}
          </div>
        </div>
        <p className="text-xs text-slate-600">Faqat ruxsat etilgan ta'lim maqsadlarida. Barcha nishonlar izolyatsiyalangan o'quv laboratoriyalaridir.</p>
      </div>
      <div className="flex items-center justify-center p-6">
        <motion.form onSubmit={submit} initial={{ opacity: 0, scale: 0.97 }} animate={{ opacity: 1, scale: 1 }} className="glass w-full max-w-md space-y-4 rounded-3xl p-8">
          <div>
            <h2 className="text-2xl font-bold text-white">{mode === 'login' ? 'Xush kelibsiz, xaker' : 'Arenaga qo\'shiling'}</h2>
            <p className="text-sm text-slate-400">{mode === 'login' ? 'Mashg\'ulotni davom ettirish uchun tizimga kiring.' : 'Talaba akkauntingizni yarating.'}</p>
          </div>
          {mode === 'login' ? (
            <div>
              <Label>Email yoki foydalanuvchi nomi</Label>
              <Input autoFocus value={f.login} onChange={(e) => setF({ ...f, login: e.target.value })} required autoComplete="username" />
            </div>
          ) : (
            <>
              <div>
                <Label>Email</Label>
                <Input type="email" value={f.email} onChange={(e) => setF({ ...f, email: e.target.value })} required />
              </div>
              <div>
                <Label hint="3-24 ta harf, raqam, _">Foydalanuvchi nomi</Label>
                <Input value={f.username} onChange={(e) => setF({ ...f, username: e.target.value })} required pattern="[a-zA-Z0-9_]{3,24}" />
              </div>
            </>
          )}
          <div>
            <Label hint={mode === 'register' ? 'kamida 8 ta belgi' : undefined}>Parol</Label>
            <Input type="password" value={f.password} onChange={(e) => setF({ ...f, password: e.target.value })} required minLength={mode === 'register' ? 8 : 1} autoComplete={mode === 'login' ? 'current-password' : 'new-password'} />
          </div>
          {err && <p className="rounded-lg bg-rose-500/10 px-3 py-2 text-sm text-rose-300 ring-1 ring-rose-500/20">{err}</p>}
          <Button type="submit" loading={busy} className="w-full" size="lg">
            {mode === 'login' ? 'Kirish' : 'Akkaunt yaratish'}
          </Button>
          <p className="text-center text-sm text-slate-400">
            {mode === 'login' ? (
              <>
                Yangimisiz? <Link to="/register" className="font-semibold text-brand-400 hover:underline">Akkaunt yarating</Link>
              </>
            ) : (
              <>
                Ro'yxatdan o'tganmisiz? <Link to="/login" className="font-semibold text-brand-400 hover:underline">Kirish</Link>
              </>
            )}
          </p>
        </motion.form>
      </div>
    </div>
  );
}
