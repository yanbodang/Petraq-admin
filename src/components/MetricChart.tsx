import { Card, Empty, Typography } from 'antd';
import { CartesianGrid, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { useLocale } from '../i18n';
import type { WellbeingMetric } from '../services/groupSyncService';

export default function MetricChart({ title, metric, days, raw }: {
  title: string;
  metric?: WellbeingMetric;
  days: number;
  raw?: { domain: [number, number]; color: string; syncId: string };
}) {
  const { language, translate } = useLocale();
  const timeFormat = new Intl.DateTimeFormat(language, days === 1
    ? { hour: '2-digit', minute: '2-digit' }
    : { month: 'short', day: 'numeric' });
  const points = (metric?.points ?? [])
    .map((point) => ({ ...point, timestamp: Date.parse(point.time) }))
    .filter((point) => Number.isFinite(point.timestamp));
  const unit = metric?.unit ?? '';
  const validPoints = raw ? points.filter((point) => point.value !== null) : [];
  const latest = validPoints[validPoints.length - 1];
  const sampleFormat = new Intl.DateTimeFormat(language, {
    month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit', second: '2-digit',
  });
  const color = raw?.color ?? '#0f7c6d';
  return (
    <Card title={title} extra={latest && (
      <Typography.Text style={{ color }}>{latest.value} {unit} · {sampleFormat.format(latest.timestamp)}</Typography.Text>
    )}>
      {points.some((point) => point.value !== null) ? (
        <>
          {!raw && metric?.value != null && (
            <Typography.Paragraph>
              {translate('期间均值', 'Period average')} <strong>{metric.value} {unit}</strong>
            </Typography.Paragraph>
          )}
          <div role="img" aria-label={title} style={{ width: '100%', height: 250 }}>
            <ResponsiveContainer>
              <LineChart data={points} syncId={raw?.syncId} syncMethod="value" margin={{ top: 8, right: 18, bottom: 4, left: 8 }}>
                <CartesianGrid vertical={false} strokeDasharray="4 6" />
                <XAxis type="number" scale="time" dataKey="timestamp" domain={raw?.domain ?? ['dataMin', 'dataMax']} tickFormatter={(value) => timeFormat.format(value)} />
                <YAxis unit={` ${unit}`} width={70} />
                <Tooltip labelFormatter={(value) => (raw ? sampleFormat : timeFormat).format(Number(value))} formatter={(value: number) => [`${value} ${unit}`, title]} />
                <Line type="linear" dataKey="value" stroke={color} strokeWidth={raw ? 1.5 : 2}
                  dot={raw ? (points.length <= 1500 ? { r: 1.6 } : false) : { r: 3 }}
                  connectNulls={false} isAnimationActive={false} />
              </LineChart>
            </ResponsiveContainer>
          </div>
        </>
      ) : <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description={translate('这段时间暂无可展示数据', 'No data available for this period')} />}
    </Card>
  );
}
