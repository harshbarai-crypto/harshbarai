// AFM WC 27 · 23_state.ts · v13.4.7
// App state: read the workbook once, compute every view, cache for 3 min. Friends (no PIN) get a whitelisted copy.

function readHealthMeta_() {
  let handlers: string[] = [];
  try {
    handlers = ScriptApp.getProjectTriggers().map((t) => t.getHandlerFunction());
  } catch {
    handlers = []; // no trigger scope in this context
  }
  const raw = prop(subjectKey('LAST_ONEDIT_ERROR')).trim();
  let lastOnEditError: unknown = null;
  if (raw !== '') {
    try {
      lastOnEditError = JSON.parse(raw) as unknown;
    } catch {
      lastOnEditError = { ts: '', message: raw };
    }
  }
  return {
    version: CONFIG.VERSION, lastOnEditError,
    autoCloseInstalled: handlers.some((f) => f === 'autoCloseDay' || f === 'autoCloseDay_'),
    weeklyBackupInstalled: handlers.some((f) => f === 'weeklyBackupCsv' || f === 'weeklyBackupCsv_'),
    lastBackupISO: prop(subjectKey('LAST_BACKUP_ISO')), lastAutoCloseTs: prop(subjectKey('LAST_AUTOCLOSE_TS'))
  };
}

/** Cached 6 h. An edit in the AFM sheet clears it (onEdit); FR's sheet can't, so building FR's app state re-reads its list. */
function readLectures_(ss: Spreadsheet, forAppState = false): Lecture[] {
  try {
    const cached = JSON.parse(firstStr(cache().get(subjectKey(CONFIG.CACHE_KEY_LECS)), 'null')) as Lecture[] | null;
    if (cached && cached.length > 0 && !(forAppState && SUBJECT_.id === 'FR')) return cached;
  } catch {
    // a broken cache entry is re-read below
  }
  const sheet = getSheet_(ss, SHEETS.LECTURES);
  const rows = Math.min(sheet.getLastRow(), CONFIG.MAX_LECTURE_ROWS), cols = Math.min(sheet.getLastColumn(), 14);
  const lectures = parseLectures_(rows > 0 && cols > 0 ? (sheet.getRange(1, 1, rows, cols).getValues() as Grid) : []);
  const json = JSON.stringify(lectures);
  if (json.length < 95000) cachePutSafe_(subjectKey(CONFIG.CACHE_KEY_LECS), json, 21600);
  return lectures;
}

function readSheetData_(ss: Spreadsheet, forceFresh = false) {
  const readAt = Date.now(), todayISO = getCurrentStudyDayISO_();
  let plan: PlanConfig = { ...CONFIG.DEFAULT_PLAN };
  try {
    plan = readSummary(ss).plan;
    noteRates_(plan, todayISO);
  } catch (e) {
    recordOnEditError_(e, 'readSheetData Summary');
  }
  const lectures = readLectures_(ss, true);
  return {
    readAt, plan, lectures, dailyVals: readDaily(ss).vals, healthMeta: readHealthMeta_(),
    uiModes: readUiModes_(todayISO),
    // v12.8.14: pull-to-refresh also skips the Life Data cache, so a new office / home ping shows at once
    lifeData: readLifeDataFeed_(todayISO, forceFresh)
  };
}
type SheetData = ReturnType<typeof readSheetData_>;

function lastOnEditWarning(err: unknown): Warning | null {
  if (!isObj(err) || !Boolean(err.message)) return null;
  const src = str(err.source), ts = str(err.ts);
  return { code: 'onedit_error', message: `${src !== '' ? src + ' ' : ''}lock error${ts !== '' ? ` (${ts})` : ''}: ${str(err.message)}` };
}

