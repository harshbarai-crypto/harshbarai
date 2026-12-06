// Read-only Life Data feed (separate workbook, Script Property LIFE_DATA_SPREADSHEET_ID):
// 'WC27 Feed' (daily summary), 'Daily Raw' (sleep times + location pings), 'Settings', 'Health Baseline …'.

interface LifeDay {
  date: string; sleepMin: number | null; wakeMin: number | null; bedtimeRelMin: number | null; phonePrevMin: number | null;
  steps: number | null; restingHrBpm: number | null; hrvSdnnMs: number | null;
  homeDep: string; libArr: string; libDep: string; offArr: string; offDep: string; homeArr: string; trainLeave: string;
}
interface RawDay {
  bedtimeRelMin: number | null; bedtimeLabel: string; wakeMin: number | null; wakeLabel: string; rawSleepMin: number | null;
  homeDepartureTime: string; libraryArrivalTime: string; officeArrivalTime: string; officeDepartureTime: string;
  libraryDepartureTime: string; homeArrivalTime: string; trainLeaveTime: string;
  phonePrevMin: number | null; steps: number | null; restingHrBpm: number | null; hrvSdnnMs: number | null;
}
type CircuitStatus = '' | 'GREEN' | 'AMBER' | 'RED';
interface FeedRow {
  date: string; sleepMin: number | null; sleep7dAvgMin: number | null; screenTimeMin: number | null; screenTimeDate?: string;
  libraryArrivalTime: string; libraryArrivalDeltaMin: number | null; steps: number | null; exerciseMin: number | null;
  restingHrBpm: number | null; hrvSdnnMs: number | null; homeDepartureTime: string; officeArrivalTime: string;
  officeDepartureTime: string; isLateOfficeExit: boolean | null; bedtimeRelMin: number | null; bedtimeLabel: string;
  wakeMin: number | null; wakeLabel: string; libraryDepartureTime?: string; homeArrivalTime?: string; trainLeaveTime?: string;
  phonePrevMin?: number | null; circuitStatus: CircuitStatus; rhrDelta28d: number | null; hrvLnZ28d: number | null;
}
interface LifeSettings {
  effectiveFrom: string; wakeTargetMin: number | null; sleepTargetMin: number | null; lateExitMin: number | null;
  libraryPlanStart: string; libraryPlanEnd: string;
}
interface Jetlag { hrs: number | null; freeN: number; workN: number }
interface Baseline { fromISO: string; toISO: string; rhr: number | null; rhrN: number; hrv: number | null; hrvN: number; jetlag: Jetlag }
type DatedValue = { date: string; value: number } | null;

interface LifeData {
  configured: boolean; rowsRead: number; latestDate: string; ageDays: number | null; isStale: boolean;
  latestHealthDate?: string; healthAgeDays?: number | null; healthMissing?: boolean;
  today: ReturnType<typeof todaySignals> | null;
  yesterdayHrv: { date: string; value: number; isExactYesterday: boolean; isFallbackDate: boolean } | null;
  latestMovement: { date: string; steps: number; exerciseMin: number | null } | null;
  latestHr: DatedValue; bedtime7d: ReturnType<typeof computeBedtime7d_>; circuit: ReturnType<typeof latestCircuit_>;
  recent: FeedRow[]; history?: LifeDay[]; settings?: LifeSettings | null; baseline?: Baseline | null;
  error?: string; rawError?: string;
}

const SHEET_ERROR_RE_ = /^#(?:N\/A|VALUE!|REF!|DIV\/0!|NAME\?|NUM!|NULL!|ERROR!|LOADING\.\.\.)$/i;
const isSheetErrorToken_ = (v: unknown): boolean => typeof v === 'string' && SHEET_ERROR_RE_.test(v.trim());

/** Real calendar date from a Date cell or 'yyyy-MM-dd…' text, else ''. */
function normalizeFeedDateIso_(val: unknown): string {
  if (val instanceof Date && !isNaN(val.getTime())) return formatDateISO_(val);
  if (isSheetErrorToken_(val)) return '';
  const m = /^(\d{4}-\d{2}-\d{2})/.exec(txt(val));
  return m?.[1] !== undefined && isValidCalendarIso_(m[1]) ? m[1] : '';
}

