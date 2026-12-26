// AFM WC 27 · 16_trends.ts · v13.4.4
// Trends tab ("v1146"): day-by-day backlog ledger, EWMA load ratio, crash risk, sleep debt, 14-day forecast.

interface LedgerDay {
  iso: string; label: string; dayShort: string; isOff: boolean; isTodayLive: boolean; lecTarget: number; revTarget: number;
  lecActual: number; revActual: number; totalActual: number; totalTarget: number; fairTarget?: number; isTest: boolean;
  lecBacklog: number; revBacklog: number; totalBacklog: number; netDelta: number;
}

interface LedgerWalk { cumLecT: number; cumLecA: number; runRevVideoHrs: number; mainCapH: number; todayISO: string; lecByCode: Facts['lecByCode'] }

/** Backlog = plan position minus syllabus position, plus unrevised lecture hours / 3. An open, unlogged today holds yesterday's. */
function buildLedger(facts: Facts, todayISO: string): LedgerDay[] {
  const w: LedgerWalk = {
    cumLecT: 0, cumLecA: 0, runRevVideoHrs: facts.openHrs, todayISO, lecByCode: facts.lecByCode,
    mainCapH: numOrDefault(facts.mainSyllabusHrs, SUBJECT_.defaultMainHrs)
  };
  const ledger: LedgerDay[] = [];
  for (const r of facts.dailyRows.filter((d) => d.iso <= todayISO)) ledger.push(ledgerDay(w, r, ledger[ledger.length - 1]));
  return ledger;
}

function ledgerDay(w: LedgerWalk, r: DayRow, prev: LedgerDay | undefined): LedgerDay {
  const isTodayOpen = r.iso === w.todayISO && !r.done;
  const isTodayLive = isTodayOpen && r.watchedHrs <= 0.01 && r.revDoneHrs <= 0.01;
  const amt = dayAmounts(w, r);
  const bk = isTodayLive && prev ? prev : backlogsOf(w, r, isTodayOpen);
  const totalBacklog = r1(bk.lecBacklog + bk.revBacklog);
  return {
    iso: r.iso, label: r.label, dayShort: r.dayShort, isOff: r.isDayOff, isTodayLive, ...amt,
    isTest: r.testHrs > 0, lecBacklog: bk.lecBacklog, revBacklog: bk.revBacklog, totalBacklog,
    netDelta: isTodayLive ? 0 : r1(totalBacklog - (prev?.totalBacklog ?? 0))
  };
}

/** The day's targets and actuals; adds them to the running totals. */
function dayAmounts(w: LedgerWalk, r: DayRow) {
  const lecT = r.isDayOff ? 0 : r.lecTargetHrs, revT = r.isDayOff ? 0 : r.revTargetHrs;
  const lecA = Math.max(0, r.creditedWatchedHrs), revA = r.revDoneHrs;
  w.cumLecT += lecT;
  w.cumLecA += lecA;
  const revEnd = w.lecByCode[r.revTill]?.endHrs;
  if (revEnd !== undefined && revEnd > w.runRevVideoHrs) w.runRevVideoHrs = revEnd;
  else if (revA > 0.01) w.runRevVideoHrs += revA * 3;
  return {
    lecTarget: lecT, revTarget: revT, lecActual: r1(lecA), revActual: r1(revA), totalActual: r1(lecA + revA), totalTarget: r1(lecT + revT),
    fairTarget: r.isDayOff ? 0 : r2(dayFairTgtHrs_(r)) // crash / hit ratios use the Fair Target; backlog stays Plan
  };
}

function backlogsOf(w: LedgerWalk, r: DayRow, isTodayOpen: boolean): { lecBacklog: number; revBacklog: number } {
  const effCumLec = r.cumHrs > 0 ? r.cumHrs : w.cumLecA;
  const effPlanPos = r.planPos !== null && r.planPos > 0 ? r.planPos : w.cumLecT;
  return {
    lecBacklog: r1((isTodayOpen ? r.startPos : effPlanPos) - effCumLec),
    revBacklog: r1(Math.max(0, Math.min(effCumLec, w.mainCapH) - w.runRevVideoHrs) / 3)
  };
}

const ledgerRatio = (r: LedgerDay): number => r.totalActual / numOrDefault(r.fairTarget, r.totalTarget);

