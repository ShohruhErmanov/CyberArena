// Yashirish/ajratish simulyatori. Rasm lab serverida faqat xotirada qayta ishlanadi.
import { useRef, useState } from 'react';
import { CheckCircle2, Download, EyeOff, Paperclip, RotateCcw, ScanSearch, Upload, XCircle } from 'lucide-react';
import { api, errMsg } from '../../lib/api';
import { Button, Label, Select, Textarea, cn } from '../ui';
import { Gallery, PixelImage } from './SampleTools';
import { Bits } from './LsbVisualizer';
import { fmtBytes, MAX_MESSAGE, MAX_UPLOAD_BYTES, type EncodeResult, type ExtractResult, type Sample } from '../../lib/stego';

const Notice = ({ ok, children }: { ok: boolean; children: React.ReactNode }) => (
  <div role={ok ? 'status' : 'alert'} className={cn('flex gap-2 rounded-xl px-4 py-3 text-sm ring-1', ok ? 'bg-mint-500/10 text-mint-200 ring-mint-500/30' : 'bg-rose-500/10 text-rose-200 ring-rose-500/30')}>
    {ok ? <CheckCircle2 className="mt-0.5 size-4 shrink-0" /> : <XCircle className="mt-0.5 size-4 shrink-0" />}
    <div className="min-w-0 flex-1">{children}</div>
  </div>
);

const readFile = (f: File) =>
  new Promise<string>((resolve, reject) => {
    const r = new FileReader();
    r.onload = () => resolve(String(r.result));
    r.onerror = () => reject(r.error);
    r.readAsDataURL(f);
  });