/** Blank and error cells are null (never 0); genuine 0 stays 0. '1,234' parses. */
type MaybeCell = Cell | null | undefined;
function toFiniteNumOrNull_(val: MaybeCell): number | null {
  if (val === null || val === undefined || typeof val === 'boolean') return null;
  if (typeof val === 'number') return isFinite(val) ? val : null;
  const s = String(val).trim();
  if (s === '' || isSheetErrorToken_(s)) return null;
  const n = Number(/^-?\d{1,3}(?:,\d{3})+(?:\.\d+)?$/.test(s) ? s.replace(/,/g, '') : s);
  return isFinite(n) ? n : null;
}

function toBoolOrNull_(val: MaybeCell): boolean | null {
  if (val === null || val === undefined || val === '') return null;
  if (typeof val === 'boolean') return val;
  if (typeof val === 'number') return isFinite(val) ? val !== 0 : null;
  const s = String(val).trim().toLowerCase();
  if (['true', 'yes', 'y', '1'].includes(s)) return true;
  return ['false', 'no', 'n', '0'].includes(s) ? false : null;
}

function toCircuitStatus_(val: unknown): CircuitStatus {
  if (typeof val !== 'string' || isSheetErrorToken_(val)) return '';
  const s = val.trim();
  return s === 'GREEN' || s === 'AMBER' || s === 'RED' ? s : '';
}

/** 'HH:mm' (IST) from a Date, an ISO timestamp with zone, or 'h:mm[:ss][ AM|PM]' text; anything else ''. */
function normalizeFeedTimeStr_(val: MaybeCell): string {
  if (val instanceof Date && !isNaN(val.getTime())) return Utilities.formatDate(val, CONFIG.TZ, 'HH:mm');
  if (val === null || val === undefined) return '';
  const s = String(val).trim();
  if (s === '' || isSheetErrorToken_(s)) return '';
  const z = /^(\d{4}-\d{2}-\d{2})[T\s](\d{2}):(\d{2})(?::(\d{2})(?:\.\d+)?)?(?:Z|[+-]\d{2}:?\d{2})$/i.exec(s);
  if (z) {
    const ok = normalizeFeedDateIso_(z[1]) !== '' && Number(z[2]) <= 23 && Number(z[3]) <= 59 && Number(z[4] ?? 0) <= 59;
    const dt = new Date(s.replace(' ', 'T'));
    return ok && !isNaN(dt.getTime()) ? Utilities.formatDate(dt, CONFIG.TZ, 'HH:mm') : '';
  }
  const m = /^(?:(\d{4}-\d{2}-\d{2})[T\s])?(\d{1,2}):(\d{2})(?::(\d{2})(?:\.\d+)?)?\s*(AM|PM)?$/i.exec(s);
  if (!m || (m[1] !== undefined && normalizeFeedDateIso_(m[1]) === '') || Number(m[4] ?? 0) > 59) return '';
  let h = parseInt(m[2] ?? '', 10);
  const mm = parseInt(m[3] ?? '', 10);
  const ap = (m[5] ?? '').toUpperCase();
  if (ap !== '') {
    if (h < 1 || h > 12) return '';
    if (ap === 'PM' && h < 12) h += 12;
    if (ap === 'AM' && h === 12) h = 0;
  }
  if (h > 23 || mm > 59) return '';
  return String(h).padStart(2, '0') + ':' + String(mm).padStart(2, '0');
}

