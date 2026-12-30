import dayjs from 'dayjs';
import relativeTime from 'dayjs/plugin/relativeTime';
import { useLocale } from '../i18n';

dayjs.extend(relativeTime);

type Pair = [zh: string, en: string];

const METRICS: Record<string, Pair> = {
  heart_rate: ['心率', 'Heart rate'],
  resting_heart_rate: ['静息心率', 'Resting heart rate'],
  hrv: ['心率变异性', 'Heart rate variability'],
  temperature: ['体温', 'Temperature'],
  battery_voltage: ['电池电压', 'Battery voltage'],
  sleep_minutes: ['睡眠时长', 'Sleep duration'],
  interruptions: ['夜间醒来', 'Night wakings'],
  rest_quality: ['休息质量', 'Rest quality'],
  active_minutes: ['活动时长', 'Active time'],
  walk_minutes: ['步行时长', 'Walking time'],
  run_minutes: ['跑动时长', 'Running time'],
  rest_minutes: ['休息时长', 'Resting time'],
  steps: ['步数', 'Steps'],
};
const ROLES: Record<string, Pair> = {
  owner: ['所有者', 'Owner'], admin: ['管理员', 'Admin'], member: ['成员', 'Member'], viewer: ['只读', 'Viewer'],
};
const SPECIES: Record<string, Pair> = { dog: ['狗', 'Dog'], cat: ['猫', 'Cat'] };
const INVITATIONS: Record<string, Pair> = {
  pending: ['待接受', 'Pending'], accepted: ['已接受', 'Accepted'], revoked: ['已撤销', 'Revoked'],
  expired: ['已过期', 'Expired'], declined: ['已拒绝', 'Declined'],
};
const ASSESSMENTS: Record<string, Pair> = {
  normal: ['正常', 'Normal'], watch: ['留意', 'Watch'], attention: ['需关注', 'Needs attention'], unavailable: ['暂无评分', 'No score yet'],
};
const SEVERITIES: Record<string, Pair> = { major: ['重要', 'Major'], minor: ['提醒', 'Minor'], info: ['信息', 'Info'] };
const RECORDS: Record<string, Pair> = {
  visit: ['就诊', 'Visit'], vaccination: ['疫苗', 'Vaccination'], medication: ['用药', 'Medication'],
  allergy: ['过敏', 'Allergy'], report: ['报告', 'Report'], other: ['其他', 'Other'],
};
const DIMENSIONS: Record<string, Pair> = {
  health: ['体征', 'Vitals'], sleep: ['睡眠', 'Sleep'], activity: ['活动', 'Activity'], behavior: ['行为', 'Behavior'],
};
const ACTIVITIES: Record<string, Pair> = {
  rest: ['休息', 'Resting'], tiny_movement: ['轻微活动', 'Light movement'], walk: ['步行', 'Walking'], run: ['跑动', 'Running'],
};

// The order metrics are listed in; anything else follows alphabetically.
export const METRIC_ORDER = ['heart_rate', 'resting_heart_rate', 'hrv', 'temperature', 'sleep_minutes', 'interruptions', 'rest_quality',
  'active_minutes', 'walk_minutes', 'run_minutes', 'rest_minutes', 'battery_voltage'];
const metricRank = (key: string) => (METRIC_ORDER.indexOf(key) + 1) || METRIC_ORDER.length + 1;
export const compareMetrics = (a: string, b: string) => metricRank(a) - metricRank(b) || a.localeCompare(b);

export const ASSESSMENT_COLORS: Record<string, string> = { normal: 'green', watch: 'gold', attention: 'red', unavailable: 'default' };
export const SEVERITY_COLORS: Record<string, string> = { major: 'red', minor: 'gold', info: 'blue' };

/** A reading older than this is shown as out of date. */
export const STALE_AFTER_HOURS = 24;
export const isStale = (time?: string | null) => !time || dayjs().diff(dayjs(time), 'hour') >= STALE_AFTER_HOURS;

/** Backend keys shown as words; an unknown key falls back to itself. */
export function useLabels() {
  const { translate } = useLocale();
  const lookup = (table: Record<string, Pair>) => (key?: string | null) => {
    const pair = key ? table[key] : undefined;
    return pair ? translate(...pair) : key || '—';
  };
  return {
    metric: lookup(METRICS),
    role: lookup(ROLES),
    species: lookup(SPECIES),
    invitation: lookup(INVITATIONS),
    assessment: lookup(ASSESSMENTS),
    severity: lookup(SEVERITIES),
    record: lookup(RECORDS),
    dimension: lookup(DIMENSIONS),
    activity: lookup(ACTIVITIES),
    /** "412 min" reads better as hours once it passes an hour. */
    reading: (value: number | string, unit?: string | null) => {
      const number = Number(value);
      if (!Number.isFinite(number)) return '—';
      if (unit === 'min') {
        // Durations read as whole minutes, and as hours once they pass one.
        const total = Math.round(number);
        const hours = Math.floor(total / 60);
        const minutes = total - hours * 60;
        if (!hours) return translate(`${minutes} 分钟`, `${minutes} min`);
        return minutes ? translate(`${hours} 小时 ${minutes} 分`, `${hours} h ${minutes} min`) : translate(`${hours} 小时`, `${hours} h`);
      }
      return `${Math.round(number * 100) / 100}${unit ? ` ${unit}` : ''}`;
    },
    ago: (time?: string | null) => (time && dayjs(time).isValid() ? dayjs(time).fromNow() : '—'),
  };
}
