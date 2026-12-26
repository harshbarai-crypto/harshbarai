// AFM WC 27 · 14_stats.ts · v13.4.5
// Study stats: the goal (two finish lines), recent form, Performance Index, streaks, hours lost.

function calcStats_(arr: readonly number[]) {
  if (arr.length === 0) return { n: 0, avg: 0, median: 0, mode: 0, sd: 0, variance: 0, cv: 0, q1: 0, iqr: 0, min: 0, max: 0 };
  const s = [...arr].sort((a, b) => a - b);
  const at = (i: number): number => s[i] ?? 0;
  const n = s.length;
  const mean = sum(s) / n;
  const mid = Math.floor(n / 2);
  const median = n % 2 !== 0 ? at(mid) : (at(mid - 1) + at(mid)) / 2;
  const variance = s.reduce((acc, v) => acc + Math.pow(v - mean, 2), 0) / n;
  const sd = Math.sqrt(variance);
  const q1 = at(Math.floor((n - 1) * 0.25)), q3 = at(Math.floor((n - 1) * 0.75));
  const freq = new Map<number, number>();
  let mode = at(0), bestCount = 0;
  for (const v of s) {
    const b = Math.round(v * 2) / 2;
    const f = (freq.get(b) ?? 0) + 1;
    freq.set(b, f);
    if (f > bestCount || (f === bestCount && b > mode)) { bestCount = f; mode = b; }
  }
  return {
    n, avg: r1(mean), median: r1(median), mode, sd: r2(sd), variance: r2(variance), cv: Math.round(mean > 0 ? (sd / mean) * 100 : 0),
    q1: r1(q1), iqr: r1(q3 - q1), min: r1(at(0)), max: r1(at(n - 1))
  };
}

/** v12.8.6: the goal = main lectures by the Hard deadline + their 3:1 revision by the Revision deadline. */
function goalDeadlines_(plan: PlanConfig): { lecISO: string; revISO: string } {
  const lecISO = firstStr(plan.deadlineISO, CONFIG.DEADLINE_ISO);
  const revISO = firstStr(plan.revDeadlineISO, CONFIG.REV_DEADLINE_ISO);
  return { lecISO, revISO: revISO < lecISO ? lecISO : revISO };
}

function computeGoal_(facts: Facts, todayISO: string, plan: PlanConfig) {
  const dl = goalDeadlines_(plan);
  const rate = (k: keyof Rates): number => num(plan[k]);
  const today = todayLeftHrs(facts, todayISO);
  const lecLeft = Math.max(0, facts.mainSyllabusHrs - facts.latestCumHrs);
  const revTotal = facts.revTotalHrs;
  const revLeft = Math.max(0, revTotal - facts.revDoneHrs);
  const tot: PlanTotals = { wd: rate('wdLec') + rate('wdRev'), sat: rate('satLec') + rate('satRev'), sun: rate('sunLec') + rate('sunRev') };
  const n = countPlanDays({ todayISO, dl, offSet: new Set(facts.offDates), today, tot });
  // Past a finish line with work left: no per-day number (null); the cards say "Past deadline"
  const lecPerDay = perDayOrNull(lecLeft, n.lecDays);
  const revPerDay = perDayOrNull(revLeft, n.revDays);
  // Weekdays at plan hours -> what every Saturday and Sunday has to carry
  const weTotal = n.nWeRev > 0 ? Math.max(0, (lecLeft + revLeft - today.lec - today.rev - n.nWdRev * tot.wd) / n.nWeRev) : null;
  const weLec = n.nWeLec > 0 ? Math.max(0, (lecLeft - today.lec - n.nWdLec * rate('wdLec')) / n.nWeLec) : null;
  return {
    lecDeadlineISO: dl.lecISO, revDeadlineISO: dl.revISO,
    lecLeftHrs: r1(lecLeft), revLeftHrs: r1(revLeft), revTotalHrs: r1(revTotal), totalLeftHrs: r1(lecLeft + revLeft), revDays: n.revDays,
    lecPerDay: lecPerDay === null ? null : r1(lecPerDay), revPerDay: revPerDay === null ? null : r1(revPerDay),
    needPerDay: r1((lecPerDay ?? lecLeft) + (revPerDay ?? revLeft)),
    wdTargetHrs: r1(tot.wd), weekendNeedHrs: weTotal === null ? null : r1(Math.max(weTotal, weLec ?? 0)), planCapHrs: r1(n.planCap)
  };
}

