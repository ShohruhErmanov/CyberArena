import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { Flag, CheckCircle2, Search, Users } from 'lucide-react';
import { useApi } from '../../lib/hooks';
import { Badge, Card, DiffBadge, Input, PageHeader, Select, Spinner, Empty, cn, DIFF_LABEL, CH_STATUS_LABEL } from '../../components/ui';

export default function Challenges() {
  const { data, loading } = useApi<any[]>('/challenges');
  const [q, setQ] = useState('');
  const [cat, setCat] = useState('');
  const [diff, setDiff] = useState('');
  const [status, setStatus] = useState('');
  const cats = useMemo(() => [...new Set((data ?? []).map((c) => c.category))].sort(), [data]);
  if (loading || !data) return <Spinner />;
  const list = data.filter(
    (c) =>
      (!q || c.title.toLowerCase().includes(q.toLowerCase())) &&
      (!cat || c.category === cat) &&
      (!diff || c.difficulty === diff) &&
      (!status || (status === 'solved' ? c.solved : !c.solved)),
  );
  return (
    <div>
      <PageHeader icon={<Flag className="size-5" />} title="Topshiriqlar katalogi" subtitle={`${data.length} tadan ${data.filter((c) => c.solved).length} tasi yechilgan`} />
      <div className="mb-5 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <div className="relative">
          <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-slate-500" />
          <Input placeholder="Qidirish…" className="pl-9" value={q} onChange={(e) => setQ(e.target.value)} />
        </div>
        <Select value={cat} onChange={(e) => setCat(e.target.value)}>
          <option value="">Barcha toifalar</option>
          {cats.map((c) => <option key={c}>{c}</option>)}
        </Select>
        <Select value={diff} onChange={(e) => setDiff(e.target.value)}>
          <option value="">Barcha qiyinliklar</option>
          {['BEGINNER', 'EASY', 'MEDIUM', 'HARD', 'EXPERT', 'ELITE'].map((d) => <option key={d} value={d}>{DIFF_LABEL[d]}</option>)}
        </Select>
        <Select value={status} onChange={(e) => setStatus(e.target.value)}>
          <option value="">Har qanday holat</option>
          <option value="solved">Yechilgan</option>
          <option value="unsolved">Yechilmagan</option>
        </Select>
      </div>
      {list.length === 0 ? (
        <Card><Empty icon={<Flag className="size-8" />} title="Filtrga mos topshiriq topilmadi" /></Card>
      ) : (
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {list.map((c) => (
            <Link key={c.id} to={`/challenges/${c.id}`}>
              <Card hover className={cn('h-full', c.solved && 'ring-1 ring-mint-500/25')}>
                <div className="flex items-start justify-between gap-2">
                  <div className="flex flex-wrap gap-1.5"><DiffBadge d={c.difficulty} /><Badge tone="slate">{c.category}</Badge>{c.status !== 'VERIFIED' && <Badge tone="amber">{CH_STATUS_LABEL[c.status]}</Badge>}</div>
                  {c.solved && <CheckCircle2 className="size-5 shrink-0 text-mint-400" />}
                </div>
                <h3 className="mt-3 font-semibold text-white">{c.title}</h3>
                <p className="mt-1 line-clamp-2 text-sm text-slate-400">{c.description}</p>
                <div className="mt-4 flex items-center justify-between text-xs">
                  <span className="text-slate-500">{c.project?.name ?? 'Mustaqil'}</span>
                  <span className="flex items-center gap-3">
                    <span className="flex items-center gap-1 text-slate-400"><Users className="size-3.5" />{c.solves}</span>
                    <span className="font-bold text-brand-300">{c.xpReward} XP</span>
                  </span>
                </div>
              </Card>
            </Link>
          ))}
        </div>
      )}
    </div>
  );
}
