// Pure date helpers. All dates are 'YYYY-MM-DD' strings; all math is done in
// UTC so local timezones can never shift a date.

const DAY_MS = 86_400_000;

/** Parse a 'YYYY-MM-DD' string to a Date at UTC midnight. */
export function parseISO(d: string): Date {
  return new Date(`${d}T00:00:00Z`);
}

/** Format a Date as 'YYYY-MM-DD' (UTC). */
export function toISO(date: Date): string {
  return date.toISOString().slice(0, 10);
}

/** Add n days to a 'YYYY-MM-DD' date. */
export function addDays(d: string, n: number): string {
  return toISO(new Date(parseISO(d).getTime() + n * DAY_MS));
}

/** Whole days from a to b (b - a). Negative if b is before a. */
export function diffDays(a: string, b: string): number {
  return Math.round((parseISO(b).getTime() - parseISO(a).getTime()) / DAY_MS);
}

/** Today's date ('YYYY-MM-DD') in the given IANA timezone. */
export function todayInTz(tz: string): string {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: tz,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(new Date());
}

/** Current time ('HH:MM', 24h) in the given IANA timezone. */
export function nowTimeInTz(tz: string): string {
  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone: tz,
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  }).formatToParts(new Date());
  const get = (t: string) => parts.find((p) => p.type === t)?.value ?? '00';
  return `${get('hour')}:${get('minute')}`;
}

/** Inclusive list of dates from start to end ('YYYY-MM-DD'). Empty if start > end. */
export function eachDay(start: string, end: string): string[] {
  const out: string[] = [];
  for (let d = start; d <= end; d = addDays(d, 1)) {
    out.push(d);
  }
  return out;
}

/** First day of the month containing d. */
export function startOfMonth(d: string): string {
  return `${d.slice(0, 7)}-01`;
}

/** Last day of the month containing d. */
export function endOfMonth(d: string): string {
  const [y, m] = d.split('-').map(Number);
  return toISO(new Date(Date.UTC(y, m, 0)));
}

/** Local date+time of a UTC instant in `tz`: date 'YYYY-MM-DD', time 'HH:MM',
 * and minutes-of-day for range comparisons. */
export function localDateTime(
  now: Date,
  tz: string,
): { date: string; time: string; minutes: number } {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: tz,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  }).formatToParts(now);
  const get = (t: string) => parts.find((p) => p.type === t)?.value ?? '00';
  const hour = get('hour') === '24' ? '00' : get('hour');
  return {
    date: `${get('year')}-${get('month')}-${get('day')}`,
    time: `${hour}:${get('minute')}`,
    minutes: Number(hour) * 60 + Number(get('minute')),
  };
}

/** Offset in ms between UTC and `tz` at the given UTC instant. */
function tzOffsetMs(tz: string, utc: Date): number {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: tz,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hourCycle: 'h23',
  }).formatToParts(utc);
  const get = (t: string) => Number(parts.find((p) => p.type === t)?.value ?? '0');
  const asUTC = Date.UTC(
    get('year'),
    get('month') - 1,
    get('day'),
    get('hour') === 24 ? 0 : get('hour'),
    get('minute'),
    get('second'),
  );
  return asUTC - utc.getTime();
}

/**
 * The UTC instant of local `date` `time` ('HH:MM') in timezone `tz`, as an ISO
 * string — for timestamptz values like med_logs.taken_at. Two passes so DST
 * transitions resolve correctly.
 */
export function zonedDateTimeToISO(date: string, time: string, tz: string): string {
  const guess = Date.parse(`${date}T${time}:00Z`);
  let utc = guess - tzOffsetMs(tz, new Date(guess));
  utc = guess - tzOffsetMs(tz, new Date(utc));
  return new Date(utc).toISOString();
}

/**
 * 6x7 calendar grid for a month.
 * @param year  full year, e.g. 2026
 * @param month 1-based month (1 = January)
 * @param weekStartsOn 0 = Sunday, 1 = Monday, ...
 * Returns 42 dates ('YYYY-MM-DD'), rows of 7 starting on weekStartsOn.
 */
export function monthGrid(year: number, month: number, weekStartsOn = 0): string[] {
  const first = `${year}-${String(month).padStart(2, '0')}-01`;
  const dow = parseISO(first).getUTCDay();
  const offset = (dow - weekStartsOn + 7) % 7;
  const start = addDays(first, -offset);
  return eachDay(start, addDays(start, 41));
}