export function Simulator({ covers, targets = [], onAttach }: { covers: Sample[]; targets?: Sample[]; onAttach?: (image: string) => void }) {
  const [cover, setCover] = useState<string | null>(covers[0]?.id ?? null);
  const [message, setMessage] = useState('');
  const [enc, setEnc] = useState<EncodeResult | null>(null);
  const [encErr, setEncErr] = useState<string | null>(null);
  const [source, setSource] = useState(targets[0]?.id ?? 'generated');
  const [upload, setUpload] = useState<{ name: string; data: string } | null>(null);
  const [ext, setExt] = useState<ExtractResult | null>(null);
  const [extErr, setExtErr] = useState<string | null>(null);
  const [busy, setBusy] = useState<'enc' | 'ext' | null>(null);
  const [attached, setAttached] = useState(false);
  const file = useRef<HTMLInputElement>(null);
  const original = covers.find((c) => c.id === cover);

  const clearExtract = () => { setExt(null); setExtErr(null); };
  const reset = () => {
    setCover(covers[0]?.id ?? null);
    setMessage('');
    setEnc(null);
    setEncErr(null);
    setSource(targets[0]?.id ?? 'generated');
    setUpload(null);
    setAttached(false);
    clearExtract();
    if (file.current) file.current.value = '';
  };
  const encode = async () => {
    if (!cover || !message.trim()) return setEncErr('Yashirish uchun xabar kiriting.');
    setBusy('enc');
    setEncErr(null);
    try {
      setEnc(await api<EncodeResult>('/stego-lab/simulator/encode', { method: 'POST', body: { sampleId: cover, message } }));
      setAttached(false);
      setSource('generated');
      clearExtract();
    } catch (e) {
      setEnc(null);
      setEncErr(errMsg(e));
    } finally {
      setBusy(null);
    }
  };
  const pick = async (f: File | undefined) => {
    clearExtract();
    setUpload(null);
    if (!f) return;
    // Tezkor tekshiruv; asosiy tekshiruv (imzo, CRC, o'lcham) serverda.
    if (f.type !== 'image/png') return setExtErr('Faqat PNG fayl qabul qilinadi.');
    if (f.size > MAX_UPLOAD_BYTES) return setExtErr(`Fayl hajmi ${MAX_UPLOAD_BYTES / 1024} KB dan oshmasligi kerak.`);
    try {
      setUpload({ name: f.name, data: await readFile(f) });
    } catch {
      setExtErr("Faylni o'qib bo'lmadi.");
    }
  };
  const extract = async () => {
    const body = source === 'generated' ? enc && { image: enc.image } : source === 'upload' ? upload && { image: upload.data } : { sampleId: source };
    if (!body) return setExtErr(source === 'upload' ? 'Avval PNG fayl tanlang.' : 'Avval yuqorida xabar yashiring.');
    setBusy('ext');
    clearExtract();
    try {
      setExt(await api<ExtractResult>('/stego-lab/simulator/extract', { method: 'POST', body }));
    } catch (e) {
      setExtErr(errMsg(e));
    } finally {
      setBusy(null);
    }
  };

  return (
    <div className="space-y-4">
      <section className="space-y-4 rounded-2xl bg-ink-900/50 p-4 ring-1 ring-white/5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="flex items-center gap-2 font-semibold text-white"><EyeOff className="size-4 text-brand-300" /> Xabarni yashirish</h3>
          <Button size="sm" variant="secondary" onClick={reset}><RotateCcw className="size-3.5" /> Simulyatorni tozalash</Button>
        </div>
        <Gallery samples={covers} value={cover} onChange={(id) => { setCover(id); setEnc(null); }} label="Tashuvchi rasm" />
        <div>
          <Label hint={`${message.length}/${MAX_MESSAGE} belgi`}>O'quv xabari</Label>
          <Textarea aria-label="Yashiriladigan xabar" value={message} maxLength={MAX_MESSAGE} onChange={(e) => setMessage(e.target.value)} placeholder="Masalan: Salom, lab! Haqiqiy maxfiy ma'lumot yozmang." className="min-h-16" />
        </div>
        <Button onClick={encode} loading={busy === 'enc'} disabled={!cover || !message.trim()}>Yashirish</Button>
        {encErr && <Notice ok={false}>{encErr}</Notice>}
      </section>

      {enc && original && (
        <section aria-live="polite" className="space-y-4 rounded-2xl bg-ink-900/50 p-4 ring-1 ring-white/5">
          <Notice ok>Xabar yashirildi: {enc.messageBytes} bayt matn, sarlavha bilan {enc.bitsWritten} bit yozildi.</Notice>
          <div className="grid grid-cols-2 gap-3 sm:max-w-2xl">
            <figure><PixelImage src={original.image} alt="Asl rasm" width={original.width} height={original.height} /><figcaption className="mt-1 text-center text-xs text-slate-400">Asl · {fmtBytes(enc.originalSizeBytes)}</figcaption></figure>
            <figure><PixelImage src={enc.image} alt="Stego rasm" width={original.width} height={original.height} /><figcaption className="mt-1 text-center text-xs text-slate-400">Stego · {fmtBytes(enc.sizeBytes)}</figcaption></figure>
          </div>
          <div>
            <h4 className="mb-2 text-xs font-semibold uppercase tracking-wider text-slate-400">Solishtirish</h4>
            <dl className="grid grid-cols-2 gap-2 text-sm lg:grid-cols-4">
              {[
                ["O'zgargan piksellar", `${enc.diff.changedPixels} / ${enc.diff.totalPixels.toLocaleString('en-US')}`],
                ["O'zgargan kanallar", String(enc.diff.changedChannels)],
                ['Eng katta farq', String(enc.diff.maxDelta)],
                ['PSNR', enc.diff.psnr === null ? '—' : `${enc.diff.psnr} dB`],
              ].map(([k, v]) => (
                <div key={k} className="rounded-xl bg-ink-950 px-3 py-2 ring-1 ring-white/10"><dt className="text-xs text-slate-400">{k}</dt><dd className="font-mono font-bold text-white">{v}</dd></div>
              ))}
            </dl>
          </div>
          <details className="rounded-xl bg-ink-950 ring-1 ring-white/10">
            <summary className="cursor-pointer px-4 py-2.5 text-sm font-semibold text-slate-200">Dastlabki 24 pikselning qiymatlari</summary>
            <div className="max-h-72 overflow-auto px-4 pb-3">
              <table className="w-full min-w-[620px] text-xs">
                <thead><tr className="text-left text-slate-500"><th className="py-1.5 pr-2">#</th>{['R', 'G', 'B'].map((c) => <th key={c} className="pr-2">{c}: asl → yangi</th>)}</tr></thead>
                <tbody>
                  {enc.before.map((p, i) => (
                    <tr key={i} className="border-t border-white/5">
                      <td className="py-1.5 pr-2 text-slate-500">{i + 1}</td>
                      {p.map((v, k) => {
                        const n = enc.after[i][k];
                        return <td key={k} className="pr-2"><span className={cn('font-mono', v === n ? 'text-slate-400' : 'font-bold text-amber-200')}>{v} → {n}</span> <Bits value={n} changed={v !== n} /></td>;
                      })}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </details>
          <div className="flex flex-wrap items-center gap-2">
            {onAttach && <Button variant="success" onClick={() => { onAttach(enc.image); setAttached(true); }}><Paperclip className="size-4" /> {attached ? 'Rasm biriktirildi' : 'Yaratilgan rasmni biriktirish'}</Button>}
            <a href={enc.image} download={enc.fileName} className="inline-flex items-center gap-2 rounded-xl border border-white/10 bg-ink-700/70 px-4 py-2 text-sm font-semibold text-slate-100 hover:bg-ink-600/80"><Download className="size-4" /> PNG yuklab olish</a>
          </div>
        </section>
      )}

      <section className="space-y-4 rounded-2xl bg-ink-900/50 p-4 ring-1 ring-white/5">
        <h3 className="flex items-center gap-2 font-semibold text-white"><ScanSearch className="size-4 text-mint-400" /> Xabarni ajratib olish</h3>
        <div className="grid gap-3 sm:grid-cols-[1fr_auto] sm:items-end">
          <div>
            <Label>Manba</Label>
            <Select aria-label="Ajratish manbasi" value={source} onChange={(e) => { setSource(e.target.value); clearExtract(); }}>
              {targets.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}
              <option value="generated">Yuqorida yaratilgan rasm{enc ? '' : ' (hali yaratilmagan)'}</option>
              {covers.map((t) => <option key={t.id} value={t.id}>{t.name} (toza namuna)</option>)}
              <option value="upload">O'zim yuklagan PNG</option>
            </Select>
          </div>
          <Button onClick={extract} loading={busy === 'ext'}>Ajratib olish</Button>
        </div>
        {source === 'upload' && (
          <div className="flex flex-wrap items-center gap-3">
            <input ref={file} type="file" accept="image/png" className="sr-only" aria-label="PNG fayl tanlash" onChange={(e) => pick(e.target.files?.[0])} />
            <Button variant="secondary" size="sm" onClick={() => file.current?.click()}><Upload className="size-3.5" /> PNG tanlash</Button>
            <span className="min-w-0 break-all text-xs text-slate-400">{upload ? upload.name : `Ko'pi bilan ${MAX_UPLOAD_BYTES / 1024} KB. Fayl saqlanmaydi va bajarilmaydi.`}</span>
          </div>
        )}
        {extErr && <Notice ok={false}>{extErr}</Notice>}
        {ext && (ext.found
          ? <Notice ok><p className="font-semibold">Xabar topildi</p><p className="mt-1 whitespace-pre-wrap break-words font-mono text-white">{ext.message}</p></Notice>
          : <Notice ok={false}>«SL» imzoli xabar topilmadi. Bu rasm toza degani emas — faqat shu formatdagi xabar yo'q.</Notice>)}
      </section>
    </div>
  );
}