/** 'HH:mm' -> minutes since midnight, else null. */
function lifeClockMin_(hhmm: unknown): number | null {
  const m = /^(\d{1,2}):(\d{2})$/.exec(txt(hhmm));
  if (!m) return null;
  const h = Number(m[1]), mm = Number(m[2]);
  return h <= 23 && mm <= 59 ? h * 60 + mm : null;
}
const parseClockMin_ = (val: MaybeCell): number | null => lifeClockMin_(normalizeFeedTimeStr_(val));
/** Sleep onset relative to midnight: 18:00-23:59 -> negative, 00:00-11:59 -> positive, noon-6 PM -> null. */
function parseBedtimeRelMin_(val: MaybeCell): number | null {
  const m = parseClockMin_(val);
  if (m === null) return null;
  if (m >= 18 * 60) return m - 1440;
  return m < 12 * 60 ? m : null;
}
/** Minutes (any day offset) -> '9:05 PM'. */
function formatRelMinClock_(relMin: number | null | undefined): string {
  if (relMin === null || relMin === undefined || !isFinite(relMin)) return '';
  const mNorm = ((Math.round(relMin) % 1440) + 1440) % 1440;
  const h24 = Math.floor(mNorm / 60), mm = mNorm % 60;
  return `${numOrDefault(h24 % 12, 12)}:${mm < 10 ? '0' : ''}${mm} ${h24 >= 12 ? 'PM' : 'AM'}`;
}
const feedAge = (todayISO: string, iso: string): number => diffDaysISO_(iso, todayISO);

function computeBedtime7d_(rows: readonly FeedRow[], todayISO: string) {
  const windowDays = 7, minObs = 3;
  const startISO = addDaysISO_(todayISO, -(windowDays - 1));
  const vals = rows
    .flatMap((r) => (isNum(r.bedtimeRelMin) && r.date >= startISO && r.date <= todayISO ? [r.bedtimeRelMin] : []))
    .sort((a, b) => a - b);
  const n = vals.length;
  const base = { windowStartISO: startISO, windowEndISO: todayISO, windowDays, minObs, n, missingNights: Math.max(0, windowDays - n) };
  if (n === 0) return { ...base, medianRelMin: null, medianLabel: '', swingMin: null, lateCount: 0, latePct: 0, isDrifting: false };
  const mid = Math.floor(n / 2);
  const medianRelMin = n % 2 === 1 ? (vals[mid] ?? 0) : Math.round(((vals[mid - 1] ?? 0) + (vals[mid] ?? 0)) / 2);
  const mean = sum(vals) / n;
  const variance = n > 1 ? vals.reduce((s, v) => s + Math.pow(v - mean, 2), 0) / n : 0;
  const swingMin = Math.round(Math.sqrt(variance));
  const lateCount = vals.filter((v) => v >= 0).length;
  const latePct = Math.round((lateCount / n) * 100);
  return {
    ...base, medianRelMin, medianLabel: formatRelMinClock_(medianRelMin), swingMin, lateCount, latePct,
    isDrifting: n >= minObs && (swingMin > 45 || latePct > 20)
  };
}

/** v12.8.17: latest Physical Circuit Breaker status on or before today, with that day's own values. */
function latestCircuit_(rows: readonly FeedRow[], todayISO: string) {
  const it = [...rows].reverse().find((r) => r.date <= todayISO && r.circuitStatus !== '');
  if (!it) return { status: '' as CircuitStatus, date: '', ageDays: null, rhrDelta28d: null, hrvLnZ28d: null, restingHrBpm: null, hrvSdnnMs: null, sleepMin: null };
  return {
    status: it.circuitStatus, date: it.date, ageDays: feedAge(todayISO, it.date) as number | null,
    rhrDelta28d: it.rhrDelta28d, hrvLnZ28d: it.hrvLnZ28d, restingHrBpm: it.restingHrBpm, hrvSdnnMs: it.hrvSdnnMs, sleepMin: it.sleepMin
  };
}

const headerOf = (values: Grid): string[] => (values[0] ?? []).map((h) => txt(h).toLowerCase());
const cellOf = (row: readonly Cell[], idx: number): Cell | undefined => (idx >= 0 && row.length > idx ? row[idx] : undefined);