interface PlanTotals { wd: number; sat: number; sun: number }
interface TodayLeft { closed: boolean; lec: number; rev: number }
interface GoalWalk { todayISO: string; dl: { lecISO: string; revISO: string }; offSet: Set<string>; today: TodayLeft; tot: PlanTotals }
interface PlanDayCounts { lecDays: number; revDays: number; nWdLec: number; nWeLec: number; nWdRev: number; nWeRev: number; planCap: number }

/** Today's unfinished hours. Closed = logged as done or a real day off ("Y"); a 0-hour buffer row still counts as a day. */
function todayLeftHrs(facts: Facts, todayISO: string): TodayLeft {
  const today = facts.dailyRows.find((d) => d.iso === todayISO);
  if (!today) return { closed: false, lec: 0, rev: 0 };
  if (today.done || facts.offDates.includes(todayISO)) return { closed: true, lec: 0, rev: 0 };
  return { closed: false, lec: Math.max(0, today.lecTargetHrs - today.watchedHrs), rev: Math.max(0, today.revTargetHrs - today.revDoneHrs) };
}

/** Study days left before each deadline (days off skipped), split weekday/weekend, and the plan hours they hold. */
function countPlanDays(g: GoalWalk): PlanDayCounts {
  const n: PlanDayCounts = { lecDays: 0, revDays: 0, nWdLec: 0, nWeLec: 0, nWdRev: 0, nWeRev: 0, planCap: 0 };
  for (let off = 0; off < 400; off++) {
    const iso = addDaysISO_(g.todayISO, off);
    if (iso > g.dl.revISO) break;
    if (g.offSet.has(iso) || (off === 0 && g.today.closed)) continue;
    const inLec = iso <= g.dl.lecISO;
    n.revDays++;
    if (inLec) n.lecDays++;
    if (off === 0) n.planCap += g.today.lec + g.today.rev;
    else countFutureDay(n, isoDow_(iso), inLec, g.tot);
  }
  return n;
}

function countFutureDay(n: PlanDayCounts, dow: number, inLec: boolean, tot: PlanTotals): void {
  if (isWeekdayDow(dow)) {
    n.planCap += tot.wd;
    n.nWdRev++;
    if (inLec) n.nWdLec++;
    return;
  }
  n.planCap += dow === 6 ? tot.sat : tot.sun;
  n.nWeRev++;
  if (inLec) n.nWeLec++;
}

/** Hours a day to finish by the deadline; null when past it with work left. */
function perDayOrNull(left: number, days: number): number | null {
  if (days > 0) return left / days;
  return left > 0.01 ? null : 0;
}
type Goal = ReturnType<typeof computeGoal_>;

const DOW_KEYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'] as const;
interface DowAcc { n: number; lA: number; lT: number; rN: number; rA: number; rT: number }
interface EvalDay { iso: string; h: number; sH: number; tL: number; fT: number; pct: number; rawPct: number; isHit: boolean; isUnderHalf: boolean; isUnderHalfPlan: boolean; rH: number; dataTrust: DataTrust }
interface Last7Day {
  label: string; hrs: number; target: number; revHrs: number; revTarget: number; fairTarget?: number; isToday: boolean; isRest?: true;
}

