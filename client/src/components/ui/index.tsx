import { forwardRef, type ButtonHTMLAttributes, type InputHTMLAttributes, type ReactNode, type SelectHTMLAttributes, type TextareaHTMLAttributes } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { Loader2, X } from 'lucide-react';

export const cn = (...c: (string | false | null | undefined)[]) => c.filter(Boolean).join(' ');

type Variant = 'primary' | 'secondary' | 'ghost' | 'danger' | 'success';
const variants: Record<Variant, string> = {
  primary: 'bg-gradient-to-r from-brand-600 to-brand-500 text-white shadow-lg shadow-brand-600/25 hover:brightness-110',
  secondary: 'bg-ink-700/70 text-slate-100 border border-white/10 hover:bg-ink-600/80',
  ghost: 'text-slate-300 hover:bg-white/5',
  danger: 'bg-rose-600/90 text-white hover:bg-rose-500',
  success: 'bg-mint-500 text-ink-950 hover:bg-mint-400 shadow-lg shadow-mint-500/20',
};

export const Button = forwardRef<HTMLButtonElement, ButtonHTMLAttributes<HTMLButtonElement> & { variant?: Variant; loading?: boolean; size?: 'sm' | 'md' | 'lg' }>(
  ({ variant = 'primary', loading, size = 'md', className, children, disabled, ...p }, ref) => (
    <button
      ref={ref}
      disabled={disabled || loading}
      className={cn(
        'inline-flex items-center justify-center gap-2 rounded-xl font-semibold transition-all active:scale-[0.98] disabled:opacity-50 disabled:pointer-events-none cursor-pointer',
        size === 'sm' ? 'px-3 py-1.5 text-xs' : size === 'lg' ? 'px-6 py-3 text-base' : 'px-4 py-2 text-sm',
        variants[variant],
        className,
      )}
      {...p}
    >
      {loading && <Loader2 className="size-4 animate-spin" />}
      {children}
    </button>
  ),
);

export function Card({ className, children, hover }: { className?: string; children: ReactNode; hover?: boolean }) {
  return <div className={cn('glass rounded-2xl p-5', hover && 'transition-all hover:-translate-y-0.5 hover:border-brand-500/30 hover:shadow-xl hover:shadow-brand-900/20', className)}>{children}</div>;
}

const field = 'w-full rounded-xl bg-ink-900/80 border border-white/10 px-3.5 py-2.5 text-sm text-slate-100 placeholder:text-slate-500 outline-none focus:border-brand-500/60 focus:ring-2 focus:ring-brand-500/20 transition';
export const Input = forwardRef<HTMLInputElement, InputHTMLAttributes<HTMLInputElement>>(({ className, ...p }, ref) => <input ref={ref} className={cn(field, className)} {...p} />);
export const Textarea = forwardRef<HTMLTextAreaElement, TextareaHTMLAttributes<HTMLTextAreaElement>>(({ className, ...p }, ref) => (
  <textarea ref={ref} className={cn(field, 'min-h-24 resize-y', className)} {...p} />
));
export const Select = forwardRef<HTMLSelectElement, SelectHTMLAttributes<HTMLSelectElement>>(({ className, children, ...p }, ref) => (
  <select ref={ref} className={cn(field, 'appearance-none cursor-pointer', className)} {...p}>
    {children}
  </select>
));

export function Label({ children, hint }: { children: ReactNode; hint?: string }) {
  return (
    <label className="mb-1.5 block text-xs font-semibold uppercase tracking-wider text-slate-400">
      {children} {hint && <span className="normal-case tracking-normal font-normal text-slate-500">· {hint}</span>}
    </label>
  );
}

const badgeTones: Record<string, string> = {
  purple: 'bg-brand-500/15 text-brand-400 border-brand-500/25',
  green: 'bg-mint-500/15 text-mint-400 border-mint-500/25',
  red: 'bg-rose-500/15 text-rose-300 border-rose-500/25',
  amber: 'bg-amber-500/15 text-amber-300 border-amber-500/25',
  blue: 'bg-sky-500/15 text-sky-300 border-sky-500/25',
  slate: 'bg-slate-500/15 text-slate-300 border-slate-500/25',
  orange: 'bg-orange-500/15 text-orange-300 border-orange-500/25',
};
export function Badge({ tone = 'slate', children, className }: { tone?: keyof typeof badgeTones | string; children: ReactNode; className?: string }) {
  return <span className={cn('inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[11px] font-semibold', badgeTones[tone] ?? badgeTones.slate, className)}>{children}</span>;
}