function parseRawDays(values: Grid | null, todayISO: string): Record<string, RawDay | undefined> {
  const out: Record<string, RawDay | undefined> = {};
  if (!values || values.length < 2) return out;
  const hdr = headerOf(values);
  const idx = (name: string, fallback = -1): number => (hdr.includes(name) ? hdr.indexOf(name) : fallback);
  const c = {
    date: idx('date', 0), sleep: idx('sleep_overnight_min', 1), onset: idx('sleep_onset_at', 2), wake: idx('wake_at', 3),
    homeDep: idx('home_departure_time'), libArr: idx('library_arrival_time'), offArr: idx('office_arrival_time'),
    offDep: idx('office_departure_time'), libDep: idx('library_departure_time'), homeArr: idx('home_arrival_time'),
    train: idx('train_ping_leave_time'), phone: idx('iphone_app_min_prev_day'), steps: idx('steps'),
    rhr: idx('resting_hr_bpm'), hrv: idx('hrv_sdnn_ms')
  };
  for (const rr of values.slice(1)) {
    if (rr.length === 0) continue;
    const iso = normalizeFeedDateIso_(rr[c.date]);
    if (iso === '' || iso > todayISO) continue;
    const time = (i: number): string => normalizeFeedTimeStr_(cellOf(rr, i));
    const n = (i: number): number | null => toFiniteNumOrNull_(cellOf(rr, i));
    const bed = parseBedtimeRelMin_(cellOf(rr, c.onset));
    const wake = parseClockMin_(cellOf(rr, c.wake));
    const day: RawDay = {
      bedtimeRelMin: bed, bedtimeLabel: formatRelMinClock_(bed), wakeMin: wake, wakeLabel: formatRelMinClock_(wake),
      rawSleepMin: n(c.sleep), homeDepartureTime: time(c.homeDep), libraryArrivalTime: time(c.libArr),
      officeArrivalTime: time(c.offArr), officeDepartureTime: time(c.offDep), libraryDepartureTime: time(c.libDep),
      homeArrivalTime: time(c.homeArr), trainLeaveTime: time(c.train), phonePrevMin: n(c.phone), steps: n(c.steps),
      restingHrBpm: n(c.rhr), hrvSdnnMs: n(c.hrv)
    };
    if (Object.values(day).some((v) => v !== null && v !== '')) out[iso] = day;
  }
  return out;
}

/** WC27 Feed values win; Daily Raw fills the gaps. feed = null for a Daily-Raw-only day. */
function feedRow(iso: string, raw: RawDay | null, feed: Record<string, Cell | undefined> | null): FeedRow {
  const f = feed ?? {};
  const n = (k: string): number | null => toFiniteNumOrNull_(f[k]);
  const screenPrev = n('screenPrev');
  return {
    date: iso,
    sleepMin: n('sleep') ?? raw?.rawSleepMin ?? null,
    sleep7dAvgMin: n('sleep7d'),
    screenTimeMin: screenPrev ?? n('appOnDate'),
    ...(feed ? { screenTimeDate: screenPrev !== null ? addDaysISO_(iso, -1) : iso } : {}),
    libraryArrivalTime: firstStr(normalizeFeedTimeStr_(f.libArr), raw?.libraryArrivalTime),
    libraryArrivalDeltaMin: n('libDelta'),
    steps: n('steps') ?? raw?.steps ?? null,
    exerciseMin: n('exMin'),
    restingHrBpm: n('rhr') ?? raw?.restingHrBpm ?? null,
    hrvSdnnMs: n('hrv') ?? raw?.hrvSdnnMs ?? null,
    homeDepartureTime: raw?.homeDepartureTime ?? '',
    officeArrivalTime: raw?.officeArrivalTime ?? '',
    officeDepartureTime: firstStr(normalizeFeedTimeStr_(f.offDep), raw?.officeDepartureTime),
    isLateOfficeExit: toBoolOrNull_(f.lateExit),
    bedtimeRelMin: raw?.bedtimeRelMin ?? null, bedtimeLabel: raw?.bedtimeLabel ?? '',
    wakeMin: raw?.wakeMin ?? null, wakeLabel: raw?.wakeLabel ?? '',
    libraryDepartureTime: raw?.libraryDepartureTime ?? '', homeArrivalTime: raw?.homeArrivalTime ?? '',
    trainLeaveTime: raw?.trainLeaveTime ?? '', phonePrevMin: raw?.phonePrevMin ?? null,
    circuitStatus: toCircuitStatus_(f.circuit), rhrDelta28d: n('rhrDelta28'), hrvLnZ28d: n('hrvLnZ28')
  };
}

