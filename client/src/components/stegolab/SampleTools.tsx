// Namuna rasmlar ustida ishlaydigan vositalar: galereya, fayl inspektori, solishtirish va LSB tahlili.
import { useEffect, useState, type ReactNode } from 'react';
import { FileSearch, ImageOff } from 'lucide-react';
import { useApi } from '../../lib/hooks';
import { Badge, Button, Empty, Select, Spinner, cn } from '../ui';
import { fmtBytes, type Analysis, type FileReport, type Sample, type SampleSet } from '../../lib/stego';

/** Bitta faylning faktlari o'zgarmaydi: yuklash, xato va bo'sh holat bir joyda. */
export function Loadable<T>({ state, children }: { state: { data: T | null; error: string | null; loading: boolean; reload: () => void }; children: (d: T) => ReactNode }) {
  if (state.data) return <>{children(state.data)}</>;
  if (state.loading) return <Spinner className="py-8" />;
  return (
    <div role="alert" className="flex flex-wrap items-center gap-3 rounded-xl bg-rose-500/10 px-4 py-3 text-sm text-rose-200 ring-1 ring-rose-500/30">
      <span className="flex-1">{state.error ?? "Ma'lumot topilmadi"}</span>
      <Button size="sm" variant="secondary" onClick={state.reload}>Qayta urinish</Button>
    </div>
  );
}

export function PixelImage({ src, alt, width, height, className }: { src: string; alt: string; width: number; height: number; className?: string }) {
  return <img src={src} alt={alt} width={width} height={height} style={{ imageRendering: 'pixelated', aspectRatio: `${width} / ${height}` }} className={cn('h-auto w-full rounded-lg bg-ink-950 ring-1 ring-white/10', className)} />;
}

export function Gallery({ samples, value, onChange, label = 'Namuna rasmlar' }: { samples: Sample[]; value: string | null; onChange: (id: string) => void; label?: string }) {
  if (!samples.length) return <Empty icon={<ImageOff className="size-7" />} title="Namuna topilmadi" />;
  return (
    <div role="group" aria-label={label} className="grid grid-cols-2 gap-2 sm:grid-cols-3 xl:grid-cols-4">
      {samples.map((s) => (
        <button key={s.id} type="button" aria-pressed={value === s.id} onClick={() => onChange(s.id)}
          className={cn('cursor-pointer rounded-xl p-2 text-left ring-1 transition focus-visible:outline-2 focus-visible:outline-brand-400', value === s.id ? 'bg-brand-600/20 ring-brand-500/60' : 'bg-ink-950/50 ring-white/10 hover:ring-white/25')}>
          <PixelImage src={s.image} alt={s.caption} width={s.width} height={s.height} />
          <p className="mt-1.5 truncate font-mono text-[11px] text-slate-200" title={s.name}>{s.name}</p>
          <p className="text-[11px] text-slate-500">{s.width}×{s.height} · {fmtBytes(s.sizeBytes)}</p>
        </button>
      ))}
    </div>
  );
}

const Row = ({ k, v, mono = true }: { k: string; v: ReactNode; mono?: boolean }) => (
  <div className="grid grid-cols-[minmax(0,2fr)_minmax(0,3fr)] gap-3 border-b border-white/5 py-1.5 text-sm last:border-0">
    <dt className="text-slate-400">{k}</dt>
    <dd className={cn('break-words text-slate-100', mono && 'font-mono text-[13px]')}>{v}</dd>
  </div>
);
const Section = ({ title, children }: { title: string; children: ReactNode }) => (
  <section>
    <h4 className="mb-1 text-xs font-semibold uppercase tracking-wider text-slate-400">{title}</h4>
    {children}
  </section>
);
const Fields = ({ data, empty }: { data: Record<string, string>; empty: string }) =>
  Object.keys(data).length ? <dl>{Object.entries(data).map(([k, v]) => <Row key={k} k={k} v={v} />)}</dl> : <p className="py-1.5 text-sm text-slate-500">{empty}</p>;

