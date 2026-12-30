import dayjs from 'dayjs';

export const MINUTE_MS = 60000;
const UNIT_MS = { second: 1000, minute: MINUTE_MS, hour: 3600000, day: 86400000, month: 30 * 86400000, year: 365 * 86400000 };
const TICK_STEPS: Array<[number, keyof typeof UNIT_MS]> = [
  [5, 'second'], [15, 'second'], [30, 'second'],
  [1, 'minute'], [2, 'minute'], [5, 'minute'], [10, 'minute'], [15, 'minute'], [30, 'minute'],
  [1, 'hour'], [3, 'hour'], [6, 'hour'], [12, 'hour'],
  [1, 'day'], [2, 'day'], [7, 'day'], [14, 'day'], [1, 'month'], [3, 'month'], [1, 'year'],
];

// Recharts puts a tick on every sample of a numeric time axis. Ticks are instead placed on whole
// local-time steps, and the label detail follows the step that was chosen, so labels never repeat.
export function timeAxis([min, max]: [number, number], language: string, maxTicks = 6) {
  const [count, unit] = TICK_STEPS.find(([n, u]) => (max - min) / (n * UNIT_MS[u]) <= maxTicks) ?? TICK_STEPS[TICK_STEPS.length - 1];
  const ticks: number[] = [];
  if (unit === 'day' || unit === 'month' || unit === 'year') {
    // Calendar steps: stay on local midnight across daylight-saving changes and uneven months.
    for (let tick = dayjs(min).startOf(unit === 'day' ? 'day' : 'year'); tick.valueOf() <= max; tick = tick.add(count, unit)) {
      if (tick.valueOf() >= min) ticks.push(tick.valueOf());
    }
  } else {
    const step = count * UNIT_MS[unit];
    const midnight = dayjs(min).startOf('day').valueOf();
    for (let tick = midnight + Math.ceil((min - midnight) / step) * step; tick <= max; tick += step) ticks.push(tick);
  }
  const clock = { hour: '2-digit', minute: '2-digit', hourCycle: 'h23' } as const;
  const options: Intl.DateTimeFormatOptions = ticks.length < 2 || unit === 'second' ? { ...clock, second: '2-digit' }
    : unit === 'year' ? { year: 'numeric' }
    : unit === 'month' ? { year: 'numeric', month: 'short' }
    : unit === 'day' ? { month: 'numeric', day: 'numeric' }
    : dayjs(min).isSame(max, 'day') ? clock
    : { month: 'numeric', day: 'numeric', ...clock };
  return { ticks: ticks.length < 2 ? [min, max] : ticks, format: new Intl.DateTimeFormat(language, options) };
}
