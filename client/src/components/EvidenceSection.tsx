import { useState, type ChangeEvent, type FormEvent } from 'react';
import {
  FileCheck2,
  Upload,
  Image as ImageIcon,
  CheckCircle2,
  XCircle,
  Clock,
  ExternalLink,
  MessageSquare,
  Plus,
} from 'lucide-react';
import { Badge, Button, Card, Empty, Input, Modal, Textarea, cn } from './ui';
import { api, errMsg } from '../lib/api';
import { useToast } from './Toaster';

export interface EvidenceItem {
  id: string;
  title: string;
  explanation: string;
  fileName?: string | null;
  fileType?: string | null;
  fileSize?: number | null;
  status: 'SUBMITTED' | 'REVIEWED' | 'APPROVED' | 'REJECTED';
  reviewNotes?: string | null;
  feedback?: string | null;
  createdAt: string;
  challenge?: { id: string; title: string } | null;
  reviewer?: { username: string } | null;
}

const STATUS_CONFIG: Record<string, { label: string; tone: 'amber' | 'blue' | 'green' | 'rose' }> = {
  SUBMITTED: { label: 'Kutilmoqda', tone: 'amber' },
  REVIEWED: { label: 'Ko\'rib chiqildi', tone: 'blue' },
  APPROVED: { label: 'Tasdiqlandi', tone: 'green' },
  REJECTED: { label: 'Qaytarildi', tone: 'rose' },
};

