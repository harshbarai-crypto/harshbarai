// AFM WC 27 · 21_modes.ts · v13.4.7
// Saved UI modes (today's day mode + the planner scenario) and the weekend mode switch.

const DAY_MODES = ['commute', 'home', 'recovery'] as const;
const SCENARIOS = ['normal', 'backlog', 'nrr'] as const;
type DayModeKind = (typeof DAY_MODES)[number];

/** The option equal to v (trimmed, lower-cased), else undefined. */
function optionOf<T extends string>(v: unknown, opts: readonly T[]): T | undefined {
  const s = str(v).trim().toLowerCase();
  return opts.find((o) => o === s);
}
const isoOrEmpty = (v: unknown): string => (isValidCalendarIso_(v) ? str(v).trim() : '');
function optNum(v: unknown, lo: number, hi: number): number | null {
  if (v === null || v === undefined || v === '') return null;
  const n = Number(v);
  return isFinite(n) ? r2(clamp(n, lo, hi)) : null;
}
const intOf = (v: unknown): number => parseInt(String(v), 10);

function normalizeScenario(sc: Record<string, unknown>) {
  const buffer = Number(sc.bkBufferPct), nrrDays = intOf(sc.nrrDays);
  return {
    mode: optionOf(sc.mode ?? 'normal', SCENARIOS) ?? 'normal',
    bkFromIso: isoOrEmpty(sc.bkFromIso), bkToIso: isoOrEmpty(sc.bkToIso),
    bkBufferPct: isFinite(buffer) ? clamp(Math.round(buffer), 0, 150) : 0,
    bkRatioMode: optionOf(sc.bkRatioMode, ['current', 'equal', 'custom'] as const) ?? 'current',
    bkWdL: optNum(sc.bkWdL, 0, 16), bkSatL: optNum(sc.bkSatL, 0, 16), bkSunL: optNum(sc.bkSunL, 0, 16),
    bkWdR: optNum(sc.bkWdR, 0, 10), bkSatR: optNum(sc.bkSatR, 0, 10), bkSunR: optNum(sc.bkSunR, 0, 10),
    nrrMode: optionOf(sc.nrrMode, ['both', 'lectures', 'revision'] as const) ?? 'both',
    nrrDays: isFinite(nrrDays) ? clamp(nrrDays, 1, 60) : 10,
    bkWtWd: optNum(sc.bkWtWd, 0, 10), bkWtSat: optNum(sc.bkWtSat, 0, 10), bkWtSun: optNum(sc.bkWtSun, 0, 10),
    nrrDateIso: isoOrEmpty(sc.nrrDateIso), nrrTargetPct: optNum(sc.nrrTargetPct, 0, 100),
    updatedAt: str(sc.updatedAt).slice(0, 40)
  };
}

/** Any stored or posted shape -> a valid UiModes. A day mode only counts for the study day it was set on. */
function normalizeUiModes_(raw: unknown, todayISO: string) {
  const src = isObj(raw) ? raw : {};
  const rev = intOf(src.rev);
  return {
    rev: isFinite(rev) && rev >= 0 ? rev : 0,
    dayMode: storedDayMode(src.dayMode, todayISO),
    scenario: normalizeScenario(isObj(src.scenario) ? src.scenario : {})
  };
}

function storedDayMode(dm: unknown, todayISO: string) {
  if (!isObj(dm)) return null;
  const mode = optionOf(dm.mode, DAY_MODES);
  const iso = str(dm.iso).trim();
  return mode !== undefined && isValidCalendarIso_(iso) && iso === todayISO ? { mode, iso } : null;
}
type UiModes = ReturnType<typeof normalizeUiModes_>;

function readUiModes_(todayISO: string): UiModes {
  try {
    return normalizeUiModes_(readJsonProp(subjectKey('UI_MODES_JSON')), todayISO);
  } catch {
    return normalizeUiModes_(null, todayISO);
  }
}

