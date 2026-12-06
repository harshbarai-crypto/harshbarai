// Trends tab ("v1146"): day-by-day backlog ledger, EWMA load ratio, crash risk, sleep debt, 14-day forecast.

interface LedgerDay {
  iso: string; label: string; dayShort: string; isOff: boolean; isTodayLive: boolean; lecTarget: number; revTarget: number;
  lecActual: number; revActual: number; totalActual: number; totalTarget: number; fairTarget?: number; isTest: boolean;
  lecBacklog: number; revBacklog: number; totalBacklog: number; netDelta: number;
}

/** Backlog = plan position minus syllabus position, plus unrevised lecture hours / 3. An open, unlogged today holds yesterday's. */
function buildLedger(facts: Facts, todayISO: string): LedgerDay[] {
  const mainCapH = numOrDefault(facts.mainSyllabusHrs, CONFIG.DEFAULT_MAIN_SYLLABUS_HRS);
  let cumLecT = 0, cumLecA = 0, runRevVideoHrs = 0;
  const ledger: LedgerDay[] = [];
  for (const r of facts.dailyRows.filter((d) => d.iso <= todayISO)) {
    const isOff = r.isDayOff;
    const isTodayOpen = r.iso === todayISO && !r.done;
    const isTodayUnlogged = isTodayOpen && r.watchedHrs <= 0.01 && r.revDoneHrs <= 0.01;
    const lecT = isOff ? 0 : r.lecTargetHrs;
    const revT = isOff ? 0 : r.revTargetHrs;
    const lecA = Math.max(0, r.creditedWatchedHrs);
    const revA = r.revDoneHrs;
    cumLecT += lecT;
    cumLecA += lecA;
    const revEnd = facts.lecByCode[r.revTill]?.endHrs;
    if (revEnd !== undefined && revEnd > runRevVideoHrs) runRevVideoHrs = revEnd;
    else if (revA > 0.01) runRevVideoHrs += revA * 3;
    const effCumLec = r.cumHrs > 0 ? r.cumHrs : cumLecA;
    const effPlanPos = r.planPos !== null && r.planPos > 0 ? r.planPos : cumLecT;
    const prev = ledger[ledger.length - 1];
    const hold = isTodayUnlogged && prev !== undefined;
    const lecBacklog = hold ? prev.lecBacklog : r1((isTodayOpen ? r.startPos : effPlanPos) - effCumLec);
    const revBacklog = hold ? prev.revBacklog : r1(Math.max(0, Math.min(effCumLec, mainCapH) - runRevVideoHrs) / 3);
    const totalBacklog = r1(lecBacklog + revBacklog);
    ledger.push({
      iso: r.iso, label: r.label, dayShort: r.dayShort, isOff, isTodayLive: isTodayUnlogged, lecTarget: lecT, revTarget: revT,
      lecActual: r1(lecA), revActual: r1(revA), totalActual: r1(lecA + revA), totalTarget: r1(lecT + revT),
      fairTarget: isOff ? 0 : r2(dayFairTgtHrs_(r)), // crash / hit ratios use the Fair Target; backlog stays Plan
      isTest: r.testHrs > 0, lecBacklog, revBacklog, totalBacklog,
      netDelta: isTodayUnlogged ? 0 : r1(totalBacklog - (prev?.totalBacklog ?? 0))
    });
  }
  return ledger;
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
  const late = days.filter((x) => x.wake !== null && x.wake > lateAfterMin);
  const onTime = days.filter((x) => x.wake !== null && x.wake <= lateAfterMin);
  return {
    crashRiskPct: pool.length >= minN ? Math.round(((crashes + 1) / (pool.length + 2)) * 100) : null,
    crashFactors: {
      basis: pool.length >= minN ? (wakeKnown ? 'wake' : 'dayType') : 'few',
      isWeekend: todayWknd, wakeKnown, wakeLate, crashes, n: pool.length, minN,
      lateAfterMin, lateAfterLabel: formatRelMinClock_(lateAfterMin),
      lateC: late.filter((x) => x.crash).length, lateN: late.length, onC: onTime.filter((x) => x.crash).length, onN: onTime.length
    }
  };
}