/** True when the feed row says anything (pings after the library-departure column don't count, as before). */
function feedRowHasAny(r: FeedRow): boolean {
  const nums = [r.sleepMin, r.sleep7dAvgMin, r.screenTimeMin, r.steps, r.exerciseMin, r.restingHrBpm, r.hrvSdnnMs, r.bedtimeRelMin, r.wakeMin, r.rhrDelta28d, r.hrvLnZ28d];
  const texts = [r.libraryArrivalTime, r.officeDepartureTime, r.homeDepartureTime, r.officeArrivalTime, r.circuitStatus];
  return nums.some((v) => v !== null) || texts.some((t) => t !== '') || r.isLateOfficeExit !== null;
}

const FEED_COLS: Record<string, string[]> = {
  sleep: ['sleep_overnight_min'], sleep7d: ['sleep_7night_avg_min', 'sleep_7d_avg_min'], screenPrev: ['iphone_app_min_prev_day'],
  libArr: ['library_arrival_time'], libDelta: ['library_arrival_delta_min'], appOnDate: ['app_minutes_on_date'], steps: ['steps'],
  exMin: ['exercise_min'], rhr: ['resting_hr_bpm'], hrv: ['hrv_sdnn_ms'], offDep: ['office_departure_time'],
  lateExit: ['is_late_office_exit'], circuit: ['circuit_status'], rhrDelta28: ['rhr_delta_28d'], hrvLnZ28: ['hrv_ln_z_28d']
};

function parseFeedDays(values: Grid, todayISO: string, rawByDate: Record<string, RawDay | undefined>): Record<string, FeedRow | undefined> {
  const out: Record<string, FeedRow | undefined> = {};
  const hdr = headerOf(values);
  const cDate = hdr.indexOf('date');
  if (values.length < 2 || cDate < 0) return out;
  const cols = Object.entries(FEED_COLS).map(([k, names]) => [k, names.map((nm) => hdr.indexOf(nm)).find((i) => i >= 0) ?? -1] as const);
  for (const row of values.slice(1)) {
    const iso = normalizeFeedDateIso_(row[cDate]);
    if (iso === '' || iso > todayISO) continue;
    const cells = Object.fromEntries(cols.map(([k, i]) => [k, cellOf(row, i)]));
    const r = feedRow(iso, rawByDate[iso] ?? null, cells);
    if (feedRowHasAny(r)) out[iso] = r;
  }
  return out;
}

function emptyLifeData(todayISO: string, configured: boolean): LifeData {
  return {
    configured, rowsRead: 0, latestDate: '', ageDays: null, isStale: configured, today: null, yesterdayHrv: null,
    latestMovement: null, latestHr: null, bedtime7d: computeBedtime7d_([], todayISO), circuit: latestCircuit_([], todayISO), recent: []
  };
}

function toLifeDay(r: FeedRow): LifeDay {
  return {
    date: r.date, sleepMin: r.sleepMin, wakeMin: r.wakeMin, bedtimeRelMin: r.bedtimeRelMin, phonePrevMin: r.phonePrevMin ?? null,
    steps: r.steps, restingHrBpm: r.restingHrBpm, hrvSdnnMs: r.hrvSdnnMs, homeDep: r.homeDepartureTime, libArr: r.libraryArrivalTime,
    libDep: r.libraryDepartureTime ?? '', offArr: r.officeArrivalTime, offDep: r.officeDepartureTime, homeArr: r.homeArrivalTime ?? '',
    trainLeave: r.trainLeaveTime ?? ''
  };
}