/** Hours lost vs the Fair Target on a missed day: weekends, the library block (first 3h), office/home (the rest). */
function lossOf(d: DayRow, fT: number, hT: number): { lib: number; offHome: number; wknd: number } {
  const shortH = Math.max(0, fT - hT);
  if (d.dayType !== 'wd') return { lib: 0, offHome: 0, wknd: shortH };
  const lib = Math.max(0, Math.min(3.0, fT) - hT);
  return { lib, offHome: Math.max(0, shortH - lib), wknd: 0 };
}

function isReserveLecture_(lec: Lecture | undefined, mainCap: number): boolean {
  if (!lec) return true;
  const c = lec.code.trim().toLowerCase();
  return c.startsWith('theory') || c.startsWith('ai_') || c.startsWith('ai ') || lec.startHrs >= mainCap - 0.02;
}

function oldestUnrevised(facts: Facts, todayISO: string): { code: string; days: number } {
  const first = facts.lectures.find((l) => !isReserveLecture_(l, facts.mainSyllabusHrs) && l.endHrs > facts.revisedLectureHrs + 0.02 && l.startHrs < facts.latestCumHrs - 0.02);
  if (!first) return { code: '', days: 0 };
  const watched = facts.dailyRows.find((d) => d.iso <= todayISO && d.cumHrs >= first.endHrs - 0.05);
  return { code: first.code, days: watched ? Math.max(0, diffDaysISO_(watched.iso, todayISO)) : 0 };
}

function weekTotals(rows: readonly DayRow[], todayISO: string) {
  const dow = isoDow_(todayISO);
  const monIso = addDaysISO_(todayISO, -(dow === 0 ? 6 : dow - 1));
  const sunIso = addDaysISO_(monIso, 6);
  let lecDone = 0, lecTgt = 0, revDone = 0, revTgt = 0;
  for (const d of rows) {
    if (d.iso >= monIso && d.iso <= todayISO) { lecDone += d.creditedWatchedHrs; revDone += d.revDoneHrs; }
    if (d.iso >= monIso && d.iso <= sunIso && !d.isDayOff) { lecTgt += d.lecTargetHrs; revTgt += d.revTargetHrs; }
  }
  return {
    thisWeekLecHrs: r1(lecDone), thisWeekLecTargetHrs: r1(numOrDefault(lecTgt, 32)),
    thisWeekRevHrs: r1(revDone), thisWeekRevTargetHrs: r1(numOrDefault(revTgt, 10.75))
  };
}

/**
 * v13.4.3: actual vs planned hours of every Mon-Sun week so far (rows go top to bottom, by date), counted like weekTotals.
 * W1 starts on the first Monday; the days before it are W0. The current week carries its full plan.
 */
function weeklyHistoryOf(rows: readonly DayRow[], todayISO: string) {
  const weeks: { wk: number; startISO: string; endISO: string; lec: number; rev: number; lecPlan: number; revPlan: number }[] = [];
  for (const d of rows) {
    const dow = isoDow_(d.iso);
    const sunIso = addDaysISO_(d.iso, dow === 0 ? 0 : 7 - dow);
    let w = weeks[weeks.length - 1];
    if (w?.endISO !== sunIso) {
      if (d.iso > todayISO) break;
      w = { wk: w ? w.wk + 1 : Number(dow === 1), startISO: d.iso, endISO: sunIso, lec: 0, rev: 0, lecPlan: 0, revPlan: 0 };
      weeks.push(w);
    }
    if (d.iso <= todayISO) { w.lec += d.creditedWatchedHrs; w.rev += d.revDoneHrs; }
    if (!d.isDayOff) { w.lecPlan += d.lecTargetHrs; w.revPlan += d.revTargetHrs; }
  }
  return weeks.map((w) => ({ ...w, lec: r1(w.lec), rev: r1(w.rev), lecPlan: r1(w.lecPlan), revPlan: r1(w.revPlan), isCurrent: w.endISO >= todayISO }));
}

