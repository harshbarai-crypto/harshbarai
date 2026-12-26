// AFM WC 27 · 10_facts.ts · v13.4.1
// Daily Plan rows -> per-day facts (watched, revised, trust) and the running syllabus position.

const SHEET_ERROR_FIELDS: readonly [DailyCol, string, string][] = [
  ['lecHrs', 'lecTargetHrs', 'Lecture hrs'], ['revHrs', 'revTargetHrs', 'Revision hrs'], ['planPos', 'planPos', 'Plan position'],
  ['startPos', 'startPos', 'Start pos'], ['testHrs', 'testHrs', 'Test hrs'], ['stopLec', 'stopLec', 'Stopped at lecture'],
  ['stopTime', 'stopTime', 'Stopped at time'], ['revTill', 'revTill', 'Revised till'], ['ahead', 'aheadHrs', 'Ahead/behind']
];

/** A number, or numeric text; anything else is null. */
function optNumCell(v: Cell | undefined): number | null {
  if (isNum(v)) return v;
  return txt(v) !== '' && !isNaN(Number(v)) ? Number(v) : null;
}

/** One Daily Plan row's own cells (no running totals). Formula errors become warnings and read as empty. */
function parseDayCells(row: Cell[], col: Record<DailyCol, number>, iso: string, warnings: Warning[]) {
  const at = (k: DailyCol): Cell | undefined => cellAt(row, col[k]);
  const err = sheetErrorCols(at, iso, warnings);
  const ok = (k: DailyCol): boolean => !err.has(k);
  const read = <T>(k: DailyCol, conv: (v: Cell | undefined) => T, empty: T): T => (ok(k) ? conv(at(k)) : empty);
  const dayShort = txt(at('day'));
  const dayType = dayTypeOf(dayShort);
  const lecTargetHrs = read('lecHrs', num, 0);
  const revTargetHrs = read('revHrs', num, 0);
  const dayOffY = isY(at('dayOff'));
  const isDayOff = dayOffY || (ok('lecHrs') && ok('revHrs') && lecTargetHrs <= 0 && revTargetHrs <= 0);
  const ovLecHrs = optNumCell(at('ovLec')), ovRevHrs = optNumCell(at('ovRev'));
  const wfh = ovLecHrs === 5 && ovRevHrs === 0;
  const notes = txt(at('notes'));
  const isRainExplicit = isDayOff && /\brain\b/i.test(notes);
  return {
    dayShort, dayType, lecTargetHrs, revTargetHrs, dayOffY, isDayOff, notes, isRainExplicit,
    hasRowErr: err.size > 0, lecErr: !ok('lecHrs'),
    weekendMode: weekendModeOf(dayType, dayOffY, wfh),
    dayPlan: dayPlanOf(dayOffY, ovLecHrs, ovRevHrs),
    done: txt(at('done')).toLowerCase() === 'yes',
    stopLec: read('stopLec', txt, ''),
    stopTimeHrs: read('stopTime', toHours_, 0),
    revTill: read('revTill', txt, ''),
    isSick: /\b(sick|fever|ill|unwell)\b/i.test(notes),
    planPos: read<number | null>('planPos', num, null),
    startPos: read('startPos', num, 0),
    aheadHrs: read('ahead', (v) => (typeof v === 'number' && !isNaN(v) ? v : null), null),
    testHrs: read('testHrs', num, 0)
  };
}
type DayCells = ReturnType<typeof parseDayCells>;

/** Columns holding a formula error (#REF! etc.), each with a warning. */
function sheetErrorCols(at: (k: DailyCol) => Cell | undefined, iso: string, warnings: Warning[]): Set<DailyCol> {
  const err = new Set<DailyCol>();
  for (const [k, field, label] of SHEET_ERROR_FIELDS) {
    const raw = at(k);
    if (!isSheetErrorVal_(raw)) continue;
    err.add(k);
    warnings.push({ code: 'sheet_error', iso, field, value: String(raw), message: `Sheet formula error in ${label} on ${formatIsoToShort_(iso)}: ${String(raw)}` });
  }
  return err;
}

