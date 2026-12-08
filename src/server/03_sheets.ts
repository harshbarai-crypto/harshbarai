// AFM WC 27 · 03_sheets.ts · v13.0.0
// Reading the workbook: header lookup, the Daily Plan grid, the Summary plan and the Lectures list.

type ColMap = Record<string, number>;

/** First row (of the top 15) holding a cell equal to header, else row 0. */
function findHeaderRow_(values: Grid, header: string): number {
  const target = header.toLowerCase();
  const r = values.slice(0, 15).findIndex((row) => row.some((c) => txt(c).toLowerCase() === target));
  return Math.max(0, r);
}

function buildColMap_(headerRow: readonly Cell[] | undefined): ColMap {
  const map: ColMap = {};
  (headerRow ?? []).forEach((h, idx) => {
    const key = txt(h).toLowerCase();
    if (key !== '') map[key] = idx;
  });
  return map;
}

/** Per candidate: exact header, else the first header containing it. */
function findCol_(cols: ColMap, candidates: readonly string[]): number {
  for (const cand of candidates) {
    const exact = cols[cand];
    if (exact !== undefined) return exact;
    const key = Object.keys(cols).find((k) => k.includes(cand));
    if (key !== undefined) return cols[key] ?? -1;
  }
  return -1;
}

const DAILY_COLS = {
  date: ['date'], day: ['day'], lecHrs: ['lecture hrs'], revHrs: ['revision hrs'], done: ['done?'], notes: ['notes'],
  stopLec: ['stopped at: lecture'], stopTime: ['stopped at: time'], ahead: ['ahead'], planPos: ['plan position'],
  startPos: ['start pos'], dayOff: ['day off'], revTill: ['revised till'], testHrs: ['test hrs'],
  lockLec: ['locked lecture'], lockRev: ['locked revision'], ovLec: ['override lecture'], ovRev: ['override revision']
} as const;
type DailyCol = keyof typeof DAILY_COLS;

interface DailyLayout { vals: Grid; hdr: number; col: Record<DailyCol, number> }
interface DailyGrid extends DailyLayout { sheet: Sheet; width: number }
interface DailyRowRef { r: number; iso: string; row: Cell[] }

function dailyLayout(vals: Grid): DailyLayout {
  const hdr = findHeaderRow_(vals, 'Date');
  const cols = buildColMap_(vals[hdr]);
  const col = {} as Record<DailyCol, number>;
  for (const k of Object.keys(DAILY_COLS) as DailyCol[]) col[k] = findCol_(cols, DAILY_COLS[k]);
  return { vals, hdr, col };
}

function readDaily(ss: Spreadsheet): DailyGrid {
  const sheet = getSheet_(ss, SHEETS.DAILY);
  const rows = Math.min(sheet.getLastRow(), CONFIG.MAX_DAILY_ROWS);
  const width = Math.min(sheet.getLastColumn(), 36);
  return { ...dailyLayout(sheet.getRange(1, 1, rows, width).getValues() as Grid), sheet, width };
}

/** Rows below the header whose Date cell is a real date. r is the 0-based index (sheet row = r + 1). */
function datedRows(g: DailyLayout): DailyRowRef[] {
  const out: DailyRowRef[] = [];
  for (let r = g.hdr + 1; r < g.vals.length; r++) {
    const row = g.vals[r] ?? [];
    const d = row[g.col.date];
    if (d instanceof Date) out.push({ r, iso: formatDateISO_(d), row });
  }
  return out;
}

const cellAt = (row: readonly Cell[], c: number): Cell | undefined => (c >= 0 ? row[c] : undefined);
const isY = (v: unknown): boolean => txt(v).toUpperCase() === 'Y';
const numCell = (v: unknown): number | null => (typeof v === 'number' ? v : null);
const blankAsEmpty = (v: Cell | undefined): Cell => (v === '' || v === undefined ? '' : v);

function dayTypeOf(dayText: string): DayType {
  const s = dayText.trim().toLowerCase();
  if (s.startsWith('sat')) return 'sat';
  return s.startsWith('sun') ? 'sun' : 'wd';
}

