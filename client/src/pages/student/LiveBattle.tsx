import { useCallback, useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { motion, AnimatePresence } from 'framer-motion';
import { Swords, Users, CheckCircle2, XCircle, Loader2, History } from 'lucide-react';
import { emitAck } from '../../lib/socket';
import { useApi, useSocketEvent } from '../../lib/hooks';
import { useAuth } from '../../lib/auth';
import { Button, Card, Input, PageHeader, Badge, fmtDate, cn, COMP_STATUS_LABEL } from '../../components/ui';
import { LiveBoard, OPTION_SHAPES, OPTION_STYLES, Podium, TimerRing } from '../../components/BattleBits';

type Phase = 'join' | 'lobby' | 'countdown' | 'question' | 'answered' | 'reveal' | 'finished';

export default function LiveBattle() {
  const { me, refresh } = useAuth();
  const history = useApi<any[]>('/competitions');
  const [pin, setPin] = useState('');
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  const [phase, setPhase] = useState<Phase>('join');
  const [comp, setComp] = useState<{ id: string; title: string } | null>(null);
  const [players, setPlayers] = useState<any[]>([]);
  const [q, setQ] = useState<any>(null);
  const [choice, setChoice] = useState<number | null>(null);
  const [result, setResult] = useState<{ correct: boolean; points: number } | null>(null);
  const [reveal, setReveal] = useState<any>(null);
  const [final, setFinal] = useState<any>(null);
  const [count, setCount] = useState(0);

  const join = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setErr('');
    const r = await emitAck('battle:join', { pin });
    setBusy(false);
    if (r.error) return setErr(r.error);
    setComp(r.competition);
    if (r.question) {
      setQ(r.question);
      setPhase('question');
    } else setPhase(r.phase === 'lobby' ? 'lobby' : 'reveal');
  };

  useSocketEvent('battle:participants', useCallback((rows: any[]) => setPlayers(rows), []));
  useSocketEvent(
    'battle:countdown',
    useCallback((d: { seconds: number }) => {
      setPhase('countdown');
      setCount(d.seconds);
      let n = d.seconds;
      const t = setInterval(() => {
        n -= 1;
        setCount(n);
        if (n <= 0) clearInterval(t);
      }, 1000);
    }, []),
  );
  useSocketEvent(
    'battle:question',
    useCallback((d: any) => {
      setQ(d);
      setChoice(null);
      setResult(null);
      setReveal(null);
      setPhase('question');
    }, []),
  );
  useSocketEvent('battle:answerResult', useCallback((d: any) => setResult(d), []));
  useSocketEvent(
    'battle:reveal',
    useCallback((d: any) => {
      setReveal(d);
      setPlayers(d.leaderboard);
      setPhase('reveal');
    }, []),
  );
  useSocketEvent(
    'battle:finished',
    useCallback(
      (d: any) => {
        setFinal(d);
        setPhase('finished');
        refresh();
        history.reload();
      },
      // eslint-disable-next-line react-hooks/exhaustive-deps
      [refresh],
    ),
  );

  const answer = async (i: number) => {
    if (choice !== null || !q || !comp) return;
    setChoice(i);
    setPhase('answered');
    const r = await emitAck('battle:answer', { competitionId: comp.id, index: q.index, choice: i });
    if (r.error) {
      setErr(r.error);
      setPhase('question');
      setChoice(null);
    }
  };

  const myRank = players.findIndex((p) => p.userId === me?.user.id) + 1;
  const myScore = players.find((p) => p.userId === me?.user.id)?.score ?? 0;

  if (phase === 'join')
    return (
      <div>
        <PageHeader icon={<Swords className="size-5" />} title="Jonli jang" subtitle="Guruhdoshlaringiz bilan real vaqtda kiberxavfsizlik viktorinasi." />
        <div className="grid gap-6 lg:grid-cols-2">
          <Card className="relative overflow-hidden p-8 text-center">
            <div className="absolute inset-0 -z-10 bg-gradient-to-br from-brand-600/20 via-transparent to-mint-500/10" />
            <Swords className="mx-auto size-14 text-brand-300" />
            <h2 className="mt-3 text-2xl font-extrabold text-white">O'yin PIN kodini kiriting</h2>
            <p className="text-sm text-slate-400">Mentoringiz 6 xonali PIN kodni beradi.</p>
            <form onSubmit={join} className="mx-auto mt-6 max-w-xs space-y-3">
              <Input value={pin} onChange={(e) => setPin(e.target.value.replace(/\D/g, '').slice(0, 6))} placeholder="000000" className="text-center font-mono text-3xl tracking-[0.4em]" inputMode="numeric" autoFocus />
              {err && <p className="text-sm text-rose-300">{err}</p>}
              <Button type="submit" size="lg" className="w-full" loading={busy} disabled={pin.length !== 6}>Jangga qo'shilish</Button>
            </form>
          </Card>
          <Card>
            <h3 className="mb-3 flex items-center gap-2 font-semibold text-white"><History className="size-4 text-brand-400" /> Mening janglarim</h3>
            {!history.data?.length ? <p className="text-sm text-slate-500">Hozircha janglar yo'q.</p> : (
              <div className="space-y-2">
                {history.data.map((c) => (
                  <div key={c.id} className="flex items-center justify-between rounded-xl bg-ink-900/50 px-3 py-2">
                    <div>
                      <p className="text-sm font-semibold text-white">{c.quiz.title}</p>
                      <p className="text-xs text-slate-500">{fmtDate(c.createdAt)} · {c._count.participants} ishtirokchi</p>
                    </div>
                    <Badge tone={c.status === 'FINISHED' ? 'green' : 'amber'}>{COMP_STATUS_LABEL[c.status]}</Badge>
                  </div>
                ))}
              </div>
            )}
          </Card>
        </div>
      </div>
    );

  return (
    <div className="mx-auto max-w-4xl">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
        <div>
          <p className="text-xs uppercase tracking-widest text-slate-500">Jonli jang</p>
          <h1 className="text-xl font-bold text-white">{comp?.title}</h1>
        </div>
        <div className="flex gap-2">
          <Badge tone="purple" className="text-sm">Ball {myScore.toLocaleString()}</Badge>
          {myRank > 0 && <Badge tone="green" className="text-sm">{myRank}-o'rin</Badge>}
        </div>
      </div>

      <AnimatePresence mode="wait">
        {phase === 'lobby' && (
          <motion.div key="lobby" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
            <Card className="p-8 text-center">
              <Loader2 className="mx-auto size-10 animate-spin text-brand-400" />
              <h2 className="mt-4 text-2xl font-bold text-white">Siz qo'shildingiz!</h2>
              <p className="text-slate-400">Mentor boshlashini kuting…</p>
              <div className="mt-6 flex flex-wrap justify-center gap-2">
                {players.map((p) => (
                  <motion.span key={p.userId} initial={{ scale: 0 }} animate={{ scale: 1 }} className={cn('rounded-full px-3 py-1 text-sm font-semibold ring-1', p.userId === me?.user.id ? 'bg-brand-600/30 text-white ring-brand-500/50' : 'bg-ink-800 text-slate-300 ring-white/10')}>
                    {p.username}
                  </motion.span>
                ))}
              </div>
              <p className="mt-4 flex items-center justify-center gap-1 text-xs text-slate-500"><Users className="size-3.5" /> {players.length} ishtirokchi</p>
            </Card>
          </motion.div>
        )}
        {phase === 'countdown' && (
          <motion.div key="cd" className="grid h-80 place-items-center" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
            <motion.p key={count} initial={{ scale: 2, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} className="text-9xl font-extrabold text-gradient">{count > 0 ? count : 'BOSHLADIK!'}</motion.p>
          </motion.div>
        )}
        {(phase === 'question' || phase === 'answered') && q && (
          <motion.div key={`q${q.index}`} initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -20 }}>
            <Card className="mb-4 flex items-center gap-4 p-6">
              <TimerRing endsAt={q.endsAt} total={q.timeLimitSec} />
              <div className="flex-1">
                <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">Savol {q.index + 1} / {q.total}</p>
                <h2 className="mt-1 text-xl font-bold text-white md:text-2xl">{q.text}</h2>
              </div>
            </Card>
            <div className="grid gap-3 sm:grid-cols-2">
              {q.options.map((o: string, i: number) => (
                <motion.button
                  key={i}
                  whileHover={{ scale: choice === null ? 1.02 : 1 }}
                  whileTap={{ scale: 0.97 }}
                  onClick={() => answer(i)}
                  disabled={choice !== null}
                  className={cn('flex min-h-24 items-center gap-4 rounded-2xl bg-gradient-to-br p-5 text-left text-lg font-bold text-white shadow-xl transition cursor-pointer', OPTION_STYLES[i], choice !== null && choice !== i && 'opacity-30', choice === i && 'ring-4 ring-white/70')}
                >
                  <span className="text-2xl">{OPTION_SHAPES[i]}</span>
                  {o}
                </motion.button>
              ))}
            </div>
            {phase === 'answered' && <p className="mt-6 flex items-center justify-center gap-2 text-slate-300"><Loader2 className="size-4 animate-spin" /> Javob qabul qilindi. Boshqalarni kutamiz…</p>}
            {err && <p className="mt-3 text-center text-sm text-rose-300">{err}</p>}
          </motion.div>
        )}
        {phase === 'reveal' && reveal && (
          <motion.div key="rev" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="grid gap-4 md:grid-cols-2">
            <Card className={cn('flex flex-col items-center justify-center p-8 text-center', result?.correct ? 'ring-2 ring-mint-500/50' : 'ring-2 ring-rose-500/40')}>
              {result ? (
                result.correct ? (
                  <>
                    <motion.div initial={{ scale: 0 }} animate={{ scale: [0, 1.3, 1] }}><CheckCircle2 className="size-20 text-mint-400" /></motion.div>
                    <h2 className="mt-3 text-3xl font-extrabold text-white">To'g'ri!</h2>
                    <p className="text-xl font-bold text-mint-400">+{result.points} ball</p>
                  </>
                ) : (
                  <>
                    <motion.div initial={{ rotate: -20 }} animate={{ rotate: [20, -10, 0] }}><XCircle className="size-20 text-rose-400" /></motion.div>
                    <h2 className="mt-3 text-3xl font-extrabold text-white">Noto'g'ri</h2>
                    <p className="text-slate-400">0 ball</p>
                  </>
                )
              ) : (
                <h2 className="text-2xl font-bold text-slate-300">Vaqt tugadi!</h2>
              )}
              {q && <p className="mt-4 text-sm text-slate-400">To'g'ri javob: <b className="text-white">{q.options[reveal.correctIndex]}</b></p>}
              <p className="mt-6 text-xs text-slate-500">{reveal.isLast ? 'Yakuniy natijalar tayyorlanmoqda…' : 'Keyingi savol tez orada…'}</p>
            </Card>
            <Card>
              <h3 className="mb-3 font-semibold text-white">Reyting</h3>
              <LiveBoard rows={players} me={me?.user.id} />
            </Card>
          </motion.div>
        )}
        {phase === 'finished' && final && (
          <motion.div key="fin" initial={{ opacity: 0 }} animate={{ opacity: 1 }}>
            <Card className="p-6 text-center">
              <h2 className="text-3xl font-extrabold text-gradient">Jang yakunlandi!</h2>
              <Podium rows={final.podium} />
              <p className="mt-6 text-slate-300">Siz {final.leaderboard.length} ishtirokchi orasida <b className="text-white">{final.leaderboard.findIndex((r: any) => r.userId === me?.user.id) + 1}-o'rinni</b> egalladingiz. XP profilingizga qo'shildi.</p>
              <div className="mt-6 flex justify-center gap-2">
                <Button onClick={() => { setPhase('join'); setPin(''); setComp(null); setFinal(null); }}>Yana o'ynash</Button>
                <Link to="/leaderboard"><Button variant="secondary">Reyting</Button></Link>
              </div>
            </Card>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
