import { Alert, Card, Col, Row, Space, Statistic, Table, Tag, Typography } from 'antd';
import dayjs from 'dayjs';
import { Link } from 'react-router-dom';
import { useRemoteGroupData } from '../hooks/useRemoteGroupData';
import { useLocale } from '../i18n';
import type { GroupMedicalRecord } from '../services/groupSyncService';
import { useLabels } from '../utils/labels';

const RECORD_COLORS: Record<string, string> = {
  vaccination: 'green', visit: 'blue', medication: 'gold', allergy: 'red', report: 'cyan', other: 'default',
};

export default function PetMedicalPage() {
  const { translate } = useLocale();
  const labels = useLabels();
  const remote = useRemoteGroupData();
  const pets = remote.snapshot?.pets ?? [];
  const records = (remote.snapshot?.medicalRecords ?? []).filter((record) => record.subject_type === 'pet');
  const open = records.filter((record) => record.due_at && !record.completed_at);
  const today = dayjs().startOf('day');
  const overdue = open.filter((record) => dayjs(record.due_at).isBefore(today));
  const upcoming = open.filter((record) => !dayjs(record.due_at).isBefore(today) && dayjs(record.due_at).isBefore(today.add(30, 'day')));
  const dueTag = (record: GroupMedicalRecord) => {
    if (!record.due_at) return '—';
    const date = dayjs(record.due_at).format('YYYY-MM-DD');
    if (record.completed_at) return <Space size={6}>{date}<Tag color="green">{translate('已完成', 'Done')}</Tag></Space>;
    if (dayjs(record.due_at).isBefore(today)) return <Space size={6}>{date}<Tag color="red">{translate('已逾期', 'Overdue')}</Tag></Space>;
    return date;
  };

  return (
    <Space direction="vertical" size={20} style={{ width: '100%' }}>
      <div>
        <Typography.Title level={2}>{translate('宠物医疗', 'Pet Medical')}</Typography.Title>
        <Typography.Text type="secondary">
          {translate('家庭成员在 App 里记录的宠物就诊、疫苗、用药等档案，以及即将到期的事项。', 'Visits, vaccinations, medication and other records family members keep in the app, with what is due next.')}
        </Typography.Text>
      </div>

      {remote.error && <Alert type="error" showIcon message={translate('医疗档案读取失败', 'Failed to load medical records')} description={remote.error} />}

      <Row gutter={[16, 16]}>
        <Col xs={24} sm={8}><Card><Statistic title={translate('医疗档案', 'Medical records')} value={records.length} /></Card></Col>
        <Col xs={24} sm={8}><Card><Statistic title={translate('30 天内到期', 'Due in 30 days')} value={upcoming.length} /></Card></Col>
        <Col xs={24} sm={8}><Card><Statistic title={translate('已逾期', 'Overdue')} value={overdue.length} /></Card></Col>
      </Row>

      <Card title={translate('医疗档案', 'Medical records')}>
        <Table<GroupMedicalRecord>
          rowKey="id"
          loading={remote.loading}
          dataSource={records}
          scroll={{ x: 900 }}
          locale={{ emptyText: translate('还没有可查看的宠物医疗档案。未共享的档案只有记录人自己能看到。', 'No pet medical records to show. Records that are not shared are visible to their author only.') }}
          columns={[
            {
              title: translate('宠物', 'Pet'), dataIndex: 'subject_id',
              filters: pets.map((pet) => ({ text: pet.name, value: pet.id })),
              onFilter: (value, record) => record.subject_id === value,
              render: (value: string) => <Link to={`/subjects/pet/${value}`}>{pets.find((pet) => pet.id === value)?.name ?? value}</Link>,
            },
            {
              title: translate('类型', 'Type'), dataIndex: 'type',
              filters: Object.keys(RECORD_COLORS).map((value) => ({ text: labels.record(value), value })),
              onFilter: (value, record) => record.type === value,
              render: (value: string) => <Tag color={RECORD_COLORS[value] ?? 'default'}>{labels.record(value)}</Tag>,
            },
            { title: translate('标题', 'Title'), dataIndex: 'title' },
            { title: translate('机构', 'Clinic'), dataIndex: 'clinic', render: (value: string) => value || '—' },
            { title: translate('兽医', 'Veterinarian'), dataIndex: 'clinician', render: (value: string) => value || '—' },
            {
              title: translate('日期', 'Date'), dataIndex: 'occurred_at',
              sorter: (a, b) => a.occurred_at.localeCompare(b.occurred_at),
              render: (value: string) => dayjs(value).format('YYYY-MM-DD'),
            },
            {
              title: translate('下次到期', 'Next due'), dataIndex: 'due_at',
              sorter: (a, b) => (a.due_at ?? '9999').localeCompare(b.due_at ?? '9999'),
              render: (_, record) => dueTag(record),
            },
            {
              title: translate('可见范围', 'Visibility'), dataIndex: 'shared',
              render: (value: boolean) => <Tag color={value ? 'green' : 'default'}>{value ? translate('家庭可见', 'Family') : translate('仅记录人', 'Author only')}</Tag>,
            },
          ]}
          expandable={{
            rowExpandable: (record) => Boolean(record.notes),
            expandedRowRender: (record) => <Typography.Text type="secondary" style={{ whiteSpace: 'pre-wrap' }}>{record.notes}</Typography.Text>,
          }}
        />
      </Card>
    </Space>
  );
}
