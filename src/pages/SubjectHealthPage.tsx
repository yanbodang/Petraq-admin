import { ArrowLeftOutlined } from '@ant-design/icons';
import { Alert, Button, Card, Col, Empty, List, Progress, Row, Segmented, Space, Spin, Table, Tag, Typography } from 'antd';
import dayjs from 'dayjs';
import { useCallback, useState } from 'react';
import { useLocation, useNavigate, useParams } from 'react-router-dom';
import { useAuth } from '../auth/AuthContext';
import DeviceStatusTag from '../components/DeviceStatusTag';
import FamilyDeviceTrends from '../components/FamilyDeviceTrends';
import MetricChart from '../components/MetricChart';
import { useRead } from '../hooks/useRead';
import { useRemoteGroupData } from '../hooks/useRemoteGroupData';
import { useLocale } from '../i18n';
import { groupSyncService, type GroupDevice, type GroupMedicalRecord, type SubjectType, type WellbeingMetric } from '../services/groupSyncService';
import { ASSESSMENT_COLORS, METRIC_ORDER, SEVERITY_COLORS, compareMetrics, isStale, useLabels } from '../utils/labels';

const TREND_METRICS = METRIC_ORDER.filter((key) => key !== 'resting_heart_rate' && key !== 'battery_voltage');
const TREND_RANGES = [1, 7, 30, 90];

function Trends({ groupId, token, type, id, latestAt }: { groupId: string; token: string; type: SubjectType; id: string; latestAt?: string }) {
  const { translate } = useLocale();
  const labels = useLabels();
  const [days, setDays] = useState(7);
  const load = useCallback((signal: AbortSignal) => {
    const now = new Date();
    return groupSyncService.getWellbeing(groupId, token, new URLSearchParams({
      subjectType: type, subjectId: id, days: String(days), end: now.toISOString(), offset: String(-now.getTimezoneOffset()),
    }), signal);
  }, [days, groupId, id, token, type]);
  const { data, error, loading } = useRead(load);
  const period: [number, number] | undefined = data && [Date.parse(data.start), Date.parse(data.end)];
  const hasValues = (metric?: WellbeingMetric) => Boolean(metric?.points.some((point) => point.value !== null));
  const charts = TREND_METRICS.filter((key) => hasValues(data?.metrics[key]));
  const score = data?.scoreTrend?.points.length ? data.scoreTrend : undefined;
  const distribution = data?.distribution ?? [];
  const rangeLabel = (value: number) => (value === 1 ? translate('今天', 'Today') : translate(`${value} 天`, `${value} days`));
  // An empty range usually means the newest data is older than it: say when that was, and offer the range that reaches it.
  const latest = latestAt && period && dayjs(latestAt).isValid() && Date.parse(latestAt) < period[0] ? dayjs(latestAt) : undefined;
  // Whole days rather than dayjs's rounding, which calls 27 days "a month".
  const daysAgo = latest ? dayjs().diff(latest, 'day') : 0;
  const reaching = latest && TREND_RANGES.find((value) => value > days && latest.valueOf() >= period![1] - value * 86400000);

  return (
    <Card
      title={translate('趋势', 'Trends')}
      extra={<Segmented value={days} onChange={setDays} options={TREND_RANGES.map((value) => ({ value, label: rangeLabel(value) }))} />}
    >
      {loading ? <Spin />
        : error ? <Alert type="error" showIcon message={translate('读取趋势失败', 'Failed to load trends')} description={error} />
        : !charts.length && !score && !distribution.length
          ? (
            <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description={(
              <Space direction="vertical" size={8}>
                <span>{translate('这段时间暂无可展示数据', 'No data available for this period')}</span>
                {latest && (
                  <Typography.Text type="secondary">
                    {translate('最近一次数据在', 'The most recent data is from')}{' '}
                    {latest.format(latest.isSame(dayjs(), 'year') ? translate('M月D日', 'MMM D') : translate('YYYY年M月D日', 'MMM D, YYYY'))}
                    {translate('（', ' (')}{daysAgo ? translate(`${daysAgo} 天前`, `${daysAgo} days ago`) : labels.ago(latestAt)}{translate('）', ')')}
                  </Typography.Text>
                )}
                {reaching && <Button onClick={() => setDays(reaching)}>{translate('查看', 'Show')} {rangeLabel(reaching)}</Button>}
              </Space>
            )} />
          )
          : (
            <Row gutter={[16, 16]}>
              {score && (
                <Col xs={24} xl={12}>
                  <MetricChart title={translate('健康评分', 'Health score')} days={days} range={period}
                    metric={{ unit: '', value: null, baseline: score.baseline, points: score.points.map((point) => ({ ...point, count: 1 })) }} />
                </Col>
              )}
              {charts.map((key) => (
                <Col xs={24} xl={12} key={key}>
                  <MetricChart title={labels.metric(key)} metric={data?.metrics[key]} days={days} range={period} />
                </Col>
              ))}
              {distribution.length > 0 && (
                <Col xs={24} xl={12}>
                  <Card title={translate('活动分布', 'Activity mix')}>
                    <Space direction="vertical" size={12} style={{ width: '100%' }}>
                      {distribution.map((item) => (
                        <div key={item.kind}>
                          <div style={{ display: 'flex', justifyContent: 'space-between', gap: 12 }}>
                            <Typography.Text>{labels.activity(item.kind)}</Typography.Text>
                            <Typography.Text type="secondary">{labels.reading(item.minutes, 'min')} · {item.percent}%</Typography.Text>
                          </div>
                          <Progress percent={item.percent} showInfo={false} strokeColor="#147a68" />
                        </div>
                      ))}
                    </Space>
                  </Card>
                </Col>
              )}
            </Row>
          )}
    </Card>
  );
}