export const DIFF_TONE: Record<string, string> = { BEGINNER: 'green', EASY: 'blue', MEDIUM: 'amber', HARD: 'orange', EXPERT: 'red', ELITE: 'purple' };
export const SEV_TONE: Record<string, string> = { CRITICAL: 'red', HIGH: 'orange', MEDIUM: 'amber', LOW: 'blue', INFORMATIONAL: 'slate' };
export const STATUS_TONE: Record<string, string> = { SUBMITTED: 'blue', REVIEWING: 'amber', APPROVED: 'green', REJECTED: 'red', REWARDED: 'purple' };
export const DIFF_LABEL: Record<string, string> = { BEGINNER: "Boshlang'ich", EASY: 'Oson', MEDIUM: "O'rta", HARD: 'Qiyin', EXPERT: 'Ekspert', ELITE: 'Elita' };
export const SEV_LABEL: Record<string, string> = { CRITICAL: 'Kritik', HIGH: 'Yuqori', MEDIUM: "O'rta", LOW: 'Past', INFORMATIONAL: "Ma'lumot" };
export const STATUS_LABEL: Record<string, string> = { SUBMITTED: 'Yuborildi', REVIEWING: "Ko'rib chiqilmoqda", APPROVED: 'Tasdiqlandi', REJECTED: 'Rad etildi', REWARDED: 'Mukofotlandi' };
export const ROLE_LABEL: Record<string, string> = { ADMIN: 'Admin', MENTOR: 'Mentor', STUDENT: 'Talaba' };
export const CH_STATUS_LABEL: Record<string, string> = { DRAFT: 'Qoralama', VERIFIED: 'Tasdiqlangan', ARCHIVED: 'Arxivlangan' };
export const COMP_STATUS_LABEL: Record<string, string> = { LOBBY: 'Kutish zali', RUNNING: 'Davom etmoqda', FINISHED: 'Yakunlangan' };
export const SESSION_LABEL: Record<string, string> = { RUNNING: 'Ishlamoqda', STOPPED: "To'xtatilgan", EXPIRED: 'Muddati tugagan', FAILED: 'Xato' };
export const DiffBadge = ({ d }: { d: string }) => <Badge tone={DIFF_TONE[d]}>{DIFF_LABEL[d] ?? d}</Badge>;

export function Spinner({ className }: { className?: string }) {
  return (
    <div className={cn('flex items-center justify-center py-16', className)}>
      <Loader2 className="size-7 animate-spin text-brand-400" />
    </div>
  );
}

export function Empty({ icon, title, children }: { icon?: ReactNode; title: string; children?: ReactNode }) {
  return (
    <div className="flex flex-col items-center justify-center gap-2 py-14 text-center">
      <div className="text-slate-500">{icon}</div>
      <p className="font-semibold text-slate-300">{title}</p>
      {children && <div className="text-sm text-slate-500">{children}</div>}
    </div>
  );
}

export function PageHeader({ title, subtitle, actions, icon }: { title: string; subtitle?: string; actions?: ReactNode; icon?: ReactNode }) {
  return (
    <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
      <div className="flex items-center gap-3">
        {icon && <div className="grid size-11 place-items-center rounded-xl bg-gradient-to-br from-brand-600/30 to-mint-500/20 text-brand-300 ring-1 ring-white/10">{icon}</div>}
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-white">{title}</h1>
          {subtitle && <p className="text-sm text-slate-400">{subtitle}</p>}
        </div>
      </div>
      {actions && <div className="flex flex-wrap gap-2">{actions}</div>}
    </div>
  );
}

