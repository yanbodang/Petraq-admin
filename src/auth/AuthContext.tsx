import { createContext, useContext, useEffect, useMemo, useState } from 'react';
import { AdminAuthSession, AdminAuthUser, adminAuthService } from '../services/adminAuth';
import { SESSION_EXPIRED_EVENT } from '../services/groupSyncService';

type AuthContextValue = {
  currentUser: AdminAuthUser | null;
  session: AdminAuthSession | null;
  isAuthenticated: boolean;
  login: (identifier: string, password: string) => Promise<AdminAuthSession>;
  loginWithAppCode: (code: string) => Promise<AdminAuthSession>;
  logout: () => void;
};

const AuthContext = createContext<AuthContextValue>({
  currentUser: null,
  session: null,
  isAuthenticated: false,
  login: async () => {
    throw new Error('AuthProvider is missing');
  },
  loginWithAppCode: async () => {
    throw new Error('AuthProvider is missing');
  },
  logout: () => {},
});

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [session, setSession] = useState<AdminAuthSession | null>(() => adminAuthService.getSession());

  const token = session?.token;

  // The name and email shown in the header come from sign-in time; pick up later changes.
  useEffect(() => {
    if (!token) return;
    const controller = new AbortController();
    adminAuthService.refreshSessionIdentity(token, controller.signal)
      .then((updated) => {
        if (updated && !controller.signal.aborted) setSession((current) => (current?.token === token ? updated : current));
      })
      .catch(() => {});
    return () => controller.abort();
  }, [token]);

  // The backend rejected the stored token: drop the session so the app returns to the sign-in page.
  useEffect(() => {
    const expire = () => {
      adminAuthService.logout();
      setSession(null);
    };
    window.addEventListener(SESSION_EXPIRED_EVENT, expire);
    return () => window.removeEventListener(SESSION_EXPIRED_EVENT, expire);
  }, []);

  const value = useMemo<AuthContextValue>(
    () => ({
      currentUser: session?.user ?? null,
      session,
      isAuthenticated: Boolean(session?.token),
      login: async (identifier: string, password: string) => {
        const nextSession = await adminAuthService.login(identifier, password);
        setSession(nextSession);
        return nextSession;
      },
      loginWithAppCode: async (code: string) => {
        const nextSession = await adminAuthService.exchangeAppCode(code);
        setSession(nextSession);
        return nextSession;
      },
      logout: () => {
        adminAuthService.logout();
        setSession(null);
      },
    }),
    [session]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export const useAuth = () => useContext(AuthContext);