function weekendModeOf(dayType: DayType, dayOffY: boolean, wfh: boolean): WeekendMode | null {
  if (dayType === 'wd') return null;
  if (dayOffY) return 'off';
  return wfh ? 'wfh' : 'normal';
}

/** v13.4.0: the Day Mode the row's own cells say, on any day. An override in either AF or AG counts as WFH. */
function dayPlanOf(dayOffY: boolean, lecHrs: number | null, revHrs: number | null): DayPlan {
  if (dayOffY) return { mode: 'off', lecHrs, revHrs };
  return { mode: lecHrs !== null || revHrs !== null ? 'wfh' : 'normal', lecHrs, revHrs };
}

function buildChapters(lecByCode: Facts['lecByCode']): Chapter[] {
  let prevEnd = 0;
  return SUBJECT_.opponents.map((o) => {
    const endHrs = lecByCode[o.lastLec]?.endHrs ?? prevEnd + 15;
    const hrs = Math.max(0.5, endHrs - prevEnd);
    const ch = { ...o, startHrs: prevEnd, endHrs, hrs: r1(hrs), target: Math.round(hrs * 6) };
    prevEnd = endHrs;
    return ch;
  });
}

interface FactsCtx { lecByCode: Facts['lecByCode']; mainSyllabusHrs: number; todayISO: string; warnings: Warning[] }

/** Running totals while walking the Daily Plan rows top to bottom. */
interface DayWalk {
  openHrs: number; todayRowIdx: number; prevCumHrs: number; latestCumHrs: number; latestPlanPosAsOfYest: number;
  latestRevTill: string; prevRevTill: string; prevRevLecHrsRunning: number; hasSeenRevTill: boolean;
  latestStopLec: string; latestStopTimeHrs: number; daysElapsed: number;
  offDates: string[]; testDates: string[]; pendingGap: DayRow[]; dailyRows: DayRow[];
}

interface DayIn { r: number; iso: string; label: string; c: DayCells }
interface Credit { creditedWatchedHrs: number; scoreWatchedHrs: number; dataTrust: DataTrust; isGap: boolean }
interface DayCalc extends DayIn {
  stopFound: boolean; validStop: boolean; cumAtDay: number; watchedHrs: number; revLecEndDay: number; revDoneHrs: number;
}

function buildDailyFacts_(lectures: Lecture[], dailyVals: Grid, todayISO: string, plan: PlanConfig): Facts {
  const lecByCode: Facts['lecByCode'] = indexBy(lectures, (l) => l.code);
  const ctx: FactsCtx = { lecByCode, mainSyllabusHrs: lecByCode[SUBJECT_.mainEndLec]?.endHrs ?? SUBJECT_.defaultMainHrs, todayISO, warnings: [] };
  const layout = dailyLayout(dailyVals);
  const w: DayWalk = {
    openHrs: 0, todayRowIdx: -1, prevCumHrs: 0, latestCumHrs: 0, latestPlanPosAsOfYest: 0,
    latestRevTill: '', prevRevTill: '', prevRevLecHrsRunning: 0, hasSeenRevTill: false,
    latestStopLec: '', latestStopTimeHrs: 0, daysElapsed: 0, offDates: [], testDates: [], pendingGap: [], dailyRows: []
  };
  for (const { r, iso, row } of datedRows(layout)) {
    const c = parseDayCells(row, layout.col, iso, ctx.warnings);
    walkDay(w, ctx, { r, iso, c, label: formatShortDate_(row[layout.col.date] as Date) });
  }
  return factsOf(w, ctx, lectures, plan);
}

