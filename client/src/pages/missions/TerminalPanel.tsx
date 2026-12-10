// Haqiqiy Linux terminali (xterm.js) — talabaning alohida, tarmoqsiz konteyneriga socket.io orqali ulanadi.
import { useEffect, useRef, useState } from 'react';
import { Terminal } from '@xterm/xterm';
import { FitAddon } from '@xterm/addon-fit';
import '@xterm/xterm/css/xterm.css';
import { TerminalSquare, Power, RotateCcw, Maximize2, Minimize2, ShieldCheck } from 'lucide-react';
import { api, errMsg } from '../../lib/api';
import { getSocket } from '../../lib/socket';
import { Badge, Button, Card, cn } from '../../components/ui';
import { useToast } from '../../components/Toaster';

type Info = { enabled: boolean; session: { expiresAt: string } | null };

export default function TerminalPanel({ missionId, info, onChange }: { missionId: string; info: Info; onChange: () => void }) {
  const host = useRef<HTMLDivElement>(null);
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState<'idle' | 'connecting' | 'live' | 'closed'>('idle');
  const [big, setBig] = useState(false);
  const [left, setLeft] = useState('');
  const [nonce, setNonce] = useState(0);
  const { toast } = useToast();
  const running = !!info.session;

  // Qolgan vaqt
  useEffect(() => {
    if (!info.session) return;
    const tick = () => {
      const ms = new Date(info.session!.expiresAt).getTime() - Date.now();
      setLeft(ms > 0 ? `${Math.floor(ms / 60000)}:${String(Math.floor((ms % 60000) / 1000)).padStart(2, '0')}` : '0:00');
    };
    tick();
    const t = setInterval(tick, 1000);
    return () => clearInterval(t);
  }, [info.session]);

  // Terminalga ulanish
  useEffect(() => {
    if (!running || !host.current) return;
    const s = getSocket();
    if (!s) return;
    const term = new Terminal({
      cursorBlink: true, fontSize: 14, fontFamily: 'ui-monospace, SFMono-Regular, Menlo, Consolas, monospace', scrollback: 3000,
      theme: { background: '#05070f', foreground: '#d7e0ef', cursor: '#a855f7', selectionBackground: '#a855f744' },
    });
    const fit = new FitAddon();
    term.loadAddon(fit);
    term.open(host.current);
    fit.fit();
    setStatus('connecting');
    const onOut = (d: string) => term.write(d);
    const onExit = () => { setStatus('closed'); term.write('\r\n\x1b[33m[sessiya yakunlandi — qayta ulanish uchun "Qayta ulanish" tugmasini bosing]\x1b[0m\r\n'); };
    s.on('term:out', onOut);
    s.on('term:exit', onExit);
    const attach = () =>
      s.timeout(25000).emit('term:attach', { missionId, cols: term.cols, rows: term.rows }, (err: unknown, r: { ok: boolean; error?: string }) => {
        if (err || !r?.ok) { setStatus('closed'); term.write(`\r\n\x1b[31m${r?.error ?? 'Ulanib bo\'lmadi'}\x1b[0m\r\n`); return; }
        setStatus('live');
        term.focus();
      });
    attach();
    const sub = term.onData((d) => s.emit('term:in', d));
    const ro = new ResizeObserver(() => { try { fit.fit(); s.emit('term:resize', { cols: term.cols, rows: term.rows }); } catch { /* yashirin */ } });
    ro.observe(host.current);
    s.on('connect', attach); // tarmoq uzilib qaytsa
    return () => {
      s.emit('term:detach');
      s.off('term:out', onOut);
      s.off('term:exit', onExit);
      s.off('connect', attach);
      sub.dispose();
      ro.disconnect();
      term.dispose();
      setStatus('idle');
    };
  }, [running, missionId, info.session?.expiresAt, nonce]);

  const start = async (reset = false) => {
    setBusy(true);
    try {
      await api(`/missions/missions/${missionId}/terminal`, { method: 'POST', body: { reset } });
      if (reset) toast('Muhit qayta yaratildi — yangi tasodifiy dalillar bilan', 'info');
      onChange();
    } catch (e) {
      toast(errMsg(e), 'error');
    } finally {
      setBusy(false);
    }
  };
  const stop = async () => {
    await api(`/missions/missions/${missionId}/terminal`, { method: 'DELETE' }).catch(() => {});
    onChange();
  };

  return (
    <Card className={cn('overflow-hidden p-0', big && 'fixed inset-3 z-40 flex flex-col')}>
      <div className="flex flex-wrap items-center gap-2 border-b border-white/10 bg-black/30 px-4 py-2.5">
        <TerminalSquare className="size-4 text-emerald-300" />
        <span className="text-sm font-semibold text-white">Linux terminali</span>
        {running && <Badge tone={status === 'live' ? 'green' : 'amber'}>{status === 'live' ? 'Ulangan' : status === 'closed' ? 'Uzilgan' : 'Ulanmoqda…'}</Badge>}
        {running && <span className="text-xs text-slate-500">qolgan vaqt {left}</span>}
        <div className="ml-auto flex gap-1.5">
          {running && status === 'closed' && <Button size="sm" variant="secondary" onClick={() => setNonce((n) => n + 1)}>Qayta ulanish</Button>}
          {running && <Button size="sm" variant="ghost" onClick={() => setBig(!big)} title="Kattalashtirish">{big ? <Minimize2 className="size-4" /> : <Maximize2 className="size-4" />}</Button>}
          {running && <Button size="sm" variant="ghost" loading={busy} onClick={() => start(true)} title="Muhitni boshidan yaratish"><RotateCcw className="size-4" /> Qayta boshlash</Button>}
          {running && <Button size="sm" variant="ghost" onClick={stop} title="Terminalni yopish"><Power className="size-4" /></Button>}
        </div>
      </div>
      {running ? (
        <div ref={host} className={cn('bg-[#05070f] p-2', big ? 'min-h-0 flex-1' : 'h-[420px]')} />
      ) : (
        <div className="space-y-3 p-6 text-center">
          <p className="text-sm text-slate-300">Bu missiya haqiqiy Linux terminalida bajariladi. Sizga alohida, internetdan uzilgan o'quv konteyneri beriladi (60 daqiqa).</p>
          <p className="flex items-center justify-center gap-1.5 text-xs text-slate-500"><ShieldCheck className="size-3.5" /> Javoblar har bir talaba uchun tasodifiy yaratiladi — boshqalardan ko'chirib bo'lmaydi.</p>
          {info.enabled ? (
            <Button loading={busy} onClick={() => start(false)}><Power className="size-4" /> Terminalni ishga tushirish</Button>
          ) : (
            <p className="text-sm text-amber-300">Terminal muhiti hozir mavjud emas: platforma Docker rejimida ishga tushirilishi kerak.</p>
          )}
        </div>
      )}
    </Card>
  );
}
