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
  const err = new Set<DailyCol>();
  for (const [k, field, label] of SHEET_ERROR_FIELDS) {
    const raw = at(k);
    if (!isSheetErrorVal_(raw)) continue;
    err.add(k);
    warnings.push({ code: 'sheet_error', iso, field, value: String(raw), message: `Sheet formula error in ${label} on ${formatIsoToShort_(iso)}: ${String(raw)}` });
  }
  const ok = (k: DailyCol): boolean => !err.has(k);
  const dayShort = txt(at('day'));
  const dayType = dayTypeOf(dayShort);
  const lecTargetHrs = ok('lecHrs') ? num(at('lecHrs')) : 0;
  const revTargetHrs = ok('revHrs') ? num(at('revHrs')) : 0;
  const dayOffY = isY(at('dayOff'));
  const isDayOff = dayOffY || (ok('lecHrs') && ok('revHrs') && lecTargetHrs <= 0 && revTargetHrs <= 0);
  const wfh = optNumCell(at('ovLec')) === 5 && optNumCell(at('ovRev')) === 0;
  const notes = txt(at('notes'));
  const isRainExplicit = isDayOff && /\brain\b/i.test(notes);
  const ahead = ok('ahead') ? at('ahead') : null;
  return {
    dayShort, dayType, lecTargetHrs, revTargetHrs, dayOffY, isDayOff, notes, isRainExplicit,
    hasRowErr: err.size > 0, lecErr: !ok('lecHrs'),
    weekendMode: dayType === 'wd' ? null : dayOffY ? 'off' : wfh ? 'wfh' : ('normal' as WeekendMode | null),
    done: txt(at('done')).toLowerCase() === 'yes',
    stopLec: ok('stopLec') ? txt(at('stopLec')) : '',
    stopTimeHrs: ok('stopTime') ? toHours_(at('stopTime')) : 0,
    revTill: ok('revTill') ? txt(at('revTill')) : '',
    isSick: /\b(sick|fever|ill|unwell)\b/i.test(notes),
    planPos: ok('planPos') ? num(at('planPos')) : null,
    whatToWatch: txt(at('watch')),
    startPos: ok('startPos') ? num(at('startPos')) : 0,
    aheadHrs: typeof ahead === 'number' && !isNaN(ahead) ? ahead : null,
    testHrs: ok('testHrs') ? num(at('testHrs')) : 0
  };
}

function buildChapters(lecByCode: Facts['lecByCode']): Chapter[] {
  let prevEnd = 0;
  return OPPONENTS.map((o) => {
    const endHrs = lecByCode[o.lastLec]?.endHrs ?? prevEnd + 15;
    const hrs = Math.max(0.5, endHrs - prevEnd);
    const ch = { ...o, startHrs: prevEnd, endHrs, hrs: r1(hrs), target: Math.round(hrs * 6) };
    prevEnd = endHrs;
    return ch;
  });
}