function walkDay(w: DayWalk, ctx: FactsCtx, d: DayIn): void {
  const { iso, c } = d;
  const isPastOrToday = iso <= ctx.todayISO;
  if (w.dailyRows.length === 0) startAt(w, Math.min(ctx.mainSyllabusHrs, c.startPos));
  if (isPastOrToday) warnUnknownCodes(ctx, iso, c);
  const stopL = ctx.lecByCode[c.stopLec], revL = plannedRevision(w, ctx.lecByCode[c.revTill]);
  const validStop = stopL !== undefined && isPastOrToday;
  const cumAtDay = validStop ? advanceStop(w, c, stopL) : w.prevCumHrs;
  const revLecEndDay = revL ? Math.min(ctx.mainSyllabusHrs, revL.endHrs) : w.prevRevLecHrsRunning;
  const calc: DayCalc = {
    ...d, stopFound: stopL !== undefined, validStop, cumAtDay, revLecEndDay,
    watchedHrs: validStop ? Math.max(0, cumAtDay - w.prevCumHrs) : 0,
    revDoneHrs: revL && isPastOrToday ? revisedHrsOf(w, revLecEndDay) : 0
  };
  const credit = creditOf(w, ctx, calc);
  closeDay(w, ctx, calc, revL !== undefined);
  const day = dayRowOf(ctx, calc, credit);
  if (credit.isGap) w.pendingGap.push(day);
  w.dailyRows.push(day);
}

/**
 * The first row's start position is the opening syllabus position: lectures watched before the plan began.
 * Revision opens there too, so those lectures are never pending and the first "Revised till" counts from there.
 */
function startAt(w: DayWalk, startPos: number): void {
  if (startPos <= 0) return;
  w.openHrs = startPos;
  w.prevRevLecHrsRunning = startPos;
  w.hasSeenRevTill = true;
  w.prevCumHrs = startPos;
  w.latestCumHrs = Math.max(w.latestCumHrs, startPos);
}

function warnUnknownCodes(ctx: FactsCtx, iso: string, c: DayCells): void {
  if (c.stopLec !== '' && !ctx.lecByCode[c.stopLec]) {
    ctx.warnings.push({ code: 'unknown_code', iso, field: 'stopLec', value: c.stopLec, message: `Unknown lecture code "${c.stopLec}" on ${formatIsoToShort_(iso)}` });
  }
  if (c.revTill !== '' && !ctx.lecByCode[c.revTill]) {
    ctx.warnings.push({ code: 'unknown_code', iso, field: 'revTill', value: c.revTill, message: `Unknown revision code "${c.revTill}" on ${formatIsoToShort_(iso)}` });
  }
}

/** Syllabus hours at this day's stop; the furthest stop so far becomes the latest position. */
function advanceStop(w: DayWalk, c: DayCells, stopL: Lecture): number {
  const stopAt = Math.min(stopL.durHrs, c.stopTimeHrs);
  const cum = stopL.startHrs + stopAt;
  if (cum >= w.latestCumHrs) {
    w.latestCumHrs = cum;
    w.latestStopLec = c.stopLec;
    w.latestStopTimeHrs = stopAt;
  }
  return cum;
}

/** A "Revised till" from before the plan began moves nothing: those lectures are outside this plan's revision. */
function plannedRevision(w: DayWalk, revL: Lecture | undefined): Lecture | undefined {
  return revL && w.openHrs > 0 && revL.endHrs <= w.openHrs + 0.02 ? undefined : revL;
}

/** With no opening position, the first-ever "Revised till" is the baseline (0h that day); later ones add (lecture hrs / 3). */
function revisedHrsOf(w: DayWalk, revLecEndDay: number): number {
  const first = !w.hasSeenRevTill;
  w.hasSeenRevTill = true;
  if (!first) return Math.max(0, (revLecEndDay - w.prevRevLecHrsRunning) / CONFIG.REV_RATIO);
  w.prevRevLecHrsRunning = revLecEndDay;
  return 0;
}

