import { Link } from 'react-router-dom';
import { ArrowLeft, GitCompare, Table2, Link2 } from 'lucide-react';
import { useApi } from '../../lib/hooks';
import { Card, PageHeader, Spinner } from '../../components/ui';
import { CompareView, FlowView, TableView } from '../../components/sqllab/CodeView';

export function SqlCompare() {
  const { data, loading } = useApi<any[]>('/sql-lab/comparisons');
  if (loading || !data) return <Spinner />;
  return (
    <div className="space-y-6">
      <Link to="/sql-lab" className="inline-flex items-center gap-1 text-sm text-slate-400 hover:text-white"><ArrowLeft className="size-4" /> VulnSQL</Link>
      <PageHeader icon={<GitCompare className="size-5" />} title="Kod taqqoslash" subtitle="Loyihaning haqiqiy PostgreSQL + Prisma stekida zaif va xavfsiz so'rovlar yonma-yon." />
      {data.map((c) => (
        <Card key={c.key} className="space-y-3">
          <h2 className="text-lg font-bold text-white">{c.title}</h2>
          <p className="text-sm text-slate-400">{c.intro}</p>
          <CompareView vulnerable={c.vulnerable} secure={c.secure} />
        </Card>
      ))}
    </div>
  );
}

export function SqlSchema() {
  const { data, loading } = useApi<any>('/sql-lab/schema');
  if (loading || !data) return <Spinner />;
  return (
    <div className="space-y-6">
      <Link to="/sql-lab" className="inline-flex items-center gap-1 text-sm text-slate-400 hover:text-white"><ArrowLeft className="size-4" /> VulnSQL</Link>
      <PageHeader icon={<Table2 className="size-5" />} title="Ma'lumotlar bazasi sxemasi" subtitle="VulnSQL Store'ning sintetik ma'lumotlar bazasi. Haqiqiy akkauntlar yo'q, parol xeshlari yashirilgan." />
      <div className="grid gap-4 xl:grid-cols-3">{data.tables.map((t: any) => <TableView key={t.name} t={t} />)}</div>
      <Card>
        <h3 className="mb-2 flex items-center gap-2 font-semibold text-white"><Link2 className="size-4 text-sky-300" /> Bog'lanishlar</h3>
        {data.relations.map((r: any) => (
          <p key={r.from} className="text-sm text-slate-300"><code className="font-mono text-sky-300">{r.from}</code> → <code className="font-mono text-amber-300">{r.to}</code> — {r.label}</p>
        ))}
      </Card>
      <Card className="space-y-4">
        <h3 className="font-semibold text-white">So'rov bajarilish oqimi</h3>
        <div>
          <p className="mb-2 text-sm font-semibold text-rose-300">Zaif: satr ulash</p>
          <FlowView tone="bad" steps={["Foydalanuvchi qiymati", "SQL matniga qo'shiladi", 'Baza butun matnni tahlil qiladi', "Qiymat so'rov tuzilmasiga ta'sir qilishi mumkin"]} />
        </div>
        <div>
          <p className="mb-2 text-sm font-semibold text-emerald-300">Xavfsiz: parametrlangan so'rov</p>
          <FlowView tone="good" steps={["Doimiy SQL matni ($1 joy belgisi)", 'Baza matnni tahlil qiladi', 'Qiymat alohida biriktiriladi', "Qiymat faqat ma'lumot sifatida ishlatiladi"]} />
        </div>
      </Card>
    </div>
  );
}