/** The posted day mode: a selection made for an earlier study day (late, after the 1 AM rollover) is ignored. */
function postedDayMode(p: Record<string, unknown>, todayISO: string): { stale: true } | { stale: false; dayMode: UiModes['dayMode'] } {
  const dm = p.dayMode;
  const reqIso = (isObj(dm) && str(dm.iso) !== '' ? str(dm.iso) : firstStr(str(p.dayModeIso), str(p.studyDayISO))).trim();
  if (ISO_RE.test(reqIso) && reqIso !== todayISO) return { stale: true };
  if (dm === null || dm === '' || dm === 'auto') return { stale: false, dayMode: null };
  const s = (isObj(dm) ? str(dm.mode) : String(p.dayMode)).trim().toLowerCase();
  const mode = optionOf(s, DAY_MODES);
  if (mode === undefined) throw new Error('Invalid dayMode: ' + s);
  return { stale: false, dayMode: { mode, iso: todayISO } };
}

function saveUiModes(payload: unknown) {
  if (!isObj(payload)) throw new Error('Invalid mode payload.');
  useSubject_(payload);
  assertClientAuthorized_(payload);
  invalidateAppStateCache_();
  return withScriptLock('Busy saving modes — please retry in a moment.', () => {
    const todayISO = getCurrentStudyDayISO_();
    let existing: UiModes;
    try {
      existing = normalizeUiModes_(readJsonProp(subjectKey('UI_MODES_JSON')), todayISO);
    } catch (e) {
      recordOnEditError_(e, 'saveUiModes');
      throw new Error('Stored UI_MODES_JSON is corrupted (refusing silent overwrite).');
    }
    const next: { rev: number; dayMode: UiModes['dayMode']; scenario: Record<string, unknown> } = { rev: existing.rev + 1, dayMode: existing.dayMode, scenario: { ...existing.scenario } };
    const posted = hasOwn(payload, 'dayMode') ? postedDayMode(payload, todayISO) : null;
    if (posted && !posted.stale) next.dayMode = posted.dayMode;
    const scenario = postedScenario(payload, next.scenario, new Date().toISOString());
    if (scenario) next.scenario = scenario;
    const stale = posted?.stale === true;
    if (stale && !scenario) return { ok: true, todayISO, staleDayModeIgnored: true, uiModes: existing };
    const uiModes = normalizeUiModes_(next, todayISO);
    props().setProperty(subjectKey('UI_MODES_JSON'), JSON.stringify(uiModes));
    invalidateAppStateCache_();
    return { ok: true, todayISO, staleDayModeIgnored: stale, uiModes };
  });
}

/** A posted scenario object merges over the stored one; a bare scenarioMode changes only the mode. null = neither posted. */
function postedScenario(payload: Record<string, unknown>, current: Record<string, unknown>, updatedAt: string): Record<string, unknown> | null {
  const sc = payload.scenario;
  if (hasOwn(payload, 'scenario') && isObj(sc)) return { ...current, ...sc, updatedAt };
  if (!hasOwn(payload, 'scenarioMode')) return null;
  const sm = firstStr(str(payload.scenarioMode), 'normal').trim().toLowerCase();
  if (optionOf(sm, SCENARIOS) === undefined) throw new Error('Invalid scenarioMode: ' + sm);
  return { ...current, mode: sm, updatedAt };
}

// ----- v13.4.0: Day Mode on any day, AFM and FR (was weekend-only, v12.8.21) -----
// Writes Day off? (S) and the overrides (AF:AG) itself, never through onEdit (FR has no onEdit trigger).
//   normal = S, AF, AG blank · off = S 'Y', AF:AG blank · wfh = AF lecture hrs, AG revision hrs, S blank.
//   WFH needs lecHrs on a weekday (presets 7, 10, 12 or custom); on Sat / Sun no hours = the 1-tap WFH (5h) = 5L / 0R.

const DAY_PLAN_MODES = ['normal', 'wfh', 'off'] as const;
const WEEKEND_WFH = { lec: 5, rev: 0 };
const MAX_OVERRIDE_HRS = { lec: 16, rev: 10 };
interface DayModeWrites { ovLec: Cell; ovRev: Cell; dayOff: Cell }

/** setDayMode(payload) or the older setDayMode(targetISO, mode, auth). */
function dayModePayload(a1: unknown, a2: unknown, a3: unknown): Record<string, unknown> {
  if (isObj(a1)) return a1;
  const p: Record<string, unknown> = { targetISO: a1, mode: a2 };
  if (typeof a3 === 'string') p.apiKey = a3;
  else if (isObj(a3)) for (const k of ['apiKey', 'key', 'k']) if (a3[k] !== undefined) p[k] = a3[k];
  return p;
}

