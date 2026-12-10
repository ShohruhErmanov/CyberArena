import { Link } from 'react-router-dom';
import { ArrowLeft, GitCompare, Table2 } from 'lucide-react';
import { useApi } from '../../lib/hooks';
import { Card, PageHeader, Spinner } from '../../components/ui';
import { CompareView, FlowView } from '../../components/sqllab/CodeView';
import { DatasetView } from '../../components/xsslab/DatasetView';

export function CsrfCompare() {
  const { data, loading } = useApi<any[]>('/csrf-lab/comparisons');
  if (loading || !data) return <Spinner />;
  return (
    <div className="space-y-6">
      <Link to="/csrf-lab" className="inline-flex items-center gap-1 text-sm text-slate-400 hover:text-white"><ArrowLeft className="size-4" /> VulnCSRF</Link>
      <PageHeader icon={<GitCompare className="size-5" />} title="Kod taqqoslash" subtitle="Loyihaning haqiqiy React + Express stekida zaif va xavfsiz CSRF/sessiya himoyasi yonma-yon." />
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

export function CsrfData() {
  const { data, loading } = useApi<any>('/csrf-lab/datasets');
  if (loading || !data) return <Spinner />;
  return (
    <div className="space-y-6">
      <Link to="/csrf-lab" className="inline-flex items-center gap-1 text-sm text-slate-400 hover:text-white"><ArrowLeft className="size-4" /> VulnCSRF</Link>
      <PageHeader icon={<Table2 className="size-5" />} title="VulnBank ma'lumotlari" subtitle="Fiktiv «VulnBank — o'quv muhiti» ma'lumotlari. Haqiqiy to'lov funksiyasi, foydalanuvchilar, tokenlar yoki maxfiy ma'lumot yo'q." />
      <div className="grid gap-4 xl:grid-cols-2">{data.datasets.map((d: any) => <DatasetView key={d.name} d={d} />)}</div>
      <Card className="space-y-4">
        <h3 className="font-semibold text-white">Holatni o'zgartiruvchi so'rov oqimi</h3>
        <FlowView steps={['Foydalanuvchi bankka kirgan', "Brauzer so'rov yuboradi", "Cookie avtomatik qo'shiladi", 'Server tekshiradi', 'Amal bajariladi / rad etiladi']} />
        <div>
          <p className="mb-2 text-sm font-semibold text-rose-300">Zaif: faqat cookie'ga tayanish</p>
          <FlowView tone="bad" steps={["Boshqa sahifadan boshlangan so'rov", "SameSite=None cookie qo'shiladi", 'Token / Origin tekshirilmaydi', 'Foydalanuvchi niyatisiz amal']} />
        </div>
        <div>
          <p className="mb-2 text-sm font-semibold text-emerald-300">Xavfsiz: chuqur himoya</p>
          <FlowView tone="good" steps={["SameSite=Lax — cookie qo'shilmaydi", "Origin ishonchli ro'yxatda emas", "CSRF token yo'q / mos emas", '403 — rad etildi']} />
        </div>
        <div>
          <p className="mb-2 text-xs font-semibold uppercase tracking-wider text-slate-400">Qatlamlar va ular nimadan himoya qiladi</p>
          <div className="grid gap-2 text-sm text-slate-300 sm:grid-cols-2">
            {[['CSRF token', "Saytlararo so'rov soxtalashtirish"], ['SameSite=Lax/Strict', "Cookie saytlararo POST'da yuborilmaydi"], ['Origin / Referer', "Ishonchsiz kelib chiqish"], ['HttpOnly', "JS cookie'ni o'qiy olmaydi"], ['Secure', 'Faqat HTTPS orqali'], ["Login'da aylanish", 'Session fixation'], ['Muddat + server logout', 'Eskirgan / tashlab ketilgan sessiya']].map(([ctx, fix]) => (
              <div key={ctx} className="flex items-center justify-between gap-2 rounded-lg bg-ink-900/50 px-3 py-2 ring-1 ring-white/5"><span className="font-semibold text-white">{ctx}</span><span className="text-right text-xs text-mint-300">{fix}</span></div>
            ))}
          </div>
        </div>
      </Card>
    </div>
  );
}
