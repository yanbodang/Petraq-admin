import { Alert, Button, Card, Col, Empty, Row, Select, Space, Spin, Typography } from 'antd';
import { useEffect, useId, useMemo, useState } from 'react';
import { useLocale } from '../i18n';
import { groupSyncService, type GroupDevice, type GroupSnapshot, type GroupWellbeing } from '../services/groupSyncService';
import MetricChart from './MetricChart';

function HeartReadings({ data, days }: { data: NonNullable<GroupWellbeing['rawHeart']>; days: number }) {
  const { translate } = useLocale();
  const syncId = useId();
  const [fullRange, setFullRange] = useState(false);
  const chart = useMemo(() => {
    const valid = data.readings.filter((row) => row.heartRate !== null || row.hrv !== null);
    const first = valid[0];
    const last = valid[valid.length - 1];
    if (!first || !last) return null;
    const start = Date.parse(first.time);
    const end = Date.parse(last.time);
    const domain: [number, number] = fullRange
      ? [Date.parse(data.from), Date.parse(data.to)]
      : [start - 12000, end + 12000];
    const heartRate = [];
    const hrv = [];
    let previous = start;
    for (const row of data.readings) {
      const time = Date.parse(row.time);
      if (time < start || time > end) continue;
      if (time - previous > 6000) {
        const gap = { time: new Date(previous + 1).toISOString(), value: null, count: 0 };
        heartRate.push(gap);
        hrv.push(gap);
      }
      heartRate.push({ time: row.time, value: row.heartRate, count: row.heartRate === null ? 0 : 1 });
      hrv.push({ time: row.time, value: row.hrv, count: row.hrv === null ? 0 : 1 });
      previous = time;
    }
    return { domain, heartRate, hrv, sources: new Set(valid.map((row) => row.timeSource)) };
  }, [data, fullRange]);
  const domain = chart?.domain ?? [Date.parse(data.from), Date.parse(data.to)] as [number, number];
  const timeSource = chart?.sources.has('device_aligned')
    ? chart.sources.has('phone_received')
      ? translate('时间来源为校准后的采样时间和 iPhone 收包时间', 'Times use both aligned samples and iPhone receipt')
      : translate('时间来源为校准后的采样时间', 'Times use aligned device samples')
    : translate('时间来源为 iPhone 蓝牙收包时间', 'Times use iPhone Bluetooth receipt');
  return (
    <Space direction="vertical" style={{ width: '100%' }} size={12}>
      {data.truncated && <Alert type="info" showIcon message={translate('仅显示所选范围内最近 30,000 个数据包，请缩短时间范围以查看详情。', 'Showing the latest 30,000 packets in this range. Select a shorter range for detail.')} />}
      {chart && <Space wrap>
        <Typography.Text type="secondary">{timeSource}</Typography.Text>
        <Button size="small" onClick={() => setFullRange((value) => !value)}>
          {fullRange ? translate('聚焦有效读数', 'Focus on readings') : translate('查看完整范围', 'Show full range')}
        </Button>
      </Space>}
      <MetricChart title={translate('心率', 'Heart rate')} days={days}
        metric={{ unit: 'bpm', value: null, points: chart?.heartRate ?? [] }} raw={{ domain, syncId, color: '#087e72' }} />
      <MetricChart title={translate('心率变异性（HRV）', 'Heart rate variability (HRV)')} days={days}
        metric={{ unit: 'ms', value: null, points: chart?.hrv ?? [] }} raw={{ domain, syncId, color: '#584ca0' }} />
    </Space>
  );
}