function Alerts({ groupId, token, type, id }: { groupId: string; token: string; type: SubjectType; id: string }) {
  const { translate } = useLocale();
  const labels = useLabels();
  const load = useCallback((signal: AbortSignal) => groupSyncService.listAlerts(groupId, token, { type, id }, signal), [groupId, id, token, type]);
  const { data, error, loading } = useRead(load);
  return (
    <Card title={translate('当前告警', 'Active alerts')}>
      {error ? <Alert type="error" showIcon message={translate('读取告警失败', 'Failed to load alerts')} description={error} /> : (
        <List
          loading={loading}
          dataSource={data?.items ?? []}
          locale={{ emptyText: translate('当前没有告警', 'No active alerts') }}
          renderItem={(alert) => (
            <List.Item>
              <List.Item.Meta
                title={<Space size={8} wrap><Tag color={SEVERITY_COLORS[alert.severity] ?? 'default'}>{labels.severity(alert.severity)}</Tag>{alert.title || alert.scenario}</Space>}
                description={<>{alert.body && <div>{alert.body}</div>}<Typography.Text type="secondary">{dayjs(alert.observedAt).format('YYYY-MM-DD HH:mm')}</Typography.Text></>}
              />
            </List.Item>
          )}
        />
      )}
    </Card>
  );
}

