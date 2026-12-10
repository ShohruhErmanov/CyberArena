import type { ReactNode } from 'react';
import { Navigate, Route, Routes } from 'react-router-dom';
import { useAuth, type Role } from './lib/auth';
import { Layout } from './components/Layout';
import { Spinner } from './components/ui';
import { AuthPage } from './pages/Auth';
import StudentDashboard from './pages/student/Dashboard';
import Labs from './pages/student/Labs';
import LabDetail from './pages/student/LabDetail';
import Challenges from './pages/student/Challenges';
import ChallengeDetail from './pages/student/ChallengeDetail';
import BugBounty from './pages/student/BugBounty';
import LiveBattle from './pages/student/LiveBattle';
import Guide from './pages/student/Guide';
import SqlLab from './pages/sqllab/SqlLab';
import SqlModule from './pages/sqllab/SqlModule';
import SqlExercise from './pages/sqllab/SqlExercise';
import { SqlCompare, SqlSchema } from './pages/sqllab/SqlReference';
import XssLab from './pages/xsslab/XssLab';
import XssModule from './pages/xsslab/XssModule';
import XssExercise from './pages/xsslab/XssExercise';
import { XssCompare, XssData } from './pages/xsslab/XssReference';
import CsrfLab from './pages/csrflab/CsrfLab';
import CsrfModule from './pages/csrflab/CsrfModule';
import CsrfExercise from './pages/csrflab/CsrfExercise';
import { CsrfCompare, CsrfData } from './pages/csrflab/CsrfReference';
import StegoLab from './pages/stegolab/StegoLab';
import StegoModule from './pages/stegolab/StegoModule';
import StegoChallenge from './pages/stegolab/StegoChallenge';
import TeacherStego from './pages/teacher/TeacherStego';
import TeacherLabs from './pages/teacher/TeacherLabs';
import TeacherLabDetail from './pages/teacher/TeacherLabDetail';
import TeacherLabSession from './pages/teacher/TeacherLabSession';
import MissionCenter from './pages/missions/MissionCenter';
import MissionWorkspace from './pages/missions/MissionWorkspace';
import MissionManage from './pages/missions/MissionManage';
import CampaignManage from './pages/missions/CampaignManage';
import Leaderboard from './pages/Leaderboard';
import Achievements from './pages/student/Achievements';
import Profile from './pages/Profile';
import MentorDashboard from './pages/mentor/Dashboard';
import Students from './pages/mentor/Students';
import Groups from './pages/mentor/Groups';
import ManageChallenges from './pages/mentor/ManageChallenges';
import BugReports from './pages/mentor/BugReports';
import EvidenceReview from './pages/mentor/EvidenceReview';
import QuizBuilder from './pages/mentor/QuizBuilder';
import Competitions from './pages/mentor/Competitions';
import HostBattle from './pages/mentor/HostBattle';
import Analytics from './pages/mentor/Analytics';
import AdminDashboard from './pages/admin/Dashboard';
import AdminUsers from './pages/admin/Users';
import AdminLabs from './pages/admin/Labs';
import AdminRewards from './pages/admin/Rewards';
import AdminSettings from './pages/admin/Settings';
import AuditLogs from './pages/admin/AuditLogs';

const home = (r: Role) => (r === 'ADMIN' ? '/admin' : r === 'MENTOR' ? '/mentor' : '/dashboard');

function Guard({ roles, children }: { roles?: Role[]; children: ReactNode }) {
  const { me } = useAuth();
  if (!me) return <Navigate to="/login" replace />;
  if (roles && !roles.includes(me.user.role)) return <Navigate to={home(me.user.role)} replace />;
  return <>{children}</>;
}

