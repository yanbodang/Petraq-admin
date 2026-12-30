import { Card, Empty, Typography } from 'antd';
import { CartesianGrid, Line, LineChart, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { useLocale } from '../i18n';
import { useLabels } from '../utils/labels';
import type { WellbeingMetric } from '../services/groupSyncService';
import { MINUTE_MS, timeAxis } from '../utils/timeAxis';

export default function MetricChart({ title, metric, days, range, raw }: {
  title: string;
  metric?: WellbeingMetric;
  days: number;
  /** The selected period, so the axis shows it even where there are no readings. */
  range?: [number, number];
  raw?: { domain: [number, number]; color: string; syncId: string };
}) {
  const { language, translate } = useLocale();
  const labels = useLabels();
  // Aggregated points are hourly or 5-minute buckets within a day, and whole days otherwise.
  const bucketFormat = new Intl.DateTimeFormat(language, days === 1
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
  const selected = raw?.domain ?? range;
  let [min, max] = selected?.every(Number.isFinite) ? selected : [Infinity, -Infinity];
  for (const point of points) {
    min = Math.min(min, point.timestamp);
    max = Math.max(max, point.timestamp);
  }
  const domain: [number, number] = min === max ? [min - 30 * MINUTE_MS, max + 30 * MINUTE_MS] : [min, max];
  const axis = timeAxis(domain, language, 7);
  const baseline = raw ? null : metric?.baseline ?? null;
  const delta = raw ? null : metric?.delta ?? null;
  return (
    <Card title={title} extra={latest && (
      <Typography.Text style={{ color }}>{latest.value} {unit} · {sampleFormat.format(latest.timestamp)}</Typography.Text>
    )}>
      {points.some((point) => point.value !== null) ? (
        <>
          {!raw && metric?.value != null && (
            <Typography.Paragraph>
              {translate('期间均值', 'Period average')} <strong>{labels.reading(metric.value, unit)}</strong>
              {baseline != null && (
                <Typography.Text type="secondary">
                  {' · '}{translate('平时', 'Usual')} {labels.reading(baseline, unit)}
                  {delta != null && delta !== 0 && ` · ${delta > 0
                    ? translate('高', 'up')
                    : translate('低', 'down')} ${Math.abs(delta)}${metric.deltaUnit === '%' ? '%' : ` ${metric.deltaUnit ?? unit}`}`}
                </Typography.Text>
              )}
            </Typography.Paragraph>
          )}
          <div role="img" aria-label={title} style={{ width: '100%', height: 250 }}>
            <ResponsiveContainer>
              <LineChart data={points} syncId={raw?.syncId} syncMethod="value" margin={{ top: 8, right: 18, bottom: 4, left: 8 }}>
                <CartesianGrid vertical={false} strokeDasharray="4 6" />
                <XAxis type="number" scale="time" dataKey="timestamp" domain={domain} ticks={axis.ticks} tickFormatter={(value) => axis.format.format(value)} />
                <YAxis unit={` ${unit}`} width={70} domain={['auto', 'auto']} />
                <Tooltip labelFormatter={(value) => (raw ? sampleFormat : bucketFormat).format(Number(value))} formatter={(value: number) => [labels.reading(value, unit), title]} />
                {baseline != null && (
                  <ReferenceLine y={baseline} stroke="#8a9692" strokeDasharray="6 4" ifOverflow="extendDomain"
                    label={{ value: translate('平时', 'Usual'), position: 'insideTopRight', fill: '#66706d', fontSize: 12 }} />
                )}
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
