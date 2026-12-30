import { Alert, Card, Input, Space, Table, Tag, Typography } from 'antd';
import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useAuth } from '../auth/AuthContext';
import DeviceStatusTag from '../components/DeviceStatusTag';
import { useRemoteGroupData } from '../hooks/useRemoteGroupData';
import { useLocale } from '../i18n';
import type { GroupDevice } from '../services/groupSyncService';
import { ASSESSMENT_COLORS, isStale, useLabels } from '../utils/labels';

export default function PetsDevicesPage() {
  const { currentUser } = useAuth();
  const { translate } = useLocale();
  const labels = useLabels();
  const remote = useRemoteGroupData();
  const [search, setSearch] = useState('');
  const snapshot = remote.snapshot;
  const members = snapshot?.members ?? [];
  const pets = (snapshot?.pets ?? []).map((pet) => {
    const readings = snapshot?.petHealth.filter((row) => row.pet_id === pet.id) ?? [];
    const times = readings.map((row) => row.recorded_at).sort();
    return {
      ...pet,
      canRead: pet.owner_user_id === currentUser?.id || pet.shared_with_group,
      owner: members.find((member) => member.user_id === pet.owner_user_id)?.name ?? '—',
      assessment: snapshot?.assessments.find((item) => item.subjectType === 'pet' && item.subjectId === pet.id),
      heartRate: readings.find((row) => row.metric_type === 'heart_rate'),
      temperature: readings.find((row) => row.metric_type === 'temperature'),
      updatedAt: times[times.length - 1],
    };
  }).filter((pet) => pet.name.toLowerCase().includes(search.trim().toLowerCase()));
  const boundTo = (device: GroupDevice) => {
    const name = device.subject_type === 'pet'
      ? snapshot?.pets.find((pet) => pet.id === device.subject_id)?.name
      : members.find((member) => member.id === device.subject_id)?.name;
    return name ? <Link to={`/subjects/${device.subject_type}/${device.subject_id}`}>{name}</Link> : '—';
  };

  return (
    <Space direction="vertical" size={20} style={{ width: '100%' }}>
      <div>
        <Typography.Title level={2}>{translate('宠物与设备', 'Pets and devices')}</Typography.Title>
        <Typography.Text type="secondary">
          {translate('查看宠物的健康概况，以及家庭里每台设备的在线和电量状态。', 'Each pet at a glance, and the connection and battery state of every device in the family.')}
        </Typography.Text>
      </div>

      {remote.error && <Alert type="error" showIcon message={translate('宠物数据读取失败', 'Failed to load pet data')} description={remote.error} />}

      <Card title={translate('宠物', 'Pets')}>
        <Space direction="vertical" size={16} style={{ width: '100%' }}>
          <Input.Search allowClear style={{ maxWidth: 280 }} value={search} onChange={(event) => setSearch(event.target.value)}
            placeholder={translate('按名字搜索', 'Search by name')} aria-label={translate('按名字搜索', 'Search by name')} />
          <Table<(typeof pets)[number]>
            rowKey="id"
            loading={remote.loading}
            dataSource={pets}
            scroll={{ x: 860 }}
            columns={[
              {
                title: translate('宠物', 'Pet'), dataIndex: 'name',
                sorter: (a, b) => a.name.localeCompare(b.name),
                render: (value: string, pet) => <Link to={`/subjects/pet/${pet.id}`}>{value}</Link>,
              },
              {
                title: translate('类型', 'Species'), dataIndex: 'species',
                filters: [...new Set((snapshot?.pets ?? []).map((pet) => pet.species))].map((value) => ({ text: labels.species(value), value })),
                onFilter: (value, pet) => pet.species === value,
                render: (value: string, pet) => <Tag>{[labels.species(value), pet.breed].filter(Boolean).join(' · ')}</Tag>,
              },
              { title: translate('主人', 'Owner'), dataIndex: 'owner' },
              {
                title: translate('健康评分', 'Health score'), key: 'score',
                sorter: (a, b) => (a.assessment?.score ?? -1) - (b.assessment?.score ?? -1),
                render: (_, pet) => (pet.assessment?.score == null ? '—'
                  : <Tag color={ASSESSMENT_COLORS[pet.assessment.status] ?? 'default'}>{pet.assessment.score} · {labels.assessment(pet.assessment.status)}</Tag>),
              },
              { title: translate('心率', 'Heart rate'), key: 'heartRate', render: (_, pet) => (pet.heartRate ? labels.reading(pet.heartRate.value, pet.heartRate.unit) : '—') },
              { title: translate('体温', 'Temperature'), key: 'temperature', render: (_, pet) => (pet.temperature ? labels.reading(pet.temperature.value, pet.temperature.unit) : '—') },
              {
                title: translate('最近更新', 'Last update'), key: 'updatedAt',
                render: (_, pet) => (!pet.updatedAt ? '—' : (
                  <Space size={6} wrap>{labels.ago(pet.updatedAt)}{isStale(pet.updatedAt) && <Tag color="gold">{translate('数据较旧', 'Out of date')}</Tag>}</Space>
                )),
              },
              {
                title: translate('共享', 'Shared'), dataIndex: 'shared_with_group',
                render: (value: boolean) => <Tag color={value ? 'green' : 'default'}>{value ? translate('已共享', 'Shared') : translate('未共享', 'Not shared')}</Tag>,
              },
            ]}
          />
        </Space>
      </Card>

      <Card title={translate('设备', 'Devices')}>
        <Table<GroupDevice>
          rowKey="id"
          loading={remote.loading}
          dataSource={snapshot?.devices ?? []}
          pagination={{ pageSize: 10, hideOnSinglePage: true }}
          scroll={{ x: 860 }}
          locale={{ emptyText: translate('这个家庭还没有绑定设备', 'No device is bound in this family') }}
          columns={[
            { title: translate('设备', 'Device'), dataIndex: 'name' },
            { title: translate('佩戴者', 'Worn by'), key: 'subject', render: (_, device) => boundTo(device) },
            { title: translate('型号', 'Model'), dataIndex: 'model', render: (value?: string | null) => value || '—' },
            { title: translate('序列号', 'Serial'), dataIndex: 'serial' },
            { title: translate('状态', 'Status'), key: 'status', render: (_, device) => <DeviceStatusTag device={device} /> },
            {
              title: translate('电量', 'Battery'), dataIndex: 'battery_percent',
              sorter: (a, b) => (a.battery_percent ?? 101) - (b.battery_percent ?? 101),
              render: (value?: number | null) => (value == null ? '—' : <Tag color={value < 20 ? 'red' : 'default'}>{value}%</Tag>),
            },
            { title: translate('最后在线', 'Last seen'), dataIndex: 'last_seen_at', render: (value?: string | null) => labels.ago(value) },
            { title: translate('固件', 'Firmware'), dataIndex: 'firmware_version', render: (value?: string | null) => value || '—' },
          ]}
        />
      </Card>
    </Space>
  );
}
