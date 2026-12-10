import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react';
import { api, tokenStore } from './api';
import { connectSocket, disconnectSocket } from './socket';

export type Role = 'ADMIN' | 'MENTOR' | 'STUDENT';
export interface LevelInfo {
  level: number;
  name: string;
  minXp: number;
  next: { level: number; name: string; minXp: number } | null;
  progress: number;
}
export interface Me {
  user: { id: string; email: string; username: string; role: Role; avatar: string | null };
  profile: { xp: number; bountyPoints: number; level: number; bio: string | null; levelInfo: LevelInfo } | null;
  group: { id: string; name: string } | null;
}

interface Ctx {
  me: Me | null;
  loading: boolean;
  login: (login: string, password: string) => Promise<void>;
  register: (email: string, username: string, password: string) => Promise<void>;
  logout: () => void;
  refresh: () => Promise<void>;
}
const AuthCtx = createContext<Ctx>(null!);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [me, setMe] = useState<Me | null>(null);
  const [loading, setLoading] = useState(true);

  const refresh = useCallback(async () => {
    if (!tokenStore.get()) {
      setMe(null);
      setLoading(false);
      return;
    }
    try {
      setMe(await api<Me>('/auth/me'));
      connectSocket();
    } catch {
      setMe(null);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    refresh();
  }, [refresh]);

  const login = async (l: string, password: string) => {
    const r = await api<{ token: string }>('/auth/login', { method: 'POST', body: { login: l, password } });
    tokenStore.set(r.token);
    await refresh();
  };
  const register = async (email: string, username: string, password: string) => {
    const r = await api<{ token: string }>('/auth/register', { method: 'POST', body: { email, username, password } });
    tokenStore.set(r.token);
    await refresh();
  };
  const logout = () => {
    tokenStore.clear();
    disconnectSocket();
    setMe(null);
  };
  return <AuthCtx.Provider value={{ me, loading, login, register, logout, refresh }}>{children}</AuthCtx.Provider>;
}

export const useAuth = () => useContext(AuthCtx);