function computeAppState_(raw: SheetData, todayISO: string) {
  const { plan, lectures, lifeData: life } = raw;
  const { facts, guardrails, match, stats, quant, v1146 } = computePipeline(raw, todayISO);
  const lifeTab = safeLifeTab(facts, life, todayISO);
  const worm = safeWorm(facts, stats.goal, todayISO);
  const commuteAnalysis = safeCommute_(facts, life, todayISO);
  const { history: _fullHistory, analysis: _analysis, ...lifeData } = life; // full history + Analysis rows stay on the server
  const warn = lastOnEditWarning(raw.healthMeta.lastOnEditError);
  if (warn) facts.warnings.push(warn);
  const tv = todayView(facts, todayISO);
  return {
    ...(SUBJECT_.id === 'AFM' ? {} : { subject: SUBJECT_.id }), // no subject = AFM, so AFM's reply is unchanged
    version: CONFIG.VERSION, todayISO, readAt: raw.readAt, // when the Sheets were read: tells the page which of two replies is newer
    deadlineISO: firstStr(plan.deadlineISO, CONFIG.DEADLINE_ISO), revDeadlineISO: firstStr(plan.revDeadlineISO, CONFIG.REV_DEADLINE_ISO), planConfig: plan,
    config: { version: CONFIG.VERSION, revRatio: CONFIG.REV_RATIO, plan, defaultMainSyllabusHrs: SUBJECT_.defaultMainHrs },
    outOfPlanRange: facts.outOfPlanRange, warnings: facts.warnings, health: raw.healthMeta,
    todayLabel: tv.label, todayDayShort: tv.dayShort,
    todaySheetRow: facts.todayRowIdx, todayTargetMins: facts.todayTargetMins, todayWatchedMins: facts.todayWatchedMins,
    todayRevDoneMins: facts.todayRevDoneMins, todayRevTargetMins: facts.todayRevTargetMins,
    todayDone: tv.done, todayIsRain: tv.isRain, todayIsPlannedOff: tv.isPlannedOff,
    todayWeekendMode: tv.weekendMode, todayDayMode: tv.dayPlan.mode, todayOverride: { lecHrs: tv.dayPlan.lecHrs, revHrs: tv.dayPlan.revHrs },
    todayStopLec: tv.stopLec, todayStopTimeHrs: tv.stopTimeHrs,
    todayRevTill: tv.revTill, latestStopLec: facts.latestStopLec, latestStopTimeHrs: facts.latestStopTimeHrs,
    prevRevLectureHrs: r2(facts.prevRevLectureHrs), todayNotes: tv.notes,
    todayStartPos: tv.startPos,
    offDates: facts.offDates, testDates: facts.testDates, basePrevCumHrs: facts.basePrevCumHrs,
    overall: overallOf(facts, match), liveMatch: liveMatchOf(facts, match),
    studyStats: { ...stats, worm, perfTier: quant.forecastLabel }, quantStats: quant,
    coachCards: computeCoach_({ facts, stats, q: quant, life, g: guardrails, v: v1146 }), v1146,
    lifeData, life: lifeTab, commuteAnalysis, disciplineIndex: computeDisciplineIndex_(facts, todayISO), guardrails, uiModes: raw.uiModes,
    fixtures: facts.chapters, lectures
  };
}

/** The maths, in dependency order. */
function computePipeline(raw: SheetData, todayISO: string) {
  const { plan, lifeData: life } = raw;
  const facts = buildDailyFacts_(raw.lectures, raw.dailyVals, todayISO, plan);
  applyOfficeFairTargets_(facts, life); // v12.8.11: Fair Target (DLS) stamped once; Plan Target untouched
  // v12.8.12: guardrails first (facts + Life Data only); tonight's cap then re-clamps today's Fair Target for every view
  const guardrails = computeGuardrails_(facts, life, todayISO);
  applyGuardrailCapToFair_(facts, life, guardrails.hardCapMin, todayISO);
  const match = computeMatch_(facts, todayISO);
  const stats = computeStats_(facts, match, todayISO, plan);
  const quant = computeQuantStats_(facts, stats, todayISO, plan);
  return { facts, guardrails, match, stats, quant, v1146: computeV1146Analytics_(facts, quant, life, todayISO) };
}

/** The Life tab never breaks the whole reply. */
function safeLifeTab(facts: Facts, life: LifeData, todayISO: string): ReturnType<typeof computeLife_> | { error: string } {
  try {
    return computeLife_(facts, life, todayISO);
  } catch (e) {
    return { error: errMsg(e) };
  }
}

