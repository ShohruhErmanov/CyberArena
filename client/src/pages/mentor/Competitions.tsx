import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Radio, Play, BarChart2, Users } from 'lucide-react';
import { useApi } from '../../lib/hooks';
import { api, errMsg } from '../../lib/api';
import { Badge, Button, Card, Empty, Modal, PageHeader, Select, Spinner, fmtDate, COMP_STATUS_LABEL } from '../../components/ui';
import { useToast } from '../../components/Toaster';

export default function Competitions() {
  const { data, loading } = useApi<any[]>('/competitions');
  const quizzes = useApi<any[]>('/quizzes');
  const [quizId, setQuizId] = useState('');
  const [results, setResults] = useState<any>(null);
  const nav = useNavigate();
  const { toast } = useToast();

  const start = async () => {
    try {
      const c = await api('/competitions', { method: 'POST', body: { quizId } });
      nav(`/mentor/competitions/${c.id}/host`);
    } catch (e) {
      toast(errMsg(e), 'error');
    }
  };
  if (loading || !data) return <Spinner />;
  return (
    <div>
      <PageHeader icon={<Radio className="size-5" />} title="Musobaqalar" subtitle="Jonli janglarni o'tkazing va saqlangan natijalarni ko'ring." />
      <Card className="mb-6 flex flex-wrap items-end gap-3">
        <div className="min-w-64 flex-1">
          <p className="mb-1.5 text-xs font-semibold uppercase tracking-wider text-slate-400">Viktorina</p>
          <Select value={quizId} onChange={(e) => setQuizId(e.target.value)}>
            <option value="">Viktorinani tanlang…</option>
            {quizzes.data?.map((q) => <option key={q.id} value={q.id}>{q.title} ({q.questions.length} ta savol)</option>)}
          </Select>
        </div>
        <Button disabled={!quizId} onClick={start}><Play className="size-4" /> Kutish zalini ochish va PIN yaratish</Button>
        <Link to="/mentor/quizzes"><Button variant="secondary">Viktorina tuzish</Button></Link>
      </Card>
      {!data.length ? <Card><Empty icon={<Radio className="size-8" />} title="Hozircha musobaqalar yo'q" /></Card> : (
        <Card className="overflow-x-auto p-0">
          <table className="w-full min-w-[700px] text-sm">
            <thead><tr className="border-b border-white/5 text-left text-[11px] uppercase tracking-wider text-slate-500"><th className="px-5 py-3">Viktorina</th><th>PIN</th><th>Boshlovchi</th><th>Holat</th><th>Ishtirokchilar</th><th>Yaratilgan</th><th className="px-5 text-right">Amallar</th></tr></thead>
            <tbody>
              {data.map((c) => (
                <tr key={c.id} className="border-b border-white/5 last:border-0">
                  <td className="px-5 py-3 font-semibold text-white">{c.quiz.title}</td>
                  <td className="font-mono text-brand-300">{c.status === 'FINISHED' ? '—' : c.pin}</td>
                  <td className="text-slate-300">{c.host.username}</td>
                  <td><Badge tone={c.status === 'FINISHED' ? 'green' : c.status === 'RUNNING' ? 'amber' : 'blue'}>{COMP_STATUS_LABEL[c.status]}</Badge></td>
                  <td><span className="flex items-center gap-1"><Users className="size-3.5 text-slate-500" />{c._count.participants}</span></td>
                  <td className="text-xs text-slate-400">{fmtDate(c.createdAt)}</td>
                  <td className="px-5 text-right">
                    {c.status === 'FINISHED' ? (
                      <Button size="sm" variant="secondary" onClick={async () => setResults(await api(`/competitions/${c.id}/results`))}><BarChart2 className="size-3.5" /> Natijalar</Button>
                    ) : (
                      <Link to={`/mentor/competitions/${c.id}/host`}><Button size="sm"><Radio className="size-3.5" /> Boshqarish</Button></Link>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </Card>
      )}
      <Modal open={!!results} onClose={() => setResults(null)} title={results ? `Natijalar · ${results.title}` : ''} wide>
        {results && (
          <div className="grid gap-6 md:grid-cols-2">
            <div className="space-y-1.5">
              <p className="mb-2 text-xs font-semibold uppercase tracking-wider text-slate-500">Yakuniy reyting</p>
              {results.ranking.map((r: any) => (
                <div key={r.user.id} className="flex items-center justify-between rounded-lg bg-ink-900/60 px-3 py-2 text-sm">
                  <span><b className="text-slate-400">#{r.rank}</b> <span className="text-white">{r.user.username}</span></span>
                  <span className="font-mono text-mint-400">{r.score} <span className="text-xs text-slate-500">({r.correctCount} ✓)</span></span>
                </div>
              ))}
            </div>
            <div className="space-y-2">
              <p className="mb-2 text-xs font-semibold uppercase tracking-wider text-slate-500">Savollar bo'yicha aniqlik</p>
              {results.questions.map((q: any, i: number) => (
                <div key={i} className="rounded-lg bg-ink-900/60 p-2.5 text-sm">
                  <p className="text-slate-200">{i + 1}. {q.text}</p>
                  <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-ink-700"><div className="h-full bg-mint-500" style={{ width: `${q.correctRate * 100}%` }} /></div>
                  <p className="mt-1 text-xs text-slate-500">{Math.round(q.correctRate * 100)}% to'g'ri · javob: {q.options[q.correctIndex]}</p>
                </div>
              ))}
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
}
