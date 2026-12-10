// O'qituvchi namoyish muhiti: stsenariylar, himoya ON/OFF, so'rov/javob inspektori, holat,
// kod inspektori, bosqichma-bosqich ko'rsatma va proyektor rejimi. Hech qanday HTML xom holda
// chizilmaydi — barcha natijalar matn sifatida ko'rsatiladi.
import { useEffect, useRef, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { motion } from 'framer-motion';
import {
  ArrowLeft, ArrowRight, Maximize2, Minimize2, RotateCcw, Power, ShieldCheck, ShieldOff, Play, CheckCircle2, XCircle, MessageSquareQuote, StickyNote, Clock, Database,
} from 'lucide-react';
import { useApi } from '../../lib/hooks';
import { api, errMsg } from '../../lib/api';
import { Badge, Button, Card, Spinner, cn } from '../../components/ui';
import { CodeView } from '../../components/sqllab/CodeView';
import { useToast } from '../../components/Toaster';

const pretty = (v: unknown) => (typeof v === 'string' ? v : JSON.stringify(v, null, 2));

function Countdown({ until }: { until: string }) {
  const [now, setNow] = useState(Date.now());
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, []);
  const left = Math.max(0, new Date(until).getTime() - now);
  const m = Math.floor(left / 60000);
  const s = Math.floor((left % 60000) / 1000);
  return <span className="inline-flex items-center gap-1 font-mono text-xs text-slate-400"><Clock className="size-3.5" />{m}:{String(s).padStart(2, '0')}</span>;
}

