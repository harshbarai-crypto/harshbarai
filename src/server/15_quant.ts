// AFM WC 27 · 15_quant.ts · v13.4.5
// Forecasts: Monte Carlo finish dates (replaying real past days), SPI/TCPI, XmR, Markov hit odds, Bayes weekends.

function mulberry32_(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// v12.8.6: exact small-sample helpers (regularized incomplete beta) for Beta quantiles
function lnGamma_(z: number): number {
  const g = [76.18009172947146, -86.50532032941677, 24.01409824083091, -1.231739572450155, 0.1208650973866179e-2, -0.5395239384953e-5];
  let y = z, tmp = z + 5.5;
  tmp -= (z + 0.5) * Math.log(tmp);
  let ser = 1.000000000190015;
  for (const c of g) ser += c / ++y;
  return -tmp + Math.log((2.5066282746310005 * ser) / z);
}
function betaCf_(a: number, b: number, x: number): number {
  const FPMIN = 1e-300;
  const tiny = (v: number): number => (Math.abs(v) < FPMIN ? FPMIN : v);
  const qab = a + b, qap = a + 1, qam = a - 1;
  let c = 1, d = 1 / tiny(1 - (qab * x) / qap), h = d;
  for (let m = 1; m <= 200; m++) {
    const m2 = 2 * m;
    let aa = (m * (b - m) * x) / ((qam + m2) * (a + m2));
    d = 1 / tiny(1 + aa * d); c = tiny(1 + aa / c); h *= d * c;
    aa = (-(a + m) * (qab + m) * x) / ((a + m2) * (qap + m2));
    d = 1 / tiny(1 + aa * d); c = tiny(1 + aa / c);
    const del = d * c;
    h *= del;
    if (Math.abs(del - 1) < 3e-12) break;
  }
  return h;
}
function betaInc_(a: number, b: number, x: number): number {
  if (x <= 0) return 0;
  if (x >= 1) return 1;
  const bt = Math.exp(lnGamma_(a + b) - lnGamma_(a) - lnGamma_(b) + a * Math.log(x) + b * Math.log(1 - x));
  return x < (a + 1) / (a + b + 2) ? (bt * betaCf_(a, b, x)) / a : 1 - (bt * betaCf_(b, a, 1 - x)) / b;
}
function betaQuantile_(a: number, b: number, p: number): number {
  let lo = 0, hi = 1;
  for (let i = 0; i < 80; i++) {
    const mid = (lo + hi) / 2;
    if (betaInc_(a, b, mid) < p) lo = mid;
    else hi = mid;
  }
  return (lo + hi) / 2;
}

interface DayHours { l: number; r: number }
interface SimSetup {
  todayISO: string; lecLeft: number; revLeft: number; startDayOff: number; todayLecRes: number; todayRevRes: number;
  offSet: Set<string>; testSet: Set<string>; wdPool: DayHours[]; wkndPool: DayHours[]; fbWd: DayHours; fbWknd: DayHours;
  lecISO: string; revISO: string;
}
const N_SIM = 2000, MAX_DAYS = 240, SIM_SEED = 20270105;
type FixedDay = ((iso: string, dow: number) => DayHours | null) | null;

/** The next 240 days, worked out once per forecast: every run walks the same calendar. fixed: a what-if day's hours. */
interface SimDay { wknd: boolean; off: boolean; test: boolean; fixed: DayHours | null }
function simDays(s: SimSetup, fixedDay: FixedDay): SimDay[] {
  return Array.from({ length: MAX_DAYS }, (_, dayOff) => {
    const iso = addDaysISO_(s.todayISO, dayOff), dow = isoDow_(iso);
    return { wknd: dow === 0 || dow === 6, off: s.offSet.has(iso), test: s.testSet.has(iso), fixed: fixedDay?.(iso, dow) ?? null };
  });
}

/** One simulated future: days until lectures are done and until everything is done (Infinity = not in 240 days). */
function simulateOnce(s: SimSetup, days: readonly SimDay[], rng: () => number): { lec: number; all: number } {
  let lr = s.lecLeft, rr = s.revLeft, lecDone: number | null = lr <= 0.01 ? -1 : null;
  // A plain counting loop: this runs a few hundred thousand times per load
  for (let dayOff = s.startDayOff; dayOff < days.length; dayOff++) {
    const d = days[dayOff];
    if (d === undefined || d.off) continue;
    const { l, r } = simDayHours(s, d, dayOff, rng);
    // Lectures take the day's lecture hours until the main syllabus is done; after that every hour is revision
    const wasLec = lr > 0.01;
    const use = wasLec ? Math.min(l, lr) : 0;
    lr -= use;
    rr -= r + (l - use);
    if (wasLec && lr <= 0.01) lecDone = dayOff;
    if (lr <= 0.01 && rr <= 0.01) return simResult(lecDone, dayOff);
  }
  return simResult(lecDone, Infinity);
}

const simResult = (lecDone: number | null, all: number): { lec: number; all: number } => ({ lec: lecDone === null ? Infinity : Math.max(0, lecDone), all });

/** A day's hours: fixed (what-if) or drawn from your real past days; a test day loses 3 lecture hours; today is capped. */
function simDayHours(s: SimSetup, d: SimDay, dayOff: number, rng: () => number): DayHours {
  const p = d.fixed ?? drawDay(s, d, rng);
  if (!d.test && dayOff !== 0) return p;
  const l = d.test ? Math.max(0, p.l - 3) : p.l;
  return dayOff === 0 ? { l: Math.min(l, s.todayLecRes), r: Math.min(p.r, s.todayRevRes) } : { l, r: p.r };
}

function drawDay(s: SimSetup, d: SimDay, rng: () => number): DayHours {
  const pool = d.wknd ? s.wkndPool : s.wdPool; // an empty pool draws index 0 -> the fallback day
  return pool[Math.floor(rng() * pool.length)] ?? (d.wknd ? s.fbWknd : s.fbWd);
}

function runSims_(s: SimSetup, fixedDay: FixedDay) {
  const days = simDays(s, fixedDay);
  const lecLast = diffDaysISO_(s.todayISO, s.lecISO), revLast = diffDaysISO_(s.todayISO, s.revISO); // last day offsets in time
  const lecOffs: number[] = [], allOffs: number[] = [];
  let hitLec = 0, hitGoal = 0;
  for (let i = 0; i < N_SIM; i++) {
    // v12.8.8: one random stream per run, so one run can't reshuffle the next
    const out = simulateOnce(s, days, mulberry32_((SIM_SEED + Math.imul(i + 1, 2654435761)) >>> 0));
    lecOffs.push(out.lec); allOffs.push(out.all);
    const okLec = out.lec <= lecLast, okAll = out.all <= revLast; // Infinity (never) is never in time
    if (okLec) hitLec++;
    if (okLec && okAll) hitGoal++;
  }
  lecOffs.sort((a, b) => a - b);
  allOffs.sort((a, b) => a - b);
  return { lecOffs, allOffs, hitLec, hitGoal };
}

/** The next 2 full weekends (from the first Saturday), skipping days off. */
function nextTwoWeekends(todayISO: string, offSet: Set<string>): string[] {
  const out: string[] = [];
  let started = false;
  for (let off = 1; off < 60 && out.length < 4; off++) {
    const iso = addDaysISO_(todayISO, off);
    if (offSet.has(iso)) continue;
    const dow = isoDow_(iso);
    if (dow === 6) started = true;
    if (started && (dow === 6 || dow === 0)) out.push(iso);
  }
  return out;
}

function forecastLabel(p50ISO: string | null, lateDays: number, lecISO: string, revISO: string): string {
  if (p50ISO === null) return 'UNFINISHABLE (>240d)';
  if (p50ISO <= lecISO) return 'AHEAD · ALL BY ' + formatIsoToShort_(lecISO);
  if (lateDays <= 0) return 'ON TRACK · BY ' + formatIsoToShort_(revISO);
  return `${lateDays <= 7 ? 'AT RISK' : 'OFF PACE'} · ${lateDays}d LATE`;
}

/** Counterfactual: your real weekday average, weekends at 85% of plan -> when everything is done. */
function fixedWeekendFinish(s: SimSetup, plan: PlanConfig): string {
  const wdMean = s.wdPool.length > 0 ? s.wdPool.reduce((acc, v) => acc + v.l + v.r, 0) / s.wdPool.length : s.fbWd.l + s.fbWd.r;
  const fixedSat = (num(plan.satLec) + num(plan.satRev)) * 0.85;
  const fixedSun = (num(plan.sunLec) + num(plan.sunRev)) * 0.85;
  let rem = s.lecLeft + s.revLeft, off = s.startDayOff;
  while (rem > 0.01 && off < MAX_DAYS) {
    const iso = addDaysISO_(s.todayISO, off);
    if (!s.offSet.has(iso)) {
      const dow = isoDow_(iso);
      const wkndH = dow === 6 ? fixedSat : fixedSun;
      let h = isWeekdayDow(dow) ? wdMean : wkndH;
      if (s.testSet.has(iso)) h = Math.max(0, h - 3);
      if (off === 0) h = Math.min(h, s.todayLecRes + s.todayRevRes);
      rem -= h;
    }
    if (rem > 0.01) off++;
  }
  return addDaysISO_(s.todayISO, off);
}

/** Markov chain on consecutive judged days: P(hit after hit), P(hit after miss). */
function markovOf(rows: readonly DayRow[], fallbackHitPct: number) {
  let hh = 0, hm = 0, mh = 0, mm = 0;
  const hits = rows.map(dayFairPct_).filter((p): p is number => p !== null).map((p) => p >= CONFIG.HIT_THRESHOLD_PCT);
  hits.forEach((cH, i) => {
    if (i === 0) return;
    const pH = hits[i - 1] === true;
    if (pH && cH) hh++; else if (pH) hm++; else if (cH) mh++; else mm++;
  });
  const pStayHit = hh + hm > 0 ? hh / (hh + hm) : 0.7;
  const pBounce = mh + mm > 0 ? mh / (mh + mm) : 0.5;
  const longRunHitPct = pBounce + (1 - pStayHit) > 0 ? Math.round((pBounce / (pBounce + (1 - pStayHit))) * 100) : fallbackHitPct;
  return { pStayHitPct: Math.round(pStayHit * 100), pBouncePct: Math.round(pBounce * 100), longRunHitPct };
}

function xmrOf(rows: readonly DayRow[]) {
  const hrs = rows.map(dayTotCreditHrs_);
  const meanH = hrs.length > 0 ? sum(hrs) / hrs.length : 0;
  let mrSum = 0;
  for (let i = 1; i < hrs.length; i++) mrSum += Math.abs((hrs[i] ?? 0) - (hrs[i - 1] ?? 0));
  const avgMR = hrs.length > 1 ? mrSum / (hrs.length - 1) : 0;
  const lcl = r1(Math.max(0, meanH - 2.66 * avgMR));
  let ddSq = 0;
  for (const d of rows) { const sf = Math.max(0, dayFairTgtHrs_(d) - dayTotCreditHrs_(d)); ddSq += sf * sf; }
  return {
    mean: r1(meanH), lcl,
    belowLclCount: hrs.filter((h) => h < lcl).length,
    underHalfCount: rows.filter((d) => dayFairTgtHrs_(d) > 0 && dayTotCreditHrs_(d) < dayFairTgtHrs_(d) * 0.5).length,
    downsideDev: rows.length > 0 ? r2(Math.sqrt(ddSq / rows.length)) : 0
  };
}

const realPastDays = (rows: readonly DayRow[], todayISO: string): DayRow[] =>
  rows.filter((d) => d.iso < todayISO && !d.isDayOff && !(d.testHrs > 0) && d.dataTrust === 'real');

function simSetup(facts: Facts, todayISO: string, goal: Goal, plan: PlanConfig): SimSetup {
  const lecLeft = Math.max(0, facts.mainSyllabusHrs - facts.latestCumHrs);
  const revLeft = Math.max(0, facts.revTotalHrs - facts.revDoneHrs);
  const today = simToday(facts, todayISO);
  const realPast = realPastDays(facts.dailyRows, todayISO);
  const toPair = (d: DayRow): DayHours => ({ l: pos(d.creditedWatchedHrs), r: pos(d.revDoneHrs) });
  return {
    todayISO, lecLeft, revLeft, startDayOff: lecLeft + revLeft > 0.01 && today.closed ? 1 : 0,
    todayLecRes: today.lec, todayRevRes: today.rev,
    offSet: new Set(facts.offDates), testSet: new Set(facts.testDates),
    wdPool: realPast.filter((d) => d.dayType === 'wd').map(toPair), wkndPool: realPast.filter((d) => d.dayType !== 'wd').map(toPair),
    fbWd: { l: num(plan.wdLec), r: num(plan.wdRev) }, fbWknd: { l: num(plan.satLec), r: num(plan.satRev) },
    lecISO: goal.lecDeadlineISO, revISO: goal.revDeadlineISO
  };
}

/** Today's unfinished hours; a day marked done or off is closed (the forecast starts tomorrow). */
function simToday(facts: Facts, todayISO: string): TodayLeft {
  const today = facts.todayObj ?? facts.dailyRows.find((d) => d.iso === todayISO);
  if (!today) return { closed: false, lec: 0, rev: 0 };
  if (today.done || today.isDayOff) return { closed: true, lec: 0, rev: 0 };
  return { closed: false, lec: Math.max(0, today.lecTargetHrs - today.watchedHrs), rev: Math.max(0, today.revTargetHrs - today.revDoneHrs) };
}

function computeQuantStats_(facts: Facts, stats: StudyStats, todayISO: string, plan: PlanConfig) {
  const rows = facts.dailyRows;
  const goal = stats.goal;
  const { lecDeadlineISO: lecISO, revDeadlineISO: revISO } = goal;
  const s = simSetup(facts, todayISO, goal, plan);
  const evalRows = rows.filter((d) => d.iso <= todayISO && !d.isDayOff && !(d.testHrs > 0) && (d.iso < todayISO || d.done));
  const mc = monteCarloOf(s, rows, plan);
  const fixedWkndISO = fixedWeekendFinish(s, plan);
  return {
    ...scheduleIndex(facts, goal, s.lecLeft + s.revLeft, todayISO),
    deadlineISO: lecISO, revDeadlineISO: revISO, forecastLabel: forecastLabel(mc.p50ISO, mc.lateDays, lecISO, revISO),
    monteCarlo: mc.monteCarlo,
    markov: markovOf(evalRows, stats.hitRatePct),
    xmr: xmrOf(evalRows),
    counterfactuals: {
      fixedWkndISO, fixedWkndLabel: formatIsoToShort_(fixedWkndISO),
      fixedWkndDaysEarlier: mc.p50ISO !== null ? Math.max(0, diffDaysISO_(fixedWkndISO, mc.p50ISO)) : 0, halfDayFloorSavedHrs: r1(halfDayFloorSaved(evalRows))
    },
    bayesianWknd: bayesWkndOf(realPastDays(rows, todayISO)),
    littlesLaw: littlesLawOf(facts, todayISO),
    leftToday: {
      lecHrs: Math.max(0, r1((facts.todayTargetMins - facts.todayWatchedMins) / 60)),
      revHrs: Math.max(0, r1((facts.todayRevTargetMins - facts.todayRevDoneMins) / 60))
    }
  };
}

/** v12.8.6: SPI / TCPI count lectures + revision (only what was done since the plan began). */
function scheduleIndex(facts: Facts, goal: Goal, left: number, todayISO: string) {
  const past = facts.dailyRows.filter((d) => d.iso < todayISO);
  const plannedAsOfYest = past.reduce((acc, d) => acc + d.lecTargetHrs, 0) + past.reduce((acc, d) => acc + d.revTargetHrs, 0);
  const noCapLeft = left > 0.01 ? 999 : 0;
  return {
    spi: plannedAsOfYest > 0 ? r2((facts.latestCumHrs - facts.openHrs + facts.revDoneHrs) / plannedAsOfYest) : 1.0,
    tcpiPct: goal.planCapHrs > 0 ? Math.round((left / goal.planCapHrs) * 100) : noCapLeft
  };
}

/** 2,000 simulated futures from your real days: the dates by which 50 / 80 / 95% of them finish, and the chance of making the goal. */
function monteCarloOf(s: SimSetup, rows: readonly DayRow[], plan: PlanConfig) {
  const base = runSims_(s, null);
  const isoAt = (off: number | undefined): string | null => (off !== undefined && isFinite(off) ? addDaysISO_(s.todayISO, off) : null);
  const at = (offs: readonly number[], share: number): string | null => isoAt(offs[Math.floor(N_SIM * share)]);
  const p50ISO = at(base.allOffs, 0.5), p80ISO = at(base.allOffs, 0.8), p95ISO = at(base.allOffs, 0.95);
  const lecP50ISO = at(base.lecOffs, 0.5), lecP80ISO = at(base.lecOffs, 0.8), lecP95ISO = at(base.lecOffs, 0.95);
  const lecLateDays = lecP50ISO !== null ? diffDaysISO_(s.lecISO, lecP50ISO) : 999;
  const allLateDays = p50ISO !== null ? diffDaysISO_(s.revISO, p50ISO) : 999;
  const pctOfSims = (n: number): number => Math.round((n / N_SIM) * 100);
  const label = (iso: string | null): string => (iso !== null ? formatIsoToShort_(iso) : 'Unfinishable (>240d)');
  const w = weekendWhatIf(s, rows, plan);
  return {
    p50ISO, lateDays: Math.max(lecLateDays, allLateDays),
    monteCarlo: {
      runs: N_SIM, p50ISO, p80ISO, p95ISO, lecP50ISO, lecP80ISO, lecP95ISO,
      p50Label: label(p50ISO), p80Label: label(p80ISO), p95Label: label(p95ISO),
      lecP50Label: label(lecP50ISO), lecP80Label: label(lecP80ISO), lecP95Label: label(lecP95ISO),
      lecDone: s.lecLeft <= 0.01, allDone: s.lecLeft + s.revLeft <= 0.01,
      probByDeadlinePct: pctOfSims(base.hitGoal), probLecPct: pctOfSims(base.hitLec),
      next2WkndsAtTargetProbPct: pctOfSims(w.hitGoal),
      next2WkndsSatLabel: w.wknds[0] !== undefined ? formatIsoToShort_(w.wknds[0]) : '', next2WkndsSunLabel: w.wknds[1] !== undefined ? formatIsoToShort_(w.wknds[1]) : '',
      poolN: { wd: s.wdPool.length, wknd: s.wkndPool.length }
    }
  };
}

/** What-if: the next 2 full weekends at their planned hours, everything else unchanged. */
function weekendWhatIf(s: SimSetup, rows: readonly DayRow[], plan: PlanConfig): { wknds: string[]; hitGoal: number } {
  const wknds = nextTwoWeekends(s.todayISO, s.offSet);
  const rowByISO = indexBy(rows, (d) => d.iso);
  const planDay = (iso: string, dow: number): DayHours => {
    const row = rowByISO[iso];
    if (row && row.lecTargetHrs + row.revTargetHrs > 0) return { l: row.lecTargetHrs, r: row.revTargetHrs };
    return dow === 6 ? { l: num(plan.satLec), r: num(plan.satRev) } : { l: num(plan.sunLec), r: num(plan.sunRev) };
  };
  return { wknds, hitGoal: runSims_(s, (iso, dow) => (wknds.includes(iso) ? planDay(iso, dow) : null)).hitGoal };
}

/** Hours that would have been saved if every judged day had made at least half its target. */
function halfDayFloorSaved(evalRows: readonly DayRow[]): number {
  let saved = 0;
  for (const d of evalRows) {
    const floor = dayTotTgtHrs_(d) * 0.5, act = dayTotCreditHrs_(d);
    if (act < floor) saved += floor - act;
  }
  return saved;
}

/** Weekend hit rate: Beta(1 + hits, 1 + misses) with exact 5% / 95% quantiles. */
function bayesWkndOf(realPast: readonly DayRow[]) {
  const wkndPcts = realPast.filter((d) => d.dayType !== 'wd').map(dayFairPct_).filter((p): p is number => p !== null);
  const wkndHits = wkndPcts.filter((p) => p >= CONFIG.HIT_THRESHOLD_PCT).length;
  const alpha = 1 + wkndHits, beta = 1 + (wkndPcts.length - wkndHits);
  return {
    n: wkndPcts.length, hits: wkndHits, meanPct: Math.round((alpha / (alpha + beta)) * 100),
    low90Pct: Math.round(betaQuantile_(alpha, beta, 0.05) * 100), high90Pct: Math.round(betaQuantile_(alpha, beta, 0.95) * 100)
  };
}

/** Little's Law: revision queue now / revision done per day over the last 7 calendar days (incl. today). */
function littlesLawOf(facts: Facts, todayISO: string) {
  const revDebtHrs = r1(facts.revDebtMins / 60);
  const winFrom = addDaysISO_(todayISO, -6);
  const avgDailyRevRate = facts.dailyRows.filter((d) => d.iso >= winFrom && d.iso <= todayISO).reduce((acc, d) => acc + d.revDoneHrs, 0) / 7;
  const stuckDays = revDebtHrs > 0 ? 99 : 0;
  return { revDebtHrs, avgDailyRevHrs: r2(avgDailyRevRate), waitDays: avgDailyRevRate > 0.05 ? r1(revDebtHrs / avgDailyRevRate) : stuckDays };
}
type QuantStats = ReturnType<typeof computeQuantStats_>;