export default function SubjectHealthPage() {
  const params = useParams();
  const navigate = useNavigate();
  const location = useLocation();
  const { currentUser, session } = useAuth();
  const { translate } = useLocale();
  const labels = useLabels();
  const remote = useRemoteGroupData();
  const type: SubjectType | undefined = params.type === 'member' || params.type === 'pet' ? params.type : undefined;
  const id = params.id ?? '';
  const snapshot = remote.snapshot;
  const member = type === 'member' ? snapshot?.members.find((item) => item.id === id) : undefined;
  const pet = type === 'pet' ? snapshot?.pets.find((item) => item.id === id) : undefined;
  const subject = member ?? pet;
  const canRead = member
    ? member.user_id === currentUser?.id || member.share_human_health
    : pet ? pet.owner_user_id === currentUser?.id || pet.shared_with_group : false;
  const readings = (member
    ? snapshot?.peopleHealth.filter((row) => row.user_id === member.user_id)
    : snapshot?.petHealth.filter((row) => row.pet_id === id)) ?? [];
  const sortedReadings = [...readings].sort((a, b) => compareMetrics(a.metric_type, b.metric_type));
  const latestAt = readings.map((row) => row.recorded_at).filter((time) => dayjs(time).isValid()).sort((a, b) => Date.parse(a) - Date.parse(b)).pop();
  const assessment = snapshot?.assessments.find((item) => item.subjectType === type && item.subjectId === id);
  const devices = snapshot?.devices.filter((device) => device.subject_type === type && device.subject_id === id) ?? [];
  const records = snapshot?.medicalRecords.filter((record) => record.subject_type === type && record.subject_id === id) ?? [];
  const back = () => (location.key === 'default' ? navigate('/health') : navigate(-1));

  return (
    <Space direction="vertical" size={20} style={{ width: '100%' }}>
      <div>
        <Button type="link" icon={<ArrowLeftOutlined />} onClick={back} style={{ paddingInline: 0 }}>{translate('返回', 'Back')}</Button>
        <Typography.Title level={2} style={{ marginBottom: 8 }}>{subject?.name ?? translate('健康详情', 'Health details')}</Typography.Title>
        {subject && (
          <Space size={8} wrap>
            <Tag>{member ? translate('成员', 'Member') : translate('宠物', 'Pet')}</Tag>
            {member && <Tag>{[member.relationship, labels.role(member.role)].filter(Boolean).join(' · ')}</Tag>}
            {pet && <Tag>{[labels.species(pet.species), pet.breed].filter(Boolean).join(' · ')}</Tag>}
            {remote.family && <Tag>{remote.family.name}</Tag>}
            <Tag color={(member ? member.share_human_health : pet?.shared_with_group) ? 'green' : 'default'}>
              {(member ? member.share_human_health : pet?.shared_with_group) ? translate('已共享给家庭', 'Shared with family') : translate('未共享', 'Not shared')}
            </Tag>
          </Space>
        )}
      </div>

      {remote.error && <Alert type="error" showIcon message={translate('读取数据失败', 'Failed to load data')} description={remote.error} />}
      {remote.loading && !snapshot && <Spin />}
      {snapshot && (!type || !subject) && <Empty description={translate('在当前家庭中找不到这位成员或宠物', 'This member or pet is not in the current family')} />}
      {subject && !canRead && <Alert type="info" showIcon message={translate('对方尚未共享健康数据', 'Health data has not been shared')} />}

      {subject && canRead && type && remote.groupId && session?.token && (
        <>
          <Row gutter={[16, 16]}>
            <Col xs={24} lg={8}>
              <Card title={translate('健康评分', 'Health score')} style={{ height: '100%' }}>
                {assessment?.score == null ? <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description={labels.assessment('unavailable')} /> : (
                  <Space direction="vertical" size={12} style={{ width: '100%' }}>
                    <Space align="baseline" size={10}>
                      <span style={{ fontSize: 40, fontWeight: 700, lineHeight: 1 }}>{assessment.score}</span>
                      <Typography.Text type="secondary">/ 100</Typography.Text>
                      <Tag color={ASSESSMENT_COLORS[assessment.status] ?? 'default'}>{labels.assessment(assessment.status)}</Tag>
                    </Space>
                    {assessment.summary && <Typography.Text>{assessment.summary}</Typography.Text>}
                    {assessment.dimensions.map((item) => (
                      <div key={item.dimension}>
                        <div style={{ display: 'flex', justifyContent: 'space-between', gap: 12 }}>
                          <Typography.Text strong>{labels.dimension(item.dimension)}</Typography.Text>
                          <Typography.Text>{item.score ?? '—'}</Typography.Text>
                        </div>
                        {item.summary && <Typography.Text type="secondary">{item.summary}</Typography.Text>}
                      </div>
                    ))}
                    <Typography.Text type="secondary">{translate('评估于', 'Assessed')} {labels.ago(assessment.updatedAt)}</Typography.Text>
                  </Space>
                )}
              </Card>
            </Col>
            <Col xs={24} lg={16}>
              <Card title={translate('最新指标', 'Latest readings')} style={{ height: '100%' }}>
                {sortedReadings.length === 0 ? <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description={translate('还没有同步过健康数据', 'No health data has been synced yet')} /> : (
                  <Row gutter={[12, 12]}>
                    {sortedReadings.map((row) => (
                      <Col xs={12} md={8} key={row.metric_type}>
                        <div style={{ border: '1px solid #e2e9e5', borderRadius: 12, padding: 12, height: '100%' }}>
                          <Typography.Text type="secondary">{labels.metric(row.metric_type)}</Typography.Text>
                          <div style={{ fontSize: 20, fontWeight: 600 }}>{labels.reading(row.value, row.unit)}</div>
                          <Space size={6} wrap>
                            <Typography.Text type="secondary">{labels.ago(row.recorded_at)}</Typography.Text>
                            {isStale(row.recorded_at) && <Tag color="gold">{translate('超过 24 小时未更新', 'Not updated for 24 h')}</Tag>}
                          </Space>
                        </div>
                      </Col>
                    ))}
                  </Row>
                )}
              </Card>
            </Col>
          </Row>

          <Alerts groupId={remote.groupId} token={session.token} type={type} id={id} />
          <Trends groupId={remote.groupId} token={session.token} type={type} id={id} latestAt={latestAt} />

          {member && currentUser && devices.some((device) => device.serial.startsWith('ios-ble:')) && (
            <FamilyDeviceTrends groupId={remote.groupId} token={session.token} userId={currentUser.id} members={[member]} />
          )}

          <Card title={translate('绑定设备', 'Devices')}>
            <Table<GroupDevice>
              rowKey="id"
              dataSource={devices}
              pagination={false}
              scroll={{ x: 640 }}
              locale={{ emptyText: translate('没有绑定设备', 'No device is bound') }}
              columns={[
                { title: translate('设备', 'Device'), dataIndex: 'name' },
                { title: translate('型号', 'Model'), dataIndex: 'model', render: (value?: string | null) => value || '—' },
                { title: translate('状态', 'Status'), key: 'status', render: (_, device) => <DeviceStatusTag device={device} /> },
                { title: translate('电量', 'Battery'), dataIndex: 'battery_percent', render: (value?: number | null) => (value == null ? '—' : <Tag color={value < 20 ? 'red' : 'default'}>{value}%</Tag>) },
                { title: translate('最后在线', 'Last seen'), dataIndex: 'last_seen_at', render: (value?: string | null) => labels.ago(value) },
                { title: translate('固件', 'Firmware'), dataIndex: 'firmware_version', render: (value?: string | null) => value || '—' },
              ]}
            />
          </Card>

          <Card title={translate('医疗档案', 'Medical records')}>
            <Table<GroupMedicalRecord>
              rowKey="id"
              dataSource={records}
              pagination={{ pageSize: 10, hideOnSinglePage: true }}
              scroll={{ x: 640 }}
              locale={{ emptyText: translate('没有可查看的医疗档案', 'No medical records to show') }}
              columns={[
                { title: translate('类型', 'Type'), dataIndex: 'type', render: (value: string) => <Tag>{labels.record(value)}</Tag> },
                { title: translate('标题', 'Title'), dataIndex: 'title' },
                { title: translate('机构', 'Clinic'), dataIndex: 'clinic', render: (value: string) => value || '—' },
                { title: translate('日期', 'Date'), dataIndex: 'occurred_at', render: (value: string) => dayjs(value).format('YYYY-MM-DD') },
                { title: translate('下次到期', 'Next due'), dataIndex: 'due_at', render: (value: string | null) => (value ? dayjs(value).format('YYYY-MM-DD') : '—') },
              ]}
              expandable={{
                rowExpandable: (record) => Boolean(record.notes),
                expandedRowRender: (record) => <Typography.Text type="secondary" style={{ whiteSpace: 'pre-wrap' }}>{record.notes}</Typography.Text>,
              }}
            />
          </Card>
        </>
      )}
    </Space>
  );
}
