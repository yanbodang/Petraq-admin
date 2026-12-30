export interface TestDataSyncResult {
  runId: string;
  recordsRead: number;
  recordsWritten: number;
  recordsUnmapped: number;
  syncedAt: string;
}

export interface GroupHealthRecord {
  id: string;
  name: string;
  metric_type: string;
  value: number;
  unit: string;
  recorded_at: string;
  pet_id?: string;
  user_id?: string;
}

export interface GroupHealthData {
  pets: GroupHealthRecord[];
  people: GroupHealthRecord[];
}

export type SubjectType = 'member' | 'pet';

/** The newest value of one metric for one member or pet. */
export interface HealthReading {
  metric_type: string;
  value: number;
  unit: string;
  recorded_at: string;
}

export interface SubjectAssessment {
  subjectId: string;
  subjectType: SubjectType;
  score: number | null;
  status: string;
  summary: string | null;
  dimensions: Array<{ dimension: string; score?: number; status?: string; summary?: string }>;
  updatedAt: string | null;
}

export interface GroupMedicalRecord {
  id: string;
  subject_type: SubjectType;
  subject_id: string;
  type: string;
  title: string;
  notes: string;
  clinic: string;
  clinician: string;
  occurred_at: string;
  due_at: string | null;
  completed_at: string | null;
  shared: boolean;
}

export interface GroupSnapshot {
  group?: { id: string; name: string };
  members: Array<{ id: string; user_id: string; name: string; role: string; relationship: string; share_human_health: boolean; share_pet_health: boolean; joined_at: string }>;
  pets: Array<{ id: string; owner_user_id: string; name: string; species: string; breed?: string | null; shared_with_group: boolean }>;
  /** Only readings the signed-in user is allowed to see. */
  petHealth: Array<HealthReading & { pet_id: string }>;
  peopleHealth: Array<HealthReading & { user_id: string }>;
  medicalRecords: GroupMedicalRecord[];
  devices: GroupDevice[];
  assessments: SubjectAssessment[];
  canManageFamily: boolean;
}

export interface HealthAlert {
  id: string;
  subjectType: SubjectType;
  subjectId: string;
  scenario: string;
  severity: string;
  title?: string;
  body?: string;
  observedAt: string;
}

export interface GroupInvitation {
  id: string;
  group_id: string;
  invited_by_user_id: string;
  invited_by_name: string;
  token: string;
  created_at: string;
  expires_at: string;
  status: 'pending' | 'accepted' | 'revoked' | 'expired';
}

export interface SyncRun {
  id: string;
  source_type: string;
  status: string;
  records_read: number;
  records_written: number;
  records_unmapped: number;
  error_message?: string | null;
  started_at: string;
  finished_at?: string | null;
}

export interface GroupDevice {
  id: string;
  name: string;
  serial: string;
  subject_type: 'member' | 'pet';
  subject_id: string;
  removed_at: string | null;
  model?: string | null;
  battery_percent?: number | null;
  last_seen_at?: string | null;
  firmware_version?: string | null;
}

interface DeviceHistoryQuery {
  from: string;
  to: string;
  before?: string;
  userId?: string;
  deviceId?: string;
  category?: 'operations' | 'errors';
  installationId?: string;
  runId?: string;
}

export interface DeviceHistoryPage<T> {
  items: T[];
  nextBefore: string | null;
}

export interface DevicePacket {
  id: number | string;
  packet_key: string;
  recorded_at: string;
  received_at: string;
  payload_hex: string;
  parse_status: 'parsed' | 'unparsed' | 'legacy_unprocessed';
  packet_type: string | null;
  parsed_data: Record<string, unknown> | null;
  parse_error: string | null;
  projected_metrics?: Array<{
    metric_type: string;
    value: number;
    unit: string;
    recorded_at: string;
  }>;
}

export interface DiagnosticRun {
  installation_id: string;
  run_id: string;
  started_at: string;
  latest_at: string;
}

export interface DeviceDiagnostic {
  client_ip: string | null;
  client_context: {
    deviceType?: string;
    deviceModel?: string;
    osName?: string;
    osVersion?: string;
    appVersion?: string;
    appBuild?: string;
  } | null;
  installation_id: string | null;
  run_id: string | null;
  screen: string | null;
  reason: string | null;
  peripheral_id: string | null;
  sequence: number | null;
  id: number | string;
  user_id: string;
  user_name: string | null;
  device_id: string | null;
  device_name: string | null;
  occurred_at: string;
  received_at: string;
  event: string;
  status: string;
  code: string | null;
  count: number | null;
}