export function Stat({ label, value, icon, tone = 'brand', sub }: { label: string; value: ReactNode; icon: ReactNode; tone?: 'brand' | 'mint' | 'amber' | 'sky'; sub?: ReactNode }) {
  const t = { brand: 'from-brand-600/25 text-brand-300', mint: 'from-mint-500/25 text-mint-400', amber: 'from-amber-500/25 text-amber-300', sky: 'from-sky-500/25 text-sky-300' }[tone];
  return (
    <Card hover className="relative overflow-hidden">
      <div className="flex items-start justify-between">
        <div>
          <p className="text-xs font-semibold uppercase tracking-wider text-slate-400">{label}</p>
          <p className="mt-2 text-3xl font-extrabold text-white tabular-nums">{value}</p>
          {sub && <p className="mt-1 text-xs text-slate-400">{sub}</p>}
        </div>
        <div className={cn('grid size-11 place-items-center rounded-xl bg-gradient-to-br to-transparent ring-1 ring-white/10', t)}>{icon}</div>
      </div>
    </Card>
  );
}

export function Modal({ open, onClose, title, children, wide }: { open: boolean; onClose: () => void; title: string; children: ReactNode; wide?: boolean }) {
  return (
    <AnimatePresence>
      {open && (
        <motion.div className="fixed inset-0 z-50 flex items-center justify-center p-4" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
          <div className="absolute inset-0 bg-black/60 backdrop-blur-sm" onClick={onClose} />
          <motion.div
            initial={{ scale: 0.95, y: 10 }}
            animate={{ scale: 1, y: 0 }}
            exit={{ scale: 0.95, y: 10 }}
            className={cn('glass relative max-h-[90vh] w-full overflow-y-auto rounded-2xl p-6 shadow-2xl', wide ? 'max-w-3xl' : 'max-w-lg')}
          >
            <div className="mb-4 flex items-center justify-between">
              <h3 className="text-lg font-bold text-white">{title}</h3>
              <button onClick={onClose} className="rounded-lg p-1 text-slate-400 hover:bg-white/10 cursor-pointer">
                <X className="size-5" />
              </button>
            </div>
            {children}
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}

export function Avatar({ name, src, size = 36 }: { name: string; src?: string | null; size?: number }) {
  const hue = [...name].reduce((a, c) => a + c.charCodeAt(0), 0) % 360;
  if (src) return <img src={src} alt={name} style={{ width: size, height: size }} className="rounded-full object-cover ring-2 ring-white/10" />;
  return (
    <div
      style={{ width: size, height: size, background: `linear-gradient(135deg, hsl(${hue} 70% 45%), hsl(${(hue + 60) % 360} 70% 35%))`, fontSize: size * 0.4 }}
      className="grid shrink-0 place-items-center rounded-full font-bold text-white ring-2 ring-white/10"
    >
      {name.slice(0, 1).toUpperCase()}
    </div>
  );
}

export function XpBar({ progress, className }: { progress: number; className?: string }) {
  return (
    <div className={cn('h-2 overflow-hidden rounded-full bg-ink-700', className)}>
      <motion.div
        className="h-full rounded-full bg-gradient-to-r from-brand-500 via-fuchsia-500 to-mint-400"
        initial={{ width: 0 }}
        animate={{ width: `${Math.max(2, Math.min(100, progress * 100))}%` }}
        transition={{ duration: 1, ease: 'easeOut' }}
      />
    </div>
  );
}

export function Tabs<T extends string>({ tabs, value, onChange }: { tabs: { value: T; label: string; icon?: ReactNode }[]; value: T; onChange: (v: T) => void }) {
  return (
    <div className="flex flex-wrap gap-1 rounded-xl bg-ink-900/70 p-1 ring-1 ring-white/5">
      {tabs.map((t) => (
        <button
          key={t.value}
          onClick={() => onChange(t.value)}
          className={cn(
            'relative flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-sm font-medium transition cursor-pointer',
            value === t.value ? 'text-white' : 'text-slate-400 hover:text-slate-200',
          )}
        >
          {value === t.value && <motion.span layoutId={`tab-${tabs.map((x) => x.value).join()}`} className="absolute inset-0 rounded-lg bg-brand-600/30 ring-1 ring-brand-500/40" />}
          <span className="relative flex items-center gap-1.5">
            {t.icon}
            {t.label}
          </span>
        </button>
      ))}
    </div>
  );
}

export const fmtDate = (d: string | Date) => new Date(d).toLocaleString('uz-UZ', { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' });
