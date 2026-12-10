import { useState, type FormEvent } from 'react';
import { Bug, Send, Coins, FileText, Check } from 'lucide-react';
import { useApi } from '../../lib/hooks';
import { api, errMsg } from '../../lib/api';
import { Badge, Button, Card, Empty, Input, Label, PageHeader, Select, SEV_TONE, Spinner, STATUS_TONE, Textarea, fmtDate, cn, SEV_LABEL, STATUS_LABEL } from '../../components/ui';
import { useToast } from '../../components/Toaster';

const CATEGORIES = [
  "SQL in'eksiya", 'XSS', 'IDOR', 'Kirish nazorati buzilishi', 'CSRF', 'SSRF', 'Path Traversal', 'Autentifikatsiya zaifliklari', 'Xavfsizlik sozlamalari xatosi',
  "Maxfiy ma'lumotlar oshkor bo'lishi", 'Xavfsiz bo\'lmagan fayl yuklash', 'Mass Assignment', 'API avtorizatsiyasi buzilishi', 'Biznes mantiq xatolari', 'Poyga holati (Race Condition)', 'So\'rovlar cheklovining yo\'qligi', 'Boshqa',
];
const SEVERITIES = [['CRITICAL', 1000], ['HIGH', 700], ['MEDIUM', 400], ['LOW', 200], ['INFORMATIONAL', 50]] as const;
const FLOW = ['SUBMITTED', 'REVIEWING', 'APPROVED', 'REWARDED'];
const empty = { title: '', labProjectId: '', category: 'XSS', severity: 'MEDIUM', explanation: '', impact: '', evidence: '', remediation: '', component: '', rootCause: '' };

export function StatusTrack({ status }: { status: string }) {
  const steps = status === 'REJECTED' ? ['SUBMITTED', 'REVIEWING', 'REJECTED'] : FLOW;
  const idx = steps.indexOf(status);
  return (
    <div className="flex flex-wrap items-center gap-1">
      {steps.map((s, i) => {
        const rejected = s === 'REJECTED';
        const active = i <= idx;
        return (
          <div key={s} className="flex items-center gap-1">
            <div className={cn('grid size-5 place-items-center rounded-full text-[9px] font-bold', rejected ? 'bg-rose-500 text-white' : active ? 'bg-mint-500 text-ink-950' : 'bg-ink-700 text-slate-500')}>
              {active && !rejected ? <Check className="size-3" /> : i + 1}
            </div>
            <span className={cn('hidden text-[10px] font-semibold sm:inline', rejected ? 'text-rose-300' : active ? 'text-slate-200' : 'text-slate-500')}>{STATUS_LABEL[s]}</span>
            {i < steps.length - 1 && <div className={cn('h-px w-4', i < idx ? 'bg-mint-500' : 'bg-ink-600')} />}
          </div>
        );
      })}
    </div>
  );
}

