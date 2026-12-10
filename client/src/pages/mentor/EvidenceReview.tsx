import { useState, useCallback } from 'react';
import {
  FileCheck2,
  CheckCircle2,
  XCircle,
  Eye,
  ExternalLink,
  MessageSquare,
  Image as ImageIcon,
  AlertCircle,
} from 'lucide-react';
import { useApi, useSocketEvent } from '../../lib/hooks';
import { api, errMsg } from '../../lib/api';
import {
  Avatar,
  Badge,
  Button,
  Card,
  Empty,
  Modal,
  PageHeader,
  Spinner,
  Tabs,
  Textarea,
  fmtDate,
} from '../../components/ui';
import { useToast } from '../../components/Toaster';

const STATUS_CONFIG: Record<string, { label: string; tone: 'amber' | 'blue' | 'green' | 'rose' }> = {
  SUBMITTED: { label: 'Kutilmoqda', tone: 'amber' },
  REVIEWED: { label: 'Ko\'rib chiqildi', tone: 'blue' },
  APPROVED: { label: 'Tasdiqlandi', tone: 'green' },
  REJECTED: { label: 'Qaytarildi', tone: 'rose' },
};

export default function EvidenceReview() {
  const [filter, setFilter] = useState<string>('SUBMITTED');
  const { data, loading, reload } = useApi<any[]>('/evidence');
  useSocketEvent('evidence:new', useCallback(() => reload(), [reload]));
  const [sel, setSel] = useState<any>(null);
  const [feedback, setFeedback] = useState('');
  const [reviewNotes, setReviewNotes] = useState('');
  const [busy, setBusy] = useState(false);
  const { toast } = useToast();

  if (loading || !data) return <Spinner />;

  const list = data.filter((item) =>
    filter === 'ALL' ? true : item.status === filter,
  );

  const openReview = (item: any) => {
    setSel(item);
    setFeedback(item.feedback || '');
    setReviewNotes(item.reviewNotes || '');
  };

  const handleReview = async (status: 'APPROVED' | 'REJECTED' | 'REVIEWED') => {
    if (!sel) return;
    setBusy(true);
    try {
      await api(`/evidence/${sel.id}/review`, {
        method: 'POST',
        body: {
          status,
          reviewNotes: reviewNotes.trim() || undefined,
          feedback: feedback.trim() || undefined,
        },
      });
      toast(`Isbot holati yangilandi: ${STATUS_CONFIG[status]?.label}`);
      setSel(null);
      reload();
    } catch (e) {
      toast(errMsg(e), 'error');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-6">
      <PageHeader
        icon={<FileCheck2 className="size-5" />}
        title="Lab Dalillari va Isbotlar"
        subtitle="Talabalar tomonidan Guided Lab 2.0 doirasida topshirilgan skrinshot va texnik hisobotlarni ko'rib chiqing."
      />

      <div className="mb-4">
        <Tabs
          value={filter}
          onChange={setFilter}
          tabs={[
            { value: 'SUBMITTED', label: 'Kutilmoqda' },
            { value: 'APPROVED', label: 'Tasdiqlangan' },
            { value: 'REJECTED', label: 'Qaytarilgan' },
            { value: 'ALL', label: 'Barchasi' },
          ]}
        />
      </div>

      {!list.length ? (
        <Card className="p-8 text-center">
          <Empty icon={<FileCheck2 className="size-8 text-slate-500" />} title="Isbotlar topilmadi">
            Bu filtr bo'yicha hech qanday talaba isboti mavjud emas.
          </Empty>
        </Card>
      ) : (
        <div className="grid gap-3">
          {list.map((item) => {
            const st = STATUS_CONFIG[item.status] || STATUS_CONFIG.SUBMITTED;
            return (
              <Card key={item.id} hover className="cursor-pointer">
                <div onClick={() => openReview(item)} className="flex flex-wrap items-center gap-4">
                  <Avatar name={item.user.username} src={item.user.avatar} />
                  <div className="min-w-0 flex-1">
                    <p className="font-semibold text-white">{item.title}</p>
                    <p className="text-xs text-slate-500">
                      {item.user.username} · {item.project.name}
                      {item.challenge ? ` · ${item.challenge.title}` : ''} · {fmtDate(item.createdAt)}
                    </p>
                  </div>
                  {item.fileName && (
                    <Badge tone="purple" className="flex items-center gap-1">
                      <ImageIcon className="size-3" /> Skrinshot
                    </Badge>
                  )}
                  <Badge tone={st.tone}>{st.label}</Badge>
                </div>
              </Card>
            );
          })}
        </div>
      )}

      {/* Review Modal */}
      <Modal open={!!sel} onClose={() => setSel(null)} title="Isbotni ko'rib chiqish" wide>
        {sel && (
          <div className="space-y-4 text-sm">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/5 pb-3">
              <div>
                <h3 className="text-lg font-bold text-white">{sel.title}</h3>
                <p className="text-xs text-slate-500">
                  Talaba: <span className="text-white font-medium">{sel.user.username}</span> ·{' '}
                  Lab: <span className="text-brand-300 font-medium">{sel.project.name}</span>
                  {sel.challenge ? ` · Topshiriq: ${sel.challenge.title}` : ''} ·{' '}
                  {fmtDate(sel.createdAt)}
                </p>
              </div>
              <Badge tone={STATUS_CONFIG[sel.status]?.tone}>
                {STATUS_CONFIG[sel.status]?.label}
              </Badge>
            </div>

            <div>
              <p className="mb-1 text-xs font-semibold uppercase tracking-wider text-slate-400">
                Texnik tushuntirish va takrorlash qadamlari:
              </p>
              <pre className="whitespace-pre-wrap break-words rounded-xl bg-ink-950 p-3 font-sans text-slate-200 ring-1 ring-white/10">
                {sel.explanation}
              </pre>
            </div>

            {sel.fileName && (
              <div>
                <p className="mb-1 text-xs font-semibold uppercase tracking-wider text-slate-400">
                  Biriktirilgan skrinshot ({sel.fileName}):
                </p>
                <div className="overflow-hidden rounded-xl bg-ink-950 p-2 ring-1 ring-white/10 max-h-72 flex flex-col items-center justify-center">
                  <img
                    src={`/api/evidence/${sel.id}/file`}
                    alt={sel.fileName}
                    className="max-h-64 max-w-full rounded object-contain"
                  />
                  <a
                    href={`/api/evidence/${sel.id}/file`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="mt-2 inline-flex items-center gap-1 text-xs text-brand-400 hover:underline"
                  >
                    To'liq hajmda ochish <ExternalLink className="size-3" />
                  </a>
                </div>
              </div>
            )}

            <div className="border-t border-white/5 pt-3 space-y-3">
              <div>
                <label className="mb-1 block text-xs font-semibold uppercase tracking-wider text-slate-400">
                  Talabaga ko'rinadigan xabar / fikr (Feedback):
                </label>
                <Textarea
                  value={feedback}
                  onChange={(e) => setFeedback(e.target.value)}
                  placeholder="Masalan: Yaxshi tushuntirilgan. Lekin so'rov sarlavhalariga ham e'tibor qarating."
                  rows={2}
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-semibold uppercase tracking-wider text-slate-400">
                  Mentor uchun ichki eslatma (ixtiyoriy):
                </label>
                <Textarea
                  value={reviewNotes}
                  onChange={(e) => setReviewNotes(e.target.value)}
                  placeholder="Faqat mentorlar va adminlar uchun ko'rinadigan qaydlar."
                  rows={2}
                />
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 border-t border-white/5 pt-3">
              <Button variant="secondary" onClick={() => setSel(null)}>
                Yopish
              </Button>
              <div className="flex items-center gap-2">
                <Button
                  variant="danger"
                  loading={busy}
                  onClick={() => handleReview('REJECTED')}
                >
                  <XCircle className="size-4 mr-1" /> Qaytarish
                </Button>
                <Button
                  variant="secondary"
                  loading={busy}
                  onClick={() => handleReview('REVIEWED')}
                >
                  <Eye className="size-4 mr-1" /> Ko'rib chiqildi
                </Button>
                <Button
                  variant="success"
                  loading={busy}
                  onClick={() => handleReview('APPROVED')}
                >
                  <CheckCircle2 className="size-4 mr-1" /> Tasdiqlash
                </Button>
              </div>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
}