/** 14 days ahead: status quo (your median day by type) vs protected Sundays. */
function forecast14(facts: Facts, todayISO: string, startBk: number, subs: Record<'wd' | 'sat' | 'sun', LedgerDay[]>) {
  const tot = (xs: LedgerDay[]): number[] => xs.map((r) => r.totalActual);
  const wkdMedH = numOrDefault(median0(tot(subs.wd)), 5.2);
  const satMedH = numOrDefault(median0(tot(subs.sat)), 6.4);
  const sunMedH = subs.sun.length > 0 ? median0(tot(subs.sun)) : 1.5;
  let sq = startBk, pr = startBk;
  return facts.dailyRows.filter((r) => r.iso > todayISO).slice(0, 14).map((fr) => {
    const tgt = fr.isDayOff ? 0 : fr.lecTargetHrs + fr.revTargetHrs;
    const sqH = fr.isDayOff ? 0 : fr.dayShort === 'Sun' ? sunMedH : fr.dayShort === 'Sat' ? satMedH : wkdMedH;
    const prH = fr.isDayOff ? 0 : fr.dayShort === 'Sun' ? Math.max(sunMedH, Math.min(6.0, tgt * 0.75)) : sqH;
    sq = r1(sq + (tgt - sqH));
    pr = r1(pr + (tgt - prH));
    return { iso: fr.iso, label: fr.label, dayShort: fr.dayShort, targetHrs: r1(tgt), sqBacklog: sq, prBacklog: pr };
  });
}