interface TypeAcc { vals: number[]; tot: number[]; act: number; tgt: number }
/** Running totals over the finished days up to today. */
interface StatsAcc {
  byType: Record<DayType, TypeAcc>; allVals: number[]; totAll: number[]; lecVals: number[];
  evalList: EvalDay[]; last7: Last7Day[]; underHalfPcts: number[]; dowMap: Map<string, DowAcc>;
  hitDays: number; evalDays: number; curStreak: number; maxStreak: number; curMissStreak: number; maxMissStreak: number;
  bounceOpps: number; bounceHits: number; prevWasMiss: boolean; lossLib: number; lossOffHome: number; lossWknd: number;
  combAct: number; combTgt: number; chapHrsSum: number; chapDaysCnt: number;
}
interface StatsCtx { todayISO: string; defWdLec: number; liveStartHrs: number }
interface DayTag { label: string; isToday: boolean }

const typeAcc = (): TypeAcc => ({ vals: [], tot: [], act: 0, tgt: 0 });
function newStatsAcc(): StatsAcc {
  return {
    byType: { wd: typeAcc(), sat: typeAcc(), sun: typeAcc() }, allVals: [], totAll: [], lecVals: [],
    evalList: [], last7: [], underHalfPcts: [], dowMap: new Map(DOW_KEYS.map((k) => [k, { n: 0, lA: 0, lT: 0, rN: 0, rA: 0, rT: 0 }])),
    hitDays: 0, evalDays: 0, curStreak: 0, maxStreak: 0, curMissStreak: 0, maxMissStreak: 0,
    bounceOpps: 0, bounceHits: 0, prevWasMiss: false, lossLib: 0, lossOffHome: 0, lossWknd: 0,
    combAct: 0, combTgt: 0, chapHrsSum: 0, chapDaysCnt: 0
  };
}

function computeStats_(facts: Facts, match: MatchResult, todayISO: string, plan: PlanConfig) {
  const { dailyRows } = facts;
  const ctx: StatsCtx = { todayISO, defWdLec: numOrDefault(plan.wdLec, CONFIG.DEFAULT_PLAN.wdLec), liveStartHrs: match.liveMatch.startHrs };
  const a = newStatsAcc();
  for (const d of dailyRows) {
    if (d.iso > todayISO) break;
    if (d.iso === todayISO && !d.done) continue;
    statDay(a, d, ctx);
  }
  const out: StatsOut = { ovStats: calcStats_(a.allVals), goal: computeGoal_(facts, todayISO, plan), todayISO };
  return {
    ...formStats(a, out.ovStats), ...perfOf(a, facts, todayISO), ...habitStats(a, facts, out),
    ...paceStats(a, facts, out), ...weekTotals(dailyRows, todayISO), weeklyHistory: weeklyHistoryOf(dailyRows, todayISO), last7Days: a.last7.slice(-7)
  };
}

function statDay(a: StatsAcc, d: DayRow, ctx: StatsCtx): void {
  const tag: DayTag = { label: d.dayShort !== '' ? d.dayShort.slice(0, 2) : d.iso.slice(-2), isToday: d.iso === ctx.todayISO };
  if (d.testHrs > 0 && !d.isDayOff) {
    // Y3: revision on a test day still counts in the heatmap and combined totals
    const dow = a.dowMap.get(d.dayShort.slice(0, 3)), rH = pos(d.revDoneHrs);
    if (dow) { dow.rN++; dow.rA += rH; dow.rT += d.revTargetHrs; }
    a.combAct += rH; a.combTgt += d.revTargetHrs;
  } else if (d.isDayOff || dayTotTgtHrs_(d) <= 0) {
    restStudy(a, d, tag);
  } else {
    studyDay(a, d, tag, ctx);
  }
}

/** v12.8.9: study on a rest day counts in the trend and averages, never as a hit or miss. */
function restStudy(a: StatsAcc, d: DayRow, tag: DayTag): void {
  const lH = pos(d.creditedWatchedHrs), rvH = pos(d.revDoneHrs);
  if (lH + rvH <= 0.01) return;
  a.allVals.push(lH + rvH);
  a.last7.push({ label: tag.label, hrs: r1(lH), target: 0, revHrs: r1(rvH), revTarget: 0, isToday: tag.isToday, isRest: true });
}