function safeWorm(facts: Facts, goal: Goal, todayISO: string): ReturnType<typeof computeWorm_> {
  try {
    return computeWorm_(facts, goal, todayISO);
  } catch {
    return null;
  }
}

/** Today's row as the screens read it; with no row, a blank day at the last position. */
function todayView(facts: Facts, todayISO: string) {
  const t = facts.todayObj;
  if (!t) {
    return {
      label: formatIsoToShort_(todayISO), dayShort: '', done: false, isRain: false, isPlannedOff: false,
      weekendMode: null, dayPlan: dayPlanOf(false, null, null), stopLec: '', stopTimeHrs: 0, revTill: '', notes: '', startPos: facts.basePrevCumHrs
    };
  }
  return {
    label: t.label, dayShort: t.dayShort, done: t.done, isRain: t.isRainExplicit, isPlannedOff: t.isPlannedOff,
    weekendMode: t.weekendMode, dayPlan: t.dayPlan, stopLec: t.stopLec, stopTimeHrs: t.stopLec !== '' ? t.stopTimeHrs : 0, revTill: t.revTill, notes: t.notes, startPos: t.startPos
  };
}

function overallOf(facts: Facts, match: MatchResult) {
  return {
    mainSyllabusHrs: r2(facts.mainSyllabusHrs), watchedHrs: r2(facts.latestCumHrs), aheadHrs: r2(facts.latestAheadHrs),
    revisedTillCode: facts.latestRevTill, revisedLectureHrs: r2(facts.revisedLectureHrs), revDebtMins: facts.revDebtMins,
    wins: match.wins, played: match.liveChapterIdx,
    ...(facts.openHrs > 0 ? { openHrs: r2(facts.openHrs) } : {}) // watched before the plan began; absent = 0 (AFM)
  };
}

function liveMatchOf(facts: Facts, match: MatchResult) {
  const lm = match.liveMatch;
  return {
    id: lm.id, chapter: lm.chapter, opp: lm.opp, code: lm.code, target: lm.target, hrs: lm.hrs,
    runs: Math.max(0, Math.round((facts.latestCumHrs - lm.startHrs) * 6)), wickets: match.matchWickets, oversDec: match.matchOversDec,
    totalOversDec: lm.hrs, innings: match.matchInnings, fow: match.fow, weekBalls: match.weekBalls
  };
}
type AppState = ReturnType<typeof computeAppState_>;

// ----- Friend view = WHITELIST: a new field stays private until it is added to one of these lists -----
// Never add: lifeData, todayNotes, guardrails, disciplineIndex, coachCards, or any sleep/wake/HR/HRV field.
const PUBLIC_STATE_FIELDS_ = [
  'subject', 'version', 'todayISO', 'deadlineISO', 'revDeadlineISO', 'planConfig', 'config', 'outOfPlanRange',
  'todayLabel', 'todayDayShort', 'todaySheetRow', 'todayTargetMins', 'todayWatchedMins',
  'todayRevDoneMins', 'todayRevTargetMins', 'todayDone', 'todayIsRain', 'todayIsPlannedOff', 'todayWeekendMode',
  'todayStopLec', 'todayStopTimeHrs', 'todayRevTill', 'latestStopLec', 'latestStopTimeHrs',
  'prevRevLectureHrs', 'todayStartPos', 'offDates', 'testDates',
  'basePrevCumHrs', 'overall', 'liveMatch', 'studyStats', 'quantStats', 'uiModes', 'fixtures', 'lectures'
];
const PUBLIC_V1146_FIELDS_ = [
  'sortino', 'meanRatioPct', 'ewmaAcwr', 'acuteHrs', 'chronicHrs', 'mtbfDays', 'crashCount',
  'studyDayCount', 'revWipWaitDays', 'revDebtHrs', 'avgDailyRevHrs', 'revDroughtDays', 'zeroRevDays',
  'lecSpi', 'revSpi', 'wkdayMedPct', 'wkdayHits', 'wkdayN', 'sunMedPct', 'sunHits', 'sunN',
  'backlogLedger', 'backlogTrend14', 'acwrSeries14', 'dowBars', 'forecast14d', 'fcEndSqBacklog', 'fcEndPrBacklog'
];
const PUBLIC_HEALTH_FIELDS_ = ['version', 'autoCloseInstalled', 'weeklyBackupInstalled', 'lastBackupISO', 'lastAutoCloseTs'];
const PUBLIC_WARNING_FIELDS_ = ['code', 'iso', 'message'];