function computeV1146Analytics_(facts: Facts, quant: QuantStats, life: LifeData, todayISO: string) {
  const ledger = buildLedger(facts, todayISO);
  const acwrSeries = acwrSeriesOf(ledger);
  const latestAcwr = acwrSeries[acwrSeries.length - 1] ?? { acwr: 1.0, acuteHrs: 0, chronicHrs: 0 };
  // v12.8.6: today counts only once it is closed
  const todayClosed = facts.todayObj?.iso === todayISO && facts.todayObj.done;
  const studyDays = ledger.filter((r) => !r.isOff && !r.isTest && r.totalTarget > 0 && (r.iso < todayISO || todayClosed));
  const ratios = studyDays.map(ledgerRatio);
  const mar = 0.85;
  const meanRatio = ratios.length > 0 ? sum(ratios) / ratios.length : 0;
  const downDev = Math.sqrt(ratios.length > 0 ? ratios.reduce((s, x) => { const d = Math.min(0, x - mar); return s + d * d; }, 0) / ratios.length : 0);
  const crashCount = ratios.filter((x) => x < 0.5).length;
  const lastRevIdx = studyDays.map((r) => r.revActual > 0.02).lastIndexOf(true);
  // v12.8.6: days before the first "Revised till" log were never tracked; the first log day carries the opening balance
  const firstRevISO = facts.dailyRows.find((r) => r.iso <= todayISO && facts.lecByCode[r.revTill] !== undefined)?.iso ?? '';
  const revTracked = firstRevISO !== '' ? studyDays.filter((r) => r.iso >= firstRevISO) : [];
  const totOf = (k: 'lecTarget' | 'revActual' | 'lecActual'): number => studyDays.reduce((s, r) => s + r[k], 0);
  const todayRow = ledger[ledger.length - 1]?.iso === todayISO ? ledger[ledger.length - 1] : undefined;
  let revPlanToDate = ledger.filter((r) => r.iso < todayISO).reduce((s, r) => s + r.revTarget, 0);
  if (todayRow && (todayClosed || todayRow.revActual >= todayRow.revTarget)) revPlanToDate += todayRow.revTarget;
  const pcts = (xs: LedgerDay[]): number[] => xs.map((r) => ledgerRatio(r) * 100);
  const subs = {
    wd: studyDays.filter((r) => r.dayShort !== 'Sat' && r.dayShort !== 'Sun'),
    sat: studyDays.filter((r) => r.dayShort === 'Sat'),
    sun: studyDays.filter((r) => r.dayShort === 'Sun')
  };
  const hits = (xs: LedgerDay[]): number => xs.filter((r) => ledgerRatio(r) >= 0.9).length;
  const recentSleep = life.recent.filter((x) => isNum(x.sleepMin) && x.date >= addDaysISO_(todayISO, -6)).slice(-7);
  const sleepTarget = sleepPlan_(life).sleepMin;
  const wake = wakeInfo(life, todayISO);
  const wakeLateAfterMin = sleepPlan_(life).wakeMin + 40;
  const startBk = ledger[ledger.length - 1]?.totalBacklog ?? 0;
  const fc14 = forecast14(facts, todayISO, startBk, subs);
  const lastFc = fc14[fc14.length - 1];

  return {
    sortino: downDev > 0.01 ? r2((meanRatio - mar) / downDev) : meanRatio >= mar ? 2.0 : 0.0,
    meanRatioPct: Math.round(meanRatio * 100),
    ewmaAcwr: latestAcwr.acwr, acuteHrs: latestAcwr.acuteHrs, chronicHrs: latestAcwr.chronicHrs,
    mtbfDays: crashCount > 0 ? r1(studyDays.length / crashCount) : studyDays.length,
    crashCount, studyDayCount: studyDays.length,
    revWipWaitDays: quant.littlesLaw.waitDays, revDebtHrs: quant.littlesLaw.revDebtHrs, avgDailyRevHrs: quant.littlesLaw.avgDailyRevHrs,
    revDroughtDays: studyDays.length - 1 - lastRevIdx,
    zeroRevDays: revTracked.filter((r) => r.iso > firstRevISO && r.revActual <= 0.02).length,
    lecSpi: totOf('lecTarget') > 0.1 ? r2(totOf('lecActual') / totOf('lecTarget')) : 1.0,
    // v12.8.6: revision SPI = all revision credited (incl. the opening balance) / revision planned so far
    revSpi: revPlanToDate > 0.1 ? r2(numOrDefault(facts.revDoneHrs, totOf('revActual')) / revPlanToDate) : 1.0,
    wkdayMedPct: Math.round(median0(pcts(subs.wd))), wkdayHits: hits(subs.wd), wkdayN: subs.wd.length,
    sunMedPct: Math.round(median0(pcts(subs.sun))), sunHits: hits(subs.sun), sunN: subs.sun.length,
    ...crashRiskOf(facts, life, todayISO, wake),
    revTrackedDayCount: revTracked.length, firstRevISO,
    isTodaySunday: facts.todayObj?.dayShort === 'Sun',
    ...wake,
    wakeLate: wake.wakeMin !== null && wake.wakeMin > wakeLateAfterMin,
    wakeLateAfterLabel: formatRelMinClock_(wakeLateAfterMin),
    sleepDebt7dHrs: recentSleep.length >= 2 ? r1(recentSleep.reduce((s, x) => s + Math.max(0, sleepTarget - (x.sleepMin ?? 0)), 0) / 60) : null,
    sleepNightsLogged: recentSleep.length,
    backlogLedger: ledger.slice(-14).reverse(),
    backlogTrend14: ledger.slice(-14),
    acwrSeries14: acwrSeries.slice(-14),
    dowBars: DOW_KEYS.map((day) => {
      const sub = studyDays.filter((r) => r.dayShort === day);
      const tgts = sub.map((r) => r.totalTarget);
      return {
        day, n: sub.length, medPct: Math.round(median0(pcts(sub))),
        meanPct: sub.length > 0 ? Math.round(sum(pcts(sub)) / sub.length) : 0,
        medHrs: r1(median0(sub.map((r) => r.totalActual))), avgTarget: tgts.length > 0 ? r1(sum(tgts) / tgts.length) : 0
      };
    }),
    forecast14d: fc14,
    fcEndSqBacklog: lastFc ? lastFc.sqBacklog : startBk,
    fcEndPrBacklog: lastFc ? lastFc.prBacklog : startBk
  };
}
type V1146 = ReturnType<typeof computeV1146Analytics_>;
