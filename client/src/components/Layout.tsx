import { useCallback, useEffect, useState } from 'react';
import { NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import { AnimatePresence, motion } from 'framer-motion';
import {
  LayoutDashboard, FlaskConical, Bug, Swords, Trophy, Award, User, Users, UsersRound, Puzzle, ClipboardCheck, ListChecks, Radio, BarChart3,
  Settings, ScrollText, Gift, Server, Bell, LogOut, Menu, X, Shield, Coins, Flag, HelpCircle, FileCheck2, Presentation, Target,
} from 'lucide-react';
import { useAuth, type Role } from '../lib/auth';
import { api } from '../lib/api';
import { useSocketEvent } from '../lib/hooks';
import { Avatar, XpBar, cn, fmtDate, ROLE_LABEL } from './ui';

type Item = { to: string; label: string; icon: typeof Bug };
const NAV: Record<Role, { section: string; items: Item[] }[]> = {
  STUDENT: [
    {
      section: 'Arena',
      items: [
        { to: '/dashboard', label: 'Bosh sahifa', icon: LayoutDashboard },
        { to: '/labs', label: 'Laboratoriyalar', icon: FlaskConical },
        { to: '/missions', label: 'Missiyalar', icon: Target },
        { to: '/challenges', label: 'Topshiriqlar', icon: Flag },
        { to: '/bounty', label: 'Bug Bounty', icon: Bug },
        { to: '/battle', label: 'Jonli jang', icon: Swords },
        { to: '/guide', label: "Qo'llanma", icon: HelpCircle },
      ],
    },
    {
      section: 'Natijalar',
      items: [
        { to: '/leaderboard', label: 'Reyting', icon: Trophy },
        { to: '/achievements', label: 'Yutuqlar', icon: Award },
        { to: '/profile', label: 'Profil', icon: User },
      ],
    },
  ],
  MENTOR: [
    {
      section: 'Mentor',
      items: [
        { to: '/mentor', label: 'Bosh sahifa', icon: LayoutDashboard },
        { to: '/teacher/labs', label: "O'qituvchi labolari", icon: Presentation },
        { to: '/missions/manage', label: 'Missiyalar boshqaruvi', icon: Target },
        { to: '/mentor/students', label: 'Talabalar', icon: Users },
        { to: '/mentor/groups', label: 'Guruhlar', icon: UsersRound },
        { to: '/mentor/challenges', label: 'Topshiriqlar', icon: Puzzle },
        { to: '/mentor/reports', label: 'Hisobotlar', icon: ClipboardCheck },
        { to: '/mentor/evidence', label: 'Lab isbotlari', icon: FileCheck2 },
        { to: '/mentor/quizzes', label: 'Viktorina yaratish', icon: ListChecks },
        { to: '/mentor/competitions', label: 'Musobaqalar', icon: Radio },
        { to: '/mentor/analytics', label: 'Tahlil', icon: BarChart3 },
      ],
    },
    { section: 'Platforma', items: [{ to: '/labs', label: 'Laboratoriyalar', icon: FlaskConical }, { to: '/leaderboard', label: 'Reyting', icon: Trophy }] },
  ],
  ADMIN: [
    {
      section: 'Admin',
      items: [
        { to: '/admin', label: 'Bosh sahifa', icon: LayoutDashboard },
        { to: '/admin/users', label: 'Foydalanuvchilar', icon: Users },
        { to: '/admin/labs', label: 'Laboratoriyalar', icon: Server },
        { to: '/admin/rewards', label: 'Mukofotlar', icon: Gift },
        { to: '/admin/settings', label: 'Sozlamalar', icon: Settings },
        { to: '/admin/audit', label: 'Audit jurnali', icon: ScrollText },
      ],
    },
    {
      section: 'Mentorlik',
      items: [
        { to: '/teacher/labs', label: "O'qituvchi labolari", icon: Presentation },
        { to: '/missions/manage', label: 'Missiyalar boshqaruvi', icon: Target },
        { to: '/mentor/students', label: 'Talabalar', icon: UsersRound },
        { to: '/mentor/groups', label: 'Guruhlar', icon: Users },
        { to: '/mentor/challenges', label: 'Topshiriqlar', icon: Puzzle },
        { to: '/mentor/reports', label: 'Hisobotlar', icon: ClipboardCheck },
        { to: '/mentor/evidence', label: 'Lab isbotlari', icon: FileCheck2 },
        { to: '/mentor/quizzes', label: 'Viktorina yaratish', icon: ListChecks },
        { to: '/mentor/competitions', label: 'Musobaqalar', icon: Radio },
        { to: '/mentor/analytics', label: 'Tahlil', icon: BarChart3 },
        { to: '/leaderboard', label: 'Reyting', icon: Trophy },
      ],
    },
  ],
};

function Notifications() {
  const [open, setOpen] = useState(false);
  const [items, setItems] = useState<any[]>([]);
  const load = useCallback(() => api('/users/notifications').then(setItems).catch(() => {}), []);
  useEffect(() => {
    load();
  }, [load]);
  useSocketEvent('notification', useCallback((n: any) => setItems((x) => [n, ...x]), []));
  const unread = items.filter((n) => !n.read).length;
  const toggle = async () => {
    setOpen(!open);
    if (!open && unread) {
      await api('/users/notifications/read', { method: 'POST' });
      setTimeout(() => setItems((x) => x.map((n) => ({ ...n, read: true }))), 1500);
    }
  };
  return (
    <div className="relative">
      <button onClick={toggle} className="relative rounded-xl p-2 text-slate-300 hover:bg-white/5 cursor-pointer" aria-label="Bildirishnomalar">
        <Bell className="size-5" />
        {unread > 0 && <span className="absolute -right-0.5 -top-0.5 grid size-5 place-items-center rounded-full bg-brand-500 text-[10px] font-bold text-white">{unread}</span>}
      </button>
      <AnimatePresence>
        {open && (
          <motion.div initial={{ opacity: 0, y: -8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -8 }} className="glass absolute right-0 z-40 mt-2 max-h-96 w-80 overflow-y-auto rounded-2xl p-2 shadow-2xl">
            {items.length === 0 && <p className="p-4 text-center text-sm text-slate-500">Hozircha bildirishnoma yo'q</p>}
            {items.map((n) => (
              <div key={n.id} className={cn('rounded-xl p-3', !n.read && 'bg-brand-500/10')}>
                <p className="text-sm font-semibold text-white">{n.title}</p>
                <p className="text-xs text-slate-400">{n.body}</p>
                <p className="mt-1 text-[10px] text-slate-500">{fmtDate(n.createdAt)}</p>
              </div>
            ))}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

export function Layout() {
  const { me, logout } = useAuth();
  const nav = useNavigate();
  const loc = useLocation();
  const [mobile, setMobile] = useState(false);
  useEffect(() => setMobile(false), [loc.pathname]);
  if (!me) return null;
  const role = me.user.role;
  const lvl = me.profile?.levelInfo;

  const sidebar = (
    <div className="flex h-full flex-col">
      <div className="flex items-center gap-2.5 px-5 py-5">
        <div className="grid size-9 place-items-center rounded-xl bg-gradient-to-br from-brand-500 to-mint-500 shadow-lg shadow-brand-600/30">
          <Shield className="size-5 text-ink-950" strokeWidth={2.5} />
        </div>
        <div>
          <p className="text-[15px] font-extrabold tracking-tight text-white">CYBERARENA</p>
          <p className="text-[10px] font-medium uppercase tracking-[0.2em] text-slate-500">IT Live Academy</p>
        </div>
      </div>
      <nav className="flex-1 space-y-5 overflow-y-auto px-3 pb-4">
        {NAV[role].map((sec) => (
          <div key={sec.section}>
            <p className="mb-1.5 px-3 text-[10px] font-bold uppercase tracking-[0.2em] text-slate-500">{sec.section}</p>
            <div className="space-y-0.5">
              {sec.items.map((it) => (
                <NavLink
                  key={it.to}
                  to={it.to}
                  end={it.to === '/mentor' || it.to === '/admin'}
                  className={({ isActive }) =>
                    cn(
                      'group relative flex items-center gap-3 rounded-xl px-3 py-2 text-sm font-medium transition',
                      isActive ? 'bg-gradient-to-r from-brand-600/25 to-transparent text-white' : 'text-slate-400 hover:bg-white/[0.04] hover:text-slate-200',
                    )
                  }
                >
                  {({ isActive }) => (
                    <>
                      {isActive && <motion.span layoutId="nav-dot" className="absolute left-0 top-1/2 h-5 w-1 -translate-y-1/2 rounded-r-full bg-brand-400" />}
                      <it.icon className={cn('size-[18px]', isActive ? 'text-brand-300' : 'text-slate-500 group-hover:text-slate-300')} />
                      {it.label}
                    </>
                  )}
                </NavLink>
              ))}
            </div>
          </div>
        ))}
      </nav>
      {role === 'STUDENT' && lvl && (
        <div className="m-3 rounded-2xl bg-gradient-to-br from-brand-600/20 to-mint-500/10 p-4 ring-1 ring-white/10">
          <div className="flex items-center justify-between text-xs">
            <span className="font-bold text-white">{lvl.level}-daraja · {lvl.name}</span>
          </div>
          <XpBar progress={lvl.progress} className="mt-2" />
          <p className="mt-1.5 text-[11px] text-slate-400">{lvl.next ? `${me.profile!.xp} / ${lvl.next.minXp} XP` : 'Eng yuqori daraja'}</p>
        </div>
      )}
    </div>
  );

  return (
    <div className="flex h-full">
      <aside className="hidden w-64 shrink-0 border-r border-white/5 bg-ink-900/60 backdrop-blur-xl lg:block">{sidebar}</aside>
      <AnimatePresence>
        {mobile && (
          <>
            <motion.div className="fixed inset-0 z-40 bg-black/60 lg:hidden" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={() => setMobile(false)} />
            <motion.aside className="fixed inset-y-0 left-0 z-50 w-64 border-r border-white/10 bg-ink-900 lg:hidden" initial={{ x: -280 }} animate={{ x: 0 }} exit={{ x: -280 }} transition={{ type: 'spring', damping: 25 }}>
              {sidebar}
            </motion.aside>
          </>
        )}
      </AnimatePresence>
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-30 flex items-center gap-3 border-b border-white/5 bg-ink-950/70 px-4 py-3 backdrop-blur-xl md:px-8">
          <button className="rounded-lg p-2 text-slate-300 hover:bg-white/5 lg:hidden cursor-pointer" onClick={() => setMobile(!mobile)} aria-label="Menyu">
            {mobile ? <X className="size-5" /> : <Menu className="size-5" />}
          </button>
          <p className="hidden text-sm text-slate-500 md:block">
            <span className="text-gradient font-semibold">Buz. O'rgan. Bellash. Yut.</span>
          </p>
          <div className="ml-auto flex items-center gap-2 md:gap-4">
            {me.profile && role === 'STUDENT' && (
              <div className="hidden items-center gap-3 sm:flex">
                <span className="flex items-center gap-1.5 rounded-full bg-brand-500/10 px-3 py-1 text-xs font-bold text-brand-300 ring-1 ring-brand-500/20">
                  <Flag className="size-3.5" /> {me.profile.xp.toLocaleString()} XP
                </span>
                <span className="flex items-center gap-1.5 rounded-full bg-mint-500/10 px-3 py-1 text-xs font-bold text-mint-400 ring-1 ring-mint-500/20">
                  <Coins className="size-3.5" /> {me.profile.bountyPoints.toLocaleString()} BP
                </span>
              </div>
            )}
            <Notifications />
            <div className="flex items-center gap-2.5">
              <Avatar name={me.user.username} src={me.user.avatar} size={34} />
              <div className="hidden md:block">
                <p className="text-sm font-semibold leading-tight text-white">{me.user.username}</p>
                <p className="text-[11px] text-slate-500">{ROLE_LABEL[role]}</p>
              </div>
            </div>
            <button
              onClick={() => {
                logout();
                nav('/login');
              }}
              className="rounded-xl p-2 text-slate-400 hover:bg-white/5 hover:text-rose-300 cursor-pointer"
              title="Chiqish"
              aria-label="Chiqish"
            >
              <LogOut className="size-5" />
            </button>
          </div>
        </header>
        <main className="flex-1 overflow-y-auto px-4 py-6 md:px-8">
          <motion.div key={loc.pathname} initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.25 }} className="mx-auto max-w-7xl">
            <Outlet />
          </motion.div>
        </main>
      </div>
    </div>
  );
}