function studyDay(a: StatsAcc, d: DayRow, tag: DayTag, ctx: StatsCtx): void {
  const dow = a.dowMap.get(d.dayShort.slice(0, 3));
  const h = Math.max(0, d.creditedWatchedHrs), rH = pos(d.revDoneHrs), tL = d.lecTargetHrs, tR = d.revTargetHrs;
  const hT = dayTotCreditHrs_(d), sT = dayTotScoreHrs_(d), tT = dayTotTgtHrs_(d), fT = dayFairTgtHrs_(d);
  const rawPct = (sT / fT) * 100;
  const isHit = rawPct >= CONFIG.HIT_THRESHOLD_PCT;
  const underHalf = (p: number): boolean => d.dataTrust === 'unlogged' || (d.dataTrust === 'estimated' && p < CONFIG.HIT_THRESHOLD_PCT) || p < CONFIG.COLLAPSE_THRESHOLD_PCT;
  a.allVals.push(hT); a.lecVals.push(h);
  a.evalList.push({ iso: d.iso, h: hT, sH: sT, tL: tT, fT, pct: Math.min(100, (sT / tT) * 100), rawPct, isHit, isUnderHalf: underHalf(rawPct), isUnderHalfPlan: underHalf((sT / tT) * 100), rH, dataTrust: d.dataTrust });
  a.combAct += h + rH; a.combTgt += tL + tR;
  if (dow) { dow.n++; dow.lA += h; dow.lT += tL; dow.rN++; dow.rA += rH; dow.rT += tR; }
  const t = a.byType[d.dayType];
  t.vals.push(hT); t.act += hT; t.tgt += tT; t.tot.push(h + rH);
  a.totAll.push(h + rH);
  if (d.cumHrs > ctx.liveStartHrs) { a.chapHrsSum += h; a.chapDaysCnt++; }
  countHitOrMiss(a, isHit ? null : lossOf(d, fT, hT));
  if (underHalf(rawPct)) a.underHalfPcts.push(rawPct);
  // hrs/target stay lectures-only on purpose; revHrs/revTarget feed the stacked chart
  a.last7.push({ label: tag.label, hrs: r1(h), target: r1(numOrDefault(tL, ctx.defWdLec)), revHrs: r1(rH), revTarget: r1(tR), fairTarget: r2(fT), isToday: tag.isToday });
}

/** Streaks and bounce-backs; a miss (its hours lost given) also adds to the hours lost. */
function countHitOrMiss(a: StatsAcc, miss: ReturnType<typeof lossOf> | null): void {
  a.evalDays++;
  if (a.prevWasMiss) { a.bounceOpps++; if (miss === null) a.bounceHits++; }
  a.prevWasMiss = miss !== null;
  if (miss === null) {
    a.hitDays++; a.curStreak++; a.maxStreak = Math.max(a.maxStreak, a.curStreak); a.curMissStreak = 0;
    return;
  }
  a.curStreak = 0; a.curMissStreak++; a.maxMissStreak = Math.max(a.maxMissStreak, a.curMissStreak);
  a.lossWknd += miss.wknd; a.lossLib += miss.lib; a.lossOffHome += miss.offHome;
}

interface StatsOut { ovStats: OvStats; goal: Goal; todayISO: string }
const pctOf = (a: number, t: number): number => (t > 0 ? Math.round((a / t) * 100) : 0);
type OvStats = ReturnType<typeof calcStats_>;