/** Posted hours: blank = null; anything else must be a number from 0 to max (2 decimals kept). */
const isBlankPost = (v: unknown): boolean => v === null || v === undefined || (typeof v === 'string' && v.trim() === ''); // a real 0 is not blank

function postedHrs(v: unknown, max: number, what: string): number | null {
  if (isBlankPost(v)) return null;
  const plain = typeof v === 'number' || typeof v === 'string';
  const n = plain ? Number(v) : NaN;
  if (isFinite(n) && n >= 0 && n <= max) return r2(n);
  throw new Error(`Invalid ${what} hours: ${(plain ? String(v) : typeof v).slice(0, 12)} (0 to ${max})`);
}

function dayModeWrites(p: Record<string, unknown>, mode: DayPlanMode, isWeekend: boolean): DayModeWrites {
  if (mode === 'off') return { ovLec: '', ovRev: '', dayOff: 'Y' };
  if (mode === 'normal') return { ovLec: '', ovRev: '', dayOff: '' };
  const lec = postedHrs(p.lecHrs, MAX_OVERRIDE_HRS.lec, 'lecture'), rev = postedHrs(p.revHrs, MAX_OVERRIDE_HRS.rev, 'revision');
  if (lec === null && !isWeekend) throw new Error('WFH on a weekday needs lecture hours (lecHrs).');
  const w = lec === null ? WEEKEND_WFH : { lec, rev: rev ?? 0 };
  if (w.lec + w.rev <= 0) throw new Error('WFH with 0h lectures and 0h revision: use Off (Y) instead.');
  return { ovLec: w.lec, ovRev: w.rev, dayOff: '' };
}

/** AF:AG in one write when they sit side by side (both input cells); S on its own. S, AF, AG when headers are missing. */
function writeDayModeCells(g: DailyGrid, sheetRow: number, w: DayModeWrites): void {
  const colOr = (c: number, dflt: number): number => (c >= 0 ? c : dflt) + 1;
  const lecCol = colOr(g.col.ovLec, 31), revCol = colOr(g.col.ovRev, 32);
  if (revCol === lecCol + 1) {
    g.sheet.getRange(sheetRow, lecCol, 1, 2).setValues([[w.ovLec, w.ovRev]]);
  } else {
    g.sheet.getRange(sheetRow, lecCol).setValue(w.ovLec);
    g.sheet.getRange(sheetRow, revCol).setValue(w.ovRev);
  }
  g.sheet.getRange(sheetRow, colOr(g.col.dayOff, 18)).setValue(w.dayOff);
}

/** Saves the Day Mode and answers with the fresh app state (today's target, pace, scores, forecast), like saveEndOfDay. */
function setDayMode(a1: unknown, a2?: unknown, a3?: unknown) {
  const p = dayModePayload(a1, a2, a3);
  useSubject_(p);
  assertClientAuthorized_(p);
  const mode = optionOf(p.mode, DAY_PLAN_MODES);
  if (mode === undefined) throw new Error('Invalid day mode: ' + str(p.mode).trim().toLowerCase().slice(0, 20));
  const targetISO = firstStr(str(p.targetISO), str(p.iso), getCurrentStudyDayISO_()).trim();
  if (!isValidCalendarIso_(targetISO)) throw new Error('Invalid date: ' + targetISO);
  invalidateAppStateCache_();
  return withScriptLock(null, () => {
    const ss = getSubjectSpreadsheet_();
    const g = readDaily(ss);
    const hit = datedRows(g).find((x) => x.iso === targetISO);
    if (!hit) throw new Error(`No row for ${targetISO} in Daily Plan — add the date row first.`);
    const day = txt(cellAt(hit.row, g.col.day));
    const isWeekend = day !== '' ? dayTypeOf(day) !== 'wd' : !isWeekdayDow(isoDow_(targetISO));
    const w = dayModeWrites(p, mode, isWeekend);
    relockDay_(ss, g, hit, w);
    writeDayModeCells(g, hit.r + 1, w);
    SpreadsheetApp.flush();
    invalidateAppStateCache_();
    const lecHrs = typeof w.ovLec === 'number' ? w.ovLec : null, revHrs = typeof w.ovRev === 'number' ? w.ovRev : null;
    return { ...appStateFor(p, true), dayModeWrite: { ok: true, targetISO, mode, lecHrs, revHrs } };
  });
}
