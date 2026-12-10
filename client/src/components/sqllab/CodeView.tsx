import { Fragment, type ReactNode } from 'react';
import { ShieldAlert, ShieldCheck, Database, ArrowRight, KeyRound, Link2, EyeOff } from 'lucide-react';
import { cn } from '../ui';

export interface CodeNote {
  line: number;
  text: string;
}
export interface CodeBlock {
  title: string;
  lang: 'sql' | 'ts' | 'html' | 'http';
  code: string;
  notes: CodeNote[];
}

const SQL_KW = /\b(SELECT|FROM|WHERE|AND|OR|ORDER|BY|INSERT|INTO|VALUES|UPDATE|DELETE|JOIN|ON|LIMIT|ILIKE|LIKE|IN|AS|UNION|GRANT|ALTER|ROLE|SET|CREATE|LOGIN|PASSWORD|TO|DROP|TABLE|COUNT|ASC|DESC|NULL|NOT|EXISTS)\b/g;
const TS_KW = /\b(const|let|async|await|function|return|if|else|try|catch|export|new|as|typeof|keyof|throw|null|undefined|true|false)\b/g;

/** Kichik, kutubxonasiz sintaksis rang berish: satrlar, izohlar, kalit so'zlar, raqamlar. */
function highlight(line: string, rawLang: 'sql' | 'ts' | 'html' | 'http'): ReactNode[] {
  const lang: 'sql' | 'ts' = rawLang === 'sql' ? 'sql' : 'ts';
  const out: ReactNode[] = [];
  const re = lang === 'sql' ? /(--.*$)|('(?:[^'\\]|\\.)*'?)|(\$\d+)|(\b\d+(?:\.\d+)?\b)/g : /(\/\/.*$)|(`(?:[^`\\]|\\.)*`?|"(?:[^"\\]|\\.)*"?|'(?:[^'\\]|\\.)*'?)|(\$\{[^}]*\}|\$\d+)|(\b\d+(?:\.\d+)?\b)/g;
  let last = 0;
  let m: RegExpExecArray | null;
  const kw = (text: string, key: string) => {
    const parts: ReactNode[] = [];
    let i = 0;
    const r = new RegExp(lang === 'sql' ? SQL_KW.source : `${TS_KW.source}|${SQL_KW.source}`, 'g');
    let k: RegExpExecArray | null;
    while ((k = r.exec(text))) {
      if (k.index > i) parts.push(text.slice(i, k.index));
      parts.push(<span key={`${key}-${k.index}`} className="text-violet-300 font-semibold">{k[0]}</span>);
      i = k.index + k[0].length;
    }
    parts.push(text.slice(i));
    return parts;
  };
  while ((m = re.exec(line))) {
    if (m.index > last) out.push(...kw(line.slice(last, m.index), `t${last}`));
    const [tok] = m;
    const cls = m[1] ? 'text-slate-500 italic' : m[2] ? 'text-amber-200' : m[3] ? 'text-sky-300 font-semibold' : 'text-emerald-300';
    out.push(<span key={`m${m.index}`} className={cls}>{tok}</span>);
    last = m.index + tok.length;
    if (tok.length === 0) re.lastIndex++;
  }
  if (last < line.length) out.push(...kw(line.slice(last), `e${last}`));
  return out;
}

export function CodeView({ block, tone }: { block: CodeBlock; tone?: 'bad' | 'good' }) {
  const lines = block.code.split('\n');
  const noted = new Map(block.notes.map((n, i) => [n.line, i + 1]));
  const ring = tone === 'bad' ? 'ring-rose-500/30' : tone === 'good' ? 'ring-emerald-500/30' : 'ring-white/10';
  const mark = tone === 'bad' ? 'bg-rose-500/10 border-l-rose-400' : 'bg-emerald-500/10 border-l-emerald-400';
  return (
    <div className={cn('overflow-hidden rounded-xl bg-ink-950 ring-1', ring)}>
      <div className="flex items-center gap-2 border-b border-white/5 px-3 py-2 text-xs font-semibold">
        {tone === 'bad' ? <ShieldAlert className="size-4 text-rose-300" /> : tone === 'good' ? <ShieldCheck className="size-4 text-emerald-300" /> : null}
        <span className={tone === 'bad' ? 'text-rose-200' : tone === 'good' ? 'text-emerald-200' : 'text-slate-300'}>{block.title}</span>
        <span className="ml-auto rounded bg-white/5 px-1.5 py-0.5 font-mono text-[10px] uppercase text-slate-500">{block.lang}</span>
      </div>
      <pre className="overflow-x-auto py-2 font-mono text-[12.5px] leading-6">
        {lines.map((ln, i) => {
          const n = noted.get(i + 1);
          return (
            <div key={i} className={cn('flex border-l-2 border-transparent pr-4', !!n && mark)}>
              <span className="w-10 shrink-0 select-none pr-3 text-right text-slate-600">{i + 1}</span>
              <code className="whitespace-pre text-slate-200">{highlight(ln, block.lang)}</code>
              {n && <span className="ml-3 grid size-5 shrink-0 place-items-center self-center rounded-full bg-white/10 text-[10px] font-bold text-white">{n}</span>}
            </div>
          );
        })}
      </pre>
      {block.notes.length > 0 && (
        <ol className="space-y-1.5 border-t border-white/5 px-4 py-3 text-[13px] text-slate-300">
          {block.notes.map((n, i) => (
            <li key={i} className="flex gap-2">
              <span className="grid size-5 shrink-0 place-items-center rounded-full bg-white/10 text-[10px] font-bold text-white">{i + 1}</span>
              <span><b className="text-slate-400">{n.line}-qator:</b> {n.text}</span>
            </li>
          ))}
        </ol>
      )}
    </div>
  );
}