function formStats(a: StatsAcc, ovStats: OvStats) {
  const { allVals } = a;
  const k = Math.min(7, Math.floor(allVals.length / 2));
  const trend7d = allVals.length >= 4 ? r1(sum(allVals.slice(-k)) / k - sum(allVals.slice(-2 * k, -k)) / k) : 0;
  return {
    weekday: calcStats_(a.byType.wd.vals), sat: calcStats_(a.byType.sat.vals), sun: calcStats_(a.byType.sun.vals), overall: ovStats,
    hitRatePct: pctOf(a.hitDays, a.evalDays), hitDays: a.hitDays, evalDays: a.evalDays,
    consistencyPct: ovStats.n > 0 ? clamp(Math.round(100 - ovStats.cv), 0, 100) : 0, bestDayHrs: ovStats.max, minDayHrs: ovStats.min,
    streak: a.curStreak, maxStreak: a.maxStreak, maxMissStreak: a.maxMissStreak, trend7d
  };
}

const PERF_TIERS = [[85, 'ELITE FORM'], [70, 'MATCH WINNER'], [55, 'BUILDING']] as const;

/** v13.3.0: hours in one "day behind": the average lecture target of the judged days so far. Schedule and Lagging share it. */
function planDayHrs(facts: Facts, todayISO: string): number {
  const judged = facts.dailyRows.filter((d) =>
    d.iso <= todayISO && (d.iso !== todayISO || d.done) && !d.isDayOff && !(d.testHrs > 0) && dayTotTgtHrs_(d) > 0);
  return Math.max(1, judged.length > 0 ? sum(judged.map((d) => d.lecTargetHrs)) / judged.length : 4.6);
}

/** v13.3.0: share of the points kept when this many days behind plan (k = 7): never a cliff, never quite 0. */
const behindShare = (daysBehind: number): number => Math.exp(-Math.max(0, daysBehind) / CONFIG.BEHIND_DECAY_DAYS);

/** Performance Index: recent form (decayed), schedule, revision debt, no-collapse run. */
function perfOf(a: StatsAcc, facts: Facts, todayISO: string) {
  const { evalList } = a;
  let wSum = 0, wPctSum = 0;
  evalList.forEach((e, i) => {
    const w = Math.pow(0.85, evalList.length - 1 - i);
    wSum += w; wPctSum += w * e.pct;
  });
  const recentFormPct = wSum > 0 ? Math.round(wPctSum / wSum) : 0;
  const ptsLec = Math.round((recentFormPct / 100) * CONFIG.WEIGHTS.lec);
  const daysBehind = Math.round((Math.max(0, -facts.latestAheadHrs) / planDayHrs(facts, todayISO)) * 10) / 10;
  const ptsSched = Math.round(behindShare(daysBehind) * CONFIG.WEIGHTS.sched);
  const ptsRev = Math.round(clamp((10 - facts.revDebtMins / 60) / 9, 0, 1) * CONFIG.WEIGHTS.rev);
  const recent14 = evalList.slice(-14);
  const consecUnderHalf = recent14.filter((e, i) => i > 0 && e.isUnderHalfPlan && recent14[i - 1]?.isUnderHalfPlan === true).length;
  const ptsNmt = evalList.length > 0 ? Math.max(0, CONFIG.WEIGHTS.nmt - consecUnderHalf * 6) : CONFIG.WEIGHTS.nmt;
  const perfScore = Math.min(100, ptsLec + ptsSched + ptsRev + ptsNmt);
  const perfTier = PERF_TIERS.find(([floor]) => perfScore >= floor)?.[1] ?? 'RECOVERING';
  return { perfScore, perfTier, ptsBreakdown: { lec: ptsLec, sched: ptsSched, rev: ptsRev, nmt: ptsNmt }, recentFormPct, daysBehind };
}

/** v13.4.1: one weekday's average lectures + revision as a % of its average plan (null when nothing was planned). */
function dowTotPct(m: DowAcc): number | null {
  const avg = (x: number, n: number): number => (n > 0 ? x / n : 0);
  const plan = avg(m.lT, m.n) + avg(m.rT, m.rN);
  return plan > 0 ? Math.round(((avg(m.lA, m.n) + avg(m.rA, m.rN)) / plan) * 100) : null;
}

