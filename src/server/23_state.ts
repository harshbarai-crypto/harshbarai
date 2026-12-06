// App state: read the workbook once, compute every view, cache for 3 min. Friends (no PIN) get a whitelisted copy.

function readHealthMeta_() {
  let handlers: string[] = [];
  try {
    handlers = ScriptApp.getProjectTriggers().map((t) => t.getHandlerFunction());
  } catch {
    handlers = []; // no trigger scope in this context
  }
  const raw = prop('LAST_ONEDIT_ERROR').trim();
  let lastOnEditError: unknown = null;
  if (raw !== '') {
    try {
      lastOnEditError = JSON.parse(raw) as unknown;
    } catch {
      lastOnEditError = { ts: '', message: raw };
    }
  }
  return {
    version: CONFIG.VERSION, apiKeyEnabled: isApiKeyEnabled_(), lastOnEditError,
    autoCloseInstalled: handlers.some((f) => f === 'autoCloseDay' || f === 'autoCloseDay_'),
    weeklyBackupInstalled: handlers.some((f) => f === 'weeklyBackupCsv' || f === 'weeklyBackupCsv_'),
    lastBackupISO: prop('LAST_BACKUP_ISO'), lastAutoCloseTs: prop('LAST_AUTOCLOSE_TS')
  };
}

/** Lectures from the 6h cache, else the Lectures tab. */
function readLectures_(ss: Spreadsheet): Lecture[] {
  try {
    const cached = JSON.parse(firstStr(cache().get(CONFIG.CACHE_KEY_LECS), 'null')) as Lecture[] | null;
    if (cached && cached.length > 0) return cached;
  } catch {
    // a broken cache entry is re-read below
  }
  const sheet = getSheet_(ss, SHEETS.LECTURES);
  const rows = Math.min(sheet.getLastRow(), 220), cols = Math.min(sheet.getLastColumn(), 14);
  const lectures = parseLectures_(rows > 0 && cols > 0 ? (sheet.getRange(1, 1, rows, cols).getValues() as Grid) : []);
  const json = JSON.stringify(lectures);
  if (json.length < 95000) cache().put(CONFIG.CACHE_KEY_LECS, json, 21600);
  return lectures;
}

