// LSB vizualizatori: piksel → ikkilik → LSB → oldin/keyin → xabar bitlari → qayta tiklash.
import { useMemo, useState } from 'react';
import { ArrowRight, RotateCcw } from 'lucide-react';
import { useApi } from '../../lib/hooks';
import { Button, Input, Label, cn } from '../ui';
import { Loadable } from './SampleTools';
import { bin, bitsToText, embedBits, textToBits, type Pixel } from '../../lib/stego';

const CH = ['R', 'G', 'B'] as const;
const CH_TONE = ['text-rose-300', 'text-emerald-300', 'text-sky-300'];
const rgb = (p: Pixel) => `rgb(${p.join(',')})`;

/** Oxirgi bit ajratib ko'rsatilgan 8 bitli yozuv. */
export function Bits({ value, changed, className }: { value: number; changed?: boolean; className?: string }) {
  const b = bin(value);
  return (
    <span className={cn('font-mono tabular-nums', className)} aria-label={`${value}, ikkilik ${b}`}>
      <span className="text-slate-400">{b.slice(0, 7)}</span>
      <span className={cn('ml-px rounded px-0.5 font-bold', changed ? 'bg-amber-400 text-ink-950' : 'bg-brand-500/30 text-brand-200')}>{b[7]}</span>
    </span>
  );
}

function BitFlipper() {
  const [v, setV] = useState(0b10110100);
  const flipped = v ^ 1;
  return (
    <section className="rounded-2xl bg-ink-900/50 p-4 ring-1 ring-white/5">
      <h3 className="font-semibold text-white">1. Bitta bitning kuchi</h3>
      <p className="mt-1 text-sm text-slate-400">Kanal qiymatini o'zgartiring va LSB almashganda nima bo'lishini ko'ring. Bitlarni bosib ham almashtirish mumkin.</p>
      <div className="mt-4 flex flex-wrap items-center gap-4">
        <div>
          <div role="group" aria-label="8 bitli qiymat" className="flex gap-1">
            {[...bin(v)].map((b, i) => (
              <button key={i} type="button" onClick={() => setV(v ^ (1 << (7 - i)))} aria-label={`${7 - i}-bit, qiymati ${b}, vazni ${1 << (7 - i)}`}
                className={cn('cursor-pointer rounded-lg py-1.5 text-center font-mono ring-1 transition focus-visible:outline-2 focus-visible:outline-brand-400', i === 7 ? 'bg-brand-600/30 text-white ring-brand-400/60' : 'bg-ink-950 text-slate-300 ring-white/10 hover:ring-white/30')}>
                <span className="block w-8 text-lg font-bold">{b}</span>
                <span className="block text-[10px] text-slate-500">{1 << (7 - i)}</span>
              </button>
            ))}
          </div>
          <input type="range" min={0} max={255} value={v} onChange={(e) => setV(Number(e.target.value))} aria-label="Kanal qiymati" className="mt-3 w-full accent-brand-500" />
        </div>
        <div className="flex items-center gap-3">
          {[v, flipped].map((x, i) => (
            <div key={i} className="flex items-center gap-3">
              {i === 1 && <ArrowRight className="size-5 text-slate-500" aria-hidden />}
              <div className="text-center">
                <div className="mx-auto size-14 rounded-xl ring-1 ring-white/20" style={{ background: `rgb(${x},${x},${x})` }} />
                <p className="mt-1 font-mono text-sm font-bold text-white">{x}</p>
                <Bits value={x} changed={i === 1} className="text-xs" />
              </div>
            </div>
          ))}
          <p className="max-w-40 text-xs text-slate-400">LSB almashdi: farq {Math.abs(flipped - v)} birlik, ya'ni {(100 / 255).toFixed(1)}%.</p>
        </div>
      </div>
    </section>
  );
}