export function CompareView({ vulnerable, secure }: { vulnerable: CodeBlock; secure: CodeBlock }) {
  return (
    <div className="grid gap-4 xl:grid-cols-2">
      <CodeView block={vulnerable} tone="bad" />
      <CodeView block={secure} tone="good" />
    </div>
  );
}

export function FlowView({ steps, tone = 'neutral' }: { steps: string[]; tone?: 'neutral' | 'bad' | 'good' }) {
  const c = tone === 'bad' ? 'ring-rose-500/30 bg-rose-500/5' : tone === 'good' ? 'ring-emerald-500/30 bg-emerald-500/5' : 'ring-white/10 bg-ink-900/60';
  return (
    <div className="flex flex-wrap items-center gap-2">
      {steps.map((s, i) => (
        <Fragment key={i}>
          <div className={cn('rounded-xl px-3 py-2 text-sm text-slate-200 ring-1', c)}>
            <span className="mr-1.5 text-xs font-bold text-brand-300">{i + 1}.</span>
            {s}
          </div>
          {i < steps.length - 1 && <ArrowRight className="size-4 shrink-0 text-slate-500" />}
        </Fragment>
      ))}
    </div>
  );
}

export interface SchemaTable {
  name: string;
  description: string;
  columns: { name: string; type: string; key: string; sensitive?: boolean }[];
  rows: Record<string, string | number>[];
}

export function TableView({ t }: { t: SchemaTable }) {
  return (
    <div className="overflow-hidden rounded-xl bg-ink-950 ring-1 ring-white/10">
      <div className="flex items-center gap-2 border-b border-white/5 px-3 py-2">
        <Database className="size-4 text-brand-300" />
        <span className="font-mono text-sm font-bold text-white">{t.name}</span>
        <span className="text-xs text-slate-500">— {t.description}</span>
      </div>
      <div className="grid gap-0 border-b border-white/5 px-3 py-2 text-xs">
        {t.columns.map((c) => (
          <div key={c.name} className="flex items-center gap-2 py-0.5">
            {c.key.startsWith('PK') ? <KeyRound className="size-3 text-amber-300" /> : c.key.startsWith('FK') ? <Link2 className="size-3 text-sky-300" /> : c.sensitive ? <EyeOff className="size-3 text-rose-300" /> : <span className="size-3" />}
            <span className="font-mono text-slate-200">{c.name}</span>
            <span className="font-mono text-slate-500">{c.type}</span>
            {c.key && <span className="ml-auto rounded bg-white/5 px-1.5 text-[10px] text-slate-400">{c.key}</span>}
            {c.sensitive && <span className="ml-auto rounded bg-rose-500/10 px-1.5 text-[10px] text-rose-300">maxfiy</span>}
          </div>
        ))}
      </div>
      <div className="overflow-x-auto">
        <table className="w-full text-xs">
          <thead>
            <tr className="text-left text-slate-500">
              {t.columns.map((c) => (
                <th key={c.name} className="px-3 py-1.5 font-mono font-medium">{c.name}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {t.rows.map((r, i) => (
              <tr key={i} className="border-t border-white/5">
                {t.columns.map((c) => (
                  <td key={c.name} className={cn('px-3 py-1.5 font-mono', c.sensitive ? 'text-rose-300/70' : 'text-slate-300')}>{String(r[c.name])}</td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
