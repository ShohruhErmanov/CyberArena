import { useCallback, useState } from 'react';
import { ClipboardCheck, AlertTriangle, Eye, CheckCircle2, XCircle, Gift } from 'lucide-react';
import { useApi, useSocketEvent } from '../../lib/hooks';
import { api, errMsg } from '../../lib/api';
import { Avatar, Badge, Button, Card, Empty, Label, Modal, PageHeader, Select, SEV_TONE, Spinner, STATUS_TONE, Tabs, Textarea, fmtDate, SEV_LABEL, STATUS_LABEL } from '../../components/ui';
import { useToast } from '../../components/Toaster';
import { StatusTrack } from '../student/BugBounty';

const POINTS: Record<string, number> = { CRITICAL: 1000, HIGH: 700, MEDIUM: 400, LOW: 200, INFORMATIONAL: 50 };

export default function BugReports() {
  const [filter, setFilter] = useState<string>('PENDING');
  const { data, loading, reload } = useApi<any[]>('/bounty/reports');
  useSocketEvent('bounty:new', useCallback(() => reload(), [reload]));
  const [sel, setSel] = useState<any>(null);
  const [dec, setDec] = useState({ note: '', severity: '', goodExplanation: false, correctImpact: false, goodRemediation: false });
  const [busy, setBusy] = useState('');
  const { toast } = useToast();

  if (loading || !data) return <Spinner />;
  const list = data.filter((r) => (filter === 'PENDING' ? ['SUBMITTED', 'REVIEWING'].includes(r.status) : filter === 'ALL' ? true : r.status === filter));
  const open = (r: any) => {
    setSel(r);
    setDec({ note: r.reviewNote ?? '', severity: r.severity, goodExplanation: false, correctImpact: false, goodRemediation: false });
  };
  const call = async (kind: string, fn: () => Promise<any>, msg: string) => {
    setBusy(kind);
    try {
      const r = await fn();
      toast(msg);
      setSel(r);
      reload();
    } catch (e) {
      toast(errMsg(e), 'error');
    } finally {
      setBusy('');
    }
  };
  const bonus = (dec.goodExplanation ? 50 : 0) + (dec.correctImpact ? 25 : 0) + (dec.goodRemediation ? 25 : 0);

  return (
    <div>
      <PageHeader icon={<ClipboardCheck className="size-5" />} title="Zaiflik hisobotlari" subtitle="Talabalar topilmalarini ko'rib chiqing. Har bir mukofot mentor tasdig'ini talab qiladi." />
      <div className="mb-4">
        <Tabs value={filter} onChange={setFilter} tabs={['PENDING', 'APPROVED', 'REWARDED', 'REJECTED', 'ALL'].map((v) => ({ value: v, label: ({ PENDING: 'Kutilmoqda', ALL: 'Hammasi' } as Record<string, string>)[v] ?? STATUS_LABEL[v] }))} />
      </div>
      {!list.length ? <Card><Empty icon={<ClipboardCheck className="size-8" />} title="Bu yerda hech narsa yo'q" /></Card> : (
        <div className="grid gap-3">
          {list.map((r) => (
            <Card key={r.id} hover className="cursor-pointer" >
              <div onClick={() => open(r)} className="flex flex-wrap items-center gap-4">
                <Avatar name={r.reporter.username} src={r.reporter.avatar} />
                <div className="min-w-0 flex-1">
                  <p className="font-semibold text-white">{r.title} {r.possibleDuplicate && <Badge tone="amber"><AlertTriangle className="size-3" /> takror bo'lishi mumkin</Badge>}</p>
                  <p className="text-xs text-slate-500">{r.reporter.username} · {r.labProject.name} · {r.category} · {fmtDate(r.createdAt)}</p>
                </div>
                <Badge tone={SEV_TONE[r.severity]}>{SEV_LABEL[r.severity]}</Badge>
                <Badge tone={STATUS_TONE[r.status]}>{STATUS_LABEL[r.status]}</Badge>
              </div>
            </Card>
          ))}
        </div>
      )}

      <Modal open={!!sel} onClose={() => setSel(null)} title="Hisobotni ko'rib chiqish" wide>
        {sel && (
          <div className="space-y-4 text-sm">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="text-lg font-bold text-white">{sel.title}</h3>
                <p className="text-xs text-slate-500">muallif: {sel.reporter.username} · {sel.labProject.name} · {sel.category}</p>
              </div>
              <StatusTrack status={sel.status} />
            </div>
            {sel.possibleDuplicate && <p className="rounded-lg bg-amber-500/10 p-2 text-xs text-amber-200 ring-1 ring-amber-500/20">Xuddi shu lab, toifa va nomdagi hisobot boshqa talabadan allaqachon qabul qilingan.</p>}
            {[...(sel.component ? [["Ta'sirlangan komponent", sel.component], ['Asosiy sabab', sel.rootCause]] : []), ['Texnik tushuntirish', sel.explanation], ["Ta'siri", sel.impact], ['Dalillar', sel.evidence], ['Tuzatish tavsiyasi', sel.remediation]].map(([t, v]) => (
              <div key={t}>
                <p className="mb-1 text-xs font-semibold uppercase tracking-wider text-slate-500">{t}</p>
                <pre className="whitespace-pre-wrap break-words rounded-xl bg-ink-950/70 p-3 font-sans text-slate-200 ring-1 ring-white/5">{v}</pre>
              </div>
            ))}
            {sel.reward && <p className="rounded-xl bg-mint-500/10 p-3 font-semibold text-mint-400 ring-1 ring-mint-500/20"><Gift className="mr-1 inline size-4" /> Mukofot berildi: {sel.reward.bountyPoints} BP + {sel.reward.bonusXp} XP</p>}

            {['SUBMITTED', 'REVIEWING'].includes(sel.status) && (
              <div className="space-y-3 rounded-2xl bg-ink-900/60 p-4 ring-1 ring-white/5">
                {sel.status === 'SUBMITTED' && (
                  <Button variant="secondary" size="sm" loading={busy === 'review'} onClick={() => call('review', () => api(`/bounty/reports/${sel.id}/review`, { method: 'POST' }), 'Ko\'rib chiqilmoqda deb belgilandi')}><Eye className="size-4" /> Ko'rib chiqishni boshlash</Button>
                )}
                <div className="grid gap-3 sm:grid-cols-2">
                  <div><Label hint={`${POINTS[dec.severity]} BP`}>Yakuniy xavf darajasi</Label><Select value={dec.severity} onChange={(e) => setDec({ ...dec, severity: e.target.value })}>{Object.keys(POINTS).map((s) => <option key={s} value={s}>{SEV_LABEL[s]}</option>)}</Select></div>
                  <div className="space-y-1.5">
                    <Label hint={`+${bonus} XP`}>Sifat bonuslari</Label>
                    {([['goodExplanation', 'Yaxshi texnik tushuntirish (+50)'], ['correctImpact', 'To\'g\'ri ta\'sir tahlili (+25)'], ['goodRemediation', 'Tuzatish bo\'yicha tavsiya (+25)']] as const).map(([k, l]) => (
                      <label key={k} className="flex cursor-pointer items-center gap-2 text-slate-300">
                        <input type="checkbox" className="accent-violet-500" checked={dec[k]} onChange={(e) => setDec({ ...dec, [k]: e.target.checked })} /> {l}
                      </label>
                    ))}
                  </div>
                </div>
                <div><Label>Talabaga izoh</Label><Textarea value={dec.note} onChange={(e) => setDec({ ...dec, note: e.target.value })} className="min-h-16" /></div>
                <div className="flex flex-wrap justify-end gap-2">
                  <Button variant="danger" loading={busy === 'reject'} onClick={() => call('reject', () => api(`/bounty/reports/${sel.id}/decision`, { method: 'POST', body: { decision: 'REJECT', note: dec.note || undefined } }), 'Hisobot rad etildi')}><XCircle className="size-4" /> Rad etish</Button>
                  <Button variant="secondary" loading={busy === 'approve'} onClick={() => call('approve', () => api(`/bounty/reports/${sel.id}/decision`, { method: 'POST', body: { ...dec, note: dec.note || undefined, decision: 'APPROVE', reward: false } }), 'Tasdiqlandi (mukofot kutilmoqda)')}><CheckCircle2 className="size-4" /> Faqat tasdiqlash</Button>
                  <Button variant="success" loading={busy === 'reward'} onClick={() => call('reward', () => api(`/bounty/reports/${sel.id}/decision`, { method: 'POST', body: { ...dec, note: dec.note || undefined, decision: 'APPROVE', reward: true } }), 'Tasdiqlandi va mukofotlandi')}><Gift className="size-4" /> Tasdiqlash va mukofotlash</Button>
                </div>
              </div>
            )}
            {sel.status === 'APPROVED' && (
              <div className="flex justify-end">
                <Button variant="success" loading={busy === 'pay'} onClick={() => call('pay', () => api(`/bounty/reports/${sel.id}/reward`, { method: 'POST' }), 'Mukofot berildi')}><Gift className="size-4" /> Mukofot berish ({POINTS[sel.severity]} BP)</Button>
              </div>
            )}
          </div>
        )}
      </Modal>
    </div>
  );
}