/** An unlogged past study day joins the gap; the next logged stop's hours are shared across it. */
function creditOf(w: DayWalk, ctx: FactsCtx, d: DayCalc): Credit {
  const { iso, c, watchedHrs } = d;
  if (isUnloggedStudyDay(ctx, d)) {
    ctx.warnings.push({ code: 'unlogged_day', iso, message: 'Unlogged past study day on ' + formatIsoToShort_(iso) });
    return { creditedWatchedHrs: watchedHrs, scoreWatchedHrs: watchedHrs, dataTrust: 'unlogged', isGap: true };
  }
  if (!d.validStop || w.pendingGap.length === 0) return { creditedWatchedHrs: watchedHrs, scoreWatchedHrs: watchedHrs, dataTrust: 'real', isGap: false };
  const share = watchedHrs / (w.pendingGap.length + 1);
  for (const g of w.pendingGap) {
    g.creditedWatchedHrs = share;
    g.scoreWatchedHrs = Math.min(share, g.lecTargetHrs * 0.45);
    g.pct = pctOfTarget(g.scoreWatchedHrs, g.lecTargetHrs);
  }
  w.pendingGap.length = 0;
  return { creditedWatchedHrs: share, scoreWatchedHrs: Math.min(share, c.lecTargetHrs > 0 ? c.lecTargetHrs : share), dataTrust: 'estimated', isGap: false };
}

/** A past day that should have had lectures but has no stop and no revision logged. */
function isUnloggedStudyDay(ctx: FactsCtx, d: DayCalc): boolean {
  const { c } = d;
  const isPastStudyDay = d.iso < ctx.todayISO && !c.isDayOff && c.testHrs <= 0 && c.lecTargetHrs > 0;
  return isPastStudyDay && !d.stopFound && d.revDoneHrs <= 0.01;
}

function pctOfTarget(hrs: number, targetHrs: number): number {
  return targetHrs > 0 ? Math.round((hrs / targetHrs) * 100) : 100;
}

/** Past days move the running totals; today notes its sheet row. */
function closeDay(w: DayWalk, ctx: FactsCtx, d: DayCalc, revFound: boolean): void {
  const { iso, c } = d;
  noteLatest(w, ctx, d, revFound);
  if (iso === ctx.todayISO) w.todayRowIdx = d.r + 1;
  if (c.dayOffY) w.offDates.push(iso);
  if (c.testHrs > 0) w.testDates.push(iso);
  if (iso >= ctx.todayISO) return;
  w.daysElapsed++;
  if (d.stopFound) w.prevCumHrs = Math.max(w.prevCumHrs, d.cumAtDay);
  if (!revFound) return;
  w.prevRevTill = c.revTill;
  w.prevRevLecHrsRunning = Math.max(w.prevRevLecHrsRunning, d.revLecEndDay);
}

function noteLatest(w: DayWalk, ctx: FactsCtx, d: DayCalc, revFound: boolean): void {
  const { iso, c } = d;
  if (revFound && iso <= ctx.todayISO) w.latestRevTill = c.revTill;
  if (c.planPos !== null && (iso < ctx.todayISO || (iso === ctx.todayISO && c.done))) w.latestPlanPosAsOfYest = c.planPos;
}

function dayRowOf(ctx: FactsCtx, d: DayCalc, credit: Credit): DayRow {
  const { iso, c, watchedHrs, revDoneHrs } = d;
  const revLogged = revDoneHrs > 0.01 && (iso < ctx.todayISO || c.done);
  return {
    sheetRow: d.r + 1, iso, label: d.label, dayShort: c.dayShort, dayType: c.dayType,
    lecTargetHrs: c.lecTargetHrs, revTargetHrs: c.revTargetHrs, isDayOff: c.isDayOff, isRainExplicit: c.isRainExplicit,
    isPlannedOff: c.isDayOff && !c.isRainExplicit, isSick: c.isSick,
    logged: d.stopFound || c.isDayOff || c.testHrs > 0 || revLogged,
    dataTrust: c.hasRowErr ? 'error' : credit.dataTrust, done: c.done, stopLec: c.stopLec, stopTimeHrs: c.stopTimeHrs,
    watchedHrs, creditedWatchedHrs: credit.creditedWatchedHrs, scoreWatchedHrs: credit.scoreWatchedHrs,
    revDoneHrs, hasRevProgress: revDoneHrs > 0.01, isRevOnlyWin: watchedHrs <= 0.01 && revDoneHrs > 0.01,
    pct: c.lecErr ? null : pctOfTarget(credit.scoreWatchedHrs, c.lecTargetHrs),
    cumHrs: d.cumAtDay, planPos: c.planPos, startPos: c.startPos, aheadHrs: c.aheadHrs,
    testHrs: c.testHrs, revTill: c.revTill, notes: c.notes, weekendMode: c.weekendMode, dayPlan: c.dayPlan
  };
}