function todaySignals(todayRow: FeedRow | null, recent: FeedRow[], todayISO: string, sleep7dRow: FeedRow | null, circuit: LifeData['circuit']) {
  const latest = [...recent].reverse();
  const screen = latest.find((r) => r.screenTimeMin !== null && feedAge(todayISO, r.date) <= 2);
  const lib = latest.find((r) => r.libraryArrivalTime !== '' && feedAge(todayISO, r.date) <= 2);
  const roundOrNull = (v: number | null | undefined): number | null => (isNum(v) ? Math.round(v) : null);
  return {
    date: todayISO, sleepMin: roundOrNull(todayRow?.sleepMin), sleepDate: isNum(todayRow?.sleepMin) ? todayISO : '',
    sleep7dAvgMin: roundOrNull(sleep7dRow?.sleep7dAvgMin),
    screenTimeMin: roundOrNull(screen?.screenTimeMin), screenTimeDate: screen ? screen.screenTimeDate ?? screen.date : '',
    libraryArrivalTime: lib?.libraryArrivalTime ?? '', libraryArrivalDeltaMin: roundOrNull(lib?.libraryArrivalDeltaMin),
    libraryArrivalDate: lib?.date ?? '',
    todayLibraryArrivalTime: todayRow?.libraryArrivalTime ?? '', todayHomeDepartureTime: todayRow?.homeDepartureTime ?? '',
    todayOfficeArrivalTime: todayRow?.officeArrivalTime ?? '', todayOfficeDepartureTime: todayRow?.officeDepartureTime ?? '',
    todaySteps: roundOrNull(todayRow?.steps),
    hasAnyRecentLocation: recent.some((r) => [r.libraryArrivalTime, r.homeDepartureTime, r.officeArrivalTime, r.officeDepartureTime].some((t) => t !== '')),
    bedtimeLabel: todayRow?.bedtimeLabel ?? '', wakeMin: todayRow?.wakeMin ?? null, wakeLabel: todayRow?.wakeLabel ?? '', circuit
  };
}

function yesterdayHrvOf(byDate: Record<string, FeedRow | undefined>, recent: FeedRow[], todayISO: string): LifeData['yesterdayHrv'] {
  const yestISO = addDaysISO_(todayISO, -1);
  const y = byDate[yestISO];
  if (y && y.hrvSdnnMs !== null) return { date: yestISO, value: r1(y.hrvSdnnMs), isExactYesterday: true, isFallbackDate: false };
  const prior = [...recent].reverse().find((r) => r.hrvSdnnMs !== null && r.date < todayISO);
  return prior && prior.hrvSdnnMs !== null && feedAge(todayISO, prior.date) <= 3
    ? { date: prior.date, value: r1(prior.hrvSdnnMs), isExactYesterday: false, isFallbackDate: true }
    : null;
}

function parseLifeDataFeedRows_(values: Grid, todayISO: string, rawValues: Grid | null): LifeData {
  const rawByDate = parseRawDays(rawValues, todayISO);
  const byDate = parseFeedDays(values, todayISO, rawByDate);
  for (const [iso, raw] of Object.entries(rawByDate)) if (raw && !byDate[iso]) byDate[iso] = feedRow(iso, raw, null);
  const parsed = Object.values(byDate).filter((r): r is FeedRow => r !== undefined).sort((a, b) => (a.date < b.date ? -1 : 1));
  if (parsed.length === 0) return emptyLifeData(todayISO, true);

  const recent = parsed.slice(-14).map(({ libraryDepartureTime: _a, homeArrivalTime: _b, phonePrevMin: _c, trainLeaveTime: _d, ...rest }) => rest);
  const latestDate = recent[recent.length - 1]?.date ?? '';
  const ageDays = feedAge(todayISO, latestDate);
  const health = [...parsed].reverse().find((r) => [r.sleepMin, r.wakeMin, r.steps, r.restingHrBpm, r.hrvSdnnMs].some((v) => v !== null));
  const latestHealthDate = health?.date ?? '';
  const healthAgeDays = health ? feedAge(todayISO, health.date) : null;
  const todayRow = byDate[todayISO] ?? null;
  const yestRow = byDate[addDaysISO_(todayISO, -1)] ?? null;
  const sleep7dRow = [todayRow, yestRow].find((r) => r !== null && r.sleep7dAvgMin !== null) ?? null;
  const latest = [...recent].reverse();
  const move = latest.find((r) => r.steps !== null);
  const moveSteps = move?.steps ?? null;
  const hr = latest.find((r) => r.restingHrBpm !== null);
  const hrBpm = hr?.restingHrBpm ?? null;
  const circuit = latestCircuit_(parsed, todayISO);
  return {
    configured: true, rowsRead: recent.length, latestDate, ageDays, isStale: ageDays > 2,
    latestHealthDate, healthAgeDays, healthMissing: healthAgeDays === null ? true : healthAgeDays >= 2,
    today: todaySignals(todayRow, recent, todayISO, sleep7dRow, circuit),
    yesterdayHrv: yesterdayHrvOf(byDate, recent, todayISO),
    latestMovement: move && moveSteps !== null ? { date: move.date, steps: Math.round(moveSteps), exerciseMin: move.exerciseMin !== null ? Math.round(move.exerciseMin) : null } : null,
    latestHr: hr && hrBpm !== null ? { date: hr.date, value: Math.round(hrBpm) } : null,
    bedtime7d: computeBedtime7d_(parsed, todayISO), circuit, recent, history: parsed.map(toLifeDay)
  };
}

