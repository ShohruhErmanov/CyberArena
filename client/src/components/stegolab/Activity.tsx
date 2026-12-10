// Vazifa va topshiriqlar uchun umumiy ish stoli va javob shakli.
import { useState } from 'react';
import { BarChart3, Binary, CheckCircle2, Columns2, FileSearch, FlaskConical, ImageIcon, XCircle } from 'lucide-react';
import { Input, Select, Tabs, cn } from '../ui';
import { AnalysisPanel, CompareFiles, FileInspector, WithSamples } from './SampleTools';
import { LsbVisualizer } from './LsbVisualizer';
import { Simulator } from './Simulator';
import type { Answer, Answers, Field, SampleSet, StegoTool } from '../../lib/stego';

const TOOL: Record<StegoTool, { label: string; icon: React.ReactNode }> = {
  inspector: { label: 'Fayl inspektori', icon: <FileSearch className="size-3.5" /> },
  compare: { label: 'Solishtirish', icon: <Columns2 className="size-3.5" /> },
  visualizer: { label: 'LSB vizualizatori', icon: <Binary className="size-3.5" /> },
  simulator: { label: 'Simulyator', icon: <FlaskConical className="size-3.5" /> },
  analysis: { label: 'LSB tahlili', icon: <BarChart3 className="size-3.5" /> },
};

export function Workspace({ tools, samples = 'gallery', onAttach }: { tools: StegoTool[]; samples?: SampleSet; onAttach?: (image: string) => void }) {
  const [tool, setTool] = useState<StegoTool>(tools[0]);
  const active = tools.includes(tool) ? tool : tools[0];
  if (!tools.length) return null;
  return (
    <div className="space-y-4">
      {tools.length > 1 && <Tabs value={active} onChange={setTool} tabs={tools.map((t) => ({ value: t, ...TOOL[t] }))} />}
      {active === 'visualizer' && <LsbVisualizer />}
      {active === 'simulator' && (
        <WithSamples set="cover">
          {(covers) => (samples === 'cover' ? <Simulator covers={covers} onAttach={onAttach} /> : <WithSamples set={samples}>{(targets) => <Simulator covers={covers} targets={targets.filter((t) => t.image.startsWith('data:image/png'))} onAttach={onAttach} />}</WithSamples>)}
        </WithSamples>
      )}
      {active === 'inspector' && <WithSamples key={samples} set={samples}>{(s) => <FileInspector samples={s} />}</WithSamples>}
      {active === 'compare' && <WithSamples key={samples} set={samples}>{(s) => <CompareFiles samples={s} />}</WithSamples>}
      {active === 'analysis' && <WithSamples key={samples} set={samples}>{(s) => <AnalysisPanel samples={s} />}</WithSamples>}
    </div>
  );
}

const optionClass = (on: boolean) =>
  cn('flex cursor-pointer items-start gap-2.5 rounded-xl px-3 py-2.5 text-sm ring-1 transition has-disabled:cursor-default has-focus-visible:outline-2 has-focus-visible:outline-brand-400', on ? 'bg-brand-600/25 text-white ring-brand-500/50' : 'bg-ink-950/60 text-slate-300 ring-white/10 hover:ring-white/25');

export function Options({ name, options, value, multi, onChange, disabled }: { name: string; options: string[]; value: number[]; multi?: boolean; onChange: (v: number[]) => void; disabled?: boolean }) {
  return (
    <div className="grid gap-2 sm:grid-cols-2">
      {options.map((o, i) => {
        const on = value.includes(i);
        return (
          <label key={i} className={optionClass(on)}>
            <input type={multi ? 'checkbox' : 'radio'} name={name} checked={on} disabled={disabled} className="mt-0.5 size-4 shrink-0 accent-brand-500"
              onChange={() => onChange(multi ? (on ? value.filter((x) => x !== i) : [...value, i]) : [i])} />
            <span className="min-w-0 break-words">{o}</span>
          </label>
        );
      })}
    </div>
  );
}