function factsOf(w: DayWalk, ctx: FactsCtx, lectures: Lecture[], plan: PlanConfig): Facts {
  const { lecByCode, mainSyllabusHrs, todayISO, warnings } = ctx;
  const { dailyRows, latestCumHrs, openHrs } = w;
  const exactToday = dailyRows.find((d) => d.iso === todayISO);
  const outOfPlanRange = !exactToday && dailyRows.length > 0;
  if (outOfPlanRange) {
    warnings.push({ code: 'out_of_plan_range', iso: todayISO, message: `Today (${formatIsoToShort_(todayISO)}) is outside Daily Plan rows` });
  }
  const todayObj = exactToday ?? dailyRows[Math.min(dailyRows.length - 1, Math.max(0, w.daysElapsed))] ?? null;
  const syllabusHrsOf = (code: string): number => Math.max(openHrs, Math.min(mainSyllabusHrs, lecByCode[code]?.endHrs ?? 0));
  const revisedLectureHrs = syllabusHrsOf(w.latestRevTill);
  const unrevisedLecHrs = Math.max(0, Math.min(mainSyllabusHrs, latestCumHrs) - revisedLectureHrs);
  return {
    lectures, lecByCode, mainSyllabusHrs, chapters: buildChapters(lecByCode), dailyRows, warnings, outOfPlanRange,
    todayObj, todayRowIdx: exactToday ? w.todayRowIdx : -1, basePrevCumHrs: w.prevCumHrs, latestCumHrs,
    latestAheadHrs: w.latestPlanPosAsOfYest > 0 ? latestCumHrs - w.latestPlanPosAsOfYest : 0,
    latestRevTill: w.latestRevTill, prevRevLectureHrs: syllabusHrsOf(w.prevRevTill), latestStopLec: w.latestStopLec,
    latestStopTimeHrs: w.latestStopTimeHrs, daysElapsed: w.daysElapsed, offDates: w.offDates, testDates: w.testDates,
    ...todayMins(todayObj, plan),
    revisedLectureHrs,
    revDebtMins: Math.round((unrevisedLecHrs / CONFIG.REV_RATIO) * CONFIG.REV_MINS_PER_3HRS),
    revDoneHrs: (((revisedLectureHrs - openHrs) / CONFIG.REV_RATIO) * CONFIG.REV_MINS_PER_3HRS) / 60,
    openHrs, revTotalHrs: (mainSyllabusHrs - openHrs) / CONFIG.REV_RATIO
  };
}

/** Today's minutes; with no Daily Plan row, the weekday plan and nothing done. */
function todayMins(t: DayRow | null, plan: PlanConfig) {
  if (t === null) {
    return {
      todayWatchedMins: 0, todayTargetMins: Math.round(numOrDefault(plan.wdLec, CONFIG.DEFAULT_PLAN.wdLec) * 60),
      todayRevTargetMins: Math.round(numOrDefault(plan.wdRev, CONFIG.DEFAULT_PLAN.wdRev) * 60), todayRevDoneMins: 0
    };
  }
  return {
    todayWatchedMins: Math.round(t.watchedHrs * 60), todayTargetMins: Math.round(t.lecTargetHrs * 60),
    todayRevTargetMins: Math.round(t.revTargetHrs * 60), todayRevDoneMins: Math.round(t.revDoneHrs * 60)
  };
}
