import { Alert, Button, Card, Descriptions, Drawer, Space, Spin, Table, Tag, Typography } from 'antd';
import dayjs from 'dayjs';
import { useState } from 'react';
import FamilyDeviceTrends from '../components/FamilyDeviceTrends';
import { useAuth } from '../auth/AuthContext';
import { useLocale } from '../i18n';
import { useRemoteGroupData } from '../hooks/useRemoteGroupData';
import { familyName, getScopedData, userName } from '../services/petraqAdminData';

const statusColor = {
  active: 'green',
  invited: 'gold',
  disabled: 'red',
};

export default function UsersAndMembersPage() {
  const { currentUser, session } = useAuth();
  const { translate } = useLocale();
  const role = currentUser?.role ?? 'family_admin';
  const data = getScopedData(role, currentUser?.familyId);
  const remote = useRemoteGroupData();
  const [selectedMemberId, setSelectedMemberId] = useState<string>();
  const memberRows = remote.snapshot?.members.map((member) => ({
    ...member,
    userId: member.user_id,
    invitationState: 'accepted' as const,
    joinedAt: member.joined_at,
  })) ?? data.members;
  const selectedMember = memberRows.find((member) => member.id === selectedMemberId);
  const remoteMember = remote.snapshot?.members.find((member) => member.id === selectedMemberId);
  const groupId = remote.snapshot?.group?.id ?? currentUser?.familyId;
  const canReadHealth = remoteMember &&
    (remoteMember.user_id === currentUser?.id || remoteMember.share_human_health);

  const userStatusLabel = (status: keyof typeof statusColor) => {
    const labels: Record<keyof typeof statusColor, string> = {
      active: translate('已启用', 'Active'),
      invited: translate('已邀请', 'Invited'),
      disabled: translate('已停用', 'Disabled'),
    };
    return labels[status];
  };

  const memberRoleLabel = (memberRole: string) => {
    const labels: Record<string, string> = {
      owner: translate('所有者', 'Owner'),
      admin: translate('管理员', 'Admin'),
      member: translate('成员', 'Member'),
      viewer: translate('只读', 'Viewer'),
    };
    return labels[memberRole] ?? memberRole;
  };

  const invitationLabel = (state: string) => {
    const labels: Record<string, string> = {
      accepted: translate('已接受', 'Accepted'),
      pending: translate('待接受', 'Pending'),
    };
    return labels[state] ?? state;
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
          <Table<(typeof memberRows)[number]>
            rowKey="id"
            dataSource={memberRows}
            columns={[
              {
                title: translate('成员', 'Member'),
                dataIndex: 'name',
                render: (value: string | undefined, record) => (
                  <Button type="link" style={{ paddingInline: 0 }} onClick={() => setSelectedMemberId(record.id)}>
                    {value ?? userName(record.userId)}
                  </Button>
                ),
              },
              {
                title: translate('角色', 'Role'),
                dataIndex: 'role',
                render: (value: string) => <Tag color={value === 'owner' ? 'green' : 'blue'}>{memberRoleLabel(value)}</Tag>,
              },
              {
                title: translate('邀请状态', 'Invitation'),
                dataIndex: 'invitationState',
                render: (value: string) => <Tag color={value === 'accepted' ? 'green' : 'gold'}>{invitationLabel(value)}</Tag>,
              },
              {
                title: translate('加入时间', 'Joined'),
                dataIndex: 'joinedAt',
                render: (value: string) => dayjs(value).format('YYYY-MM-DD'),
              },
            ]}
          />
        </Card>
      )}
      <Drawer
        title={remoteMember?.name ?? (selectedMember ? userName(selectedMember.userId) : translate('成员详情', 'Member details'))}
        open={Boolean(selectedMember)}
        onClose={() => setSelectedMemberId(undefined)}
        width="min(960px, 100vw)"
      >
        {selectedMember && (
          <Space direction="vertical" size={20} style={{ width: '100%' }}>
            <Descriptions bordered column={1}>
              <Descriptions.Item label={translate('角色', 'Role')}>{memberRoleLabel(selectedMember.role)}</Descriptions.Item>
              {remoteMember?.relationship && (
                <Descriptions.Item label={translate('关系', 'Relationship')}>{remoteMember.relationship}</Descriptions.Item>
              )}
              <Descriptions.Item label={translate('邀请状态', 'Invitation')}>{invitationLabel(selectedMember.invitationState)}</Descriptions.Item>
              <Descriptions.Item label={translate('加入时间', 'Joined')}>{dayjs(selectedMember.joinedAt).format('YYYY-MM-DD')}</Descriptions.Item>
            </Descriptions>
            {canReadHealth && currentUser && session?.token && groupId && remoteMember && (
              <FamilyDeviceTrends
                key={`${groupId}:${remoteMember.id}`}
                groupId={groupId}
                token={session.token}
                userId={currentUser.id}
                members={[remoteMember]}
              />
            )}
            {remoteMember && !canReadHealth && (
              <Alert type="info" showIcon message={translate('该成员尚未共享健康数据', 'This member has not shared health data')} />
            )}
          </Space>
        )}
      </Drawer>
    </Space>
  );
}