export function FileFacts({ r }: { r: FileReport }) {
  return (
    <div className="space-y-4">
      <Section title="Fayl turi">
        <dl>
          <Row k="Kengaytma" v={`.${r.extension} → ${r.extensionMime}`} />
          <Row k="Haqiqiy format" v={`${r.format} → ${r.mime}`} />
          <Row k="Imzo baytlari" v={r.signature} />
        </dl>
      </Section>
      <Section title="Rasm xususiyatlari">
        <dl>
          <Row k="O'lchami" v={`${r.width} × ${r.height} px`} />
          <Row k="Rang rejimi" v={`${r.colorMode}, ${r.bitsPerPixel} bit/piksel`} />
          <Row k="Fayl hajmi" v={`${r.sizeBytes.toLocaleString('en-US')} bayt`} />
          <Row k="Siqilmagan piksellar" v={`${r.rawBytes.toLocaleString('en-US')} bayt`} />
        </dl>
      </Section>
      <Section title="EXIF"><Fields data={r.exif} empty="EXIF maydonlari yo'q" /></Section>
      <Section title="Matn maydonlari (tEXt)"><Fields data={r.text} empty="Matn maydonlari yo'q" /></Section>
      <Section title="Tuzilma va butunlik">
        <dl>
          {r.chunks.length > 0 && <Row k="PNG bo'laklari" v={r.chunks.map((c) => `${c.type} (${c.length})`).join(' → ')} />}
          <Row k={r.format === 'PNG' ? 'IEND dan keyingi baytlar' : 'Ortiqcha baytlar'} v={r.trailingBytes} />
          <Row k="SHA-256" v={<span className="break-all">{r.sha256}</span>} />
        </dl>
      </Section>
    </div>
  );
}

function FactsOf({ id }: { id: string }) {
  const st = useApi<FileReport>(`/stego-lab/samples/${id}/inspect`);
  return <Loadable state={st}>{(r) => <FileFacts r={r} />}</Loadable>;
}

export function FileInspector({ samples }: { samples: Sample[] }) {
  const [id, setId] = useState<string | null>(null);
  const s = samples.find((x) => x.id === id);
  return (
    <div className="grid gap-5 lg:grid-cols-2">
      <Gallery samples={samples} value={id} onChange={setId} />
      <div aria-live="polite" className="rounded-2xl bg-ink-900/50 p-4 ring-1 ring-white/5">
        {s ? (
          <>
            <p className="mb-3 break-all font-mono text-sm font-bold text-white">{s.name}</p>
            <FactsOf key={s.id} id={s.id} />
          </>
        ) : (
          <Empty icon={<FileSearch className="size-7" />} title="Rasm tanlanmagan">Xususiyatlarini ko'rish uchun rasmni tanlang.</Empty>
        )}
      </div>
    </div>
  );
}