function habitStats(a: StatsAcc, facts: Facts, out: StatsOut) {
  const { ovStats } = out;
  const oldest = oldestUnrevised(facts, out.todayISO);
  const lecOvStats = calcStats_(a.lecVals);
  const { wd, sat, sun } = a.byType;
  const flatSharpe = ovStats.avg > 3 ? 2.0 : 0;
  return {
    badDayDepthPct: a.underHalfPcts.length > 0 ? Math.round(sum(a.underHalfPcts) / a.underHalfPcts.length) : 0,
    bounceBackPct: a.bounceOpps > 0 ? Math.round((a.bounceHits / a.bounceOpps) * 100) : 100, bounceHits: a.bounceHits, bounceOpps: a.bounceOpps,
    oldestUnrevCode: oldest.code, oldestUnrevDays: oldest.days, noRevRunDays: a.evalList.length - 1 - a.evalList.map((e) => e.rH > 0.05).lastIndexOf(true),
    chapPaceHrs: a.chapDaysCnt > 0 ? r1(a.chapHrsSum / a.chapDaysCnt) : lecOvStats.avg, lecAvgHrs: r1(lecOvStats.avg), combinedEffPct: pctOf(a.combAct, a.combTgt),
    hoursLost: { lib: r1(a.lossLib), offHome: r1(a.lossOffHome), wknd: r1(a.lossWknd), total: r1(a.lossLib + a.lossOffHome + a.lossWknd) },
    dowHeatmap: [...a.dowMap].map(([day, m]) => {
      return { day, n: m.n, lecPct: m.lT > 0 ? Math.round((m.lA / m.lT) * 100) : null, revPct: m.rT > 0 ? Math.round((m.rA / m.rT) * 100) : null, lecAvg: m.n > 0 ? r1(m.lA / m.n) : 0, revAvg: m.rN > 0 ? r1(m.rA / m.rN) : 0, totPct: dowTotPct(m) };
    }),
    sharpe: ovStats.sd > 0.05 ? r2((ovStats.avg - 3.0) / ovStats.sd) : flatSharpe,
    eff: { weekday: pctOf(wd.act, wd.tgt), sat: pctOf(sat.act, sat.tgt), sun: pctOf(sun.act, sun.tgt) }
  };
}

function paceStats(a: StatsAcc, facts: Facts, out: StatsOut) {
  const { allVals, byType } = a;
  const { goal, todayISO } = out;
  const last7Days = a.last7.slice(-7);
  // v12.8.6: pace = lectures + revision
  const recent7Avg = last7Days.length > 0 ? r1(last7Days.reduce((s, x) => s + x.hrs + x.revHrs, 0) / last7Days.length) : out.ovStats.avg;
  const todayWatchedH = facts.todayObj?.iso === todayISO ? facts.todayObj.watchedHrs : 0;
  const firstStart = facts.dailyRows[0]?.startPos ?? 0;
  const { wd, sat, sun } = byType;
  return {
    recent7Avg, reqPacePerDay: goal.needPerDay, paceGap: r1(recent7Avg - goal.needPerDay),
    goal, tot: { weekday: calcStats_(wd.tot), sat: calcStats_(sat.tot), sun: calcStats_(sun.tot), overall: calcStats_(a.totAll) },
    p25Floor: numOrDefault(out.ovStats.q1, 0), zeroDayRate: allVals.length > 0 ? Math.round((allVals.filter((v) => v < 0.1).length / allVals.length) * 100) : 0,
    weekendSharePct: pctOf(sum(sat.vals) + sum(sun.vals), sum(allVals)),
    // v12.8.6: real lecture hours per calendar week (days off count as 0)
    weeklyAvgHrs: facts.daysElapsed > 0 ? r1((Math.max(0, facts.latestCumHrs - todayWatchedH - firstStart) / facts.daysElapsed) * 7) : 0,
    rainDaysUsed: facts.dailyRows.filter((d) => d.iso <= todayISO && d.isRainExplicit).length
  };
}
type StudyStats = ReturnType<typeof computeStats_>;