export default function FamilyDeviceTrends({ groupId, token, userId, members }: {
  groupId: string;
  token: string;
  userId: string;
  members: GroupSnapshot['members'];
}) {
  const { translate } = useLocale();
  const [devices, setDevices] = useState<GroupDevice[]>();
  const [deviceError, setDeviceError] = useState(false);
  const [selectedId, setSelectedId] = useState<string>();
  const [days, setDays] = useState(1);
  const [revision, setRevision] = useState(0);
  const [result, setResult] = useState<{ key: string; data?: GroupWellbeing }>();

  useEffect(() => {
    const controller = new AbortController();
    setDeviceError(false);
    groupSyncService.getGroupDevices(groupId, token, controller.signal).then(
      ({ devices }) => { if (!controller.signal.aborted) setDevices(devices); },
      () => { if (!controller.signal.aborted) setDeviceError(true); },
    );
    return () => controller.abort();
  }, [groupId, token, revision]);

  const memberNames = new Map(members
    .filter((member) => member.user_id === userId || member.share_human_health)
    .map((member) => [member.id, member.name]));
  const available = (devices ?? []).filter((device) =>
    !device.removed_at && device.subject_type === 'member' &&
    device.serial.startsWith('ios-ble:') && memberNames.has(device.subject_id),
  );
  const device = available.find(({ id }) => id === selectedId) ?? available[0];
  const deviceId = device?.id;
  const subjectId = device?.subject_id;
  const requestKey = JSON.stringify([groupId, deviceId, subjectId, days, revision]);

  useEffect(() => {
    if (!deviceId || !subjectId) return;
    const controller = new AbortController();
    const now = new Date();
    const query = new URLSearchParams({
      subjectType: 'member', subjectId, deviceId, days: String(days), rawHeart: 'true',
      end: now.toISOString(), offset: String(-now.getTimezoneOffset()),
    });
    groupSyncService.getWellbeing(groupId, token, query, controller.signal).then(
      (data) => { if (!controller.signal.aborted) setResult({ key: requestKey, data }); },
      () => { if (!controller.signal.aborted) setResult({ key: requestKey }); },
    );
    return () => controller.abort();
  }, [days, deviceId, groupId, requestKey, subjectId, token]);

  const metrics = result?.key === requestKey ? result.data?.metrics : undefined;
  const period: [number, number] | undefined = result?.data && [Date.parse(result.data.start), Date.parse(result.data.end)];
  return (
    <Card title={translate('成员设备指标趋势', 'Member device trends')}>
      <Space direction="vertical" style={{ width: '100%' }} size={16}>
        <Space wrap>
          <Select
            aria-label={translate('成员设备', 'Member device')}
            placeholder={translate('选择成员设备', 'Select member device')}
            value={deviceId}
            onChange={setSelectedId}
            style={{ minWidth: 220 }}
            options={available.map((item) => ({
              value: item.id,
              label: `${memberNames.get(item.subject_id)} · ${item.name}`,
            }))}
          />
          <Select aria-label={translate('时间范围', 'Time range')} value={days} onChange={setDays}
            options={[
              { value: 1, label: translate('今天', 'Today') },
              { value: 7, label: translate('近 7 天', 'Last 7 days') },
              { value: 30, label: translate('近 30 天', 'Last 30 days') },
            ]}
          />
          <Button onClick={() => setRevision((value) => value + 1)}>{translate('刷新', 'Refresh')}</Button>
        </Space>
        {deviceError ? <Alert type="error" showIcon message={translate('无法读取家庭设备', 'Could not load family devices')} />
          : !devices || (deviceId && result?.key !== requestKey) ? <Spin />
          : !deviceId ? <Empty description={translate('暂无可查看数据的成员设备', 'No member device data available')} />
          : !metrics ? <Alert type="error" showIcon message={translate('无法读取设备指标', 'Could not load device metrics')} />
          : (
            <>
              {result?.data?.rawHeart
                ? <HeartReadings key={requestKey} data={result.data.rawHeart} days={days} />
                : <Alert type="error" showIcon message={translate('无法读取原始心率和 HRV', 'Could not load raw heart rate and HRV')} />}
              <Row gutter={[16, 16]}>
              <Col xs={24} lg={12}><MetricChart title={translate('体温', 'Temperature')} metric={metrics.temperature} days={days} range={period} /></Col>
              <Col xs={24} lg={12}><MetricChart title={translate('电池电压', 'Battery voltage')} metric={metrics.battery_voltage} days={days} range={period} /></Col>
              </Row>
            </>
          )}
      </Space>
    </Card>
  );
}