function Picker({ samples, value, onChange, label }: { samples: Sample[]; value: string; onChange: (v: string) => void; label: string }) {
  return (
    <Select aria-label={label} value={value} onChange={(e) => onChange(e.target.value)}>
      {samples.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
    </Select>
  );
}

const FACTS: [string, (r: FileReport) => string][] = [
  ['Haqiqiy format', (r) => r.format],
  ['Kengaytma', (r) => `.${r.extension}`],
  ["O'lchami", (r) => `${r.width} × ${r.height}`],
  ['Rang', (r) => `${r.colorMode}, ${r.bitsPerPixel} bit`],
  ['Fayl hajmi', (r) => `${r.sizeBytes.toLocaleString('en-US')} bayt`],
  ['EXIF', (r) => Object.entries(r.exif).map(([k, v]) => `${k}: ${v}`).join('\n') || "yo'q"],
  ['Matn maydonlari', (r) => Object.entries(r.text).map(([k, v]) => `${k}: ${v}`).join('\n') || "yo'q"],
  ['Ortiqcha baytlar', (r) => String(r.trailingBytes)],
];

export function CompareFiles({ samples }: { samples: Sample[] }) {
  const [a, setA] = useState(samples[0]?.id ?? '');
  const [b, setB] = useState(samples[1]?.id ?? '');
  const ra = useApi<FileReport>(a ? `/stego-lab/samples/${a}/inspect` : null);
  const rb = useApi<FileReport>(b ? `/stego-lab/samples/${b}/inspect` : null);
  const sa = samples.find((s) => s.id === a);
  const sb = samples.find((s) => s.id === b);
  if (!sa || !sb) return <Empty icon={<ImageOff className="size-7" />} title="Solishtirish uchun kamida ikkita rasm kerak" />;
  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 gap-3 sm:max-w-2xl">
        {([[sa, setA, 'Birinchi fayl'], [sb, setB, 'Ikkinchi fayl']] as const).map(([s, set, label]) => (
          <div key={label} className="space-y-2">
            <Picker samples={samples} value={s.id} onChange={set} label={label} />
            <PixelImage src={s.image} alt={s.caption} width={s.width} height={s.height} />
          </div>
        ))}
      </div>
      <Loadable state={ra}>
        {(x) => (
          <Loadable state={rb}>
            {(y) => (
              <div className="overflow-x-auto">
                <table className="w-full min-w-[520px] text-sm">
                  <thead>
                    <tr className="border-b border-white/10 text-left text-xs text-slate-500"><th className="py-2 pr-3 font-semibold">Xususiyat</th><th className="pr-3 font-mono font-normal">{x.fileName}</th><th className="pr-3 font-mono font-normal">{y.fileName}</th><th>Holat</th></tr>
                  </thead>
                  <tbody>
                    {FACTS.map(([label, f]) => {
                      const same = f(x) === f(y);
                      return (
                        <tr key={label} className="border-b border-white/5 align-top last:border-0">
                          <th scope="row" className="py-2 pr-3 text-left font-medium text-slate-400">{label}</th>
                          <td className="whitespace-pre-line pr-3 font-mono text-[12px] text-slate-200">{f(x)}</td>
                          <td className="whitespace-pre-line pr-3 font-mono text-[12px] text-slate-200">{f(y)}</td>
                          <td><Badge tone={same ? 'slate' : 'amber'}>{same ? 'Bir xil' : 'Farqli'}</Badge></td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </Loadable>
        )}
      </Loadable>
    </div>
  );
}

const pct = (v: number) => `${Math.round(v * 100)}%`;

function AnalysisOf({ s }: { s: Sample }) {
  const st = useApi<Analysis>(`/stego-lab/samples/${s.id}/analysis`);
  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 gap-3">
        <figure><PixelImage src={s.image} alt={s.caption} width={s.width} height={s.height} /><figcaption className="mt-1 text-center text-xs text-slate-400">Asl ko'rinish</figcaption></figure>
        <figure>
          {st.data ? <PixelImage src={st.data.plane} alt={`${s.name} — LSB tekisligi`} width={s.width} height={s.height} /> : <Spinner className="py-6" />}
          <figcaption className="mt-1 text-center text-xs text-slate-400">LSB tekisligi</figcaption>
        </figure>
      </div>
      <Loadable state={st}>
        {({ stats }) => (
          <>
            <div>
              <h4 className="text-xs font-semibold uppercase tracking-wider text-slate-400">Bo'laklar bo'yicha LSB almashish ulushi</h4>
              <p className="mb-2 text-xs text-slate-500">Yuqoridan pastga gorizontal bo'laklar. 0% — silliq naqsh, 50% — tasodifiy bitlar.</p>
              <ol className="space-y-1">
                {stats.bands.map((b) => (
                  <li key={b.fromRow} className="grid grid-cols-[72px_1fr_40px] items-center gap-2 text-xs">
                    <span className="font-mono text-slate-400">{b.fromRow}–{b.toRow}</span>
                    <span className="h-3 overflow-hidden rounded bg-ink-950"><span className="block h-full rounded bg-brand-400" style={{ width: `${Math.min(100, b.transitionRate * 100)}%` }} /></span>
                    <span className="text-right font-mono tabular-nums text-slate-200">{pct(b.transitionRate)}</span>
                  </li>
                ))}
              </ol>
            </div>
            <dl>
              <Row k="Umumiy almashish ulushi" v={pct(stats.transitionRate)} />
              <Row k="LSB = 1 ulushi" v={pct(stats.onesRatio)} />
              <Row k="Juftliklar farqi (2k / 2k+1)" v={pct(stats.pairImbalance)} />
              <Row k="Noyob ranglar" v={stats.uniqueColors.toLocaleString('en-US')} />
            </dl>
          </>
        )}
      </Loadable>
    </div>
  );
}

export function AnalysisPanel({ samples }: { samples: Sample[] }) {
  const [a, setA] = useState(samples[0]?.id ?? '');
  const [b, setB] = useState(samples[1]?.id ?? '');
  const pair = [a, b].map((id) => samples.find((s) => s.id === id));
  if (pair.some((s) => !s)) return <Empty icon={<ImageOff className="size-7" />} title="Tahlil uchun namuna topilmadi" />;
  return (
    <div className="grid gap-4 lg:grid-cols-2">
      {pair.map((s, i) => (
        <div key={i} className="space-y-3 rounded-2xl bg-ink-900/50 p-4 ring-1 ring-white/5">
          <Picker samples={samples} value={s!.id} onChange={i ? setB : setA} label={`${i + 1}-rasm`} />
          <AnalysisOf key={s!.id} s={s!} />
        </div>
      ))}
    </div>
  );
}

/** Namunalar to'plamini yuklab, ichidagi vositaga beradi. */
export function WithSamples({ set, children }: { set: SampleSet; children: (s: Sample[]) => ReactNode }) {
  const st = useApi<Sample[]>(`/stego-lab/samples?set=${set}`);
  const [shown, setShown] = useState<{ set: SampleSet; data: Sample[] } | null>(null);
  useEffect(() => {
    if (st.data && !st.loading) setShown({ set, data: st.data });
  }, [st.data, st.loading, set]);
  if (shown?.set === set) return <>{children(shown.data)}</>;
  return <Loadable state={{ ...st, data: null }}>{() => null}</Loadable>;
}
