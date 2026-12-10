// VulnCSRF ish stoli: cookie inspektori, so'rov inspektori, SameSite jadvali va sessiya hayot sikli.
// Barcha natijalar serverdagi haqiqiy tekshiruv funksiyalaridan keladi; brauzer hech qanday tashqi
// manzilga so'rov yubormaydi va platformaning haqiqiy cookie/tokenlari ko'rsatilmaydi.
import { useState } from 'react';
import { motion } from 'framer-motion';
import { Cookie, Send, CheckCircle2, XCircle, ArrowRight, Lock, Unlock } from 'lucide-react';
import { useApi } from '../../lib/hooks';
import { api, errMsg } from '../../lib/api';
import { Badge, Button, Spinner, cn } from '../ui';

const yes = (v: boolean) => (v ? <span className="font-semibold text-mint-300">true</span> : <span className="font-semibold text-rose-300">false</span>);

export function CookieInspector() {
  const { data } = useApi<any[]>('/csrf-lab/cookies');
  if (!data) return <Spinner />;
  return (
    <div className="grid gap-3 lg:grid-cols-3">
      {data.map((c) => (
        <div key={c.key} className={cn('rounded-xl bg-ink-900/60 p-4 ring-1', c.assessment.level === 'yaxshi' ? 'ring-mint-500/25' : 'ring-rose-500/25')}>
          <div className="flex items-center justify-between">
            <p className="flex items-center gap-2 font-semibold text-white"><Cookie className="size-4 text-amber-300" /> Cookie {c.key}</p>
            <Badge tone={c.assessment.level === 'yaxshi' ? 'green' : c.assessment.level === 'zaif' ? 'red' : 'amber'}>{c.assessment.level}</Badge>
          </div>
          <dl className="mt-3 grid grid-cols-2 gap-x-3 gap-y-1 font-mono text-xs text-slate-300">
            <dt className="text-slate-500">Name</dt><dd>{c.name}</dd>
            <dt className="text-slate-500">Domain</dt><dd className="truncate">{c.domain}</dd>
            <dt className="text-slate-500">Path</dt><dd>{c.path}</dd>
            <dt className="text-slate-500">Expires</dt><dd>{c.expires}</dd>
            <dt className="text-slate-500">Secure</dt><dd>{yes(c.secure)}</dd>
            <dt className="text-slate-500">HttpOnly</dt><dd>{yes(c.httpOnly)}</dd>
            <dt className="text-slate-500">SameSite</dt><dd className={c.sameSite === 'None' ? 'font-semibold text-rose-300' : 'font-semibold text-mint-300'}>{c.sameSite}</dd>
          </dl>
          <code className="mt-3 block break-all rounded-lg bg-ink-950 px-2 py-1.5 text-[11px] text-sky-200">Set-Cookie: {c.header}</code>
          {c.assessment.issues.length ? (
            <ul className="mt-3 space-y-1 text-xs text-rose-200">{c.assessment.issues.map((i: string) => <li key={i} className="flex gap-1.5"><XCircle className="mt-0.5 size-3.5 shrink-0" />{i}</li>)}</ul>
          ) : (
            <p className="mt-3 flex gap-1.5 text-xs text-mint-300"><CheckCircle2 className="mt-0.5 size-3.5 shrink-0" /> Tavsiya etilgan sozlamalar.</p>
          )}
        </div>
      ))}
    </div>
  );
}