export interface WellbeingMetric {
  unit: string;
  value: number | null;
  /** The usual level over the preceding period, and how far this period is from it. */
  baseline?: number | null;
  delta?: number | null;
  deltaUnit?: string;
  points: Array<{ time: string; value: number | null; count: number }>;
}

export interface GroupWellbeing {
  /** The period the metrics cover. */
  start: string;
  end: string;
  updatedAt: string | null;
  metrics: Record<string, WellbeingMetric | undefined>;
  /** Share of observed time per activity kind, where classifications do not overlap. */
  distribution?: Array<{ kind: string; minutes: number; percent: number }>;
  scoreTrend?: { points: Array<{ time: string; value: number }>; baseline: number | null };
  rawHeart?: {
    readings: Array<{ time: string; heartRate: number | null; hrv: number | null; timeSource: 'device_aligned' | 'phone_received' }>;
    from: string;
    to: string;
    truncated: boolean;
  };
}

export const SESSION_EXPIRED_EVENT = 'petraq:session-expired';

// Every call in this file carries the session token, so a 401 means the session has ended.
async function request(url: string, init?: RequestInit) {
  const response = await fetch(url, init);
  if (response.status === 401) window.dispatchEvent(new Event(SESSION_EXPIRED_EVENT));
  return response;
}

function apiUrl(path: string) {
  const baseUrl = import.meta.env.VITE_PETRAQ_ADMIN_API_BASE_URL?.trim();
  if (!baseUrl) throw new Error('PetraQ Backend 尚未配置');
  return new URL(path, baseUrl.endsWith('/') ? baseUrl : `${baseUrl}/`).toString();
}

async function readGroupData<T>(
  groupId: string,
  path: string,
  token: string,
  signal?: AbortSignal,
  query?: URLSearchParams,
): Promise<T> {
  const suffix = query ? `?${query.toString()}` : '';
  const response = await request(apiUrl(`api/groups/${encodeURIComponent(groupId)}/${path}${suffix}`), {
    headers: { Authorization: `Bearer ${token}` },
    cache: 'no-store',
    signal,
  });
  const payload = await response.json().catch(() => null) as (T & { error?: string }) | null;
  if (!response.ok || !payload) throw new Error(payload?.error || `HTTP ${response.status}`);
  return payload;
}

function historyQuery({ from, to, before, userId, deviceId, category, installationId, runId }: DeviceHistoryQuery) {
  const query = new URLSearchParams({ from, to, limit: '50' });
  if (before) query.set('before', before);
  if (userId) query.set('userId', userId);
  if (deviceId) query.set('deviceId', deviceId);
  if (category) query.set('category', category);
  if (installationId) query.set('installationId', installationId);
  if (runId) query.set('runId', runId);
  return query;
}

