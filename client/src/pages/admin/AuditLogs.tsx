import { useState } from 'react';
import { ScrollText, Search } from 'lucide-react';
import { useApi } from '../../lib/hooks';
import { Card, Input, PageHeader, Spinner, fmtDate, ROLE_LABEL } from '../../components/ui';

export default function AuditLogs() {
  const [q, setQ] = useState('');
  const [applied, setApplied] = useState('');
  const { data, loading } = useApi<any[]>(`/users/admin/audit${applied ? `?action=${encodeURIComponent(applied)}` : ''}`);
  return (
    <div>
      <PageHeader icon={<ScrollText className="size-5" />} title="Audit jurnali" subtitle="Platformadagi xavfsizlikka oid harakatlar (so'nggi 200 ta)." />
      <form onSubmit={(e) => { e.preventDefault(); setApplied(q); }} className="mb-4 flex max-w-md gap-2">
        <div className="relative flex-1"><Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-slate-500" /><Input className="pl-9" placeholder="Harakat bo'yicha filtr (masalan: bounty, lab, login)" value={q} onChange={(e) => setQ(e.target.value)} /></div>
      </form>
      {loading || !data ? <Spinner /> : (
        <Card className="overflow-x-auto p-0">
          <table className="w-full min-w-[800px] text-sm">
            <thead><tr className="border-b border-white/5 text-left text-[11px] uppercase tracking-wider text-slate-500"><th className="px-5 py-3">Vaqt</th><th>Kim</th><th>Harakat</th><th>Obyekt</th><th>Tafsilotlar</th><th className="px-5">IP</th></tr></thead>
            <tbody>
              {data.map((l) => (
                <tr key={l.id} className="border-b border-white/5 align-top last:border-0">
                  <td className="whitespace-nowrap px-5 py-2.5 text-xs text-slate-400">{fmtDate(l.createdAt)}</td>
                  <td className="text-slate-200">{l.actor?.username ?? 'tizim'} <span className="text-xs text-slate-500">{l.actor ? ROLE_LABEL[l.actor.role] : ''}</span></td>
                  <td><span className="rounded bg-brand-500/10 px-1.5 py-0.5 font-mono text-xs text-brand-300">{l.action}</span></td>
                  <td className="max-w-32 truncate font-mono text-xs text-slate-500">{l.target ?? '—'}</td>
                  <td className="max-w-xs truncate font-mono text-xs text-slate-400">{l.meta ? JSON.stringify(l.meta) : ''}</td>
                  <td className="px-5 font-mono text-xs text-slate-500">{l.ip ?? ''}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </Card>
      )}
    </div>
  );
}