function buildDailyFacts_(lectures: Lecture[], dailyVals: Grid, todayISO: string, plan: PlanConfig): Facts {
  const deadlineISO = firstStr(plan.deadlineISO, CONFIG.DEADLINE_ISO);
  const warnings: Warning[] = [];
  const lecByCode: Facts['lecByCode'] = indexBy(lectures, (l) => l.code);
  const totalVideoHrs = numOrDefault(Math.max(0, ...lectures.map((l) => l.endHrs)), CONFIG.DEFAULT_TOTAL_VIDEO_HRS);
  const mainSyllabusHrs = lecByCode[MAIN_SYLLABUS_END_LEC]?.endHrs ?? CONFIG.DEFAULT_MAIN_SYLLABUS_HRS;
  const layout = dailyLayout(dailyVals);

  let todayRowIdx = -1, prevCumHrs = 0, latestCumHrs = 0, latestPlanPosAsOfYest = 0;
  let latestRevTill = '', prevRevTill = '', prevRevLecHrsRunning = 0, hasSeenRevTill = false;
  let latestStopLec = '', latestStopTimeHrs = 0, daysElapsed = 0, daysOffRemaining = 0, plannedRevHrs = 0;
  const offDates: string[] = [], testDates: string[] = [], pendingGap: DayRow[] = [], dailyRows: DayRow[] = [];

  for (const { r, iso, row } of datedRows(layout)) {
    const c = parseDayCells(row, layout.col, iso, warnings);
    const isPastOrToday = iso <= todayISO;
    if (dailyRows.length === 0 && c.startPos > 0) {
      prevCumHrs = c.startPos;
      latestCumHrs = Math.max(latestCumHrs, c.startPos);
    }
    plannedRevHrs += c.revTargetHrs;
    const stopL = lecByCode[c.stopLec];
    const revL = lecByCode[c.revTill];
    if (c.stopLec !== '' && !stopL && isPastOrToday) {
      warnings.push({ code: 'unknown_code', iso, field: 'stopLec', value: c.stopLec, message: `Unknown lecture code "${c.stopLec}" on ${formatIsoToShort_(iso)}` });
    }
    if (c.revTill !== '' && !revL && isPastOrToday) {
      warnings.push({ code: 'unknown_code', iso, field: 'revTill', value: c.revTill, message: `Unknown revision code "${c.revTill}" on ${formatIsoToShort_(iso)}` });
    }
    const validStop = stopL !== undefined && isPastOrToday;
    let cumAtDay = prevCumHrs;
    if (validStop) {
      const stopAt = Math.min(stopL.durHrs, c.stopTimeHrs);
      cumAtDay = stopL.startHrs + stopAt;
      if (cumAtDay >= latestCumHrs) {
        latestCumHrs = cumAtDay;
        latestStopLec = c.stopLec;
        latestStopTimeHrs = stopAt;
      }
    }
    if (revL && isPastOrToday) latestRevTill = c.revTill;
    if (c.planPos !== null && (iso < todayISO || (iso === todayISO && c.done))) latestPlanPosAsOfYest = c.planPos;

    const watchedHrs = validStop ? Math.max(0, cumAtDay - prevCumHrs) : 0;
    // First-ever "Revised till" is the opening baseline (0h that day); later ones add (lecture hrs / 3).
    const revLecEndDay = revL ? Math.min(mainSyllabusHrs, revL.endHrs) : prevRevLecHrsRunning;
    let revDoneHrs = 0;
    if (revL && isPastOrToday) {
      if (hasSeenRevTill) revDoneHrs = Math.max(0, (revLecEndDay - prevRevLecHrsRunning) / CONFIG.REV_RATIO);
      else prevRevLecHrsRunning = revLecEndDay;
      hasSeenRevTill = true;
    }

    let creditedWatchedHrs = watchedHrs, scoreWatchedHrs = watchedHrs;
    let dataTrust: DataTrust = 'real';
    const isPastStudyDay = iso < todayISO && !c.isDayOff && c.testHrs <= 0 && c.lecTargetHrs > 0;
    const isGap = isPastStudyDay && stopL === undefined && revDoneHrs <= 0.01;
    if (isGap) {
      // Unlogged: the next logged stop's hours get shared across the gap
      dataTrust = 'unlogged';
      warnings.push({ code: 'unlogged_day', iso, message: 'Unlogged past study day on ' + formatIsoToShort_(iso) });
    } else if (validStop && pendingGap.length > 0) {
      const share = watchedHrs / (pendingGap.length + 1);
      for (const g of pendingGap) {
        g.creditedWatchedHrs = share;
        g.scoreWatchedHrs = Math.min(share, g.lecTargetHrs * 0.45);
        g.pct = g.lecTargetHrs > 0 ? Math.round((g.scoreWatchedHrs / g.lecTargetHrs) * 100) : 100;
      }
      creditedWatchedHrs = share;
      scoreWatchedHrs = Math.min(share, c.lecTargetHrs > 0 ? c.lecTargetHrs : share);
      dataTrust = 'estimated';
      pendingGap.length = 0;
    }

    if (iso < todayISO) {
      daysElapsed++;
      if (stopL) prevCumHrs = Math.max(prevCumHrs, cumAtDay);
      if (revL) { prevRevTill = c.revTill; prevRevLecHrsRunning = Math.max(prevRevLecHrsRunning, revLecEndDay); }
    } else if (iso === todayISO) {
      todayRowIdx = r + 1;
    } else if (iso <= deadlineISO && c.dayOffY) {
      daysOffRemaining++;
    }
    if (c.dayOffY) offDates.push(iso);
    if (c.testHrs > 0) testDates.push(iso);
    if (c.hasRowErr) dataTrust = 'error';

    const day: DayRow = {
      sheetRow: r + 1, iso, label: formatShortDate_(row[layout.col.date] as Date), dayShort: c.dayShort, dayType: c.dayType,
      lecTargetHrs: c.lecTargetHrs, revTargetHrs: c.revTargetHrs, isDayOff: c.isDayOff, isRainExplicit: c.isRainExplicit,
      isPlannedOff: c.isDayOff && !c.isRainExplicit, isSick: c.isSick,
      logged: stopL !== undefined || c.isDayOff || c.testHrs > 0 || (revDoneHrs > 0.01 && (iso < todayISO || c.done)),
      dataTrust, done: c.done, stopLec: c.stopLec, stopTimeHrs: c.stopTimeHrs, watchedHrs, creditedWatchedHrs, scoreWatchedHrs,
      revDoneHrs, hasRevProgress: revDoneHrs > 0.01, isRevOnlyWin: watchedHrs <= 0.01 && revDoneHrs > 0.01,
      pct: c.lecErr ? null : c.lecTargetHrs > 0 ? Math.round((scoreWatchedHrs / c.lecTargetHrs) * 100) : 100,
      cumHrs: cumAtDay, planPos: c.planPos, whatToWatch: c.whatToWatch, startPos: c.startPos, aheadHrs: c.aheadHrs,
      testHrs: c.testHrs, revTill: c.revTill, notes: c.notes, weekendMode: c.weekendMode
    };
    if (isGap) pendingGap.push(day);
    dailyRows.push(day);
  }

  const exactToday = dailyRows.find((d) => d.iso === todayISO);
  const outOfPlanRange = !exactToday && dailyRows.length > 0;
  if (outOfPlanRange) {
    warnings.push({ code: 'out_of_plan_range', iso: todayISO, message: `Today (${formatIsoToShort_(todayISO)}) is outside Daily Plan rows` });
  }
  const todayObj = exactToday ?? dailyRows[Math.min(dailyRows.length - 1, Math.max(0, daysElapsed))] ?? null;
  const defWdLec = numOrDefault(plan.wdLec, CONFIG.DEFAULT_PLAN.wdLec);
  const defWdRev = numOrDefault(plan.wdRev, CONFIG.DEFAULT_PLAN.wdRev);
  const syllabusHrsOf = (code: string): number => Math.min(mainSyllabusHrs, lecByCode[code]?.endHrs ?? 0);
  const revisedLectureHrs = syllabusHrsOf(latestRevTill);
  const prevRevLectureHrs = syllabusHrsOf(prevRevTill);
  const todayRevLecHrs = todayObj && lecByCode[todayObj.revTill] ? syllabusHrsOf(todayObj.revTill) : prevRevLectureHrs;
  const unrevisedLecHrs = Math.max(0, Math.min(mainSyllabusHrs, latestCumHrs) - revisedLectureHrs);

  return {
    lectures, lecByCode, totalVideoHrs, mainSyllabusHrs, chapters: buildChapters(lecByCode), dailyRows, warnings, outOfPlanRange,
    todayObj, todayRowIdx: exactToday ? todayRowIdx : -1, basePrevCumHrs: prevCumHrs, latestCumHrs,
    latestAheadHrs: latestPlanPosAsOfYest > 0 ? latestCumHrs - latestPlanPosAsOfYest : 0,
    latestRevTill, prevRevLectureHrs, latestStopLec, latestStopTimeHrs, daysElapsed, daysOffRemaining, offDates, testDates,
    plannedRevHrs,
    todayWatchedMins: todayObj ? Math.round(todayObj.watchedHrs * 60) : 0,
    todayTargetMins: Math.round((todayObj ? todayObj.lecTargetHrs : defWdLec) * 60),
    todayRevTargetMins: Math.round((todayObj ? todayObj.revTargetHrs : defWdRev) * 60),
    todayRevDoneMins: todayObj ? Math.round(todayObj.revDoneHrs * 60) : Math.max(0, Math.round((todayRevLecHrs - prevRevLectureHrs) * (60 / CONFIG.REV_RATIO))),
    revisedLectureHrs,
    revDebtMins: Math.round((unrevisedLecHrs / CONFIG.REV_RATIO) * CONFIG.REV_MINS_PER_3HRS),
    revDoneHrs: ((revisedLectureHrs / CONFIG.REV_RATIO) * CONFIG.REV_MINS_PER_3HRS) / 60
  };
}