export const groupSyncService = {
  isEnabled: import.meta.env.MODE === 'development' || import.meta.env.VITE_ENABLE_QA_TEST_SYNC === 'true',

  async syncTestData(groupId: string, token: string): Promise<TestDataSyncResult> {
    const response = await request(apiUrl(`api/groups/${encodeURIComponent(groupId)}/test-data-sync`), {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}` },
    });
    const payload = await response.json().catch(() => ({})) as TestDataSyncResult & { error?: string };
    if (!response.ok) throw new Error(payload.error || '同步测试数据失败');
    return payload;
  },

  async listGroups(token: string, signal?: AbortSignal) {
    const response = await request(apiUrl('api/groups'), { headers: { Authorization: `Bearer ${token}` }, signal });
    const payload = await response.json() as { items?: import('./petraqAdminData').Family[]; error?: string };
    if (!response.ok) throw new Error(payload.error || '读取 Group 失败');
    return payload.items ?? [];
  },

  async getGroupHealth(groupId: string, token: string, limit = 5000): Promise<GroupHealthData> {
    const response = await request(apiUrl(`api/groups/${encodeURIComponent(groupId)}/health?limit=${limit}`), {
      headers: { Authorization: `Bearer ${token}` },
    });
    const payload = await response.json() as GroupHealthData & { error?: string };
    if (!response.ok) throw new Error(payload.error || '读取健康数据失败');
    return { pets: payload.pets ?? [], people: payload.people ?? [] };
  },

  async listSyncRuns(groupId: string, token: string): Promise<SyncRun[]> {
    const response = await request(apiUrl(`api/groups/${encodeURIComponent(groupId)}/sync-runs`), {
      headers: { Authorization: `Bearer ${token}` },
    });
    const payload = await response.json() as { items?: SyncRun[]; error?: string };
    if (!response.ok) throw new Error(payload.error || '读取同步记录失败');
    return payload.items ?? [];
  },

  async getGroupSnapshot(groupId: string, token: string, signal?: AbortSignal): Promise<GroupSnapshot> {
    const response = await request(apiUrl(`api/mobile/snapshot?groupId=${encodeURIComponent(groupId)}`), { headers: { Authorization: `Bearer ${token}` }, signal });
    const payload = await response.json() as Partial<GroupSnapshot> & { error?: string; home?: { assessments?: SubjectAssessment[] } };
    if (!response.ok) throw new Error(payload.error || '读取 Group 详情失败');
    return {
      group: payload.group,
      members: payload.members ?? [],
      pets: payload.pets ?? [],
      petHealth: payload.petHealth ?? [],
      peopleHealth: payload.peopleHealth ?? [],
      medicalRecords: payload.medicalRecords ?? [],
      devices: payload.devices ?? [],
      assessments: payload.home?.assessments ?? [],
      canManageFamily: payload.canManageFamily ?? false,
    };
  },

  getGroupDevices(groupId: string, token: string, signal?: AbortSignal) {
    return readGroupData<{ devices: GroupDevice[]; canManage: boolean }>(
      groupId, 'devices', token, signal, new URLSearchParams({ includeRemoved: 'true' }),
    );
  },

  getWellbeing(groupId: string, token: string, query: URLSearchParams, signal?: AbortSignal) {
    return readGroupData<GroupWellbeing>(groupId, 'wellbeing', token, signal, query);
  },

  listAlerts(groupId: string, token: string, subject: { type: SubjectType; id: string }, signal?: AbortSignal) {
    return readGroupData<{ items: HealthAlert[] }>(
      groupId, 'alerts', token, signal, new URLSearchParams({ subjectType: subject.type, subjectId: subject.id }),
    );
  },

  listDevicePackets(groupId: string, deviceId: string, token: string, query: DeviceHistoryQuery, signal?: AbortSignal) {
    return readGroupData<DeviceHistoryPage<DevicePacket>>(
      groupId, `devices/${encodeURIComponent(deviceId)}/packets`, token, signal, historyQuery(query),
    );
  },

  listDiagnosticRuns(groupId: string, token: string, range: { from: string; to: string }, signal?: AbortSignal) {
    return readGroupData<{ items: DiagnosticRun[] }>(
      groupId, 'device-diagnostics/runs', token, signal, new URLSearchParams(range),
    );
  },

  listDeviceDiagnostics(groupId: string, token: string, query: DeviceHistoryQuery, signal?: AbortSignal) {
    return readGroupData<DeviceHistoryPage<DeviceDiagnostic>>(
      groupId, 'device-diagnostics', token, signal, historyQuery(query),
    );
  },

  async listInvitations(groupId: string, token: string): Promise<GroupInvitation[]> {
    const response = await request(apiUrl(`api/groups/${encodeURIComponent(groupId)}/invitations`), {
      headers: { Authorization: `Bearer ${token}` },
    });
    const payload = await response.json() as { items?: GroupInvitation[]; error?: string };
    if (!response.ok) throw new Error(payload.error || '读取邀请失败');
    return payload.items ?? [];
  },

  async createInvitation(groupId: string, token: string): Promise<GroupInvitation> {
    const response = await request(apiUrl(`api/groups/${encodeURIComponent(groupId)}/invitations`), {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}` },
    });
    const payload = await response.json() as GroupInvitation & { error?: string };
    if (!response.ok) throw new Error(payload.error || '创建邀请失败');
    return payload;
  },

  async revokeInvitation(groupId: string, invitationId: string, token: string) {
    const response = await request(apiUrl(`api/groups/${encodeURIComponent(groupId)}/invitations/${encodeURIComponent(invitationId)}`), {
      method: 'DELETE',
      headers: { Authorization: `Bearer ${token}` },
    });
    const payload = await response.json() as { error?: string };
    if (!response.ok) throw new Error(payload.error || '撤销邀请失败');
  },

  async removeMember(groupId: string, memberId: string, token: string) {
    const response = await request(apiUrl(`api/groups/${encodeURIComponent(groupId)}/members/${encodeURIComponent(memberId)}`), { method: 'DELETE', headers: { Authorization: `Bearer ${token}` } });
    const payload = await response.json() as { error?: string };
    if (!response.ok) throw new Error(payload.error || '移除成员失败');
  },
};
