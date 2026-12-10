import { Link, useParams } from 'react-router-dom';
import { ArrowLeft, Clock, FlaskConical, Target, Wrench, ShieldCheck } from 'lucide-react';
import { useApi } from '../../lib/hooks';
import { useAuth } from '../../lib/auth';
import { Badge, Button, Card, DiffBadge, Spinner, CH_STATUS_LABEL } from '../../components/ui';
import { FlagForm } from '../../components/FlagForm';
import { Hints } from './LabDetail';

export default function ChallengeDetail() {
  const { id } = useParams();
  const { me } = useAuth();
  const { data: c, loading, error, reload } = useApi<any>(`/challenges/${id}`);
  if (loading) return <Spinner />;
  if (!c) return <p className="text-rose-300">{error}</p>;
  return (
    <div className="mx-auto max-w-3xl space-y-5">
      <Link to="/challenges" className="inline-flex items-center gap-1 text-sm text-slate-400 hover:text-white"><ArrowLeft className="size-4" /> Topshiriqlar</Link>
      <Card className="relative overflow-hidden p-6">
        <div className="absolute -right-12 -top-12 size-48 rounded-full bg-brand-600/15 blur-3xl" />
        <div className="relative">
          <div className="flex flex-wrap items-center gap-2">
            <DiffBadge d={c.difficulty} />
            <Badge tone="slate">{c.category}</Badge>
            <Badge tone="slate"><Clock className="size-3" /> {c.timeLimitMin} daqiqa</Badge>
            <Badge tone={c.status === 'VERIFIED' ? 'green' : 'amber'}><ShieldCheck className="size-3" /> {CH_STATUS_LABEL[c.status]}</Badge>
            <Badge tone="purple" className="ml-auto text-sm">{c.xpReward} XP</Badge>
          </div>
          <h1 className="mt-3 text-3xl font-extrabold text-white">{c.title}</h1>
          <p className="mt-3 whitespace-pre-wrap text-slate-300">{c.description}</p>
          {c.project && (
            <Link to={`/labs/${c.project.slug}`} className="mt-4 inline-block">
              <Button variant="secondary"><FlaskConical className="size-4" /> {c.project.name} labini ochish</Button>
            </Link>
          )}
        </div>
      </Card>
      {c.learningObjective && (
        <Card>
          <h3 className="mb-2 flex items-center gap-2 font-semibold text-white"><Target className="size-4 text-brand-400" /> O'quv maqsadi</h3>
          <p className="text-sm text-slate-300">{c.learningObjective}</p>
        </Card>
      )}
      {c.hints?.length > 0 && (
        <Card>
          <h3 className="mb-3 font-semibold text-white">Maslahatlar</h3>
          <Hints hints={c.hints} />
        </Card>
      )}
      {me?.user.role === 'STUDENT' && (
        <Card>
          <h3 className="mb-3 font-semibold text-white">Flagni yuborish</h3>
          <FlagForm challengeId={c.id} solved={c.solved} onSolved={reload} />
          <p className="mt-2 text-xs text-slate-500">Urinishlar soni: {c.attempts}. Flaglar har bir talaba uchun alohida va serverda tekshiriladi.</p>
        </Card>
      )}
      {c.solved && c.remediation && (
        <Card className="ring-1 ring-mint-500/25">
          <h3 className="mb-2 flex items-center gap-2 font-semibold text-mint-400"><Wrench className="size-4" /> Qanday tuzatiladi</h3>
          <p className="text-sm text-slate-300">{c.remediation}</p>
        </Card>
      )}
    </div>
  );
}
