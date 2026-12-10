import { Database } from 'lucide-react';

export interface Dataset {
  name: string;
  title: string;
  description: string;
  columns: string[];
  rows: Record<string, string | number>[];
}

export function DatasetView({ d }: { d: Dataset }) {
  return (
    <div className="overflow-hidden rounded-xl bg-ink-950 ring-1 ring-white/10">
      <div className="flex items-center gap-2 border-b border-white/5 px-3 py-2">
        <Database className="size-4 text-brand-300" />
        <span className="font-mono text-sm font-bold text-white">{d.title}</span>
        <span className="text-xs text-slate-500">— {d.description}</span>
      </div>
      <div className="overflow-x-auto">
        <table className="w-full text-xs">
          <thead>
            <tr className="text-left text-slate-500">
              {d.columns.map((c) => <th key={c} className="px-3 py-1.5 font-mono font-medium">{c}</th>)}
            </tr>
          </thead>
          <tbody>
            {d.rows.map((r, i) => (
              <tr key={i} className="border-t border-white/5">
                {d.columns.map((c) => <td key={c} className="px-3 py-1.5 font-mono text-slate-300">{String(r[c] ?? '')}</td>)}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
