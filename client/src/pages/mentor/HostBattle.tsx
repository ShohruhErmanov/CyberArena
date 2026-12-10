import { useCallback, useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { motion, AnimatePresence } from 'framer-motion';
import { Play, SkipForward, Square, Users, ArrowLeft, Copy } from 'lucide-react';
import { emitAck, getSocket } from '../../lib/socket';
import { useSocketEvent } from '../../lib/hooks';
import { Avatar, Button, Card, Spinner, cn } from '../../components/ui';
import { LiveBoard, OPTION_SHAPES, OPTION_STYLES, Podium, TimerRing } from '../../components/BattleBits';
import { useToast } from '../../components/Toaster';

export default function HostBattle() {
  const { id } = useParams();
  const { toast } = useToast();
  const [state, setState] = useState<any>(null);
  const [players, setPlayers] = useState<any[]>([]);
  const [phase, setPhase] = useState<string>('lobby');
  const [q, setQ] = useState<any>(null);
  const [reveal, setReveal] = useState<any>(null);
  const [answered, setAnswered] = useState({ answered: 0, total: 0 });
  const [final, setFinal] = useState<any>(null);
  const [count, setCount] = useState(0);
  const [err, setErr] = useState('');

  const attach = useCallback(async () => {
    const r = await emitAck('battle:host', { competitionId: id });
    if (r.error) return setErr(r.error);
    setState(r.competition);
    setPlayers(r.participants);
    setPhase(r.competition.status === 'FINISHED' ? 'finished' : r.phase);
    if (r.question) setQ(r.question);
  }, [id]);

  useEffect(() => {
    attach();
    const s = getSocket();
    s?.on('connect', attach); // re-attach after reconnects
    return () => {
      s?.off('connect', attach);
    };
  }, [attach]);

  useSocketEvent('battle:participants', useCallback((rows: any[]) => setPlayers(rows), []));
  useSocketEvent('battle:countdown', useCallback((d: any) => {
    setPhase('countdown');
    let n = d.seconds;
    setCount(n);
    const t = setInterval(() => { n -= 1; setCount(n); if (n <= 0) clearInterval(t); }, 1000);
  }, []));
  useSocketEvent('battle:question', useCallback((d: any) => { setQ(d); setReveal(null); setAnswered({ answered: 0, total: players.length }); setPhase('question'); }, [players.length]));
  useSocketEvent('battle:answerCount', useCallback((d: any) => setAnswered(d), []));
  useSocketEvent('battle:reveal', useCallback((d: any) => { setReveal(d); setPlayers(d.leaderboard); setPhase('reveal'); }, []));
  useSocketEvent('battle:finished', useCallback((d: any) => { setFinal(d); setPhase('finished'); }, []));

  const act = async (ev: string) => {
    const r = await emitAck(ev, { competitionId: id });
    if (r.error) toast(r.error, 'error');
  };

  if (err) return <Card><p className="text-rose-300">{err}</p><Link to="/mentor/competitions" className="text-sm text-brand-400">Orqaga</Link></Card>;
  if (!state) return <Spinner />;

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <Link to="/mentor/competitions" className="inline-flex items-center gap-1 text-sm text-slate-400 hover:text-white"><ArrowLeft className="size-4" /> Musobaqalar</Link>
          <h1 className="text-2xl font-extrabold text-white">{state.title}</h1>
        </div>
        <div className="flex gap-2">
          {phase === 'lobby' && <Button size="lg" onClick={() => act('battle:start')} disabled={!players.length}><Play className="size-4" /> Boshlash ({players.length})</Button>}
          {phase === 'question' && <Button size="lg" variant="secondary" onClick={() => act('battle:next')}><SkipForward className="size-4" /> Javobni ko'rsatish</Button>}
          {phase === 'reveal' && <Button size="lg" onClick={() => act('battle:next')}><SkipForward className="size-4" /> {reveal?.isLast ? 'G\'oliblarni ko\'rsatish' : 'Keyingi savol'}</Button>}
          {phase !== 'finished' && phase !== 'lobby' && <Button size="lg" variant="danger" onClick={() => confirm('Musobaqani hozir yakunlaysizmi?') && act('battle:end')}><Square className="size-4" /> Yakunlash</Button>}
        </div>
      </div>

      <AnimatePresence mode="wait">
        {phase === 'lobby' && (
          <motion.div key="lobby" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="grid gap-5 lg:grid-cols-5">
            <Card className="relative overflow-hidden p-10 text-center lg:col-span-3">
              <div className="absolute inset-0 -z-10 bg-gradient-to-br from-brand-600/25 to-mint-500/10" />
              <p className="text-sm font-semibold uppercase tracking-[0.3em] text-slate-400">CyberArena → Jonli jang bo'limidan qo'shiling</p>
              <p className="mt-4 text-sm text-slate-400">O'yin PIN kodi</p>
              <button onClick={() => { navigator.clipboard?.writeText(state.pin); toast('PIN nusxalandi'); }} className="group mx-auto mt-1 flex items-center gap-3 font-mono text-7xl font-extrabold tracking-[0.15em] text-white md:text-8xl cursor-pointer">
                {state.pin}<Copy className="size-6 text-slate-500 opacity-0 transition group-hover:opacity-100" />
              </button>
              <p className="mt-6 flex items-center justify-center gap-2 text-slate-300"><Users className="size-5" /> {players.length} ishtirokchi qo'shildi</p>
            </Card>
            <Card className="lg:col-span-2">
              <h3 className="mb-3 font-semibold text-white">Ishtirokchilar</h3>
              <div className="flex flex-wrap gap-2">
                <AnimatePresence>
                  {players.map((p) => (
                    <motion.div key={p.userId} initial={{ scale: 0, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} className="flex items-center gap-2 rounded-full bg-ink-800 py-1 pl-1 pr-3 ring-1 ring-white/10">
                      <Avatar name={p.username} src={p.avatar} size={24} /><span className="text-sm font-semibold text-white">{p.username}</span>
                    </motion.div>
                  ))}
                </AnimatePresence>
                {!players.length && <p className="text-sm text-slate-500">Talabalar qo'shilishini kutamiz…</p>}
              </div>
            </Card>
          </motion.div>
        )}
        {phase === 'countdown' && (
          <motion.div key="cd" className="grid h-80 place-items-center" initial={{ opacity: 0 }} animate={{ opacity: 1 }}>
            <motion.p key={count} initial={{ scale: 2, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} className="text-9xl font-extrabold text-gradient">{count > 0 ? count : 'BOSHLADIK!'}</motion.p>
          </motion.div>
        )}
        {(phase === 'question' || phase === 'reveal') && q && (
          <motion.div key={`q${q.index}`} initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} className="grid gap-5 lg:grid-cols-3">
            <div className="space-y-4 lg:col-span-2">
              <Card className="flex items-center gap-5 p-6">
                {phase === 'question' ? <TimerRing endsAt={q.endsAt} total={q.timeLimitSec} /> : <div className="grid size-20 place-items-center rounded-full bg-mint-500/15 text-sm font-bold text-mint-400">TAYYOR</div>}
                <div className="flex-1">
                  <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">Savol {q.index + 1} / {q.total}</p>
                  <h2 className="mt-1 text-2xl font-bold text-white">{q.text}</h2>
                </div>
                <div className="text-center">
                  <p className="text-4xl font-extrabold text-white tabular-nums">{answered.answered}</p>
                  <p className="text-xs text-slate-500">javob</p>
                </div>
              </Card>
              <div className="grid gap-3 sm:grid-cols-2">
                {q.options.map((o: string, i: number) => {
                  const correct = reveal && reveal.correctIndex === i;
                  const total = reveal ? reveal.counts.reduce((a: number, b: number) => a + b, 0) || 1 : 1;
                  return (
                    <div key={i} className={cn('relative overflow-hidden rounded-2xl bg-gradient-to-br p-5 text-lg font-bold text-white shadow-xl', OPTION_STYLES[i], reveal && !correct && 'opacity-30', correct && 'ring-4 ring-white')}>
                      <span className="mr-3 text-2xl">{OPTION_SHAPES[i]}</span>{o}
                      {reveal && <span className="float-right font-mono">{reveal.counts[i]}</span>}
                      {reveal && <motion.div className="absolute bottom-0 left-0 h-1.5 bg-white/70" initial={{ width: 0 }} animate={{ width: `${(reveal.counts[i] / total) * 100}%` }} />}
                    </div>
                  );
                })}
              </div>
            </div>
            <Card>
              <h3 className="mb-3 font-semibold text-white">Jonli reyting</h3>
              <LiveBoard rows={players} />
            </Card>
          </motion.div>
        )}
        {phase === 'finished' && (
          <motion.div key="fin" initial={{ opacity: 0 }} animate={{ opacity: 1 }}>
            <Card className="p-8 text-center">
              <h2 className="text-4xl font-extrabold text-gradient">G'oliblar</h2>
              <Podium rows={final?.podium ?? players.slice(0, 3)} />
              <div className="mx-auto mt-8 max-w-md text-left"><LiveBoard rows={final?.leaderboard ?? players} limit={30} /></div>
              <p className="mt-4 text-sm text-slate-500">Natijalar va XP saqlandi.</p>
            </Card>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
