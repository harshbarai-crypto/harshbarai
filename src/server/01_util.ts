// Small pure helpers: text, numbers, dates. IST dates are 'yyyy-MM-dd' strings everywhere.

const ISO_RE = /^\d{4}-\d{2}-\d{2}$/;
const DAY_NAMES = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

/** String(v || ''): falsy cells (blank, 0, false) read as ''. */
function str(v: unknown): string {
  return Boolean(v) ? String(v) : '';
}
function txt(v: unknown): string {
  return str(v).trim();
}
/** Number(v) || 0 */
function num(v: unknown): number {
  const n = Number(v);
  return Number.isNaN(n) ? 0 : n;
}
function isNum(v: unknown): v is number {
  return typeof v === 'number' && isFinite(v);
}
function numOr<T>(v: unknown, fallback: T): number | T {
  return isNum(v) ? v : fallback;
}
const r1 = (x: number): number => Math.round(x * 10) / 10;
const r2 = (x: number): number => Math.round(x * 100) / 100;
const r3 = (x: number): number => Math.round(x * 1000) / 1000;
const clamp = (x: number, lo: number, hi: number): number => Math.max(lo, Math.min(hi, x));
const sum = (xs: readonly number[]): number => xs.reduce((s, v) => s + v, 0);
const pos = (v: unknown): number => Math.max(0, num(v));
/** The old `String(e && e.message ? e.message : e)`. */
function errMsg(e: unknown): string {
  const m = isObj(e) ? e.message : undefined;
  return Boolean(m) ? String(m) : String(e);
}

/** v11.1.4: stop formula injection (leading = + - @ tab CR gets a quote) and cap length. */
function sanitizeSheetText_(val: string, maxLen?: number): string {
  let s = val;
  if (maxLen !== undefined && maxLen > 0 && s.length > maxLen) s = s.slice(0, maxLen);
  return /^[=+\-@\t\r]/.test(s) ? "'" + s : s;
}

/** Real calendar 'yyyy-MM-dd' (rejects 2026-02-30). */
function isValidCalendarIso_(s: unknown): boolean {
  const str = txt(s);
  if (!ISO_RE.test(str)) return false;
  const [y, m, d] = isoParts(str);
  const dt = new Date(Date.UTC(y, m - 1, d));
  return dt.getUTCFullYear() === y && dt.getUTCMonth() + 1 === m && dt.getUTCDate() === d;
}

/** Google Sheets formula error tokens, so they never coerce to 0 / Planned Off. */
function isSheetErrorVal_(val: unknown): boolean {
  return typeof val === 'string' && /^#(?:N\/A|VALUE!|REF!|DIV\/0!|NAME\?|NUM!|NULL!|ERROR!|LOADING\.\.\.)$/i.test(val.trim());
}

function shortLecCode_(code: unknown): string {
  return str(code).replace(/^Amend_/i, 'A_');
}