export function SameSiteMatrix() {
  const { data } = useApi<any>('/csrf-lab/samesite');
  if (!data) return <Spinner />;
  return (
    <div className="overflow-x-auto">
      <table className="w-full min-w-[560px] text-sm">
        <thead>
          <tr className="border-b border-white/5 text-left text-[11px] uppercase tracking-wider text-slate-500">
            <th className="py-2 pr-3">So'rov turi</th>
            {data.policies.map((p: string) => <th key={p} className="px-3 text-center">SameSite={p}</th>)}
          </tr>
        </thead>
        <tbody>
          {data.cases.map((c: any) => (
            <tr key={c.key} className="border-b border-white/5 last:border-0">
              <td className="py-2.5 pr-3 text-slate-200">{c.label}<span className="ml-2 font-mono text-[11px] text-slate-500">{c.method}</span></td>
              {data.policies.map((p: string) => (
                <td key={p} className="px-3 text-center">
                  {c.results[p] ? <Badge tone={c.crossSite ? 'amber' : 'green'}>yuboriladi</Badge> : <Badge tone="slate">yuborilmaydi</Badge>}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
      <p className="mt-2 text-xs text-slate-500">Sariq — cookie saytlararo so'rovga qo'shiladi (CSRF xavfi). Jadval serverdagi haqiqiy SameSite qoidalari funksiyasi bilan hisoblangan.</p>
    </div>
  );
}

export function RequestInspector() {
  const { data: scenarios } = useApi<{ key: string; label: string }[]>('/csrf-lab/scenarios');
  const [active, setActive] = useState<string | null>(null);
  const [res, setRes] = useState<any>(null);
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const run = async (key: string) => {
    setActive(key);
    setBusy(true);
    setErr(null);
    try {
      setRes(await api('/csrf-lab/inspect', { method: 'POST', body: { key } }));
    } catch (e) {
      setErr(errMsg(e));
    } finally {
      setBusy(false);
    }
  };
  if (!scenarios) return <Spinner />;
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap gap-2">
        {scenarios.map((s) => (
          <Button key={s.key} size="sm" variant={active === s.key ? 'primary' : 'secondary'} onClick={() => run(s.key)} loading={busy && active === s.key}>
            <Send className="size-3.5" /> {s.label}
          </Button>
        ))}
      </div>
      {err && <p className="text-sm text-rose-300">{err}</p>}
      {!res && <p className="text-sm text-slate-400">Stsenariyni tanlang: server uydirma sessiya yaratadi va so'rovni haqiqiy tekshiruv zanjiridan o'tkazadi (sessiya → kelib chiqish → CSRF token).</p>}
      {res && (
        <div className="grid gap-4 lg:grid-cols-2">
          <div className="rounded-xl bg-ink-950 p-4 font-mono text-xs leading-relaxed ring-1 ring-white/5">
            <p className="mb-2 font-sans text-[11px] font-semibold uppercase tracking-wider text-slate-500">So'rov (sintetik)</p>
            <p className="text-sky-200">{res.request.method} {res.request.url}</p>
            <p><span className="text-slate-500">Origin:</span> <span className="text-slate-200">{res.request.origin ?? '—'}</span></p>
            <p><span className="text-slate-500">Referer:</span> <span className="text-slate-200">{res.request.referer ?? '—'}</span></p>
            <p><span className="text-slate-500">Cookie:</span> <span className="text-slate-200">{res.request.cookie}</span></p>
            <p><span className="text-slate-500">X-CSRF-Token:</span> <span className="text-slate-200">{res.request.csrfToken ?? '—'}</span></p>
          </div>
          <div className="space-y-2">
            {res.result.checks.map((c: any, i: number) => (
              <motion.div key={c.name + i} initial={{ opacity: 0, x: 8 }} animate={{ opacity: 1, x: 0 }} transition={{ delay: i * 0.08 }}
                className={cn('flex gap-2 rounded-lg px-3 py-2 text-sm ring-1', c.ok ? 'bg-mint-500/5 text-mint-200 ring-mint-500/20' : 'bg-rose-500/10 text-rose-200 ring-rose-500/30')}>
                {c.ok ? <CheckCircle2 className="mt-0.5 size-4 shrink-0" /> : <XCircle className="mt-0.5 size-4 shrink-0" />}
                <span><b>{c.name}:</b> {c.detail}</span>
              </motion.div>
            ))}
            <div className={cn('rounded-xl px-4 py-3 text-sm font-bold ring-1', res.result.accepted ? 'bg-mint-500/15 text-mint-200 ring-mint-500/40' : 'bg-rose-500/15 text-rose-200 ring-rose-500/40')}>
              {res.result.status} — {res.result.accepted ? 'So\'rov qabul qilindi' : 'So\'rov rad etildi'}
            </div>
            {res.note && <p className="text-xs text-slate-400">{res.note}</p>}
          </div>
        </div>
      )}
    </div>
  );
}

const STATE_TONE: Record<string, string> = { ANONYMOUS: 'bg-slate-500/20 text-slate-200', AUTHENTICATED: 'bg-sky-500/20 text-sky-200', COOKIE: 'bg-amber-500/20 text-amber-200', ACTIVE: 'bg-mint-500/20 text-mint-200', ROTATION: 'bg-brand-500/20 text-brand-200', INVALIDATED: 'bg-rose-500/20 text-rose-200', EXPIRED: 'bg-orange-500/20 text-orange-200' };

export function SessionFlow() {
  const { data, reload } = useApi<any[]>('/csrf-lab/session-timeline');
  if (!data) return <Spinner />;
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-1.5 text-xs font-semibold">
        {['ANONYMOUS', 'AUTHENTICATED', 'ACTIVE', 'ROTATION', 'EXPIRED / INVALIDATED'].map((s, i, a) => (
          <span key={s} className="flex items-center gap-1.5"><span className="rounded-lg bg-ink-900 px-2.5 py-1 text-slate-200 ring-1 ring-white/10">{s}</span>{i < a.length - 1 && <ArrowRight className="size-3.5 text-slate-500" />}</span>
        ))}
      </div>
      <ol className="relative space-y-2 border-l border-white/10 pl-5">
        {data.map((s, i) => (
          <motion.li key={i} initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: i * 0.06 }} className="relative">
            <span className="absolute -left-[27px] top-2.5 size-3 rounded-full bg-ink-700 ring-2 ring-brand-500/60" />
            <div className="flex flex-wrap items-center gap-2 rounded-xl bg-ink-900/50 px-3 py-2 ring-1 ring-white/5">
              <span className={cn('rounded-md px-2 py-0.5 text-[11px] font-bold', STATE_TONE[s.state])}>{s.state}</span>
              <span className="text-sm font-semibold text-white">{s.event}</span>
              {s.ok === true && <Unlock className="size-4 text-mint-400" />}
              {s.ok === false && <Lock className="size-4 text-rose-400" />}
              <span className="w-full break-all font-mono text-xs text-slate-400">{s.detail}</span>
            </div>
          </motion.li>
        ))}
      </ol>
      <Button size="sm" variant="secondary" onClick={reload}>Yangi sessiya bilan qayta ishga tushirish</Button>
    </div>
  );
}

export function Workbench({ tool }: { tool: string }) {
  if (tool === 'cookies') return <CookieInspector />;
  if (tool === 'samesite') return <SameSiteMatrix />;
  if (tool === 'session') return <SessionFlow />;
  return <RequestInspector />;
}

export const TOOL_INFO: Record<string, { label: string; intro: string }> = {
  requests: { label: "So'rov inspektori", intro: "Holatni o'zgartiruvchi so'rov qaysi tekshiruvdan o'tadi yoki yiqiladi — har bir stsenariyda kuzating." },
  cookies: { label: 'Cookie inspektori', intro: 'Uchta namunaviy sessiya cookie atributlarini solishtiring va bahosini ko\'ring.' },
  samesite: { label: 'SameSite jadvali', intro: "Har xil so'rov turlarida brauzer cookie'ni qo'shadimi — Strict, Lax va None bo'yicha." },
  session: { label: 'Sessiya hayot sikli', intro: "Login'dan logout'gacha: identifikator qachon almashadi va eski identifikator nega rad etiladi." },
};
