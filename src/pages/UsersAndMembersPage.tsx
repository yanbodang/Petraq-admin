import { Alert, Card, Input, Space, Spin, Table, Tag, Typography } from 'antd';
import dayjs from 'dayjs';
import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useAuth } from '../auth/AuthContext';
import { useLocale } from '../i18n';
import { useRemoteGroupData } from '../hooks/useRemoteGroupData';
import { familyName, getScopedData } from '../services/petraqAdminData';
import { ASSESSMENT_COLORS, isStale, useLabels } from '../utils/labels';

const statusColor = {
  active: 'green',
  invited: 'gold',
  disabled: 'red',
};

export default function UsersAndMembersPage() {
  const { currentUser } = useAuth();
  const { translate } = useLocale();
  const role = currentUser?.role ?? 'family_admin';
  const data = getScopedData(role, currentUser?.familyId);
  const remote = useRemoteGroupData();
  const labels = useLabels();
  const [search, setSearch] = useState('');
  const snapshot = remote.snapshot;
  const memberRows = (snapshot?.members ?? []).map((member) => {
    const canRead = member.user_id === currentUser?.id || member.share_human_health;
    const times = snapshot?.peopleHealth.filter((row) => row.user_id === member.user_id).map((row) => row.recorded_at).sort() ?? [];
    return {
      ...member,
      canRead,
      assessment: snapshot?.assessments.find((item) => item.subjectType === 'member' && item.subjectId === member.id),
      updatedAt: times[times.length - 1],
    };
  }).filter((member) => member.name.toLowerCase().includes(search.trim().toLowerCase()));

  const userStatusLabel = (status: keyof typeof statusColor) => {
    const labels: Record<keyof typeof statusColor, string> = {
      active: translate('已启用', 'Active'),
      invited: translate('已邀请', 'Invited'),
      disabled: translate('已停用', 'Disabled'),
    };
    return labels[status];
  };

  return (
    <Space direction="vertical" size={20} style={{ width: '100%' }}>
      <div>
        <Typography.Title level={2}>
          {role === 'super_admin' ? translate('用户管理', 'Users') : translate('家庭成员', 'Family Members')}
        </Typography.Title>
        <Typography.Text type="secondary">
          {role === 'super_admin'
            ? translate('查看所有家庭下的平台用户。', 'Platform users across all families.')
            : translate('查看当前家庭的受邀成员和成员角色。', 'Members invited into this family and their roles.')}
        </Typography.Text>
      </div>

      {remote.error && <Alert type="error" showIcon message={translate('家庭成员读取失败', 'Failed to load family members')} description={remote.error} />}
      {remote.loading && <Spin tip={translate('正在同步家庭成员…', 'Syncing family members…')} />}

      {role === 'super_admin' ? (
        <Card>
          <Table
            rowKey="id"
            dataSource={data.users}
            columns={[
              { title: translate('姓名', 'Name'), dataIndex: 'name' },
              { title: translate('邮箱', 'Email'), dataIndex: 'email' },
              { title: translate('手机号', 'Phone'), dataIndex: 'phone' },
              {
                title: translate('家庭', 'Families'),
                dataIndex: 'familyIds',
                render: (value: string[]) => value.map((id) => <Tag key={id}>{familyName(id)}</Tag>),
              },
              {
                title: translate('状态', 'Status'),
                dataIndex: 'status',
                render: (value: keyof typeof statusColor) => <Tag color={statusColor[value]}>{userStatusLabel(value)}</Tag>,
              },
              {
                title: translate('最后在线', 'Last seen'),
                dataIndex: 'lastSeenAt',
                render: (value: string) => dayjs(value).format('YYYY-MM-DD HH:mm'),
              },
            ]}
          />
        </Card>
      ) : (
        <Card>
          <Space direction="vertical" size={16} style={{ width: '100%' }}>
            <Input.Search allowClear style={{ maxWidth: 280 }} value={search} onChange={(event) => setSearch(event.target.value)}
              placeholder={translate('按姓名搜索', 'Search by name')} aria-label={translate('按姓名搜索', 'Search by name')} />
            <Table<(typeof memberRows)[number]>
              rowKey="id"
              loading={remote.loading}
              dataSource={memberRows}
              scroll={{ x: 820 }}
              columns={[
                {
                  title: translate('成员', 'Member'),
                  dataIndex: 'name',
                  sorter: (a, b) => a.name.localeCompare(b.name),
                  render: (value: string, record) => <Link to={`/subjects/member/${record.id}`}>{value}</Link>,
                },
                { title: translate('关系', 'Relationship'), dataIndex: 'relationship', render: (value: string) => value || '—' },
                {
                  title: translate('角色', 'Role'),
                  dataIndex: 'role',
                  filters: ['owner', 'admin', 'member', 'viewer'].map((value) => ({ text: labels.role(value), value })),
                  onFilter: (value, record) => record.role === value,
                  render: (value: string) => <Tag color={value === 'owner' ? 'green' : 'blue'}>{labels.role(value)}</Tag>,
                },
                {
                  title: translate('健康数据', 'Health data'),
                  dataIndex: 'share_human_health',
                  render: (value: boolean) => <Tag color={value ? 'green' : 'default'}>{value ? translate('已共享', 'Shared') : translate('未共享', 'Not shared')}</Tag>,
                },
                {
                  title: translate('健康评分', 'Health score'),
                  key: 'score',
                  sorter: (a, b) => (a.assessment?.score ?? -1) - (b.assessment?.score ?? -1),
                  render: (_, record) => (record.assessment?.score == null ? '—'
                    : <Tag color={ASSESSMENT_COLORS[record.assessment.status] ?? 'default'}>{record.assessment.score} · {labels.assessment(record.assessment.status)}</Tag>),
                },
                {
                  title: translate('最近更新', 'Last update'),
                  key: 'updatedAt',
                  render: (_, record) => (!record.canRead || !record.updatedAt ? '—' : (
                    <Space size={6} wrap>{labels.ago(record.updatedAt)}{isStale(record.updatedAt) && <Tag color="gold">{translate('数据较旧', 'Out of date')}</Tag>}</Space>
                  )),
                },
                {
                  title: translate('加入时间', 'Joined'),
                  dataIndex: 'joined_at',
                  sorter: (a, b) => a.joined_at.localeCompare(b.joined_at),
                  render: (value: string) => dayjs(value).format('YYYY-MM-DD'),
                },
              ]}
            />
          </Space>
        </Card>
      )}
    </Space>
  );
}