/** EWMA acute (alpha 0.25) vs chronic (alpha 2/29) daily hours. */
function acwrSeriesOf(ledger: readonly LedgerDay[]) {
  let acute = 0, chronic = 0;
  return ledger.map((row, i) => {
    const v = row.totalActual;
    acute = i === 0 ? v : 0.25 * v + 0.75 * acute;
    chronic = i === 0 ? v : (2 / 29) * v + (27 / 29) * chronic;
    const pct = !row.isOff && !row.isTest && row.totalTarget > 0 ? ledgerRatio(row) * 100 : null;
    return {
      iso: row.iso, label: row.label, dayShort: row.dayShort, acwr: chronic > 0.05 ? r2(acute / chronic) : 1.0,
      acuteHrs: r1(acute), chronicHrs: r1(chronic), isOff: row.isOff, isCrash: pct !== null && pct < 50
    };
  });
}

const median0 = (xs: readonly number[]): number => medianOf(xs) ?? 0;

/** Wake time today, else yesterday's (an older wake never counts as today's). */
function wakeInfo(life: LifeData, todayISO: string) {
  const td = life.today;
  let wakeMin = isNum(td?.wakeMin) ? td.wakeMin : null;
  let wakeLabel = td?.wakeLabel ?? '';
  let wakeIsYesterday = false;
  let lastWakeISO = wakeMin !== null ? todayISO : '';
  const last = wakeMin === null ? [...life.recent].reverse().find((it) => isNum(it.wakeMin) && it.date <= todayISO) : undefined;
  if (last && isNum(last.wakeMin)) {
    lastWakeISO = last.date;
    if (last.date >= addDaysISO_(todayISO, -1)) {
      wakeMin = last.wakeMin;
      wakeLabel = firstStr(last.wakeLabel, formatRelMinClock_(wakeMin));
      wakeIsYesterday = last.date < todayISO;
    }
  }
  return { wakeMin, wakeLabel, wakeIsYesterday, lastWakeISO };
}

/**
 * v12.8.9: Crash Risk = your own crash rate (day under 50% of the Fair Target) on past days like today:
 * weekday vs weekend, and (once today's wake is known) woke late vs on time. (crashes + 1) / (days + 2); under 4 days = none.
 */
function crashRiskOf(facts: Facts, life: LifeData, todayISO: string, wake: ReturnType<typeof wakeInfo>) {
  const minN = 4;
  const lateAfterMin = sleepPlan_(life).wakeMin + 40;
  const hist = life.history ?? [];
  const wakeSrc: readonly { date: string; wakeMin: number | null }[] = hist.length > 0 ? hist : life.recent;
  const wakeByIso = new Map(wakeSrc.flatMap((it) => (isNum(it.wakeMin) ? [[it.date, it.wakeMin] as const] : [])));
  const isWknd = (iso: string): boolean => [0, 6].includes(isoDow_(iso));
  const days = facts.dailyRows
    .filter((d) => d.iso < todayISO && !d.isDayOff && !(d.testHrs > 0) && dayFairTgtHrs_(d) > 0)
    .map((d) => ({ wknd: isWknd(d.iso), wake: wakeByIso.get(d.iso) ?? null, crash: (dayFairPct_(d) ?? 0) < CONFIG.COLLAPSE_THRESHOLD_PCT }));
  const todayWknd = isWknd(todayISO);
  const wakeKnown = wake.wakeMin !== null && !wake.wakeIsYesterday;
  const wakeLate = wakeKnown ? (wake.wakeMin ?? 0) > lateAfterMin : null;
  const pool = days.filter((x) => x.wknd === todayWknd && (!wakeKnown || (x.wake !== null && x.wake > lateAfterMin === wakeLate)));
  const crashes = pool.filter((x) => x.crash).length;
  const enoughBasis = wakeKnown ? 'wake' : 'dayType';
  const late = days.filter((x) => x.wake !== null && x.wake > lateAfterMin);
  const onTime = days.filter((x) => x.wake !== null && x.wake <= lateAfterMin);
  return {
    crashRiskPct: pool.length >= minN ? Math.round(((crashes + 1) / (pool.length + 2)) * 100) : null,
    crashFactors: {
      basis: pool.length >= minN ? enoughBasis : 'few',
      isWeekend: todayWknd, wakeKnown, wakeLate, crashes, n: pool.length, minN,
      lateAfterLabel: formatRelMinClock_(lateAfterMin),
      lateC: late.filter((x) => x.crash).length, lateN: late.length, onC: onTime.filter((x) => x.crash).length, onN: onTime.length
    }
  };
}

type DaySubs = Record<'wd' | 'sat' | 'sun', LedgerDay[]>;

