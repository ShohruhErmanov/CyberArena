import { Link } from 'react-router-dom';
import { motion } from 'framer-motion';
import { Presentation, ArrowRight, Clock, Lock, PlayCircle, GraduationCap, ScanSearch } from 'lucide-react';
import { useApi } from '../../lib/hooks';
import { api, errMsg } from '../../lib/api';
import { useAuth } from '../../lib/auth';
import { Badge, Card, PageHeader, Spinner, cn } from '../../components/ui';
import { useToast } from '../../components/Toaster';

export function LabStatus({ l }: { l: any }) {
  if (!l.available) return <Badge tone="slate"><Lock className="size-3" /> Tez kunda</Badge>;
  if (!l.enabled) return <Badge tone="red">O'chirilgan</Badge>;
  return <Badge tone="green">Tayyor</Badge>;
}

export default function TeacherLabs() {
  const { data, loading, error, reload } = useApi<any>('/teacher-labs');
  const { me } = useAuth();
  const { toast } = useToast();
  const isAdmin = me?.user.role === 'ADMIN';
  if (loading && !data) return <Spinner />;
  if (!data) return <p className="text-rose-300">{error}</p>;

  const toggle = async (key: string, enabled: boolean) => {
    try {
      await api(`/teacher-labs/${key}`, { method: 'PATCH', body: { enabled } });
      toast(enabled ? 'Lab yoqildi' : "Lab o'chirildi", 'success');
      reload();
    } catch (e) {
      toast(errMsg(e), 'error');
    }
  };

  return (
    <div className="space-y-6">
      <PageHeader icon={<Presentation className="size-5" />} title="O'qituvchi amaliy labolari" subtitle="Darsda zaiflik va himoyani proyektorda jonli namoyish qilish uchun." />

      <Card className="relative overflow-hidden border-amber-500/20 p-5 ring-1 ring-amber-500/20">
        <div className="absolute -right-10 -top-10 size-40 rounded-full bg-amber-500/10 blur-3xl" />
        <div className="relative flex flex-wrap items-start gap-4">
          <div className="grid size-11 place-items-center rounded-xl bg-amber-500/15 text-amber-300"><GraduationCap className="size-5" /></div>
          <div className="min-w-0 flex-1 text-sm text-slate-300">
            <p className="font-semibold text-white">Bu bo'lim talabalar labidan alohida</p>
            <p className="mt-1">Namoyishlar faqat sintetik ma'lumotda ishlaydi, XP yoki topshiriq natijasiga ta'sir qilmaydi va talabalarga ko'rinmaydi. Har bir namoyish 60 daqiqadan keyin avtomatik yopiladi; bir vaqtda ko'pi bilan 3 ta faol namoyish.</p>
          </div>
        </div>
      </Card>

      <Card className="flex flex-wrap items-center gap-4 p-5">
        <div className="grid size-11 place-items-center rounded-xl bg-brand-500/15 text-brand-300"><ScanSearch className="size-5" /></div>
        <div className="min-w-0 flex-1">
          <h3 className="font-bold text-white">Steganography Lab</h3>
          <p className="text-sm text-slate-400">LSB vizualizatori va simulyator bilan namoyish, talabalar progressi va ekspertiza hisobotlari.</p>
        </div>
        <Link to="/teacher/stego" className="inline-flex items-center gap-1 rounded-xl bg-ink-700/70 px-3 py-1.5 text-sm font-semibold text-slate-100 ring-1 ring-white/10 hover:bg-ink-600/80">Panelni ochish <ArrowRight className="size-4" /></Link>
      </Card>

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
        {data.labs.map((l: any, i: number) => (
          <motion.div key={l.key} initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: i * 0.03 }}>
            <Card className={cn('flex h-full flex-col gap-3 p-5', !l.available && 'opacity-70')}>
              <div className="flex items-start justify-between gap-2">
                <div>
                  <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">{l.category} · OWASP {l.owasp}</p>
                  <h3 className="mt-0.5 text-lg font-bold text-white">{l.title}</h3>
                </div>
                <LabStatus l={l} />
              </div>
              <p className="flex-1 text-sm text-slate-400">{l.summary}</p>
              {!l.available && l.planned.length > 0 && (
                <ul className="space-y-0.5 text-xs text-slate-500">{l.planned.map((p: string) => <li key={p}>• {p}</li>)}</ul>
              )}
              <div className="flex flex-wrap items-center gap-2">
                <span className="inline-flex items-center gap-1 text-xs text-slate-500"><Clock className="size-3.5" /> ~{l.durationMin} daq</span>
                {l.activeSessionId && <Badge tone="amber"><PlayCircle className="size-3" /> Faol namoyish</Badge>}
                <span className="flex-1" />
                {isAdmin && l.available && (
                  <button type="button" onClick={() => toggle(l.key, !l.enabled)} className="cursor-pointer rounded-lg px-2 py-1 text-xs text-slate-400 ring-1 ring-white/10 hover:text-white">
                    {l.enabled ? "O'chirish" : 'Yoqish'}
                  </button>
                )}
                <Link to={`/teacher/labs/${l.key}`} className="inline-flex items-center gap-1 rounded-xl bg-ink-700/70 px-3 py-1.5 text-sm font-semibold text-slate-100 ring-1 ring-white/10 hover:bg-ink-600/80">
                  Batafsil <ArrowRight className="size-4" />
                </Link>
              </div>
            </Card>
          </motion.div>
        ))}
      </div>
    </div>
  );
}
