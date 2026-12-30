import { Alert, Card, Col, Collapse, Empty, Row, Segmented, Select, Space, Spin, Table, Tag, Typography } from 'antd';
import dayjs from 'dayjs';
import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { CartesianGrid, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { useAuth } from '../auth/AuthContext';
import { useRemoteGroupData } from '../hooks/useRemoteGroupData';
import { useLocale } from '../i18n';
import type { GroupHealthRecord, GroupSnapshot, HealthReading, SubjectType } from '../services/groupSyncService';
import { ASSESSMENT_COLORS, compareMetrics, isStale, useLabels } from '../utils/labels';
import { MINUTE_MS, timeAxis } from '../utils/timeAxis';

type HealthView = 'people' | 'pets';
type Point = { time: number; value: number };
type Series = { key: string; name: string; color: string; dash?: string; segments: Point[][] };
type ChartModel = {
  panels: Array<{ metric: string; unit: string; series: Series[] }>;
  legend: Series[];
  domain: [number, number];
};
type Subject = { key: string; name: string };
type Range = 'all' | 1 | 7 | 30;

const DEFAULT_METRICS = ['heart_rate', 'temperature'];
// Fixed categorical order: a member keeps one colour in every chart, whatever the filters are.
const SERIES_COLORS = ['#257de0', '#f47230', '#00b894', '#f2a600', '#ee7fac', '#008a17', '#6a4ce2', '#ec4647'];
const LOADED_LIMIT = 5000;
const subjectKey = (record: GroupHealthRecord) => record.user_id ?? record.pet_id ?? record.name;

// A line across hours with no readings looks like a measured trend, so a series is cut wherever
// the pause is far longer than its usual sampling interval.
function splitAtGaps(points: Point[]): Point[][] {
  if (points.length < 3) return points.length ? [points] : [];
  const steps = points.slice(1).map((point, index) => point.time - points[index].time).sort((a, b) => a - b);
  const limit = Math.max(30 * MINUTE_MS, 5 * steps[Math.floor(steps.length / 2)]);
  const segments: Point[][] = [[points[0]]];
  for (let index = 1; index < points.length; index += 1) {
    if (points[index].time - points[index - 1].time > limit) segments.push([]);
    segments[segments.length - 1].push(points[index]);
  }
  return segments;
}

function buildChart(records: GroupHealthRecord[], subjects: Subject[], metrics: string[]): ChartModel | null {
  const rows = records.flatMap((record) => {
    const time = Date.parse(record.recorded_at);
    const value = Number(record.value);
    if (!metrics.includes(record.metric_type) || record.value == null || !Number.isFinite(time) || !Number.isFinite(value)) return [];
    return [{ metric: record.metric_type, time, value, unit: record.unit || '', key: subjectKey(record) }];
  });
  // Values in different units cannot share an axis, so each chart keeps the metric's most common unit.
  const byMetric = metrics.map((metric) => {
    const ofMetric = rows.filter((row) => row.metric === metric);
    const counts = new Map<string, number>();
    for (const row of ofMetric) counts.set(row.unit, (counts.get(row.unit) ?? 0) + 1);
    const unit = [...counts].sort((a, b) => b[1] - a[1])[0]?.[0] ?? '';
    return { metric, unit, rows: ofMetric.filter((row) => row.unit === unit) };
  });
  const plotted = byMetric.flatMap((panel) => panel.rows);
  if (!plotted.length) return null;

  const seriesOf = (source: typeof plotted): Series[] => subjects.map(({ key, name }, index) => ({
    key,
    name,
    color: SERIES_COLORS[index % SERIES_COLORS.length],
    dash: index >= SERIES_COLORS.length ? '6 4' : undefined,
    segments: splitAtGaps(source.filter((row) => row.key === key).sort((a, b) => a.time - b.time).map(({ time, value }) => ({ time, value }))),
  })).filter((series) => series.segments.length > 0);

  let min = Infinity;
  let max = -Infinity;
  for (const row of plotted) {
    if (row.time < min) min = row.time;
    if (row.time > max) max = row.time;
  }
  return {
    panels: byMetric.map(({ metric, unit, rows: source }) => ({ metric, unit, series: seriesOf(source) })),
    legend: seriesOf(plotted),
    domain: min === max ? [min - 30 * MINUTE_MS, max + 30 * MINUTE_MS] : [min, max],
  };
}

function HealthChart({ model, emptyText }: { model: ChartModel | null; emptyText: string }) {
  const { language, translate } = useLocale();
  const labels = useLabels();
  if (!model) return <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description={emptyText} />;
  const { ticks, format } = timeAxis(model.domain, language);
  const pointTime = new Intl.DateTimeFormat(language, { dateStyle: 'medium', timeStyle: 'short' });
  const axisTick = { fill: '#64746f', fontSize: 12 };
  return (
    <Space direction="vertical" size={16} style={{ width: '100%' }}>
      <Space wrap size={[16, 4]}>
        {model.legend.map((series) => (
          <span key={series.key} style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
            <svg width={18} height={8} aria-hidden="true">
              <line x1={0} y1={4} x2={18} y2={4} stroke={series.color} strokeWidth={2} strokeDasharray={series.dash} />
            </svg>
            <Typography.Text>{series.name}</Typography.Text>
          </span>
        ))}
        <Typography.Text type="secondary">{pointTime.format(model.domain[0])} – {pointTime.format(model.domain[1])}</Typography.Text>
      </Space>
      {model.panels.map(({ metric, unit, series }) => {
        const title = unit ? `${labels.metric(metric)} (${unit})` : labels.metric(metric);
        const samples = series.reduce((total, item) => total + item.segments.reduce((sum, segment) => sum + segment.length, 0), 0);
        return (
          <div key={metric}>
            <Typography.Text strong>{title}</Typography.Text>
            {series.length === 0 ? (
              <div><Typography.Text type="secondary">{translate('这段时间暂无该项数据', 'No readings in this period')}</Typography.Text></div>
            ) : (
              <div style={{ width: '100%', height: 240 }} role="img" aria-label={title}>
                <ResponsiveContainer>
                  <LineChart syncId="health-trends" syncMethod="value" margin={{ top: 12, right: 16, left: 0, bottom: 4 }}>
                    <CartesianGrid stroke="#e5ece9" strokeDasharray="4 6" vertical={false} />
                    <XAxis type="number" scale="time" dataKey="time" domain={model.domain} ticks={ticks} allowDuplicatedCategory={false}
                      tickFormatter={(value: number) => format.format(value)} padding={{ left: 8, right: 8 }}
                      tickLine={false} axisLine={false} tick={axisTick} />
                    <YAxis type="number" domain={['auto', 'auto']} tickLine={false} axisLine={false} tick={axisTick} width={48} />
                    <Tooltip contentStyle={{ borderRadius: 12, border: '1px solid #dfe8e4', boxShadow: '0 10px 28px rgba(15, 55, 47, 0.1)' }}
                      itemStyle={{ color: '#1f2d2a' }}
                      labelFormatter={(value) => pointTime.format(Number(value))}
                      formatter={(value: number, name: string) => [`${Math.round(value * 100) / 100} ${unit}`, name]} />
                    {series.flatMap((item) => item.segments.map((segment, index) => (
                      <Line key={`${item.key}:${index}`} data={segment} dataKey="value" name={item.name} type="linear"
                        stroke={item.color} strokeWidth={2} strokeDasharray={item.dash}
                        dot={samples <= 120 || segment.length === 1 ? { r: 3, fill: item.color, strokeWidth: 0 } : false}
                        activeDot={{ r: 4, stroke: '#fff', strokeWidth: 2 }} isAnimationActive={false} />
                    )))}
                  </LineChart>
                </ResponsiveContainer>
              </div>
            )}
          </div>
        );
      })}
    </Space>
  );
}

/** One card per member or pet: who they are, how they are doing, and when data last arrived. */
function SubjectCards({ snapshot, view, userId }: { snapshot: GroupSnapshot; view: HealthView; userId?: string }) {
  const { translate } = useLocale();
  const labels = useLabels();
  const type: SubjectType = view === 'people' ? 'member' : 'pet';
  const cards = view === 'people'
    ? snapshot.members.map((member) => ({
        id: member.id, name: member.name, detail: member.relationship,
        shared: member.user_id === userId || member.share_human_health,
        readings: snapshot.peopleHealth.filter((row) => row.user_id === member.user_id) as HealthReading[],
      }))
    : snapshot.pets.map((pet) => ({
        id: pet.id, name: pet.name, detail: labels.species(pet.species),
        shared: pet.owner_user_id === userId || pet.shared_with_group,
        readings: snapshot.petHealth.filter((row) => row.pet_id === pet.id) as HealthReading[],
      }));
  if (!cards.length) return null;
  return (
    <Row gutter={[16, 16]}>
      {cards.map((card) => {
        const assessment = snapshot.assessments.find((item) => item.subjectType === type && item.subjectId === card.id);
        const shown = [...card.readings].filter((row) => row.metric_type !== 'battery_voltage')
          .sort((a, b) => compareMetrics(a.metric_type, b.metric_type)).slice(0, 3);
        const updatedAt = card.readings.map((row) => row.recorded_at).sort().pop();
        const body = (
          <Card hoverable={card.shared} size="small" style={{ height: '100%' }}>
            <Space direction="vertical" size={8} style={{ width: '100%' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', gap: 8, alignItems: 'baseline' }}>
                <Typography.Text strong style={{ fontSize: 16 }}>{card.name}</Typography.Text>
                {assessment?.score != null && <Tag color={ASSESSMENT_COLORS[assessment.status] ?? 'default'}>{assessment.score} · {labels.assessment(assessment.status)}</Tag>}
              </div>
              {card.detail && <Typography.Text type="secondary">{card.detail}</Typography.Text>}
              {!card.shared ? <Typography.Text type="secondary">{translate('尚未共享健康数据', 'Health data not shared')}</Typography.Text>
                : shown.length === 0 ? <Typography.Text type="secondary">{translate('还没有同步过健康数据', 'No health data synced yet')}</Typography.Text>
                : shown.map((row) => (
                  <div key={row.metric_type} style={{ display: 'flex', justifyContent: 'space-between', gap: 8 }}>
                    <Typography.Text type="secondary">{labels.metric(row.metric_type)}</Typography.Text>
                    <Typography.Text>{labels.reading(row.value, row.unit)}</Typography.Text>
                  </div>
                ))}
              {card.shared && updatedAt && (
                <Space size={6} wrap>
                  <Typography.Text type="secondary">{translate('更新于', 'Updated')} {labels.ago(updatedAt)}</Typography.Text>
                  {isStale(updatedAt) && <Tag color="gold">{translate('数据较旧', 'Out of date')}</Tag>}
                </Space>
              )}
            </Space>
          </Card>
        );
        return (
          <Col xs={24} sm={12} xl={6} key={card.id}>
            {card.shared ? <Link to={`/subjects/${type}/${card.id}`} aria-label={card.name}>{body}</Link> : body}
          </Col>
        );
      })}
    </Row>
  );
}

function HealthSection({ view, records, snapshot, loading }: { view: HealthView; records: GroupHealthRecord[]; snapshot: GroupSnapshot | null; loading: boolean }) {
  const { translate } = useLocale();
  const labels = useLabels();
  const [picked, setPicked] = useState<string[]>([]);
  const [range, setRange] = useState<Range>('all');
  const [chosenMetrics, setChosenMetrics] = useState<string[]>();
  const formatDate = (value: string) => dayjs(value).format('YYYY-MM-DD HH:mm');

  const subjects = useMemo<Subject[]>(() => [...new Map(records.map((record) => [subjectKey(record), record.name]))]
    .map(([key, name]) => ({ key, name }))
    .sort((a, b) => a.name.localeCompare(b.name) || a.key.localeCompare(b.key)), [records]);
  const available = useMemo(() => [...new Set(records.map((record) => record.metric_type))].sort(compareMetrics), [records]);
  const metrics = chosenMetrics ?? (DEFAULT_METRICS.some((key) => available.includes(key))
    ? DEFAULT_METRICS.filter((key) => available.includes(key))
    : available.slice(0, 2));
  const filtered = useMemo(() => {
    const since = range === 'all' ? -Infinity : Date.now() - range * 86400000;
    return records.filter((record) => (picked.length === 0 || picked.includes(subjectKey(record))) && Date.parse(record.recorded_at) >= since);
  }, [picked, range, records]);
  const chart = useMemo(() => buildChart(filtered, subjects, metrics), [filtered, metrics, subjects]);

  // The API returns the newest records only; say so when the chosen period reaches further back.
  const oldest = records.length >= LOADED_LIMIT ? records.reduce((min, record) => Math.min(min, Date.parse(record.recorded_at)), Infinity) : null;
  const cutShort = oldest !== null && (range === 'all' || oldest > Date.now() - range * 86400000);

  const detailLink = (record: GroupHealthRecord) => {
    const id = view === 'pets' ? record.pet_id : snapshot?.members.find((member) => member.user_id === record.user_id)?.id;
    return id ? <Link to={`/subjects/${view === 'pets' ? 'pet' : 'member'}/${id}`}>{record.name}</Link> : record.name;
  };

  return (
    <>
      <Card
        title={view === 'people' ? translate('成员健康趋势', 'Member health trends') : translate('宠物健康趋势', 'Pet health trends')}
        extra={<Segmented<Range> value={range} onChange={setRange} options={[
          { value: 1, label: translate('24 小时', '24 h') },
          { value: 7, label: translate('7 天', '7 days') },
          { value: 30, label: translate('30 天', '30 days') },
          { value: 'all', label: translate('全部', 'All') },
        ]} />}
      >
        <Space direction="vertical" size={16} style={{ width: '100%' }}>
          <Space wrap>
            <Select mode="multiple" allowClear optionFilterProp="label" maxTagCount="responsive" style={{ minWidth: 220 }}
              aria-label={view === 'people' ? translate('成员', 'Members') : translate('宠物', 'Pets')}
              placeholder={view === 'people' ? translate('全部成员', 'All members') : translate('全部宠物', 'All pets')}
              value={picked} onChange={setPicked}
              options={subjects.map((subject) => ({ value: subject.key, label: subject.name }))} />
            <Select mode="multiple" optionFilterProp="label" maxTagCount="responsive" style={{ minWidth: 260 }}
              aria-label={translate('指标', 'Metrics')} placeholder={translate('选择指标', 'Choose metrics')}
              value={metrics} onChange={setChosenMetrics}
              options={available.map((key) => ({ value: key, label: labels.metric(key) }))} />
          </Space>
          {cutShort && oldest !== null && (
            <Alert type="info" showIcon message={translate(
              `只加载了最近 ${LOADED_LIMIT} 条记录，最早到 ${formatDate(new Date(oldest).toISOString())}。`,
              `Only the latest ${LOADED_LIMIT} records are loaded, back to ${formatDate(new Date(oldest).toISOString())}.`,
            )} />
          )}
          {loading && !records.length ? <Spin /> : (
            <HealthChart model={chart} emptyText={records.length
              ? translate('所选条件下没有数据。', 'Nothing matches the current filters.')
              : translate('当前没有已授权的健康数据。', 'There is no authorized health data yet.')} />
          )}
        </Space>
      </Card>
      <Collapse items={[{
        key: view,
        label: view === 'people' ? translate('查看成员健康明细', 'View member health details') : translate('查看宠物健康明细', 'View pet health details'),
        children: (
          <Table<GroupHealthRecord>
            loading={loading}
            rowKey="id"
            dataSource={filtered}
            pagination={{ pageSize: 10, showSizeChanger: true }}
            scroll={{ x: 760 }}
            columns={[
              { title: translate('姓名', 'Name'), dataIndex: 'name', render: (_: string, record) => detailLink(record) },
              {
                title: translate('数据类型', 'Metric'), dataIndex: 'metric_type',
                filters: available.map((key) => ({ text: labels.metric(key), value: key })),
                onFilter: (value, record) => record.metric_type === value,
                render: (value: string) => <Tag>{labels.metric(value)}</Tag>,
              },
              {
                title: translate('数值', 'Value'), dataIndex: 'value',
                sorter: (a, b) => Number(a.value) - Number(b.value),
                render: (value: number, record) => labels.reading(value, record.unit),
              },
              {
                title: translate('记录时间', 'Recorded'), dataIndex: 'recorded_at',
                sorter: (a, b) => Date.parse(a.recorded_at) - Date.parse(b.recorded_at),
                render: formatDate,
              },
            ]}
          />
        ),
      }]} />
    </>
  );
}

export default function HealthDataPage() {
  const { currentUser } = useAuth();
  const { translate } = useLocale();
  const [view, setView] = useState<HealthView>('people');
  const remote = useRemoteGroupData({ includeHealth: true });

  return (
    <Space direction="vertical" size={24} style={{ width: '100%' }}>
      <div className="page-heading">
        <div>
          <Typography.Title level={2}>{translate('健康数据', 'Health data')}</Typography.Title>
          <Typography.Text type="secondary">{translate('只显示已明确授权共享的数据。点击卡片或姓名查看个人详情。', 'Only data explicitly approved for sharing is shown. Select a card or a name for details.')}</Typography.Text>
        </div>
        <Segmented<HealthView> value={view} onChange={setView} options={[{ label: translate('人的健康数据', 'People'), value: 'people' }, { label: translate('宠物健康数据', 'Pets'), value: 'pets' }]} />
      </div>
      {remote.error && <Alert type="error" showIcon message={translate('读取健康数据失败', 'Failed to load health data')} description={remote.error} />}
      {remote.snapshot && <SubjectCards snapshot={remote.snapshot} view={view} userId={currentUser?.id} />}
      <HealthSection key={`${remote.groupId}:${view}`} view={view} records={remote.health[view]} snapshot={remote.snapshot} loading={remote.loading} />
    </Space>
  );
}