/** Barcha maydon to'ldirilganmi (moslashtirishda -1 — tanlanmagan). */
export const isComplete = (fields: Field[], a: Answers) =>
  fields.every((f) => {
    const v = a[f.id];
    if (f.kind === 'choice') return typeof v === 'number';
    if (f.kind === 'multi') return Array.isArray(v) && v.length > 0;
    if (f.kind === 'match') return Array.isArray(v) && v.length === f.left.length && v.every((x) => x >= 0);
    return typeof v === 'string' && v.trim().length > 0;
  });

export function AnswerForm({ idPrefix, fields, answers, onChange, result, disabled }: { idPrefix: string; fields: Field[]; answers: Answers; onChange: (id: string, v: Answer) => void; result?: Record<string, boolean>; disabled?: boolean }) {
  return (
    <div className="space-y-5">
      {fields.map((f) => {
        const name = `${idPrefix}-${f.id}`;
        const v = answers[f.id];
        const ok = result?.[f.id];
        return (
          <fieldset key={f.id} disabled={disabled} className="min-w-0">
            <legend className="mb-2 flex items-center gap-2 text-sm font-semibold text-white">
              {f.label}
              {ok === true && <span className="inline-flex items-center gap-1 text-xs text-mint-400"><CheckCircle2 className="size-3.5" /> To'g'ri</span>}
              {ok === false && <span className="inline-flex items-center gap-1 text-xs text-rose-300"><XCircle className="size-3.5" /> Qayta ko'ring</span>}
            </legend>
            {f.kind === 'choice' && <Options name={name} options={f.options} value={typeof v === 'number' ? [v] : []} onChange={(x) => onChange(f.id, x[0])} disabled={disabled} />}
            {f.kind === 'multi' && <Options multi name={name} options={f.options} value={Array.isArray(v) ? v : []} onChange={(x) => onChange(f.id, x)} disabled={disabled} />}
            {f.kind === 'match' && (
              <div className="space-y-2">
                {f.left.map((l, i) => {
                  const cur = Array.isArray(v) ? v : f.left.map(() => -1);
                  return (
                    <div key={i} className="grid items-center gap-2 rounded-xl bg-ink-950/60 p-3 ring-1 ring-white/10 sm:grid-cols-2">
                      <span className="text-sm text-slate-200">{l}</span>
                      <Select aria-label={`${l} uchun mos javob`} value={cur[i] ?? -1} onChange={(e) => onChange(f.id, cur.map((x, k) => (k === i ? Number(e.target.value) : x)))}>
                        <option value={-1}>— tanlang —</option>
                        {f.right.map((r, k) => <option key={k} value={k}>{r}</option>)}
                      </Select>
                    </div>
                  );
                })}
              </div>
            )}
            {f.kind === 'text' && <Input aria-label={f.label} value={typeof v === 'string' ? v : ''} maxLength={f.maxLength} placeholder={f.placeholder} autoComplete="off" spellCheck={false} onChange={(e) => onChange(f.id, e.target.value)} className="max-w-sm font-mono" />}
            {f.kind === 'image' && (
              typeof v === 'string' && v
                ? <div className="flex items-center gap-3 rounded-xl bg-mint-500/10 p-3 ring-1 ring-mint-500/30"><img src={v} alt="Biriktirilgan rasm" className="h-14 rounded" style={{ imageRendering: 'pixelated' }} /><span className="text-sm text-mint-200">Rasm biriktirildi</span></div>
                : <p className="flex items-center gap-2 rounded-xl bg-ink-950/60 px-3 py-3 text-sm text-slate-400 ring-1 ring-white/10"><ImageIcon className="size-4 shrink-0" /> Simulyatorda xabarni yashiring va «Yaratilgan rasmni biriktirish» tugmasini bosing.</p>
            )}
          </fieldset>
        );
      })}
    </div>
  );
}
