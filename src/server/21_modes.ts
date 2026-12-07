// Saved UI modes (today's day mode + the planner scenario), the personal experiment, and the weekend mode switch.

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
    return normalizeUiModes_(readJsonProp('UI_MODES_JSON'), todayISO);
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
  assertClientAuthorized_(payload);
  invalidateAppStateCache_();
  return withScriptLock('Busy saving modes — please retry in a moment.', () => {
    const todayISO = getCurrentStudyDayISO_();
    let existing: UiModes;
    try {
      existing = normalizeUiModes_(readJsonProp('UI_MODES_JSON'), todayISO);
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
    props().setProperty('UI_MODES_JSON', JSON.stringify(uiModes));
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

// ----- Personal experiment (one at a time, Script Property ACTIVE_EXPERIMENT_JSON) -----

function readActiveExperiment_(): Experiment | null {
  try {
    const p = readJsonProp('ACTIVE_EXPERIMENT_JSON');
    if (!isObj(p) || str(p.startISO) === '') return null;
    return {
      id: firstStr(str(p.id), 'exp_1'), name: firstStr(str(p.name), 'Personal Experiment'), startISO: str(p.startISO),
      windowDays: numOrDefault(p.windowDays, 14), dayFilter: toDayFilter(p.dayFilter)
    };
  } catch {
    return null;
  }
}

function saveExperiment(payload: unknown) {
  if (!isObj(payload)) throw new Error('Invalid experiment payload.');
  assertClientAuthorized_(payload);
  invalidateAppStateCache_();
  const name = str(payload.name).trim().slice(0, 80);
  const startISO = str(payload.startISO).trim();
  if (name === '') throw new Error('Experiment name is required.');
  if (!isValidCalendarIso_(startISO)) throw new Error('Valid start date (YYYY-MM-DD) is required.');
  const exp: Experiment = {
    id: firstStr(str(payload.id), 'exp_' + String(Date.now())), name, startISO,
    windowDays: clamp(numOrDefault(payload.windowDays, 14), 3, 30), dayFilter: toDayFilter(payload.dayFilter)
  };
  withScriptLock('Busy saving experiment — please retry.', () => props().setProperty('ACTIVE_EXPERIMENT_JSON', JSON.stringify(exp)));
  return getAppState(payload);
}

function clearExperiment(payload: unknown) {
  assertClientAuthorized_(payload);
  invalidateAppStateCache_();
  withScriptLock('Busy clearing experiment — please retry.', () => props().deleteProperty('ACTIVE_EXPERIMENT_JSON'));
  return getAppState(payload);
}

// ----- v12.8.21: 1-tap weekend mode (Sat/Sun rows): wfh = override 5h lectures / 0h revision; off = Day off Y -----

const WEEKEND_WRITES: Record<WeekendMode, { ovLec: Cell; ovRev: Cell; dayOff: Cell }> = {
  wfh: { ovLec: 5, ovRev: 0, dayOff: '' }, off: { ovLec: '', ovRev: '', dayOff: 'Y' }, normal: { ovLec: '', ovRev: '', dayOff: '' }
};

/** setDayMode(payload) or the older setDayMode(targetISO, mode, auth). */
function weekendPayload(a1: unknown, a2: unknown, a3: unknown): Record<string, unknown> {
  if (isObj(a1)) return a1;
  const p: Record<string, unknown> = { targetISO: a1, mode: a2 };
  if (typeof a3 === 'string') p.apiKey = a3;
  else if (isObj(a3)) for (const k of ['apiKey', 'key', 'k']) if (a3[k] !== undefined) p[k] = a3[k];
  return p;
}

function setDayMode(a1: unknown, a2?: unknown, a3?: unknown) {
  const p = weekendPayload(a1, a2, a3);
  assertClientAuthorized_(p);
  const mode = optionOf(p.mode, ['normal', 'wfh', 'off'] as const);
  if (mode === undefined) throw new Error('Invalid weekend mode: ' + str(p.mode).trim().toLowerCase());
  const targetISO = firstStr(str(p.targetISO), str(p.iso), getCurrentStudyDayISO_()).trim();
  if (!isValidCalendarIso_(targetISO)) throw new Error('Invalid date: ' + targetISO);
  const notWeekend = 'Weekend mode switch only applies to Saturday or Sunday rows.';
  if (isWeekdayDow(isoDow_(targetISO))) throw new Error(notWeekend);
  invalidateAppStateCache_();
  return withScriptLock(null, () => {
    const g = readDaily(getAfmSpreadsheet_());
    const hit = datedRows(g).find((x) => x.iso === targetISO);
    if (!hit) throw new Error(`No row for ${targetISO} in Daily Plan — add the date row first.`);
    const day = txt(cellAt(hit.row, g.col.day)).toLowerCase();
    if (day !== '' && !day.startsWith('sat') && !day.startsWith('sun')) throw new Error(notWeekend);
    const w = WEEKEND_WRITES[mode];
    const colOr = (c: number, dflt: number): number => (c >= 0 ? c : dflt) + 1; // S, AF, AG when headers are missing
    g.sheet.getRange(hit.r + 1, colOr(g.col.ovLec, 31)).setValue(w.ovLec);
    g.sheet.getRange(hit.r + 1, colOr(g.col.ovRev, 32)).setValue(w.ovRev);
    g.sheet.getRange(hit.r + 1, colOr(g.col.dayOff, 18)).setValue(w.dayOff);
    SpreadsheetApp.flush();
    invalidateAppStateCache_();
    return { ok: true, targetISO, mode };
  });
}