/** 14 days ahead: status quo (your median day by type) vs protected Sundays. */
function forecast14(facts: Facts, todayISO: string, startBk: number, subs: DaySubs) {
  const tot = (xs: LedgerDay[]): number[] => xs.map((r) => r.totalActual);
  const wkdMedH = numOrDefault(median0(tot(subs.wd)), 5.2);
  const sunMedH = subs.sun.length > 0 ? median0(tot(subs.sun)) : 1.5;
  const medByDay: Partial<Record<string, number>> = { Sat: numOrDefault(median0(tot(subs.sat)), 6.4), Sun: sunMedH };
  let sq = startBk, pr = startBk;
  return facts.dailyRows.filter((r) => r.iso > todayISO).slice(0, 14).map((fr) => {
    const tgt = fr.isDayOff ? 0 : fr.lecTargetHrs + fr.revTargetHrs;
    const sqH = fr.isDayOff ? 0 : medByDay[fr.dayShort] ?? wkdMedH;
    const prH = fr.dayShort === 'Sun' && !fr.isDayOff ? Math.max(sunMedH, Math.min(6.0, tgt * 0.75)) : sqH;
    sq = r1(sq + (tgt - sqH));
    pr = r1(pr + (tgt - prH));
    return { iso: fr.iso, label: fr.label, dayShort: fr.dayShort, targetHrs: r1(tgt), sqBacklog: sq, prBacklog: pr };
  });
}

interface TrendCtx { facts: Facts; todayISO: string; ledger: LedgerDay[]; studyDays: LedgerDay[]; todayClosed: boolean }
const ratioPcts = (xs: readonly LedgerDay[]): number[] => xs.map((r) => ledgerRatio(r) * 100);
const hitsOf = (xs: readonly LedgerDay[]): number => xs.filter((r) => ledgerRatio(r) >= 0.9).length;

function computeV1146Analytics_(facts: Facts, quant: QuantStats, life: LifeData, todayISO: string) {
  const ledger = buildLedger(facts, todayISO);
  const acwrSeries = acwrSeriesOf(ledger);
  // v12.8.6: today counts only once it is closed
  const todayClosed = facts.todayObj?.iso === todayISO && facts.todayObj.done;
  const studyDays = ledger.filter((r) => !r.isOff && !r.isTest && r.totalTarget > 0 && (r.iso < todayISO || todayClosed));
  const subs: DaySubs = {
    wd: studyDays.filter((r) => r.dayShort !== 'Sat' && r.dayShort !== 'Sun'),
    sat: studyDays.filter((r) => r.dayShort === 'Sat'),
    sun: studyDays.filter((r) => r.dayShort === 'Sun')
  };
  const rev = revisionStats({ facts, todayISO, ledger, studyDays, todayClosed }, quant);
  const wake = wakeStats(life, todayISO);
  return {
    ...ratioStats(studyDays, acwrSeries[acwrSeries.length - 1]), ...rev.stats, ...dayTypeStats(subs),
    ...crashRiskOf(facts, life, todayISO, wake),
    revTrackedDayCount: rev.trackedDays, // the coach reads it
    ...wake, ...sleepDebtOf(life, todayISO),
    backlogLedger: ledger.slice(-14).reverse(),
    backlogTrend14: ledger.slice(-14),
    acwrSeries14: acwrSeries.slice(-14),
    dowBars: dowBarsOf(studyDays),
    ...forecastStats(facts, todayISO, ledger, subs)
  };
}

/** Sortino on Fair-Target ratios (floor 85%), the latest load ratio, and mean days between crashes (under 50%). */
function ratioStats(studyDays: readonly LedgerDay[], latest: { acwr: number; acuteHrs: number; chronicHrs: number } | undefined) {
  const mar = 0.85;
  const ratios = studyDays.map(ledgerRatio);
  const meanRatio = ratios.length > 0 ? sum(ratios) / ratios.length : 0;
  const downDev = Math.sqrt(ratios.length > 0 ? ratios.reduce((s, x) => { const d = Math.min(0, x - mar); return s + d * d; }, 0) / ratios.length : 0);
  const crashCount = ratios.filter((x) => x < 0.5).length;
  const a = latest ?? { acwr: 1.0, acuteHrs: 0, chronicHrs: 0 };
  const flatSortino = meanRatio >= mar ? 2.0 : 0.0;
  return {
    sortino: downDev > 0.01 ? r2((meanRatio - mar) / downDev) : flatSortino,
    meanRatioPct: Math.round(meanRatio * 100),
    ewmaAcwr: a.acwr, acuteHrs: a.acuteHrs, chronicHrs: a.chronicHrs,
    mtbfDays: crashCount > 0 ? r1(studyDays.length / crashCount) : studyDays.length,
    crashCount, studyDayCount: studyDays.length
  };
}

