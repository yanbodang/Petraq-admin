import { createContext, useContext, useEffect, useMemo, useState } from 'react';
import { useAuth } from '../auth/AuthContext';
import { groupSyncService } from '../services/groupSyncService';
import type { Family } from '../services/petraqAdminData';

const STORAGE_KEY = 'petraq.admin.activeGroup';

type ActiveGroupValue = {
  groups: Family[];
  group?: Family;
  groupId?: string;
  setGroupId: (id: string) => void;
  loading: boolean;
  error: string | null;
};

const ActiveGroupContext = createContext<ActiveGroupValue>({ groups: [], setGroupId: () => {}, loading: false, error: null });

/** One family is in view across the whole console; every page reads it from here. */
export function ActiveGroupProvider({ children }: { children: React.ReactNode }) {
  const { currentUser, session } = useAuth();
  const token = session?.token;
  const [groups, setGroups] = useState<Family[]>([]);
  const [selected, setSelected] = useState(() => window.localStorage.getItem(STORAGE_KEY) ?? undefined);
  const [loading, setLoading] = useState(Boolean(token));
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!token) return;
    const controller = new AbortController();
    setLoading(true);
    setError(null);
    groupSyncService.listGroups(token, controller.signal).then(
      (items) => { if (!controller.signal.aborted) { setGroups(items); setLoading(false); } },
      (caught: unknown) => {
        if (controller.signal.aborted) return;
        setError(caught instanceof Error ? caught.message : 'service_unavailable');
        setLoading(false);
      },
    );
    return () => controller.abort();
  }, [token]);

  const value = useMemo<ActiveGroupValue>(() => {
    const group = groups.find((item) => item.id === selected)
      ?? groups.find((item) => item.id === currentUser?.familyId)
      ?? groups[0];
    return {
      groups,
      group,
      groupId: group?.id ?? (groups.length ? undefined : currentUser?.familyId),
      setGroupId: (id: string) => {
        window.localStorage.setItem(STORAGE_KEY, id);
        setSelected(id);
      },
      loading,
      error,
    };
  }, [currentUser?.familyId, error, groups, loading, selected]);

  return <ActiveGroupContext.Provider value={value}>{children}</ActiveGroupContext.Provider>;
}

export const useActiveGroup = () => useContext(ActiveGroupContext);
