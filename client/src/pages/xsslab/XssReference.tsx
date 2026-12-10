import { Link } from 'react-router-dom';
import { ArrowLeft, GitCompare, Table2 } from 'lucide-react';
import { useApi } from '../../lib/hooks';
import { Card, PageHeader, Spinner } from '../../components/ui';
import { CompareView, FlowView } from '../../components/sqllab/CodeView';
import { DatasetView } from '../../components/xsslab/DatasetView';

export function XssCompare() {
  const { data, loading } = useApi<any[]>('/xss-lab/comparisons');
  if (loading || !data) return <Spinner />;
  return (
    <div className="space-y-6">
      <Link to="/xss-lab" className="inline-flex items-center gap-1 text-sm text-slate-400 hover:text-white"><ArrowLeft className="size-4" /> VulnXSS</Link>
      <PageHeader icon={<GitCompare className="size-5" />} title="Kod taqqoslash" subtitle="Loyihaning haqiqiy React + Express stekida zaif va xavfsiz chiqarish yonma-yon." />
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

export function XssData() {
  const { data, loading } = useApi<any>('/xss-lab/datasets');
  if (loading || !data) return <Spinner />;
  return (
    <div className="space-y-6">
      <Link to="/xss-lab" className="inline-flex items-center gap-1 text-sm text-slate-400 hover:text-white"><ArrowLeft className="size-4" /> VulnXSS</Link>
      <PageHeader icon={<Table2 className="size-5" />} title="VulnBoard ma'lumotlari" subtitle="Sintetik jamoa platformasi ma'lumotlari. Haqiqiy foydalanuvchilar yoki maxfiy ma'lumot yo'q." />
      <div className="grid gap-4 xl:grid-cols-2">{data.datasets.map((d: any) => <DatasetView key={d.name} d={d} />)}</div>
      <Card className="space-y-4">
        <h3 className="font-semibold text-white">Brauzer render oqimi</h3>
        <FlowView steps={['Foydalanuvchi kiritadi', 'Ilova', 'Server / baza', 'HTML javob', 'Brauzer parseri', 'DOM', 'Chiqish']} />
        <div>
          <p className="mb-2 text-sm font-semibold text-rose-300">Zaif: xom chiqarish</p>
          <FlowView tone="bad" steps={['Ishonchsiz matn', 'innerHTML / dangerouslySetInnerHTML', 'Brauzer teg sifatida tahlil qiladi', 'Skript ishga tushishi mumkin']} />
        </div>
        <div>
          <p className="mb-2 text-sm font-semibold text-emerald-300">Xavfsiz: kontekstga mos chiqarish</p>
          <FlowView tone="good" steps={['Ishonchsiz matn', 'Ekranlash / textContent / sanitizatsiya', 'Faqat matn sifatida', 'Teg faollashmaydi']} />
        </div>
        <div>
          <p className="mb-2 text-xs font-semibold uppercase tracking-wider text-slate-400">Kontekstlar va mos himoya</p>
          <div className="grid gap-2 text-sm text-slate-300 sm:grid-cols-2">
            {[['HTML matn', 'Ekranlash yoki {matn}'], ['HTML atribut', 'Ekranlash + qo\'shtirnoq'], ['URL (href/src)', 'Sxema ruxsat ro\'yxati'], ['JavaScript', 'JSON.stringify / data-atribut'], ['DOM insert', 'textContent, innerHTML emas']].map(([ctx, fix]) => (
              <div key={ctx} className="flex items-center justify-between rounded-lg bg-ink-900/50 px-3 py-2 ring-1 ring-white/5"><span className="font-semibold text-white">{ctx}</span><span className="text-xs text-mint-300">{fix}</span></div>
            ))}
          </div>
        </div>
      </Card>
    </div>
  );
}
