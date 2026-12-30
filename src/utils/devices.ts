import dayjs from 'dayjs';
import type { GroupDevice } from '../services/groupSyncService';

// The backend counts a device as online when it was seen in the last five minutes.
export const isDeviceOnline = (device: GroupDevice) =>
  Boolean(device.last_seen_at) && dayjs().diff(dayjs(device.last_seen_at), 'minute') < 5;