/** Social jetlag = mean sleep midpoint on free mornings (Sat/Sun) minus work mornings (Mon-Fri), in hours. */
function socialJetlagFromMids_(mids: readonly { iso: string; mid: number }[]): Jetlag {
  let fS = 0, fN = 0, wS = 0, wN = 0;
  for (const m of mids) {
    const dow = isoDow_(m.iso);
    if (dow === 0 || dow === 6) { fS += m.mid; fN++; } else { wS += m.mid; wN++; }
  }
  if (fN < 2 || wN < 2) return { hrs: null, freeN: fN, workN: wN };
  return { hrs: Math.round((fS / fN - wS / wN) / 60 * 100) / 100, freeN: fN, workN: wN };
}
/** A night's sleep midpoint (minutes) when onset and wake make a sane night (under 16h). */
function sleepMid(on: number | null, wk: number | null): number | null {
  return on !== null && wk !== null && wk > on && wk - on <= 960 ? (on + wk) / 2 : null;
}

/** v12.8.7: 6-month baseline (last 183 days of the tab): mean RHR, HRV, and social jetlag. */
function parseHealthBaseline_(values: Grid): Baseline | null {
  if (values.length < 3) return null;
  const hdr = headerOf(values);
  const [cD, cOn, cWk, cR, cH] = ['date', 'sleep_onset_at', 'wake_at', 'resting_hr_bpm', 'hrv_sdnn_ms'].map((h) => hdr.indexOf(h)) as [number, number, number, number, number];
  if (cD < 0) return null;
  const rows = values.slice(1).map((row) => ({ iso: normalizeFeedDateIso_(row[cD]), row })).filter((r) => r.iso !== '');
  if (rows.length === 0) return null;
  rows.sort((a, b) => (a.iso < b.iso ? -1 : a.iso > b.iso ? 1 : 0));
  const toIso = rows[rows.length - 1]?.iso ?? '';
  const fromIso = addDaysISO_(toIso, -182);
  const rhr: number[] = [], hrv: number[] = [], mids: { iso: string; mid: number }[] = [];
  for (const { iso, row } of rows.filter((x) => x.iso >= fromIso)) {
    const r = toFiniteNumOrNull_(cellOf(row, cR)), h = toFiniteNumOrNull_(cellOf(row, cH));
    if (r !== null && r > 30 && r < 140) rhr.push(r);
    if (h !== null && h > 0 && h < 250) hrv.push(h);
    const mid = sleepMid(parseBedtimeRelMin_(cellOf(row, cOn)), parseClockMin_(cellOf(row, cWk)));
    if (mid !== null) mids.push({ iso, mid });
  }
  const avg = (xs: number[]): number | null => (xs.length > 0 ? r1(sum(xs) / xs.length) : null);
  return { fromISO: fromIso, toISO: toIso, rhr: avg(rhr), rhrN: rhr.length, hrv: avg(hrv), hrvN: hrv.length, jetlag: socialJetlagFromMids_(mids) };
}