const RATE_KEYS = ['wdLec', 'satLec', 'sunLec', 'wdRev', 'satRev', 'sunRev'] as const;
type Rates = Pick<PlanConfig, (typeof RATE_KEYS)[number]>;
function rateFor(rates: Rates, dt: DayType): { lec: number; rev: number } {
  return { lec: rates[`${dt}Lec`], rev: rates[`${dt}Rev`] };
}

const PLAN_LABELS: readonly [string, keyof PlanConfig][] = [
  ['weekday lecture', 'wdLec'], ['saturday lecture', 'satLec'], ['sunday lecture', 'sunLec'],
  ['weekday revision', 'wdRev'], ['saturday revision', 'satRev'], ['sunday revision', 'sunRev'],
  ['new hours apply', 'newHoursFromISO'], ['hard deadline', 'deadlineISO'], ['revision deadline', 'revDeadlineISO']
];

/** Summary tab rows (label, value) over the defaults. The revision deadline is never before the lecture one. */
function parsePlanConfig_(summaryRows: Grid): PlanConfig {
  const cfg: PlanConfig = { ...CONFIG.DEFAULT_PLAN };
  for (const row of summaryRows) {
    if (row.length < 2) continue;
    const lbl = txt(row[0]).toLowerCase();
    const val = row[1];
    const hit = PLAN_LABELS.find(([label]) => lbl.includes(label));
    if (!hit) continue;
    const key = hit[1];
    if (key.endsWith('ISO')) {
      const iso = isoCell(val);
      if (iso !== null) (cfg as unknown as Record<string, string>)[key] = iso;
    } else if (typeof val === 'number' && !isNaN(val)) {
      (cfg as unknown as Record<string, number>)[key] = val;
    }
  }
  if (cfg.revDeadlineISO === '' || cfg.revDeadlineISO < cfg.deadlineISO) cfg.revDeadlineISO = cfg.deadlineISO;
  return cfg;
}

/** A Date cell or 'yyyy-MM-dd…' text as 'yyyy-MM-dd'; anything else is null. */
function isoCell(val: Cell | undefined): string | null {
  if (val instanceof Date) return formatDateISO_(val);
  return typeof val === 'string' && /^\d{4}-\d{2}-\d{2}/.test(val.trim()) ? val.trim().slice(0, 10) : null;
}

function readSummary(ss: Spreadsheet): { sheet: Sheet; plan: PlanConfig } {
  const sheet = getSheet_(ss, SHEETS.SUMMARY);
  return { sheet, plan: parsePlanConfig_(sheet.getRange(1, 1, Math.min(sheet.getLastRow(), 15), 2).getValues() as Grid) };
}

/** Long names are cut at a whole word with '…' (v12.8.1). */
function shortLabel(full: string): string {
  if (full.length <= 72) return full;
  const cut = full.slice(0, 71);
  const sp = cut.lastIndexOf(' ');
  return (sp > 40 ? cut.slice(0, sp) : cut).replace(/[\s,;:·–-]+$/, '') + '…';
}

function parseLectures_(lecVals: Grid): Lecture[] {
  if (lecVals.length === 0) return [];
  const hdr = findHeaderRow_(lecVals, 'Lecture');
  const cols = buildColMap_(lecVals[hdr]);
  const c = {
    code: findCol_(cols, ['lecture']), topic: findCol_(cols, ['topic']), concepts: findCol_(cols, ['concepts']),
    dur: findCol_(cols, ['time @ speed', 'duration']), cum: findCol_(cols, ['cum. start'])
  };
  const lectures: Lecture[] = [];
  let runningHrs = 0;
  for (const row of lecVals.slice(hdr + 1)) {
    const code = txt(row[c.code]);
    if (code === '' || code.toUpperCase() === 'TOTAL') continue;
    const durHrs = toHours_(row[c.dur]);
    const cumStart = numCell(cellAt(row, c.cum)) ?? runningHrs;
    const concepts = txt(cellAt(row, c.concepts));
    const label = shortLabel(firstStr(concepts, txt(row[c.topic])));
    const item = { code, topic: concepts !== '' ? '' : label, concepts: concepts !== '' ? label : '', startHrs: r3(cumStart), durHrs: r3(durHrs), endHrs: r3(cumStart + durHrs) };
    lectures.push(item);
    runningHrs = item.endHrs;
  }
  return lectures;
}