function isoParts(iso: string): [number, number, number] {
  const p = iso.split('-').map(Number);
  return [p[0] ?? NaN, p[1] ?? NaN, p[2] ?? NaN];
}
function isoUtc(iso: string): Date {
  const [y, m, d] = isoParts(iso);
  return new Date(Date.UTC(y, m - 1, d));
}
function utcIso(d: Date): string {
  return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}-${String(d.getUTCDate()).padStart(2, '0')}`;
}
function addDaysISO_(iso: string, days: number): string {
  const [y, m, d] = isoParts(iso);
  return utcIso(new Date(Date.UTC(y, m - 1, d + days)));
}
function diffDaysISO_(isoA: string, isoB: string): number {
  return Math.round((isoUtc(isoB).getTime() - isoUtc(isoA).getTime()) / 86400000);
}
function isoDow_(iso: string): number {
  return isoUtc(iso).getUTCDay();
}
const isWeekdayDow = (dow: number): boolean => dow >= 1 && dow <= 5;

function formatDateISO_(d: unknown, tz: string = CONFIG.TZ): string {
  return d instanceof Date ? Utilities.formatDate(d, tz, 'yyyy-MM-dd') : str(d);
}
function formatShortDate_(d: Date, tz: string = CONFIG.TZ): string {
  return Utilities.formatDate(d, tz, 'EEE d MMM');
}
function formatTimestampIST_(d: Date = new Date()): string {
  return Utilities.formatDate(d, CONFIG.TZ, 'yyyy-MM-dd HH:mm:ss');
}
/** 'Mon 7 Dec' */
function formatIsoToShort_(iso: string): string {
  if (!ISO_RE.test(iso)) return iso;
  const d = isoUtc(iso);
  return `${DAY_NAMES[d.getUTCDay()] ?? ''} ${d.getUTCDate()} ${MONTHS[d.getUTCMonth()] ?? ''}`;
}
/** '7 Dec' */
function formatIsoToDayMon_(iso: string): string {
  if (!ISO_RE.test(iso)) return iso;
  const [, m, d] = isoParts(iso);
  return `${d} ${MONTHS[m - 1] ?? ''}`;
}
/** Study day in IST; the day rolls over at 01:00 IST. */
function getCurrentStudyDayISO_(nowMs: number = Date.now()): string {
  return formatDateISO_(new Date(nowMs - CONFIG.ROLLOVER_HOUR_IST * 3600 * 1000));
}

/**
 * Sheet duration cell to hours. Date cells use IST wall time (fixes the 1899-12-30 LMT shift) and keep
 * durations of 24h+ (1899-12-31 = +24h). Text 'H:MM[:SS]' and plain numbers also parse.
 */
function toHours_(val: unknown): number {
  if (val instanceof Date) return dateCellHours(val);
  if (typeof val === 'number') return isFinite(val) && val >= 0 ? val : 0;
  const s = txt(val);
  return clockTextHours(s) ?? (/^\d+(?:\.\d+)?$/.test(s) ? Number(s) : 0);
}
function dateCellHours(val: Date): number {
  const [y, m, d] = isoParts(Utilities.formatDate(val, CONFIG.TZ, 'yyyy-MM-dd'));
  const [hh = 0, mm = 0, ss = 0] = Utilities.formatDate(val, CONFIG.TZ, 'HH:mm:ss').split(':').map(Number);
  const dCnt = y >= 1899 && y <= 1900 ? Math.round((Date.UTC(y, m - 1, d) - Date.UTC(1899, 11, 30)) / 86400000) : 0;
  const extraDays = dCnt > 0 && dCnt <= 31 ? dCnt : 0;
  return extraDays * 24 + hh + mm / 60 + ss / 3600;
}
/** 'H:MM[:SS]' text to hours; null when it is not a clock duration. */
function clockTextHours(s: string): number | null {
  if (!/^\d{1,3}:\d{2}(?::\d{2}(?:\.\d+)?)?$/.test(s)) return null;
  const [h = 0, mi = 0, sec] = s.split(':').map(Number);
  return mi <= 59 && (sec === undefined || sec < 60) ? h + mi / 60 + (sec ?? 0) / 3600 : null;
}

function medianOf(nums: readonly number[]): number | null {
  const a = nums.filter(isNum).sort((x, y) => x - y);
  if (a.length === 0) return null;
  const mid = Math.floor(a.length / 2);
  return a.length % 2 === 1 ? (a[mid] ?? 0) : ((a[mid - 1] ?? 0) + (a[mid] ?? 0)) / 2;
}
function meanOf(nums: readonly (number | null | undefined)[]): number | null {
  const a = nums.filter(isNum);
  return a.length > 0 ? sum(a) / a.length : null;
}

function indexBy<T, K extends string>(items: readonly T[], key: (t: T) => K): Partial<Record<K, T>> {
  const out: Partial<Record<K, T>> = {};
  for (const it of items) out[key(it)] = it;
  return out;
}
/** First non-empty string (the old `a || b || ''`). */
const firstStr = (...xs: (string | null | undefined)[]): string => xs.find((x): x is string => typeof x === 'string' && x !== '') ?? '';
/** 125 -> '2h 5m', 45 -> '45m', 60 -> '1h'. */
function fmtHm(mins: number): string {
  const m = Math.max(0, Math.round(mins));
  const hh = Math.floor(m / 60), mm = m % 60;
  return hh > 0 ? `${hh}h${mm > 0 ? ` ${mm}m` : ''}` : `${mm}m`;
}
const isObj = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null;
const hasOwn = (o: object, k: string): boolean => Object.prototype.hasOwnProperty.call(o, k);
/** Number(v), with 0 and NaN taking the default (the old `Number(v) || d`). */
function numOrDefault(v: unknown, d: number): number {
  const n = Number(v);
  return n === 0 || Number.isNaN(n) ? d : n;
}