function pickFields_(src: unknown, fields: readonly string[]): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  if (isObj(src)) for (const k of fields) if (hasOwn(src, k)) out[k] = src[k];
  return out;
}
const records = (v: unknown): Record<string, unknown>[] => (Array.isArray(v) ? v.filter(isObj) : []);

function sanitizePublicAppState_(state: AppState) {
  const src = JSON.parse(JSON.stringify(state)) as Record<string, unknown>;
  // Private v1146 fields stay as empty placeholders so friend UI code that reads them never crashes
  const v1146: Record<string, unknown> = {
    ...pickFields_(src.v1146, PUBLIC_V1146_FIELDS_), crashRiskPct: null, wakeMin: null, wakeLabel: '', wakeIsYesterday: null,
    lastWakeISO: '', wakeLate: null, wakeLateAfterLabel: '', sleepDebt7dHrs: null, sleepNightsLogged: null
  };
  for (const x of [...records(v1146.backlogLedger), ...records(v1146.backlogTrend14)]) delete x.fairTarget;
  const warnings = records(src.warnings).filter((w) => str(w.code) !== 'onedit_error').map((w) => pickFields_(w, PUBLIC_WARNING_FIELDS_));
  return {
    ...pickFields_(src, PUBLIC_STATE_FIELDS_), v1146, warnings,
    health: { ...pickFields_(src.health, PUBLIC_HEALTH_FIELDS_), lastOnEditError: '' },
    lifeData: null, life: null, commuteAnalysis: null, guardrails: null, disciplineIndex: null, todayNotes: '', coachCards: [], readOnly: true
  };
}

function cachedAppState(key: string, studyISO: string): AppState | null {
  try {
    const parsed = JSON.parse(firstStr(cache().get(key), 'null')) as AppState | null;
    return parsed?.todayISO === studyISO ? parsed : null;
  } catch {
    return null;
  }
}

/** gen = the stamp from before the Sheets were read. If it changed, something was saved meanwhile and this result may miss it. */
function storeQuickCopy(key: string, json: string, gen: string): void {
  if (json.length > 95000 || appStateGen() !== gen) return;
  if (!cachePutSafe_(key, json, APP_STATE_CACHE_TTL_SEC_)) return;
  if (appStateGen() !== gen) cache().remove(key); // saved in the moment between the check and the put
}

/** The app state for the caller: full with the PIN (forceFresh skips both caches), else the friend view. */
function getAppState(authArg?: unknown) {
  return appStateFor(authArg, false);
}

/** afterSave: never answer a save from the quick copy, which a load running at the same time may just have written. */
function appStateFor(authArg: unknown, afterSave: boolean) {
  useSubject_(authArg);
  const studyISO = getCurrentStudyDayISO_();
  const reqKey = extractApiKey_(authArg);
  const isAuthed = reqKey !== '' && verifyApiKey_(reqKey);
  if (isAuthed) REQUEST_AUTHED_ = true;
  const view = (s: AppState) => (isAuthed ? s : sanitizePublicAppState_(s));
  const forceFresh = isAuthed && isObj(authArg) && Boolean(authArg.forceFresh);
  const key = appStateCacheKey(studyISO);
  const hit = forceFresh || afterSave ? null : cachedAppState(key, studyISO);
  if (hit) return view(hit);
  const gen = appStateGen();
  const state = computeAppState_(readSheetData_(getSubjectSpreadsheet_(), forceFresh), studyISO);
  storeQuickCopy(key, JSON.stringify(state), gen);
  return view(state);
}
