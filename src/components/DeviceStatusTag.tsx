import { Tag } from 'antd';
import { useLocale } from '../i18n';
import type { GroupDevice } from '../services/groupSyncService';
import { isDeviceOnline } from '../utils/devices';

export default function DeviceStatusTag({ device }: { device: GroupDevice }) {
  const { translate } = useLocale();
  const online = isDeviceOnline(device);
  return <Tag color={online ? 'green' : 'default'}>{online ? translate('在线', 'Online') : translate('离线', 'Offline')}</Tag>;
}