export function EvidenceSection({
  projectId,
  slug,
  challenges,
  evidenceList,
  onReload,
}: {
  projectId: string;
  slug: string;
  challenges: { id: string; title: string }[];
  evidenceList: EvidenceItem[];
  onReload: () => void;
}) {
  const { toast } = useToast();
  const [modalOpen, setModalOpen] = useState(false);
  const [busy, setBusy] = useState(false);

  // Form states
  const [title, setTitle] = useState('');
  const [challengeId, setChallengeId] = useState('');
  const [explanation, setExplanation] = useState('');
  const [file, setFile] = useState<{ name: string; type: string; data: string } | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);

  const handleFileChange = (e: ChangeEvent<HTMLInputElement>) => {
    const f = e.target.files?.[0];
    if (!f) return;

    const allowed = ['image/png', 'image/jpeg', 'image/jpg', 'image/webp'];
    if (!allowed.includes(f.type.toLowerCase())) {
      toast("Faqat PNG, JPG yoki WEBP rasmlar qabul qilinadi", 'error');
      return;
    }

    if (f.size > 5 * 1024 * 1024) {
      toast("Fayl hajmi 5MB dan oshmasligi kerak", 'error');
      return;
    }

    const reader = new FileReader();
    reader.onload = () => {
      const data = reader.result as string;
      setFile({ name: f.name, type: f.type, data });
      setPreviewUrl(data);
    };
    reader.readAsDataURL(f);
  };

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (!title.trim() || !explanation.trim()) {
      toast("Sarlavha va tushuntirish kiritilishi shart", 'error');
      return;
    }

    setBusy(true);
    try {
      await api('/evidence', {
        method: 'POST',
        body: {
          projectId,
          challengeId: challengeId || null,
          title,
          explanation,
          file,
        },
      });
      toast("Dalil muvaffaqiyatli topshirildi");
      setModalOpen(false);
      setTitle('');
      setExplanation('');
      setChallengeId('');
      setFile(null);
      setPreviewUrl(null);
      onReload();
    } catch (e) {
      toast(errMsg(e), 'error');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h4 className="font-semibold text-white">Topshirilgan isbot va dalillar</h4>
          <p className="text-xs text-slate-400">
            Topilgan zaifliklarni skrinshot va tushuntirish bilan mentor tekshiruviga yuboring.
          </p>
        </div>
        <Button size="sm" onClick={() => setModalOpen(true)}>
          <Plus className="size-3.5 mr-1" /> Yangi isbot topshirish
        </Button>
      </div>

      {!evidenceList.length ? (
        <Card className="p-6 text-center">
          <Empty icon={<FileCheck2 className="size-8 text-slate-500" />} title="Hali isbot topshirilmagan">
            Lab topshiriqlarini bajarish jarayonida skrinshot va tushuntirishlarni yuboring.
          </Empty>
        </Card>
      ) : (
        <div className="space-y-3">
          {evidenceList.map((item) => {
            const st = STATUS_CONFIG[item.status] || STATUS_CONFIG.SUBMITTED;
            return (
              <div
                key={item.id}
                className="space-y-2 rounded-xl bg-ink-950 p-4 ring-1 ring-white/10"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h5 className="font-semibold text-white text-sm">{item.title}</h5>
                    <p className="text-xs text-slate-500">
                      {item.challenge ? item.challenge.title : 'Umumiy lab'} ·{' '}
                      {new Date(item.createdAt).toLocaleDateString()}
                    </p>
                  </div>
                  <Badge tone={st.tone}>{st.label}</Badge>
                </div>

                <p className="whitespace-pre-wrap text-xs text-slate-300 leading-relaxed">
                  {item.explanation}
                </p>

                {item.fileName && (
                  <div className="flex items-center gap-2 pt-1 text-xs">
                    <a
                      href={`/api/evidence/${item.id}/file`}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1.5 font-medium text-brand-400 hover:underline"
                    >
                      <ImageIcon className="size-3.5" /> Skrinshotni ko'rish ({item.fileName})
                      <ExternalLink className="size-3" />
                    </a>
                  </div>
                )}

                {/* Mentor Feedback */}
                {item.feedback && (
                  <div className="mt-2 rounded-lg bg-brand-500/10 p-3 ring-1 ring-brand-500/20 text-xs">
                    <div className="flex items-center gap-1.5 font-semibold text-brand-300">
                      <MessageSquare className="size-3.5" /> Mentor fikri{' '}
                      {item.reviewer && `(${item.reviewer.username})`}:
                    </div>
                    <p className="mt-1 text-slate-200">{item.feedback}</p>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}

      {/* Submit Modal */}
      <Modal open={modalOpen} onClose={() => setModalOpen(false)} title="Dalil / Isbot topshirish">
        <form onSubmit={submit} className="space-y-4 text-sm">
          <div>
            <label className="mb-1 block text-xs font-semibold uppercase tracking-wider text-slate-400">
              Qaysi topshiriq uchun? (ixtiyoriy)
            </label>
            <select
              value={challengeId}
              onChange={(e) => setChallengeId(e.target.value)}
              className="w-full rounded-xl bg-ink-900 px-3 py-2 text-sm text-white ring-1 ring-white/10 focus:outline-none focus:ring-2 focus:ring-brand-500"
            >
              <option value="">Umumiy lab zaifligi</option>
              {challenges.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.title}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="mb-1 block text-xs font-semibold uppercase tracking-wider text-slate-400">
              Sarlavha
            </label>
            <Input
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Masalan: SQL Injection orqali admin sessiyasini chetlab o'tish"
              required
            />
          </div>

          <div>
            <label className="mb-1 block text-xs font-semibold uppercase tracking-wider text-slate-400">
              Texnik tushuntirish va takrorlash qadamlari
            </label>
            <Textarea
              value={explanation}
              onChange={(e) => setExplanation(e.target.value)}
              rows={4}
              placeholder="Qanday parametr orqali zaiflik ishga tushirildi? Qanday so'rov yuborildi?"
              required
            />
          </div>

          <div>
            <label className="mb-1 block text-xs font-semibold uppercase tracking-wider text-slate-400">
              Skrinshot / Tasdiqlovchi fayl (PNG, JPG, WEBP - max 5MB)
            </label>
            <input
              type="file"
              accept="image/png,image/jpeg,image/webp"
              onChange={handleFileChange}
              className="w-full text-xs text-slate-400 file:mr-3 file:rounded-lg file:border-0 file:bg-brand-600/30 file:px-3 file:py-1.5 file:text-xs file:font-semibold file:text-brand-300 hover:file:bg-brand-600/50 cursor-pointer"
            />
            {previewUrl && (
              <div className="mt-2 overflow-hidden rounded-lg ring-1 ring-white/10 max-h-40">
                <img src={previewUrl} alt="Preview" className="w-full h-auto object-cover" />
              </div>
            )}
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <Button variant="secondary" type="button" onClick={() => setModalOpen(false)}>
              Bekor qilish
            </Button>
            <Button type="submit" loading={busy}>
              <Upload className="size-3.5 mr-1" /> Topshirish
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