function StateView({ kind, state, changed }: { kind: string; state: any; changed?: number[] }) {
  if (!state || !Object.keys(state).length) return <p className="text-sm text-slate-500">Holat tozalangan.</p>;
  if (kind === 'table')
    return (
      <div className="overflow-x-auto">
        <table className="w-full min-w-[480px] font-mono text-xs">
          <thead><tr className="border-b border-white/10 text-left text-slate-500">{['id', 'ism', 'familiya', 'email', 'rol'].map((h) => <th key={h} className="py-1.5 pr-3">{h}</th>)}</tr></thead>
          <tbody>
            {state.rows.map((r: any) => (
              <tr key={r.id} className={cn('border-b border-white/5', changed?.includes(r.id) && 'bg-rose-500/15 text-rose-200')}>
                <td className="py-1.5 pr-3">{r.id}</td><td className="pr-3">{r.ism}</td><td className="pr-3">{r.familiya}</td><td className="pr-3">{r.email}</td>
                <td className={cn('pr-3 font-bold', r.rol === 'admin' ? 'text-amber-300' : 'text-slate-300')}>{r.rol}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    );
  if (kind === 'comments')
    return (
      <ul className="space-y-2">
        {state.comments.map((c: any) => (
          <li key={c.id} className="rounded-lg bg-ink-950 px-3 py-2 ring-1 ring-white/5">
            <p className="text-[11px] text-slate-500">{c.author}</p>
            <code className="break-all text-sm text-slate-200">{c.body}</code>
          </li>
        ))}
      </ul>
    );
  return (
    <div className="space-y-3">
      <div className="rounded-xl bg-ink-950 p-4 ring-1 ring-white/5">
        <p className="text-xs text-slate-500">demo_mijoz balansi (soxta)</p>
        <motion.p key={state.balance} initial={{ scale: 1.15 }} animate={{ scale: 1 }} className={cn('text-3xl font-extrabold', state.balance < 1250 ? 'text-amber-300' : 'text-white')}>{state.balance}.00</motion.p>
      </div>
      <ul className="space-y-1 text-sm">
        {state.transfers.length === 0 && <li className="text-slate-500">O'tkazmalar yo'q</li>}
        {state.transfers.map((t: any, i: number) => (
          <li key={i} className={cn('flex justify-between rounded-lg px-3 py-1.5 ring-1', t.to === 'demo_dost' ? 'ring-white/5 text-slate-300' : 'bg-rose-500/10 text-rose-200 ring-rose-500/30')}><span>→ {t.to}</span><span>-{t.amount}</span></li>
        ))}
      </ul>
    </div>
  );
}

export default function TeacherLabSession() {
  const { id } = useParams();
  const nav = useNavigate();
  const { toast } = useToast();
  const { data: sess, setData: setSess, loading, error } = useApi<any>(`/teacher-labs/sessions/${id}`, [id]);
  const { data: lab } = useApi<any>(sess ? `/teacher-labs/${sess.labKey}` : null, [sess?.labKey]);
  const [result, setResult] = useState<any>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [projector, setProjector] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const onFs = () => { if (!document.fullscreenElement) setProjector(false); };
    document.addEventListener('fullscreenchange', onFs);
    return () => document.removeEventListener('fullscreenchange', onFs);
  }, []);

  if (loading && !sess) return <Spinner />;
  if (!sess) return <p className="text-rose-300">{error}</p>;
  if (!lab) return <Spinner />;
  const ended = sess.status !== 'ACTIVE' || new Date(sess.expiresAt) < new Date();
  const step = lab.steps[sess.step];

  const call = async (label: string, fn: () => Promise<void>) => {
    setBusy(label);
    try {
      await fn();
    } catch (e) {
      toast(errMsg(e), 'error');
    } finally {
      setBusy(null);
    }
  };
  const setProtection = (enabled: boolean) => call('prot', async () => setSess(await api(`/teacher-labs/sessions/${id}/protection`, { method: 'POST', body: { enabled } })));
  const run = (scenario: string) => call(scenario, async () => {
    const r = await api<any>(`/teacher-labs/sessions/${id}/run`, { method: 'POST', body: { scenario } });
    setResult(r.result);
    setSess(r.session);
  });
  const goStep = (n: number) => call('step', async () => setSess(await api(`/teacher-labs/sessions/${id}/step`, { method: 'POST', body: { step: n } })));
  const doStep = () => call('dostep', async () => {
    if (step.protection !== undefined && step.protection !== sess.protection) setSess(await api(`/teacher-labs/sessions/${id}/protection`, { method: 'POST', body: { enabled: step.protection } }));
    if (step.scenario) {
      const r = await api<any>(`/teacher-labs/sessions/${id}/run`, { method: 'POST', body: { scenario: step.scenario } });
      setResult(r.result);
      setSess(r.session);
    }
  });
  const reset = () => call('reset', async () => { setSess(await api(`/teacher-labs/sessions/${id}/reset`, { method: 'POST' })); setResult(null); toast("Muhit boshlang'ich holatga qaytarildi", 'success'); });
  const terminate = () => call('end', async () => {
    if (document.fullscreenElement) await document.exitFullscreen().catch(() => {});
    await api(`/teacher-labs/sessions/${id}`, { method: 'DELETE' });
    toast('Namoyish yakunlandi', 'success');
    nav(`/teacher/labs/${lab.key}`);
  });
  const toggleProjector = async () => {
    if (!projector) {
      setProjector(true);
      await rootRef.current?.requestFullscreen?.().catch(() => {});
    } else {
      if (document.fullscreenElement) await document.exitFullscreen().catch(() => {});
      setProjector(false);
    }
  };

  return (
    <div ref={rootRef} className={cn('space-y-4', projector && 'fixed inset-0 z-[60] overflow-auto bg-ink-950 p-6 text-[1.06rem] [&_code]:text-[0.95em]')}>
      {/* Yuqori panel */}
      <div className="flex flex-wrap items-center gap-3">
        {!projector && <Link to={`/teacher/labs/${lab.key}`} className="inline-flex items-center gap-1 text-sm text-slate-400 hover:text-white"><ArrowLeft className="size-4" /></Link>}
        <Badge tone="amber">O'QITUVCHI LABI</Badge>
        <h1 className={cn('font-extrabold text-white', projector ? 'text-3xl' : 'text-xl')}>{lab.title}</h1>
        {!ended && <Countdown until={sess.expiresAt} />}
        {ended && <Badge tone="red">Yakunlangan</Badge>}
        <span className="flex-1" />
        <Button variant="secondary" size="sm" onClick={toggleProjector}>{projector ? <Minimize2 className="size-4" /> : <Maximize2 className="size-4" />} {projector ? 'Chiqish' : 'Proyektor rejimi'}</Button>
        <Button variant="secondary" size="sm" onClick={reset} loading={busy === 'reset'} disabled={ended}><RotateCcw className="size-4" /> Qayta tiklash</Button>
        <Button variant="danger" size="sm" onClick={terminate} loading={busy === 'end'}><Power className="size-4" /> Yakunlash</Button>
      </div>

      {ended ? (
        <Card><p className="text-slate-300">Bu namoyish yakunlangan yoki muddati tugagan. <Link className="text-amber-300 underline" to={`/teacher/labs/${lab.key}`}>Yangisini boshlang</Link>.</p></Card>
      ) : (
        <>
          {/* Himoya tugmasi */}
          <div className={cn('flex flex-wrap items-center gap-4 rounded-2xl p-4 ring-1 transition', sess.protection ? 'bg-emerald-500/10 ring-emerald-500/30' : 'bg-rose-500/10 ring-rose-500/30')}>
            {sess.protection ? <ShieldCheck className="size-8 text-emerald-300" /> : <ShieldOff className="size-8 text-rose-300" />}
            <div className="flex-1">
              <p className={cn('font-extrabold', projector ? 'text-2xl' : 'text-lg', sess.protection ? 'text-emerald-200' : 'text-rose-200')}>Himoya: {sess.protection ? 'YOQIQ' : "O'CHIQ"}</p>
              <p className="text-xs text-slate-400">{sess.protection ? 'Xavfsiz implementatsiya ishlayapti' : 'Zaif implementatsiya ishlayapti (sintetik muhit)'}</p>
            </div>
            <button type="button" role="switch" aria-checked={sess.protection} onClick={() => setProtection(!sess.protection)} disabled={busy === 'prot'}
              className={cn('relative h-9 w-16 cursor-pointer rounded-full transition', sess.protection ? 'bg-emerald-500' : 'bg-rose-500/70')}>
              <span className={cn('absolute top-1 size-7 rounded-full bg-white shadow transition-all', sess.protection ? 'left-8' : 'left-1')} />
            </button>
          </div>

          <div className="grid gap-4 xl:grid-cols-3">
            {/* Bosqichlar va eslatmalar */}
            <div className="space-y-4">
              <Card className="space-y-3">
                <div className="flex items-center justify-between">
                  <p className="text-xs font-semibold uppercase tracking-wider text-slate-400">Bosqich {sess.step + 1} / {lab.steps.length}</p>
                  <div className="flex gap-1">
                    <Button size="sm" variant="secondary" disabled={sess.step === 0} onClick={() => goStep(sess.step - 1)}><ArrowLeft className="size-4" /></Button>
                    <Button size="sm" variant="secondary" disabled={sess.step >= lab.steps.length - 1} onClick={() => goStep(sess.step + 1)}><ArrowRight className="size-4" /></Button>
                  </div>
                </div>
                <div className="flex gap-1">{lab.steps.map((_: any, i: number) => <button key={i} type="button" onClick={() => goStep(i)} className={cn('h-1.5 flex-1 cursor-pointer rounded-full', i <= sess.step ? 'bg-amber-400' : 'bg-white/10')} aria-label={`${i + 1}-bosqich`} />)}</div>
                <h3 className={cn('font-bold text-white', projector ? 'text-2xl' : 'text-lg')}>{step.title}</h3>
                <p className="flex gap-2 rounded-xl bg-amber-500/10 px-3 py-2 text-sm text-amber-100 ring-1 ring-amber-500/20"><MessageSquareQuote className="mt-0.5 size-4 shrink-0" />{step.say}</p>
                {!projector && <p className="text-xs text-slate-400"><b className="text-slate-300">O'qituvchi:</b> {step.teacher}</p>}
                {(step.scenario || step.protection !== undefined) && <Button onClick={doStep} loading={busy === 'dostep'}><Play className="size-4" /> Bosqichni bajarish</Button>}
              </Card>
              {!projector && (
                <Card>
                  <h3 className="mb-2 flex items-center gap-2 text-sm font-semibold text-white"><StickyNote className="size-4 text-amber-300" /> Eslatmalar</h3>
                  <ul className="space-y-1.5 text-xs text-slate-400">{lab.notes.map((n: string) => <li key={n}>• {n}</li>)}</ul>
                </Card>
              )}
            </div>

            {/* Demo ilova */}
            <div className="space-y-4 xl:col-span-2">
              <Card className="space-y-3">
                <p className="text-xs font-semibold uppercase tracking-wider text-slate-400">Demo ilova — stsenariylar</p>
                <div className="grid gap-2 sm:grid-cols-2">
                  {lab.scenarios.map((sc: any) => (
                    <button key={sc.key} type="button" onClick={() => run(sc.key)} disabled={!!busy}
                      className={cn('cursor-pointer rounded-xl bg-ink-900/60 px-3 py-2.5 text-left ring-1 transition hover:ring-brand-500/40 disabled:opacity-60', result?.scenario === sc.key ? 'ring-brand-500/60' : 'ring-white/10')}>
                      <p className="text-sm font-semibold text-white">{sc.label}</p>
                      {lab.key !== 'csrf' && <code className="mt-1 block break-all text-xs text-amber-200">{sc.input}</code>}
                    </button>
                  ))}
                </div>
              </Card>

              {result && (
                <motion.div key={`${result.scenario}-${result.protection}-${JSON.stringify(result.response.status)}`} initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }}
                  className={cn('flex gap-3 rounded-2xl p-4 ring-1', result.verdict.safe ? 'bg-emerald-500/10 ring-emerald-500/30' : 'bg-rose-500/10 ring-rose-500/30')}>
                  {result.verdict.safe ? <CheckCircle2 className="mt-0.5 size-6 shrink-0 text-emerald-300" /> : <XCircle className="mt-0.5 size-6 shrink-0 text-rose-300" />}
                  <div>
                    <p className={cn('font-bold', projector ? 'text-xl' : 'text-base', result.verdict.safe ? 'text-emerald-200' : 'text-rose-200')}>{result.verdict.title}</p>
                    <p className="text-sm text-slate-300">{result.verdict.detail}</p>
                  </div>
                </motion.div>
              )}

              {result && (
                <div className="grid gap-4 lg:grid-cols-2">
                  <Card className="space-y-2">
                    <p className="text-xs font-semibold uppercase tracking-wider text-slate-400">So'rov</p>
                    <pre className="overflow-x-auto whitespace-pre-wrap break-all rounded-lg bg-ink-950 p-3 font-mono text-xs text-sky-200">{`${result.request.method} ${result.request.url}\n${Object.entries(result.request.headers).map(([k, v]) => `${k}: ${v}`).join('\n')}${result.request.body ? `\n\n${pretty(result.request.body)}` : ''}`}</pre>
                    {result.query && (
                      <>
                        <p className="text-xs font-semibold uppercase tracking-wider text-slate-400">Serverdagi SQL</p>
                        <pre className={cn('overflow-x-auto whitespace-pre-wrap break-all rounded-lg bg-ink-950 p-3 font-mono text-xs ring-1', result.protection ? 'text-emerald-200 ring-emerald-500/20' : 'text-rose-200 ring-rose-500/20')}>{result.query.text}{result.query.params ? `\nparams: ${JSON.stringify(result.query.params)}` : ''}</pre>
                      </>
                    )}
                  </Card>
                  <Card className="space-y-2">
                    <p className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-slate-400">Javob <Badge tone={result.response.status < 300 ? 'green' : result.response.status < 500 ? 'amber' : 'red'}>{result.response.status}</Badge></p>
                    <pre className="max-h-64 overflow-auto whitespace-pre-wrap break-all rounded-lg bg-ink-950 p-3 font-mono text-xs text-slate-200">{pretty(result.response.body)}</pre>
                    {result.checks && (
                      <ul className="space-y-1">
                        {result.checks.map((c: any, i: number) => (
                          <li key={i} className={cn('flex gap-2 rounded-lg px-2.5 py-1.5 text-xs ring-1', c.ok ? 'text-mint-200 ring-mint-500/20' : 'text-rose-200 ring-rose-500/25')}>{c.ok ? <CheckCircle2 className="size-3.5 shrink-0" /> : <XCircle className="size-3.5 shrink-0" />}<span><b>{c.name}:</b> {c.detail}</span></li>
                        ))}
                      </ul>
                    )}
                  </Card>
                </div>
              )}

              <Card>
                <p className="mb-2 flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-slate-400"><Database className="size-3.5" /> Tizim holati (sintetik)</p>
                <StateView kind={lab.stateView} state={sess.state} changed={sess.state?.changed} />
              </Card>
            </div>
          </div>

          {lab.code && (
            <Card className="space-y-3">
              <p className="text-xs font-semibold uppercase tracking-wider text-slate-400">Kod inspektori — hozir ishlayotgan: <span className={sess.protection ? 'text-emerald-300' : 'text-rose-300'}>{sess.protection ? 'xavfsiz' : 'zaif'}</span></p>
              <div className="grid gap-4 xl:grid-cols-2">
                <div className={cn('transition', sess.protection && 'opacity-50')}><CodeView block={lab.code.vulnerable} tone="bad" /></div>
                <div className={cn('transition', !sess.protection && 'opacity-50')}><CodeView block={lab.code.secure} tone="good" /></div>
              </div>
            </Card>
          )}
        </>
      )}
    </div>
  );
}