function revisionStats(t: TrendCtx, quant: QuantStats) {
  const { facts, todayISO, studyDays } = t;
  const lastRevIdx = studyDays.map((r) => r.revActual > 0.02).lastIndexOf(true);
  // v12.8.6: days before the first "Revised till" log were never tracked; the first log day carries the opening balance
  const firstRevISO = facts.dailyRows.find((r) => r.iso <= todayISO && facts.lecByCode[r.revTill] !== undefined)?.iso ?? '';
  const revTracked = firstRevISO !== '' ? studyDays.filter((r) => r.iso >= firstRevISO) : [];
  const totOf = (k: 'lecTarget' | 'revActual' | 'lecActual'): number => studyDays.reduce((s, r) => s + r[k], 0);
  const revPlanToDate = revPlanToDateOf(t);
  return {
    trackedDays: revTracked.length,
    stats: {
      revWipWaitDays: quant.littlesLaw.waitDays, revDebtHrs: quant.littlesLaw.revDebtHrs, avgDailyRevHrs: quant.littlesLaw.avgDailyRevHrs,
      revDroughtDays: studyDays.length - 1 - lastRevIdx,
      zeroRevDays: revTracked.filter((r) => r.iso > firstRevISO && r.revActual <= 0.02).length,
      lecSpi: totOf('lecTarget') > 0.1 ? r2(totOf('lecActual') / totOf('lecTarget')) : 1.0,
      // v12.8.6: revision SPI = all revision credited (incl. the opening balance) / revision planned so far
      revSpi: revPlanToDate > 0.1 ? r2(numOrDefault(facts.revDoneHrs, totOf('revActual')) / revPlanToDate) : 1.0
    }
  };
}

/** Revision planned so far; today's counts once today is closed or its revision is met. */
function revPlanToDateOf(t: TrendCtx): number {
  const { ledger, todayISO } = t;
  const last = ledger[ledger.length - 1];
  const past = ledger.filter((r) => r.iso < todayISO).reduce((s, r) => s + r.revTarget, 0);
  if (last?.iso !== todayISO) return past;
  return t.todayClosed || last.revActual >= last.revTarget ? past + last.revTarget : past;
}

function dayTypeStats(subs: DaySubs) {
  return {
    wkdayMedPct: Math.round(median0(ratioPcts(subs.wd))), wkdayHits: hitsOf(subs.wd), wkdayN: subs.wd.length,
    sunMedPct: Math.round(median0(ratioPcts(subs.sun))), sunHits: hitsOf(subs.sun), sunN: subs.sun.length
  };
}

function wakeStats(life: LifeData, todayISO: string) {
  const wake = wakeInfo(life, todayISO);
  const lateAfter = sleepPlan_(life).wakeMin + 40;
  return { ...wake, wakeLate: wake.wakeMin !== null && wake.wakeMin > lateAfter, wakeLateAfterLabel: formatRelMinClock_(lateAfter) };
}

/** Hours of sleep short of the target over the last 7 nights (needs 2+ nights logged). */
function sleepDebtOf(life: LifeData, todayISO: string) {
  const recentSleep = life.recent.filter((x) => isNum(x.sleepMin) && x.date >= addDaysISO_(todayISO, -6)).slice(-7);
  const sleepTarget = sleepPlan_(life).sleepMin;
  return {
    sleepDebt7dHrs: recentSleep.length >= 2 ? r1(recentSleep.reduce((s, x) => s + Math.max(0, sleepTarget - (x.sleepMin ?? 0)), 0) / 60) : null,
    sleepNightsLogged: recentSleep.length
  };
}

function dowBarsOf(studyDays: readonly LedgerDay[]) {
  return DOW_KEYS.map((day) => {
    const sub = studyDays.filter((r) => r.dayShort === day);
    const tgts = sub.map((r) => r.totalTarget);
    return {
      day, n: sub.length, medPct: Math.round(median0(ratioPcts(sub))),
      meanPct: sub.length > 0 ? Math.round(sum(ratioPcts(sub)) / sub.length) : 0,
      medHrs: r1(median0(sub.map((r) => r.totalActual))), avgTarget: tgts.length > 0 ? r1(sum(tgts) / tgts.length) : 0
    };
  });
}

function forecastStats(facts: Facts, todayISO: string, ledger: readonly LedgerDay[], subs: DaySubs) {
  const startBk = ledger[ledger.length - 1]?.totalBacklog ?? 0;
  const fc14 = forecast14(facts, todayISO, startBk, subs);
  const lastFc = fc14[fc14.length - 1];
  return { forecast14d: fc14, fcEndSqBacklog: lastFc ? lastFc.sqBacklog : startBk, fcEndPrBacklog: lastFc ? lastFc.prBacklog : startBk };
}
type V1146 = ReturnType<typeof computeV1146Analytics_>;