export default function App() {
  const { me, loading } = useAuth();
  if (loading) return <Spinner className="h-full" />;
  const S: Role[] = ['STUDENT'];
  const M: Role[] = ['MENTOR', 'ADMIN'];
  const A: Role[] = ['ADMIN'];
  return (
    <Routes>
      <Route path="/login" element={me ? <Navigate to={home(me.user.role)} /> : <AuthPage mode="login" />} />
      <Route path="/register" element={me ? <Navigate to={home(me.user.role)} /> : <AuthPage mode="register" />} />
      <Route element={<Guard><Layout /></Guard>}>
        <Route path="/dashboard" element={<Guard roles={S}><StudentDashboard /></Guard>} />
        <Route path="/labs" element={<Labs />} />
        <Route path="/guide" element={<Guide />} />
        <Route path="/sql-lab" element={<SqlLab />} />
        <Route path="/sql-lab/modules/:key" element={<SqlModule />} />
        <Route path="/sql-lab/exercises/:slug" element={<SqlExercise />} />
        <Route path="/sql-lab/compare" element={<SqlCompare />} />
        <Route path="/sql-lab/schema" element={<SqlSchema />} />
        <Route path="/labs/vulnsql" element={<Navigate to="/sql-lab" replace />} />
        <Route path="/xss-lab" element={<XssLab />} />
        <Route path="/xss-lab/modules/:key" element={<XssModule />} />
        <Route path="/xss-lab/exercises/:slug" element={<XssExercise />} />
        <Route path="/xss-lab/compare" element={<XssCompare />} />
        <Route path="/xss-lab/data" element={<XssData />} />
        <Route path="/labs/vulnxss" element={<Navigate to="/xss-lab" replace />} />
        <Route path="/csrf-lab" element={<CsrfLab />} />
        <Route path="/csrf-lab/modules/:key" element={<CsrfModule />} />
        <Route path="/csrf-lab/exercises/:slug" element={<CsrfExercise />} />
        <Route path="/csrf-lab/compare" element={<CsrfCompare />} />
        <Route path="/csrf-lab/data" element={<CsrfData />} />
        <Route path="/labs/vulncsrf" element={<Navigate to="/csrf-lab" replace />} />
        <Route path="/stego-lab" element={<StegoLab />} />
        <Route path="/stego-lab/modules/:key" element={<StegoModule />} />
        <Route path="/stego-lab/challenges/:slug" element={<StegoChallenge />} />
        <Route path="/labs/stegolab" element={<Navigate to="/stego-lab" replace />} />
        <Route path="/labs/:slug" element={<LabDetail />} />
        <Route path="/challenges" element={<Challenges />} />
        <Route path="/challenges/:id" element={<ChallengeDetail />} />
        <Route path="/missions" element={<Guard roles={S}><MissionCenter /></Guard>} />
        <Route path="/missions/c/:slug" element={<Guard roles={S}><MissionCenter /></Guard>} />
        <Route path="/missions/m/:id" element={<Guard roles={S}><MissionWorkspace /></Guard>} />
        <Route path="/missions/manage" element={<Guard roles={M}><MissionManage /></Guard>} />
        <Route path="/missions/manage/:id" element={<Guard roles={M}><CampaignManage /></Guard>} />
        <Route path="/bounty" element={<Guard roles={S}><BugBounty /></Guard>} />
        <Route path="/battle" element={<Guard roles={S}><LiveBattle /></Guard>} />
        <Route path="/leaderboard" element={<Leaderboard />} />
        <Route path="/achievements" element={<Achievements />} />
        <Route path="/profile" element={<Profile />} />
        <Route path="/u/:username" element={<Profile />} />

        <Route path="/mentor" element={<Guard roles={M}><MentorDashboard /></Guard>} />
        <Route path="/mentor/students" element={<Guard roles={M}><Students /></Guard>} />
        <Route path="/mentor/groups" element={<Guard roles={M}><Groups /></Guard>} />
        <Route path="/mentor/challenges" element={<Guard roles={M}><ManageChallenges /></Guard>} />
        <Route path="/mentor/reports" element={<Guard roles={M}><BugReports /></Guard>} />
        <Route path="/mentor/evidence" element={<Guard roles={M}><EvidenceReview /></Guard>} />
        <Route path="/mentor/quizzes" element={<Guard roles={M}><QuizBuilder /></Guard>} />
        <Route path="/mentor/competitions" element={<Guard roles={M}><Competitions /></Guard>} />
        <Route path="/mentor/competitions/:id/host" element={<Guard roles={M}><HostBattle /></Guard>} />
        <Route path="/mentor/analytics" element={<Guard roles={M}><Analytics /></Guard>} />
        <Route path="/teacher/labs" element={<Guard roles={M}><TeacherLabs /></Guard>} />
        <Route path="/teacher/stego" element={<Guard roles={M}><TeacherStego /></Guard>} />
        <Route path="/teacher/labs/session/:id" element={<Guard roles={M}><TeacherLabSession /></Guard>} />
        <Route path="/teacher/labs/:key" element={<Guard roles={M}><TeacherLabDetail /></Guard>} />

        <Route path="/admin" element={<Guard roles={A}><AdminDashboard /></Guard>} />
        <Route path="/admin/users" element={<Guard roles={A}><AdminUsers /></Guard>} />
        <Route path="/admin/labs" element={<Guard roles={A}><AdminLabs /></Guard>} />
        <Route path="/admin/rewards" element={<Guard roles={A}><AdminRewards /></Guard>} />
        <Route path="/admin/settings" element={<Guard roles={A}><AdminSettings /></Guard>} />
        <Route path="/admin/audit" element={<Guard roles={A}><AuditLogs /></Guard>} />
      </Route>
      <Route path="*" element={<Navigate to={me ? home(me.user.role) : '/login'} replace />} />
    </Routes>
  );
}