export default function BugBounty() {
  const labs = useApi<any[]>('/labs');
  const reports = useApi<any[]>('/bounty/reports/mine');
  const [f, setF] = useState(empty);
  const [busy, setBusy] = useState(false);
  const { toast } = useToast();
  const set = (k: keyof typeof empty) => (e: { target: { value: string } }) => setF({ ...f, [k]: e.target.value });

  const simSlug = labs.data?.find((l) => l.id === f.labProjectId)?.slug;
  const isSql = simSlug === 'vulnsql' || simSlug === 'vulnxss' || simSlug === 'vulncsrf' || simSlug === 'stegolab';
  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    try {
      const { component, rootCause, ...rest } = f;
      await api('/bounty/reports', { method: 'POST', body: { ...rest, ...(component.trim() ? { component } : {}), ...(rootCause.trim() ? { rootCause } : {}) } });
      toast('Hisobot mentor tekshiruviga yuborildi');
      setF(empty);
      reports.reload();
    } catch (e) {
      toast(errMsg(e), 'error');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div>
      <PageHeader icon={<Bug className="size-5" />} title="Bug Bounty" subtitle="Ruxsat etilgan labolarda topgan zaifliklaringiz haqida xabar bering. Har bir hisobotni mentor ko'rib chiqadi." />
      <div className="grid gap-6 xl:grid-cols-5">
        <Card className="xl:col-span-3">
          <form onSubmit={submit} className="space-y-4">
            <h3 className="flex items-center gap-2 font-semibold text-white"><FileText className="size-4 text-brand-400" /> Yangi hisobot</h3>
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="sm:col-span-2"><Label>Zaiflik nomi</Label><Input value={f.title} onChange={set('title')} required minLength={5} placeholder="masalan: Mahsulot sharhlarida saqlanuvchi XSS" /></div>
              <div>
                <Label>Lab</Label>
                <Select value={f.labProjectId} onChange={set('labProjectId')} required>
                  <option value="">Labni tanlang…</option>
                  {labs.data?.map((l) => <option key={l.id} value={l.id}>{l.name}</option>)}
                </Select>
              </div>
              <div><Label>Toifa</Label><Select value={f.category} onChange={set('category')}>{CATEGORIES.map((c) => <option key={c}>{c}</option>)}</Select></div>
              <div className="sm:col-span-2">
                <Label>Xavf darajasi</Label>
                <div className="grid grid-cols-5 gap-2">
                  {SEVERITIES.map(([s, pts]) => (
                    <button type="button" key={s} onClick={() => setF({ ...f, severity: s })} className={cn('rounded-xl px-2 py-2 text-center text-[11px] font-bold ring-1 transition cursor-pointer', f.severity === s ? 'bg-brand-600/30 text-white ring-brand-500/60' : 'bg-ink-900/60 text-slate-400 ring-white/10 hover:ring-white/20')}>
                      {SEV_LABEL[s]}
                      <span className="block text-[10px] font-medium text-slate-500">{pts} BP</span>
                    </button>
                  ))}
                </div>
              </div>
            </div>
            <div><Label hint="yaxshi tushuntirish uchun +50 XP">Texnik tushuntirish</Label><Textarea value={f.explanation} onChange={set('explanation')} required minLength={20} placeholder="Asosiy sabab nima? Qaysi komponent zarar ko'radi?" /></div>
            <div><Label hint="to'g'ri ta'sir tahlili uchun +25 XP">Ta'siri</Label><Textarea value={f.impact} onChange={set('impact')} required minLength={10} className="min-h-16" placeholder="Hujumchi nimaga erisha oladi?" /></div>
            {isSql && (
              <div className="grid gap-4 sm:grid-cols-2">
                <div><Label hint="Simulyatsiya labi uchun majburiy">Ta'sirlangan komponent</Label><Input value={f.component} onChange={set('component')} required minLength={3} placeholder="masalan: Mahsulotlar ro'yxati — saralash" /></div>
                <div><Label hint="Simulyatsiya labi uchun majburiy">Asosiy sabab</Label><Input value={f.rootCause} onChange={set('rootCause')} required minLength={10} placeholder="masalan: ustun nomi satr ulash bilan qo'shilgan" /></div>
              </div>
            )}
            <div><Label>Dalillar</Label><Textarea value={f.evidence} onChange={set('evidence')} required minLength={10} className="font-mono text-xs" placeholder="So'rov/javob parchalari, kuzatilgan qadamlar, skrinshot havolalari…" /></div>
            <div><Label hint="yaxshi tavsiya uchun +25 XP">Tuzatish bo'yicha tavsiya</Label><Textarea value={f.remediation} onChange={set('remediation')} required minLength={10} className="min-h-16" /></div>
            <Button type="submit" loading={busy} size="lg" className="w-full"><Send className="size-4" /> Hisobotni yuborish</Button>
          </form>
        </Card>
        <div className="space-y-4 xl:col-span-2">
          <Card>
            <h3 className="mb-3 flex items-center gap-2 font-semibold text-white"><Coins className="size-4 text-mint-400" /> Mukofotlar jadvali</h3>
            <div className="space-y-1.5 text-sm">
              {SEVERITIES.map(([s, p]) => (
                <div key={s} className="flex items-center justify-between rounded-lg bg-ink-900/50 px-3 py-1.5"><Badge tone={SEV_TONE[s]}>{SEV_LABEL[s]}</Badge><span className="font-bold text-mint-400">{p} BP</span></div>
              ))}
            </div>
            <p className="mt-3 text-xs text-slate-500">Bounty ballari va XP alohida hisoblanadi. Sifat bonuslari har bir hisobot uchun +100 XP gacha beradi.</p>
          </Card>
          <Card>
            <h3 className="mb-3 font-semibold text-white">Mening hisobotlarim</h3>
            {reports.loading ? <Spinner className="py-6" /> : !reports.data?.length ? <Empty icon={<Bug className="size-8" />} title="Hozircha hisobot yo'q" /> : (
              <div className="space-y-3">
                {reports.data.map((r) => (
                  <div key={r.id} className="rounded-xl bg-ink-900/50 p-3 ring-1 ring-white/5">
                    <div className="flex items-start justify-between gap-2">
                      <p className="text-sm font-semibold text-white">{r.title}</p>
                      <Badge tone={STATUS_TONE[r.status]}>{STATUS_LABEL[r.status]}</Badge>
                    </div>
                    <p className="mt-0.5 text-xs text-slate-500">{r.labProject.name} · {r.category} · {SEV_LABEL[r.severity]} · {fmtDate(r.createdAt)}</p>
                    <div className="mt-2"><StatusTrack status={r.status} /></div>
                    {r.reward && <p className="mt-2 text-xs font-semibold text-mint-400">+{r.reward.bountyPoints} BP · +{r.reward.bonusXp} XP</p>}
                    {r.reviewNote && <p className="mt-2 rounded-lg bg-ink-800 p-2 text-xs text-slate-300">Mentor izohi: {r.reviewNote}</p>}
                  </div>
                ))}
              </div>
            )}
          </Card>
        </div>
      </div>
    </div>
  );
}
