import { useCallback, useState } from 'react';
import { Link } from 'react-router-dom';
import { motion } from 'framer-motion';
import { Trophy, Globe, CalendarDays, Calendar, Users, Bug, Flag, Swords, Medal } from 'lucide-react';
import { useApi, useSocketEvent } from '../lib/hooks';
import { useAuth } from '../lib/auth';
import { Avatar, Card, Empty, PageHeader, Select, Spinner, Tabs, Badge, cn } from '../components/ui';

type Board = 'global' | 'weekly' | 'monthly' | 'group' | 'bounty' | 'ctf' | 'kahoot';
const SCORE_LABEL: Record<Board, string> = { global: 'XP', weekly: 'XP (7 kun)', monthly: 'XP (30 kun)', group: 'XP', bounty: 'Bounty ballari', ctf: 'CTF XP', kahoot: 'Jang ballari' };

export default function Leaderboard() {
  const { me } = useAuth();
  const [board, setBoard] = useState<Board>('global');
  const [groupId, setGroupId] = useState('');
  const groups = useApi<any[]>('/users/groups');
  const qs = `/leaderboard?board=${board}${board === 'group' && groupId ? `&groupId=${groupId}` : ''}`;
  const { data, loading, reload } = useApi<any[]>(qs);
  useSocketEvent('leaderboard:changed', useCallback(() => setTimeout(reload, 500), [reload]));

  const top = data?.slice(0, 3) ?? [];
  return (
    <div>
      <PageHeader icon={<Trophy className="size-5" />} title="Reyting" subtitle="Server tomonidan tasdiqlangan natijalar asosidagi jonli reyting." />
      <div className="mb-5 flex flex-wrap items-center gap-3">
        <Tabs
          value={board}
          onChange={setBoard}
          tabs={[
            { value: 'global', label: 'Umumiy', icon: <Globe className="size-3.5" /> },
            { value: 'weekly', label: 'Haftalik', icon: <CalendarDays className="size-3.5" /> },
            { value: 'monthly', label: 'Oylik', icon: <Calendar className="size-3.5" /> },
            { value: 'group', label: 'Guruh', icon: <Users className="size-3.5" /> },
            { value: 'bounty', label: 'Bug Bounty', icon: <Bug className="size-3.5" /> },
            { value: 'ctf', label: 'CTF', icon: <Flag className="size-3.5" /> },
            { value: 'kahoot', label: 'Janglar', icon: <Swords className="size-3.5" /> },
          ]}
        />
        {board === 'group' && (
          <Select className="w-52" value={groupId} onChange={(e) => setGroupId(e.target.value)}>
            <option value="">{me?.group ? `Mening guruhim (${me.group.name})` : 'Guruhni tanlang'}</option>
            {groups.data?.map((g) => <option key={g.id} value={g.id}>{g.name}</option>)}
          </Select>
        )}
      </div>
      {loading && !data ? <Spinner /> : !data?.length ? (
        <Card><Empty icon={<Trophy className="size-8" />} title="Hozircha reytingda talabalar yo'q" /></Card>
      ) : (
        <>
          <div className="mb-6 grid gap-4 md:grid-cols-3">
            {[1, 0, 2].map((i) => {
              const r = top[i];
              if (!r) return <div key={i} className="hidden md:block" />;
              return (
                <motion.div key={r.user.id} initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: i * 0.1 }} className={cn(i === 0 && 'md:-mt-4')}>
                  <Card className={cn('relative overflow-hidden text-center', i === 0 ? 'ring-1 ring-amber-400/40' : i === 1 ? 'ring-1 ring-slate-300/20' : 'ring-1 ring-orange-400/20')}>
                    <div className={cn('absolute inset-x-0 top-0 h-24 bg-gradient-to-b to-transparent', i === 0 ? 'from-amber-400/20' : i === 1 ? 'from-slate-300/10' : 'from-orange-400/10')} />
                    <Medal className={cn('relative mx-auto size-7', i === 0 ? 'text-amber-300' : i === 1 ? 'text-slate-300' : 'text-orange-300')} />
                    <div className="relative mt-2 flex justify-center"><Avatar name={r.user.username} src={r.user.avatar} size={i === 0 ? 64 : 52} /></div>
                    <Link to={`/u/${r.user.username}`} className="relative mt-2 block font-bold text-white hover:text-brand-300">{r.user.username}</Link>
                    <p className="text-xs text-slate-400">{r.level}-daraja · {r.levelName}</p>
                    <p className="mt-2 text-2xl font-extrabold text-gradient tabular-nums">{r.score.toLocaleString()}</p>
                    <p className="text-[11px] uppercase tracking-wider text-slate-500">{SCORE_LABEL[board]}</p>
                  </Card>
                </motion.div>
              );
            })}
          </div>
          <Card className="overflow-x-auto p-0">
            <table className="w-full min-w-[760px] text-sm">
              <thead>
                <tr className="border-b border-white/5 text-left text-[11px] uppercase tracking-wider text-slate-500">
                  <th className="px-5 py-3">O'rin</th><th>Talaba</th><th>Daraja</th><th className="text-right">XP</th><th className="text-right">Bounty ballari</th><th className="text-right">Tasdiqlangan zaifliklar</th><th className="text-right">Topshiriqlar</th><th className="px-5 text-right">{SCORE_LABEL[board]}</th>
                </tr>
              </thead>
              <tbody>
                {data.map((r) => (
                  <motion.tr layout key={r.user.id} className={cn('border-b border-white/5 last:border-0', r.user.id === me?.user.id ? 'bg-brand-600/10' : 'hover:bg-white/[0.02]')}>
                    <td className="px-5 py-3"><span className={cn('font-extrabold', r.rank === 1 ? 'text-amber-300' : r.rank === 2 ? 'text-slate-300' : r.rank === 3 ? 'text-orange-300' : 'text-slate-500')}>#{r.rank}</span></td>
                    <td>
                      <Link to={`/u/${r.user.username}`} className="flex items-center gap-2.5 font-semibold text-white hover:text-brand-300">
                        <Avatar name={r.user.username} src={r.user.avatar} size={30} /> {r.user.username}
                        {r.user.id === me?.user.id && <Badge tone="purple">Siz</Badge>}
                      </Link>
                    </td>
                    <td><span className="text-slate-300">{r.level}</span> <span className="text-xs text-slate-500">{r.levelName}</span></td>
                    <td className="text-right tabular-nums text-slate-200">{r.xp.toLocaleString()}</td>
                    <td className="text-right tabular-nums text-mint-400">{r.bountyPoints.toLocaleString()}</td>
                    <td className="text-right tabular-nums text-slate-300">{r.verifiedVulns}</td>
                    <td className="text-right tabular-nums text-slate-300">{r.completedChallenges}</td>
                    <td className="px-5 text-right font-bold tabular-nums text-white">{r.score.toLocaleString()}</td>
                  </motion.tr>
                ))}
              </tbody>
            </table>
          </Card>
        </>
      )}
    </div>
  );
}
