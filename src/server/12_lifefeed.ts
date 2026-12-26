// AFM WC 27 · 12_lifefeed.ts · v13.4.7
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
  libraryArrivalTime: string; steps: number | null; exerciseMin: number | null;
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
interface Baseline { fromISO: string; toISO: string; rhr: number | null; hrv: number | null; jetlag: Jetlag }
type DatedValue = { date: string; value: number } | null;

interface LifeData {
  configured: boolean; ageDays: number | null; isStale: boolean; latestHealthDate?: string; healthMissing?: boolean;
  today: ReturnType<typeof todaySignals> | null;
  yesterdayHrv: { date: string; value: number; isFallbackDate: boolean } | null;
  latestMovement: { date: string; steps: number; exerciseMin: number | null } | null;
  latestHr: DatedValue; bedtime7d: ReturnType<typeof computeBedtime7d_>; circuit: ReturnType<typeof latestCircuit_>;
  recent: FeedRow[]; history?: LifeDay[]; settings?: LifeSettings | null; baseline?: Baseline | null;
  analysis?: AnalysisDay[]; // v13.0.0 Commute tab; server only, like history
  error?: string; rawError?: string; analysisError?: string;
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
  if (val instanceof Date) return isNaN(val.getTime()) ? '' : Utilities.formatDate(val, CONFIG.TZ, 'HH:mm');
  if (val === null || val === undefined) return '';
  const s = String(val).trim();
  if (s === '' || isSheetErrorToken_(s)) return '';
  return zonedClock(s) ?? plainClock(s);
}
/** '2026-05-01T21:05:00+05:30' -> IST 'HH:mm' ('' when invalid); null when the text has no zone. */
function zonedClock(s: string): string | null {
  const z = /^(\d{4}-\d{2}-\d{2})[T\s](\d{2}):(\d{2})(?::(\d{2})(?:\.\d+)?)?(?:Z|[+-]\d{2}:?\d{2})$/i.exec(s);
  if (!z) return null;
  const ok = normalizeFeedDateIso_(z[1]) !== '' && Number(z[2]) <= 23 && Number(z[3]) <= 59 && Number(z[4] ?? 0) <= 59;
  const dt = new Date(s.replace(' ', 'T'));
  return ok && !isNaN(dt.getTime()) ? Utilities.formatDate(dt, CONFIG.TZ, 'HH:mm') : '';
}
/** '[yyyy-MM-dd ]h:mm[:ss][ AM|PM]' -> 'HH:mm', else ''. */
function plainClock(s: string): string {
  const m = /^(?:(\d{4}-\d{2}-\d{2})[T\s])?(\d{1,2}):(\d{2})(?::(\d{2})(?:\.\d+)?)?\s*(AM|PM)?$/i.exec(s);
  if (!m || (m[1] !== undefined && normalizeFeedDateIso_(m[1]) === '') || Number(m[4] ?? 0) > 59) return '';
  const h = hour24(Number(m[2]), str(m[5]).toUpperCase());
  const mm = Number(m[3]);
  return h === null || h > 23 || mm > 59 ? '' : `${String(h).padStart(2, '0')}:${String(mm).padStart(2, '0')}`;
}
function hour24(h: number, ap: string): number | null {
  if (ap === '') return h;
  if (h < 1 || h > 12) return null;
  if (ap === 'PM' && h < 12) return h + 12;
  return ap === 'AM' && h === 12 ? 0 : h;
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
  const base = { windowDays, n, missingNights: Math.max(0, windowDays - n) };
  if (n === 0) return { ...base, medianLabel: '', swingMin: null, lateCount: 0, latePct: 0, isDrifting: false };
  const mid = Math.floor(n / 2);
  const medianRelMin = n % 2 === 1 ? (vals[mid] ?? 0) : Math.round(((vals[mid - 1] ?? 0) + (vals[mid] ?? 0)) / 2);
  const mean = sum(vals) / n;
  const variance = n > 1 ? vals.reduce((s, v) => s + Math.pow(v - mean, 2), 0) / n : 0;
  const swingMin = Math.round(Math.sqrt(variance));
  const lateCount = vals.filter((v) => v >= 0).length;
  const latePct = Math.round((lateCount / n) * 100);
  return {
    ...base, medianLabel: formatRelMinClock_(medianRelMin), swingMin, lateCount, latePct,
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

const NO_RAW: RawDay = {
  bedtimeRelMin: null, bedtimeLabel: '', wakeMin: null, wakeLabel: '', rawSleepMin: null, homeDepartureTime: '', libraryArrivalTime: '',
  officeArrivalTime: '', officeDepartureTime: '', libraryDepartureTime: '', homeArrivalTime: '', trainLeaveTime: '',
  phonePrevMin: null, steps: null, restingHrBpm: null, hrvSdnnMs: null
};

/** WC27 Feed values win; Daily Raw fills the gaps. feed = null for a Daily-Raw-only day. */
function feedRow(iso: string, raw: RawDay | null, feed: Record<string, Cell | undefined> | null): FeedRow {
  const rw = raw ?? NO_RAW;
  const cell = (k: string): Cell | undefined => feed?.[k];
  const n = (k: string): number | null => toFiniteNumOrNull_(cell(k));
  const screenPrev = n('screenPrev');
  return {
    date: iso,
    sleepMin: n('sleep') ?? rw.rawSleepMin,
    sleep7dAvgMin: n('sleep7d'),
    screenTimeMin: screenPrev ?? n('appOnDate'),
    ...(feed ? { screenTimeDate: screenPrev !== null ? addDaysISO_(iso, -1) : iso } : {}),
    libraryArrivalTime: firstStr(normalizeFeedTimeStr_(cell('libArr')), rw.libraryArrivalTime),
    steps: n('steps') ?? rw.steps,
    exerciseMin: n('exMin'),
    restingHrBpm: n('rhr') ?? rw.restingHrBpm,
    hrvSdnnMs: n('hrv') ?? rw.hrvSdnnMs,
    homeDepartureTime: rw.homeDepartureTime,
    officeArrivalTime: rw.officeArrivalTime,
    officeDepartureTime: firstStr(normalizeFeedTimeStr_(cell('offDep')), rw.officeDepartureTime),
    isLateOfficeExit: toBoolOrNull_(cell('lateExit')),
    bedtimeRelMin: rw.bedtimeRelMin, bedtimeLabel: rw.bedtimeLabel,
    wakeMin: rw.wakeMin, wakeLabel: rw.wakeLabel,
    libraryDepartureTime: rw.libraryDepartureTime, homeArrivalTime: rw.homeArrivalTime,
    trainLeaveTime: rw.trainLeaveTime, phonePrevMin: rw.phonePrevMin,
    circuitStatus: toCircuitStatus_(cell('circuit')), rhrDelta28d: n('rhrDelta28'), hrvLnZ28d: n('hrvLnZ28')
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
  libArr: ['library_arrival_time'], appOnDate: ['app_minutes_on_date'], steps: ['steps'],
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
    configured, ageDays: null, isStale: configured, today: null, yesterdayHrv: null,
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

const roundOrNull = (v: number | null | undefined): number | null => (isNum(v) ? Math.round(v) : null);

function todaySignals(byDate: Record<string, FeedRow | undefined>, recent: FeedRow[], todayISO: string, circuit: LifeData['circuit']) {
  const t = byDate[todayISO] ?? feedRow(todayISO, null, null);
  const sleep7dRow = [byDate[todayISO], byDate[addDaysISO_(todayISO, -1)]].find((r) => r !== undefined && r.sleep7dAvgMin !== null);
  const latest = [...recent].reverse();
  const fresh = (r: FeedRow): boolean => feedAge(todayISO, r.date) <= 2;
  const screen = latest.find((r) => r.screenTimeMin !== null && fresh(r));
  const lib = latest.find((r) => r.libraryArrivalTime !== '' && fresh(r));
  return {
    date: todayISO, sleepMin: roundOrNull(t.sleepMin), sleep7dAvgMin: roundOrNull(sleep7dRow?.sleep7dAvgMin),
    screenTimeMin: roundOrNull(screen?.screenTimeMin), screenTimeDate: screen ? screen.screenTimeDate ?? screen.date : '',
    libraryArrivalTime: lib?.libraryArrivalTime ?? '',
    todayLibraryArrivalTime: t.libraryArrivalTime, todayHomeDepartureTime: t.homeDepartureTime,
    todayOfficeArrivalTime: t.officeArrivalTime, todayOfficeDepartureTime: t.officeDepartureTime,
    todaySteps: roundOrNull(t.steps),
    wakeMin: t.wakeMin, wakeLabel: t.wakeLabel, circuit
  };
}

function yesterdayHrvOf(byDate: Record<string, FeedRow | undefined>, recent: FeedRow[], todayISO: string): LifeData['yesterdayHrv'] {
  const yestISO = addDaysISO_(todayISO, -1);
  const y = byDate[yestISO];
  if (y && y.hrvSdnnMs !== null) return { date: yestISO, value: r1(y.hrvSdnnMs), isFallbackDate: false };
  const prior = [...recent].reverse().find((r) => r.hrvSdnnMs !== null && r.date < todayISO);
  return prior && prior.hrvSdnnMs !== null && feedAge(todayISO, prior.date) <= 3
    ? { date: prior.date, value: r1(prior.hrvSdnnMs), isFallbackDate: true }
    : null;
}

function parseLifeDataFeedRows_(values: Grid, todayISO: string, rawValues: Grid | null): LifeData {
  const rawByDate = parseRawDays(rawValues, todayISO);
  const byDate = parseFeedDays(values, todayISO, rawByDate);
  for (const [iso, raw] of Object.entries(rawByDate)) if (raw && !byDate[iso]) byDate[iso] = feedRow(iso, raw, null);
  const parsed = Object.values(byDate).filter((r): r is FeedRow => r !== undefined).sort((a, b) => (a.date < b.date ? -1 : 1));
  if (parsed.length === 0) return emptyLifeData(todayISO, true);

  const recent = parsed.slice(-14).map(({ libraryDepartureTime: _a, homeArrivalTime: _b, phonePrevMin: _c, trainLeaveTime: _d, ...rest }) => rest);
  const ageDays = feedAge(todayISO, recent[recent.length - 1]?.date ?? '');
  const latest = [...recent].reverse();
  const circuit = latestCircuit_(parsed, todayISO);
  return {
    configured: true, ageDays, isStale: ageDays > 2, ...healthFreshness(parsed, todayISO),
    today: todaySignals(byDate, recent, todayISO, circuit),
    yesterdayHrv: yesterdayHrvOf(byDate, recent, todayISO),
    latestMovement: latestMovementOf(latest), latestHr: latestHrOf(latest),
    bedtime7d: computeBedtime7d_(parsed, todayISO), circuit, recent, history: parsed.map(toLifeDay)
  };
}

/** The newest day with any health reading; missing when none or 2+ days old. */
function healthFreshness(parsed: readonly FeedRow[], todayISO: string): { latestHealthDate: string; healthMissing: boolean } {
  const health = [...parsed].reverse().find((r) => [r.sleepMin, r.wakeMin, r.steps, r.restingHrBpm, r.hrvSdnnMs].some((v) => v !== null));
  return { latestHealthDate: health?.date ?? '', healthMissing: health ? feedAge(todayISO, health.date) >= 2 : true };
}

function latestMovementOf(latest: readonly FeedRow[]): LifeData['latestMovement'] {
  const move = latest.find((r) => r.steps !== null);
  if (move?.steps === undefined || move.steps === null) return null;
  return { date: move.date, steps: Math.round(move.steps), exerciseMin: roundOrNull(move.exerciseMin) };
}

function latestHrOf(latest: readonly FeedRow[]): LifeData['latestHr'] {
  const hr = latest.find((r) => r.restingHrBpm !== null);
  if (hr?.restingHrBpm === undefined || hr.restingHrBpm === null) return null;
  return { date: hr.date, value: Math.round(hr.restingHrBpm) };
}

const gridOf = (sh: Sheet, maxRows: number, maxCols: number): Grid =>
  sh.getRange(1, 1, Math.min(sh.getLastRow(), maxRows), Math.min(sh.getLastColumn(), maxCols)).getValues() as Grid;

function readLifeWorkbook(lifeSs: Spreadsheet, todayISO: string): LifeData {
  const feedSheet = lifeSs.getSheetByName('WC27 Feed');
  if (!feedSheet) return { ...emptyLifeData(todayISO, true), error: 'WC27 Feed tab not found' };
  const feedValues = feedSheet.getLastRow() >= 2 && feedSheet.getLastColumn() >= 1 ? gridOf(feedSheet, 1500, 20) : [];
  const raw = readDailyRaw(lifeSs);
  const result = parseLifeDataFeedRows_(feedValues, todayISO, raw.values);
  if (raw.error !== '') result.rawError = raw.error;
  const settings = lifeSs.getSheetByName('Settings');
  if (settings && settings.getLastRow() >= 2) result.settings = parseLifeSettings_(gridOf(settings, 60, 20), todayISO);
  const base = lifeSs.getSheets().find((sh) => /^health baseline/i.test(sh.getName()));
  if (base && base.getLastRow() >= 3) result.baseline = parseHealthBaseline_(gridOf(base, 800, 10));
  const analysis = readAnalysis_(lifeSs, todayISO);
  result.analysis = analysis.days;
  if (analysis.error !== '') result.analysisError = analysis.error;
  return result;
}

/** The Daily Raw tab is optional; a read error is kept and shown, never thrown. */
function readDailyRaw(lifeSs: Spreadsheet): { values: Grid | null; error: string } {
  try {
    const raw = lifeSs.getSheetByName('Daily Raw');
    return { values: raw && raw.getLastRow() >= 2 && raw.getLastColumn() >= 4 ? gridOf(raw, 1500, 16) : null, error: '' };
  } catch (e) {
    const error = errMsg(e);
    console.error('Daily Raw read error:', error);
    return { values: null, error };
  }
}

/** Cached 3 min per study day; pull-to-refresh (forceFresh) skips the cache so a new ping shows at once. */
function readLifeDataFeed_(todayISO: string, forceFresh: boolean): LifeData {
  const sheetId = prop('LIFE_DATA_SPREADSHEET_ID').trim();
  if (sheetId === '') return emptyLifeData(todayISO, false);
  const cacheKey = 'wc27_life_data_feed_v10_' + todayISO; // v10: + Analysis rows
  try {
    const cached = forceFresh ? '' : str(cache().get(cacheKey));
    if (cached !== '') return JSON.parse(cached) as LifeData;
    const result = readLifeWorkbook(SpreadsheetApp.openById(sheetId), todayISO);
    if ((result.error ?? '') === '') cachePutSafe_(cacheKey, JSON.stringify(result), 180);
    return result;
  } catch (err) {
    return { ...emptyLifeData(todayISO, true), error: errMsg(err) };
  }
}
