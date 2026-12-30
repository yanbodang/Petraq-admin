import { Alert, Card, Col, List, Row, Space, Statistic, Table, Tag, Typography } from 'antd';
import { HeartOutlined, MobileOutlined, TeamOutlined, WarningOutlined } from '@ant-design/icons';
import dayjs from 'dayjs';
import { useCallback, useMemo } from 'react';
import { Link } from 'react-router-dom';
import { useAuth } from '../auth/AuthContext';
import { useRead } from '../hooks/useRead';
import { useRemoteGroupData } from '../hooks/useRemoteGroupData';
import { useLocale } from '../i18n';
import { groupSyncService, type HealthReading, type SubjectAssessment, type SubjectType } from '../services/groupSyncService';
import { isDeviceOnline } from '../utils/devices';
import { ASSESSMENT_COLORS, SEVERITY_COLORS, isStale, useLabels } from '../utils/labels';

type SubjectRow = {
  key: string;
  id: string;
  type: SubjectType;
  name: string;
  detail: string;
  canRead: boolean;
  assessment?: SubjectAssessment;
  heartRate?: HealthReading;
  updatedAt?: string;
};

export default function PetraQDashboard() {
  const { currentUser, session } = useAuth();
  const { translate } = useLocale();
  const labels = useLabels();
  const remote = useRemoteGroupData();
  const { snapshot, groupId } = remote;
  const token = session?.token;

  const rows = useMemo<SubjectRow[]>(() => {
    if (!snapshot) return [];
    const row = (type: SubjectType, id: string, name: string, detail: string, canRead: boolean, readings: HealthReading[]): SubjectRow => {
      const times = readings.map((item) => item.recorded_at).sort();
      return {
        key: `${type}:${id}`, id, type, name, detail, canRead,
        assessment: snapshot.assessments.find((item) => item.subjectType === type && item.subjectId === id),
        heartRate: readings.find((item) => item.metric_type === 'heart_rate'),
        updatedAt: times[times.length - 1],
      };
    };
    return [
      ...snapshot.members.map((member) => row('member', member.id, member.name, member.relationship,
        member.user_id === currentUser?.id || member.share_human_health,
        snapshot.peopleHealth.filter((item) => item.user_id === member.user_id))),
      ...snapshot.pets.map((pet) => row('pet', pet.id, pet.name, pet.species,
        pet.owner_user_id === currentUser?.id || pet.shared_with_group,
        snapshot.petHealth.filter((item) => item.pet_id === pet.id))),
    ];
  }, [currentUser?.id, snapshot]);

  // Alerts are stored per member or pet, so the family view asks for each one that may be read.
  const loadAlerts = useCallback(async (signal: AbortSignal) => {
    if (!groupId || !token) return [];
    const lists = await Promise.all(rows.filter((item) => item.canRead).map(async (item) => {
      const { items } = await groupSyncService.listAlerts(groupId, token, { type: item.type, id: item.id }, signal);
      return items.map((alert) => ({ ...alert, subject: item }));
    }));
    return lists.flat().sort((a, b) => b.observedAt.localeCompare(a.observedAt));
  }, [groupId, rows, token]);
  const alerts = useRead(loadAlerts);

  const needAttention = rows.filter((item) => ['watch', 'attention'].includes(item.assessment?.status ?? '')).length;
  const devices = snapshot?.devices ?? [];
  const typeLabel = (type: SubjectType) => (type === 'member' ? translate('成员', 'Member') : translate('宠物', 'Pet'));

  return (
    <Space direction="vertical" size={20} style={{ width: '100%' }}>
      <div>
        <Typography.Title level={2} style={{ marginBottom: 4 }}>
          {translate(`${remote.family?.name ?? '家庭'}概览`, `${remote.family?.name ?? 'Family'} overview`)}
        </Typography.Title>
        <Typography.Text type="secondary">
          {translate('家庭里每个人和宠物的健康状况、当前告警和设备状态。', 'How everyone in the family is doing, what needs attention, and the state of the devices.')}
        </Typography.Text>
      </div>

      {remote.error && <Alert type="error" showIcon message={translate('家庭数据读取失败', 'Failed to load family data')} description={remote.error} />}

      <Row gutter={[16, 16]}>
        <Col xs={12} lg={6}>
          <Card><Statistic title={translate('成员', 'Members')} value={snapshot?.members.length ?? '—'} prefix={<TeamOutlined />} /></Card>
        </Col>
        <Col xs={12} lg={6}>
          <Card><Statistic title={translate('宠物', 'Pets')} value={snapshot?.pets.length ?? '—'} prefix={<HeartOutlined />} /></Card>
        </Col>
        <Col xs={12} lg={6}>
          <Card><Statistic title={translate('需要留意', 'Need attention')} value={snapshot ? needAttention : '—'} prefix={<WarningOutlined />} /></Card>
        </Col>
        <Col xs={12} lg={6}>
          <Card>
            <Statistic title={translate('在线设备', 'Devices online')} value={snapshot ? devices.filter(isDeviceOnline).length : '—'}
              suffix={snapshot ? `/ ${devices.length}` : undefined} prefix={<MobileOutlined />} />
          </Card>
        </Col>
      </Row>

      <Row gutter={[16, 16]}>
        <Col xs={24} xl={15}>
          <Card title={translate('健康一览', 'Health at a glance')}>
            <Table<SubjectRow>
              rowKey="key"
              loading={remote.loading}
              pagination={false}
              dataSource={rows}
              scroll={{ x: 620 }}
              columns={[
                {
                  title: translate('姓名', 'Name'), dataIndex: 'name',
                  render: (value: string, item) => <Link to={`/subjects/${item.type}/${item.id}`}>{value}</Link>,
                },
                {
                  title: translate('类型', 'Type'), dataIndex: 'type',
                  filters: (['member', 'pet'] as const).map((value) => ({ text: typeLabel(value), value })),
                  onFilter: (value, item) => item.type === value,
                  render: (value: SubjectType, item) => [typeLabel(value), item.type === 'pet' ? labels.species(item.detail) : item.detail].filter(Boolean).join(' · '),
                },
                {
                  title: translate('健康评分', 'Health score'), key: 'score',
                  sorter: (a, b) => (a.assessment?.score ?? -1) - (b.assessment?.score ?? -1),
                  render: (_, item) => (!item.canRead ? <Tag>{translate('未共享', 'Not shared')}</Tag>
                    : item.assessment?.score == null ? '—'
                    : <Tag color={ASSESSMENT_COLORS[item.assessment.status] ?? 'default'}>{item.assessment.score} · {labels.assessment(item.assessment.status)}</Tag>),
                },
                { title: translate('心率', 'Heart rate'), key: 'heartRate', render: (_, item) => (item.heartRate ? labels.reading(item.heartRate.value, item.heartRate.unit) : '—') },
                {
                  title: translate('最近更新', 'Last update'), key: 'updatedAt',
                  render: (_, item) => (!item.updatedAt ? '—' : (
                    <Space size={6} wrap>{labels.ago(item.updatedAt)}{isStale(item.updatedAt) && <Tag color="gold">{translate('数据较旧', 'Out of date')}</Tag>}</Space>
                  )),
                },
              ]}
            />
          </Card>
        </Col>
        <Col xs={24} xl={9}>
          <Card title={translate('当前告警', 'Active alerts')}>
            {alerts.error ? <Alert type="error" showIcon message={translate('读取告警失败', 'Failed to load alerts')} description={alerts.error} /> : (
              <List
                loading={alerts.loading || remote.loading}
                dataSource={alerts.data ?? []}
                pagination={(alerts.data?.length ?? 0) > 6 ? { pageSize: 6, size: 'small' } : false}
                locale={{ emptyText: translate('当前没有告警', 'No active alerts') }}
                renderItem={(alert) => (
                  <List.Item>
                    <List.Item.Meta
                      title={(
                        <Space size={8} wrap>
                          <Tag color={SEVERITY_COLORS[alert.severity] ?? 'default'}>{labels.severity(alert.severity)}</Tag>
                          <Link to={`/subjects/${alert.subject.type}/${alert.subject.id}`}>{alert.subject.name}</Link>
                          <span>{alert.title || alert.scenario}</span>
                        </Space>
                      )}
                      description={<>{alert.body && <div>{alert.body}</div>}<Typography.Text type="secondary">{dayjs(alert.observedAt).format('YYYY-MM-DD HH:mm')}</Typography.Text></>}
                    />
                  </List.Item>
                )}
              />
            )}
          </Card>
        </Col>
      </Row>
    </Space>
  );
}
