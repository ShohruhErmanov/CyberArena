import { useState } from 'react';
import { RotateCcw, Lock, ShieldAlert, ShieldCheck, MousePointerClick, Globe } from 'lucide-react';
import { Badge, cn } from '../ui';

export interface Demo {
  label: string;
  context: 'html' | 'attribute' | 'url' | 'js' | 'dom';
  input: string;
  active: boolean;
  secureResult: string;
}

const CTX_LABEL: Record<Demo['context'], string> = {
  html: 'HTML matn konteksti',
  attribute: 'Atribut konteksti',
  url: 'URL konteksti',
  js: 'JavaScript konteksti',
  dom: 'DOM insert konteksti',
};

/**
 * XAVFSIZ virtual brauzer. Hech qachon ishonchsiz kirishni HTML sifatida JOYLAMAYDI
 * (dangerouslySetInnerHTML/innerHTML ishlatilmaydi). Faol kontent bo'lsa, faqat zararsiz
 * ko'rsatkich chiziladi; zararsiz teglar uchun «HTML sifatida talqin qilinardi» izohi beriladi.
 */
export function VirtualBrowser({ demos, appName = 'VulnBoard' }: { demos: Demo[]; appName?: string }) {
  const [i, setI] = useState(0);
  const [reloadKey, setReloadKey] = useState(0);
  const d = demos[i];
  if (!d) return null;
  const hasInertMarkup = /<[a-z]/i.test(d.input) && !d.active;

  return (
    <div className="overflow-hidden rounded-2xl ring-1 ring-white/10">
      {/* Brauzer chrome */}
      <div className="flex items-center gap-2 bg-ink-800 px-3 py-2">
        <div className="flex gap-1.5">
          <span className="size-3 rounded-full bg-rose-400/70" />
          <span className="size-3 rounded-full bg-amber-400/70" />
          <span className="size-3 rounded-full bg-mint-400/70" />
        </div>
        <button onClick={() => setReloadKey((k) => k + 1)} className="rounded p-1 text-slate-400 hover:bg-white/10" title="Qayta yuklash"><RotateCcw className="size-3.5" /></button>
        <div className="flex flex-1 items-center gap-1.5 rounded-lg bg-ink-950 px-2.5 py-1 text-xs text-slate-400">
          <Lock className="size-3 text-mint-400" />
          <span className="font-mono">lab.local/{appName.toLowerCase()}</span>
        </div>
        <span className="flex items-center gap-1 text-[10px] text-slate-500"><Globe className="size-3" /> izolyatsiyalangan</span>
      </div>

      {/* Namuna tanlash */}
      <div className="flex flex-wrap gap-1.5 border-b border-white/5 bg-ink-900/60 px-3 py-2">
        {demos.map((x, j) => (
          <button key={j} onClick={() => { setI(j); setReloadKey((k) => k + 1); }} className={cn('rounded-lg px-2.5 py-1 text-xs font-medium transition', i === j ? 'bg-brand-600/30 text-white ring-1 ring-brand-500/40' : 'text-slate-400 hover:bg-white/5')}>
            {x.label}
          </button>
        ))}
        <span className="ml-auto self-center"><Badge tone="slate">{CTX_LABEL[d.context]}</Badge></span>
      </div>

      {/* Kiritish */}
      <div className="border-b border-white/5 bg-ink-950/60 px-4 py-2.5">
        <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">Kiritilgan qiymat</p>
        <code className="mt-0.5 block break-all font-mono text-sm text-amber-200">{d.input}</code>
      </div>

      {/* Ikki panel: zaif vs xavfsiz */}
      <div key={reloadKey} className="grid gap-px bg-white/5 sm:grid-cols-2">
        <div className="bg-ink-950 p-4">
          <p className="mb-2 flex items-center gap-1.5 text-xs font-semibold text-rose-300"><ShieldAlert className="size-4" /> Zaif chiqarish (innerHTML / dangerouslySetInnerHTML)</p>
          <div className="min-h-20 rounded-xl bg-white p-3 text-sm text-slate-900 ring-1 ring-white/10">
            {d.active ? (
              <div className="flex items-start gap-2 rounded-lg bg-rose-50 p-2 text-rose-700 ring-1 ring-rose-200">
                <MousePointerClick className="mt-0.5 size-4 shrink-0" />
                <span><b>⚠ Bu yerda ishonchsiz skript ishga tushardi.</b> Haqiqiy, himoyasiz saytda bu zararli bo'lardi. (Bu lab xavfsizlik uchun skriptni bajarmaydi — faqat shu ko'rsatkichni chizadi.)</span>
              </div>
            ) : hasInertMarkup ? (
              <div className="text-slate-700">
                <span className="rounded bg-amber-50 px-1.5 py-0.5 text-xs text-amber-700 ring-1 ring-amber-200">HTML sifatida talqin qilinardi</span>
                <p className="mt-1.5">Masalan, <code className="rounded bg-slate-100 px-1 font-mono text-xs">{d.input}</code> ichidagi teglar formatlanib ko'rinardi (HTML inyeksiya).</p>
              </div>
            ) : (
              <span>{d.input}</span>
            )}
          </div>
        </div>
        <div className="bg-ink-950 p-4">
          <p className="mb-2 flex items-center gap-1.5 text-xs font-semibold text-mint-300"><ShieldCheck className="size-4" /> Xavfsiz chiqarish (textContent / {'{matn}'} / safeHref)</p>
          <div className="min-h-20 rounded-xl bg-white p-3 text-sm text-slate-900 ring-1 ring-white/10">
            <span className="rounded bg-mint-50 px-1.5 py-0.5 text-xs text-emerald-700 ring-1 ring-emerald-200">matn sifatida</span>
            <p className="mt-1.5 break-all">{d.secureResult}</p>
          </div>
        </div>
      </div>
    </div>
  );
}