function readSheetData_(ss: Spreadsheet, forceFresh = false) {
  let plan: PlanConfig = { ...CONFIG.DEFAULT_PLAN };
  try {
    plan = readSummary(ss).plan;
  } catch (e) {
    recordOnEditError_(e, 'readSheetData Summary');
  }
  const lectures = readLectures_(ss);
  const todayISO = getCurrentStudyDayISO_();
  return {
    plan, lectures, dailyVals: readDaily(ss).vals, healthMeta: readHealthMeta_(), activeExperiment: readActiveExperiment_(),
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
  const facts = buildDailyFacts_(lectures, raw.dailyVals, todayISO, plan);
  applyOfficeFairTargets_(facts, life); // v12.8.11: Fair Target (DLS) stamped once; Plan Target untouched
  // v12.8.12: guardrails first (facts + Life Data only); tonight's cap then re-clamps today's Fair Target for every view
  const guardrails = computeGuardrails_(facts, life, todayISO);
  applyGuardrailCapToFair_(facts, life, guardrails.hardCapMin, todayISO);
  const match = computeMatch_(facts, todayISO);
  const stats = computeStats_(facts, match, todayISO, plan);
  const quant = computeQuantStats_(facts, stats, todayISO, plan);
  const v1146 = computeV1146Analytics_(facts, quant, life, todayISO);
  let lifeTab: ReturnType<typeof computeLife_> | { error: string };
  try {
    lifeTab = computeLife_(facts, life, todayISO);
  } catch (e) {
    lifeTab = { error: errMsg(e) };
  }
  let worm: ReturnType<typeof computeWorm_> = null;
  try {
    worm = computeWorm_(facts, stats.goal, todayISO);
  } catch {
    worm = null;
  }
  const { history: _fullHistory, ...lifeData } = life; // full history stays on the server
  const warn = lastOnEditWarning(raw.healthMeta.lastOnEditError);
  if (warn) facts.warnings.push(warn);
  const t = facts.todayObj;
  const lm = match.liveMatch;
  return {
    version: CONFIG.VERSION, subjectId: CONFIG.SUBJECT_ID, todayISO,
    deadlineISO: firstStr(plan.deadlineISO, CONFIG.DEADLINE_ISO), revDeadlineISO: firstStr(plan.revDeadlineISO, CONFIG.REV_DEADLINE_ISO), planConfig: plan,
    config: {
      version: CONFIG.VERSION, subjectId: CONFIG.SUBJECT_ID, activePhase: CONFIG.ACTIVE_PHASE, rolloverHourIST: CONFIG.ROLLOVER_HOUR_IST,
      revRatio: CONFIG.REV_RATIO, surgeCapHrs: CONFIG.SURGE_CAP_HRS, weights: CONFIG.WEIGHTS, phaseWeights: PHASE_WEIGHTS, plan,
      defaultMainSyllabusHrs: CONFIG.DEFAULT_MAIN_SYLLABUS_HRS
    },
    outOfPlanRange: facts.outOfPlanRange, warnings: facts.warnings, health: { ...raw.healthMeta, warningCount: facts.warnings.length },
    todayLabel: t ? t.label : formatIsoToShort_(todayISO), todayDayShort: t?.dayShort ?? '',
    todaySheetRow: facts.todayRowIdx, todayTargetMins: facts.todayTargetMins, todayWatchedMins: facts.todayWatchedMins,
    todayRevDoneMins: facts.todayRevDoneMins, todayRevTargetMins: facts.todayRevTargetMins,
    todayDone: t?.done ?? false, todayIsRain: t?.isRainExplicit ?? false, todayIsPlannedOff: t?.isPlannedOff ?? false,
    todayWeekendMode: t?.weekendMode ?? null, todayStopLec: t?.stopLec ?? '', todayStopTimeHrs: t && t.stopLec !== '' ? t.stopTimeHrs : 0,
    todayRevTill: t?.revTill ?? '', latestStopLec: facts.latestStopLec, latestStopTimeHrs: facts.latestStopTimeHrs,
    prevRevLectureHrs: r2(facts.prevRevLectureHrs), todayNotes: t?.notes ?? '', todayWhatToWatch: t?.whatToWatch ?? '',
    todayPlanPos: t ? t.planPos : facts.latestCumHrs, todayStartPos: t ? t.startPos : facts.basePrevCumHrs,
    offDates: facts.offDates, testDates: facts.testDates, basePrevCumHrs: facts.basePrevCumHrs,
    overall: {
      totalVideoHrs: r2(facts.totalVideoHrs), mainSyllabusHrs: r2(facts.mainSyllabusHrs), plannedRevHrs: r1(numOrDefault(facts.plannedRevHrs, 72)),
      watchedHrs: r2(facts.latestCumHrs), aheadHrs: r2(facts.latestAheadHrs), revisedTillCode: facts.latestRevTill,
      revisedLectureHrs: r2(facts.revisedLectureHrs), revDoneHrs: r2(facts.revDoneHrs), revDebtMins: facts.revDebtMins,
      daysElapsed: Math.max(1, facts.daysElapsed), daysOffRemaining: facts.daysOffRemaining, wins: match.wins, played: match.liveChapterIdx
    },
    liveMatch: {
      id: lm.id, chapter: lm.chapter, opp: lm.opp, code: lm.code, target: lm.target, hrs: lm.hrs,
      runs: Math.max(0, Math.round((facts.latestCumHrs - lm.startHrs) * 6)), wickets: match.matchWickets, oversDec: match.matchOversDec,
      totalOversDec: lm.hrs, innings: match.matchInnings, fow: match.fow, weekBalls: match.weekBalls
    },
    studyStats: { ...stats, worm, perfTier: quant.forecastLabel, quant }, quantStats: quant,
    coachCards: computeCoach_(facts, stats, quant, life, guardrails, v1146), v1146,
    experiment: raw.activeExperiment ? computeExperiment_(facts, raw.activeExperiment, todayISO) : null,
    lifeData, life: lifeTab, disciplineIndex: computeDisciplineIndex_(facts, todayISO), guardrails, uiModes: raw.uiModes,
    fixtures: facts.chapters, lectures
  };
}
type AppState = ReturnType<typeof computeAppState_>;

// ----- Friend view = WHITELIST: a new field stays private until it is added to one of these lists -----
// Never add: lifeData, todayNotes, guardrails, disciplineIndex, coachCards, or any sleep/wake/HR/HRV field.
const PUBLIC_STATE_FIELDS_ = [
  'version', 'subjectId', 'todayISO', 'deadlineISO', 'revDeadlineISO', 'planConfig', 'config', 'outOfPlanRange',
  'todayLabel', 'todayDayShort', 'todaySheetRow', 'todayTargetMins', 'todayWatchedMins',
  'todayRevDoneMins', 'todayRevTargetMins', 'todayDone', 'todayIsRain', 'todayIsPlannedOff', 'todayWeekendMode',
  'todayStopLec', 'todayStopTimeHrs', 'todayRevTill', 'latestStopLec', 'latestStopTimeHrs',
  'prevRevLectureHrs', 'todayWhatToWatch', 'todayPlanPos', 'todayStartPos', 'offDates', 'testDates',
  'basePrevCumHrs', 'overall', 'liveMatch', 'studyStats', 'quantStats', 'experiment', 'uiModes', 'fixtures', 'lectures'
];
const PUBLIC_V1146_FIELDS_ = [
  'sortino', 'meanRatioPct', 'ewmaAcwr', 'acuteHrs', 'chronicHrs', 'mtbfDays', 'crashCount',
  'studyDayCount', 'revWipWaitDays', 'revDebtHrs', 'avgDailyRevHrs', 'revDroughtDays', 'zeroRevDays',
  'lecSpi', 'revSpi', 'wkdayMedPct', 'wkdayHits', 'wkdayN', 'sunMedPct', 'sunHits', 'sunN',
  'isTodaySunday', 'backlogLedger', 'backlogTrend14', 'acwrSeries14', 'dowBars', 'forecast14d', 'fcEndSqBacklog', 'fcEndPrBacklog'
];
const PUBLIC_HEALTH_FIELDS_ = ['version', 'autoCloseInstalled', 'weeklyBackupInstalled', 'apiKeyEnabled', 'lastBackupISO', 'lastAutoCloseTs'];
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
  // v12.8.12: friends see only that a day was adjusted, never why (office vs a health guardrail)
  for (const x of records(isObj(src.studyStats) ? src.studyStats.last7Days : null)) if (Boolean(x.fairMode)) x.fairMode = 'dls';
  for (const x of [...records(v1146.backlogLedger), ...records(v1146.backlogTrend14)]) delete x.fairTarget;
  const warnings = records(src.warnings).filter((w) => str(w.code) !== 'onedit_error').map((w) => pickFields_(w, PUBLIC_WARNING_FIELDS_));
  return {
    ...pickFields_(src, PUBLIC_STATE_FIELDS_), v1146, warnings,
    health: { ...pickFields_(src.health, PUBLIC_HEALTH_FIELDS_), lastOnEditError: '', warningCount: warnings.length },
    lifeData: null, life: null, guardrails: null, disciplineIndex: null, todayNotes: '', coachCards: [], readOnly: true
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

/** The app state for the caller: full with the PIN (forceFresh skips both caches), else the friend view. */
function getAppState(authArg?: unknown) {
  const studyISO = getCurrentStudyDayISO_();
  const reqKey = extractApiKey_(authArg);
  const isAuthed = reqKey !== '' && verifyApiKey_(reqKey);
  if (isAuthed) REQUEST_AUTHED_ = true;
  const view = (s: AppState) => (isAuthed ? s : sanitizePublicAppState_(s));
  const forceFresh = isAuthed && isObj(authArg) && Boolean(authArg.forceFresh);
  const key = appStateCacheKey(studyISO);
  const hit = forceFresh ? null : cachedAppState(key, studyISO);
  if (hit) return view(hit);
  const state = computeAppState_(readSheetData_(getAfmSpreadsheet_(), forceFresh), studyISO);
  const json = JSON.stringify(state);
  if (json.length <= 95000) cache().put(key, json, APP_STATE_CACHE_TTL_SEC_);
  return view(state);
}
