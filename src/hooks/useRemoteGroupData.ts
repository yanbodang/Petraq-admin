import { useCallback, useEffect, useState } from 'react';
import { useAuth } from '../auth/AuthContext';
import {
  GroupHealthData,
  GroupSnapshot,
  groupSyncService,
} from '../services/groupSyncService';
import { useActiveGroup } from './useActiveGroup';

export function useRemoteGroupData({ includeHealth = false } = {}) {
  const { session } = useAuth();
  const active = useActiveGroup();
  const { groupId } = active;
  const [snapshot, setSnapshot] = useState<GroupSnapshot | null>(null);
  const [health, setHealth] = useState<GroupHealthData>({ pets: [], people: [] });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const reload = useCallback(async () => {
    if (!session?.token) {
      setLoading(false);
      setError('登录会话已失效，请重新登录。');
      return;
    }
    if (!groupId) {
      setSnapshot(null);
      setHealth({ pets: [], people: [] });
      setLoading(false);
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const [nextSnapshot, nextHealth] = await Promise.all([
        groupSyncService.getGroupSnapshot(groupId, session.token),
        includeHealth
          ? groupSyncService.getGroupHealth(groupId, session.token)
          : Promise.resolve({ pets: [], people: [] }),
      ]);
      setSnapshot(nextSnapshot);
      setHealth(nextHealth);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : '读取家庭数据失败');
    } finally {
      setLoading(false);
    }
  }, [groupId, includeHealth, session?.token]);

  useEffect(() => {
    void reload();
  }, [reload]);

  return {
    families: active.groups,
    family: active.group,
    groupId,
    snapshot: snapshot && (!snapshot.group || snapshot.group.id === groupId) ? snapshot : null,
    health,
    loading: loading || active.loading,
    error: error ?? active.error,
    reload,
  };
}