/** Settings tab: the row with the latest effective_from on or before today. */
function parseLifeSettings_(values: Grid, todayISO: string): LifeSettings | null {
  if (values.length < 2) return null;
  const hdr = headerOf(values);
  const c = (name: string): number => hdr.indexOf(name);
  let pick: Cell[] | null = null, pickIso = '';
  for (const row of values.slice(1)) {
    if (row.every((v) => v === '')) continue;
    const iso = c('effective_from') >= 0 ? normalizeFeedDateIso_(row[c('effective_from')]) : '';
    if (iso > todayISO) continue;
    if (!pick || (iso !== '' && iso >= pickIso)) { pick = row; pickIso = firstStr(iso, pickIso); }
  }
  if (!pick) return null;
  const p = pick;
  return {
    effectiveFrom: pickIso,
    wakeTargetMin: parseClockMin_(cellOf(p, c('wake_target_time'))),
    sleepTargetMin: toFiniteNumOrNull_(cellOf(p, c('sleep_target_min'))),
    lateExitMin: parseClockMin_(cellOf(p, c('late_exit_time'))),
    libraryPlanStart: normalizeFeedTimeStr_(cellOf(p, c('library_plan_start'))),
    libraryPlanEnd: normalizeFeedTimeStr_(cellOf(p, c('library_plan_end')))
  };
}

const gridOf = (sh: Sheet, maxRows: number, maxCols: number): Grid =>
  sh.getRange(1, 1, Math.min(sh.getLastRow(), maxRows), Math.min(sh.getLastColumn(), maxCols)).getValues() as Grid;

function readLifeWorkbook(lifeSs: Spreadsheet, todayISO: string): LifeData {
  const feedSheet = lifeSs.getSheetByName('WC27 Feed');
  if (!feedSheet) return { ...emptyLifeData(todayISO, true), error: 'WC27 Feed tab not found' };
  const feedValues = feedSheet.getLastRow() >= 2 && feedSheet.getLastColumn() >= 1 ? gridOf(feedSheet, 1500, 20) : [];
  let rawValues: Grid | null = null, rawError = '';
  try {
    const raw = lifeSs.getSheetByName('Daily Raw');
    if (raw && raw.getLastRow() >= 2 && raw.getLastColumn() >= 4) rawValues = gridOf(raw, 1500, 16);
  } catch (e) {
    rawError = errMsg(e);
    console.error('Daily Raw read error:', rawError);
  }
  const result = parseLifeDataFeedRows_(feedValues, todayISO, rawValues);
  if (rawError !== '') result.rawError = rawError;
  const settings = lifeSs.getSheetByName('Settings');
  if (settings && settings.getLastRow() >= 2) result.settings = parseLifeSettings_(gridOf(settings, 60, 20), todayISO);
  const base = lifeSs.getSheets().find((sh) => /^health baseline/i.test(sh.getName()));
  if (base && base.getLastRow() >= 3) result.baseline = parseHealthBaseline_(gridOf(base, 800, 10));
  return result;
}

/** Cached 3 min per study day; pull-to-refresh (forceFresh) skips the cache so a new ping shows at once. */
function readLifeDataFeed_(todayISO: string, forceFresh: boolean): LifeData {
  const sheetId = prop('LIFE_DATA_SPREADSHEET_ID').trim();
  if (sheetId === '') return emptyLifeData(todayISO, false);
  const cacheKey = 'wc27_life_data_feed_v9_' + todayISO;
  try {
    const cached = forceFresh ? '' : str(cache().get(cacheKey));
    if (cached !== '') return JSON.parse(cached) as LifeData;
    const result = readLifeWorkbook(SpreadsheetApp.openById(sheetId), todayISO);
    if ((result.error ?? '') === '') cache().put(cacheKey, JSON.stringify(result), 180);
    return result;
  } catch (err) {
    return { ...emptyLifeData(todayISO, true), error: errMsg(err) };
  }
}