function Encoder({ base }: { base: Pixel[] }) {
  const [text, setText] = useState('HI');
  const [sel, setSel] = useState(0);
  const bits = textToBits(text);
  const used = Math.max(1, Math.ceil(bits.length / 3));
  const before = useMemo(() => base.slice(0, used), [base, used]);
  const after = useMemo(() => embedBits(before, bits), [before, bits]);
  const current = Math.min(sel, used - 1);
  const changed = before.flat().filter((v, i) => v !== after.flat()[i]).length;
  const recovered = after.flat().map((v) => v & 1).join('').slice(0, bits.length);
  const reset = () => { setText('HI'); setSel(0); };

  return (
    <section className="rounded-2xl bg-ink-900/50 p-4 ring-1 ring-white/5">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <h3 className="font-semibold text-white">2. Xabarni piksellarga yozish</h3>
          <p className="mt-1 text-sm text-slate-400">Ko'pi bilan 5 ta lotin belgisi. Piksellar «osmon.png» namunasidan olingan.</p>
        </div>
        <Button size="sm" variant="secondary" onClick={reset}><RotateCcw className="size-3.5" /> Qayta boshlash</Button>
      </div>

      <div className="mt-4 grid gap-4 lg:grid-cols-[180px_1fr]">
        <div>
          <Label>Xabar</Label>
          <Input aria-label="Vizualizator xabari" value={text} maxLength={5} onChange={(e) => setText(e.target.value.replace(/[^\x20-\x7e]/g, ''))} className="font-mono" />
        </div>
        <div>
          <p className="mb-1.5 text-xs font-semibold uppercase tracking-wider text-slate-400">Xabar bitlari</p>
          <div className="flex flex-wrap gap-2">
            {[...text].map((c, i) => (
              <div key={i} className="rounded-lg bg-ink-950 px-2.5 py-1.5 text-center ring-1 ring-white/10">
                <p className="text-xs text-slate-400">«{c}» = {c.charCodeAt(0)}</p>
                <p className="font-mono text-sm tracking-wide text-amber-200">{bin(c.charCodeAt(0))}</p>
              </div>
            ))}
            {!text && <p className="text-sm text-slate-500">Xabar kiriting — bitlar shu yerda paydo bo'ladi.</p>}
          </div>
        </div>
      </div>

      {text && (
        <>
          <p className="mb-1.5 mt-5 text-xs font-semibold uppercase tracking-wider text-slate-400">Piksellar: yuqorida asl, pastda o'zgargan</p>
          <div role="group" aria-label="Piksel tanlash" className="flex flex-wrap gap-1.5">
            {before.map((p, i) => (
              <button key={i} type="button" aria-pressed={i === current} aria-label={`${i + 1}-piksel`} onClick={() => setSel(i)}
                className={cn('cursor-pointer overflow-hidden rounded-lg ring-2 transition focus-visible:outline-2 focus-visible:outline-brand-400', i === current ? 'ring-amber-400' : 'ring-white/10 hover:ring-white/30')}>
                <span className="block h-7 w-9" style={{ background: rgb(p) }} />
                <span className="block h-7 w-9" style={{ background: rgb(after[i]) }} />
              </button>
            ))}
          </div>

          <div className="mt-4 overflow-x-auto">
            <table className="w-full min-w-[560px] text-sm">
              <caption className="pb-2 text-left text-sm text-slate-300">{current + 1}-piksel: rgb({before[current].join(', ')}) → rgb({after[current].join(', ')})</caption>
              <thead><tr className="border-b border-white/10 text-left text-xs text-slate-500"><th className="py-1.5 pr-3">Kanal</th><th className="pr-3">Asl qiymat</th><th className="pr-3">Yoziladigan bit</th><th className="pr-3">Yangi qiymat</th><th>Natija</th></tr></thead>
              <tbody>
                {CH.map((c, k) => {
                  const bit = bits[current * 3 + k];
                  const was = before[current][k];
                  const now = after[current][k];
                  return (
                    <tr key={c} className="border-b border-white/5 last:border-0">
                      <th scope="row" className={cn('py-2 text-left font-bold', CH_TONE[k])}>{c}</th>
                      <td className="pr-3"><span className="mr-2 inline-block w-8 text-right font-mono text-slate-200">{was}</span><Bits value={was} /></td>
                      <td className="pr-3 font-mono font-bold text-amber-200">{bit ?? '—'}</td>
                      <td className="pr-3"><span className="mr-2 inline-block w-8 text-right font-mono text-slate-200">{now}</span><Bits value={now} changed={was !== now} /></td>
                      <td className="text-xs text-slate-400">{bit === undefined ? 'Ishlatilmaydi' : was === now ? "LSB mos edi, o'zgarmadi" : "LSB o'zgardi"}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          <div className="mt-5 rounded-xl bg-ink-950 p-4 ring-1 ring-white/10">
            <p className="text-xs font-semibold uppercase tracking-wider text-slate-400">Tiklash: o'zgargan piksellarning LSB'lari ketma-ket o'qiladi</p>
            <p className="mt-2 break-all font-mono text-sm text-brand-200">{recovered.match(/.{1,8}/g)?.join(' ')}</p>
            <p className="mt-2 text-sm text-slate-300">Tiklangan xabar: <b className="rounded bg-mint-500/15 px-2 py-0.5 font-mono text-mint-400">{bitsToText(recovered)}</b></p>
            <p className="mt-2 text-xs text-slate-500">{bits.length} bit yozildi, ulardan faqat {changed} tasida kanal qiymati o'zgardi.</p>
          </div>
        </>
      )}
    </section>
  );
}

export function LsbVisualizer() {
  const st = useApi<{ pixels: Pixel[] }>('/stego-lab/samples/cover-sky/pixels?row=88&count=14');
  return (
    <div className="space-y-4">
      <BitFlipper />
      <Loadable state={st}>{(d) => <Encoder base={d.pixels} />}</Loadable>
    </div>
  );
}
