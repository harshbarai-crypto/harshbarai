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
  const today = facts.dailyRows.find((d) => d.iso === todayISO) ?? null;
  const offSet = new Set(facts.offDates);
  // Closed = logged as done or a real day off ("Y"); a 0-hour buffer row still counts as a day
  const todayClosed = Boolean(today && (today.done || offSet.has(todayISO)));
  const lecLeft = Math.max(0, facts.mainSyllabusHrs - facts.latestCumHrs);
  const revTotal = facts.mainSyllabusHrs / CONFIG.REV_RATIO;
  const revLeft = Math.max(0, revTotal - facts.revDoneHrs);
  const todayLecLeft = !today || todayClosed ? 0 : Math.max(0, today.lecTargetHrs - today.watchedHrs);
  const todayRevLeft = !today || todayClosed ? 0 : Math.max(0, today.revTargetHrs - today.revDoneHrs);
  const tot = { wd: rate('wdLec') + rate('wdRev'), sat: rate('satLec') + rate('satRev'), sun: rate('sunLec') + rate('sunRev') };
  let lecDays = 0, revDays = 0, nWdLec = 0, nWeLec = 0, nWdRev = 0, nWeRev = 0, planCap = 0, planLecCap = 0;
  for (let off = 0; off < 400; off++) {
    const iso = addDaysISO_(todayISO, off);
    if (iso > dl.revISO) break;
    if (offSet.has(iso) || (off === 0 && todayClosed)) continue;
    const dow = isoDow_(iso), isWe = dow === 0 || dow === 6, inLec = iso <= dl.lecISO;
    revDays++;
    if (inLec) lecDays++;
    if (off === 0) {
      planCap += todayLecLeft + todayRevLeft;
      if (inLec) planLecCap += todayLecLeft;
      continue;
    }
    planCap += isWe ? (dow === 6 ? tot.sat : tot.sun) : tot.wd;
    if (inLec) planLecCap += isWe ? (dow === 6 ? rate('satLec') : rate('sunLec')) : rate('wdLec');
    if (isWe) { nWeRev++; if (inLec) nWeLec++; } else { nWdRev++; if (inLec) nWdLec++; }
  }
  // Past a finish line with work left: no per-day number (null); the cards say "Past deadline"
  const lecPerDay = lecDays > 0 ? lecLeft / lecDays : lecLeft > 0.01 ? null : 0;
  const revPerDay = revDays > 0 ? revLeft / revDays : revLeft > 0.01 ? null : 0;
  // Weekdays at plan hours -> what every Saturday and Sunday has to carry
  const weTotal = nWeRev > 0 ? Math.max(0, (lecLeft + revLeft - todayLecLeft - todayRevLeft - nWdRev * tot.wd) / nWeRev) : null;
  const weLec = nWeLec > 0 ? Math.max(0, (lecLeft - todayLecLeft - nWdLec * rate('wdLec')) / nWeLec) : null;
  return {
    lecDeadlineISO: dl.lecISO, revDeadlineISO: dl.revISO,
    lecLeftHrs: r1(lecLeft), revLeftHrs: r1(revLeft), revTotalHrs: r1(revTotal), revDoneHrs: r1(facts.revDoneHrs),
    totalLeftHrs: r1(lecLeft + revLeft), lecDays, revDays,
    lecPerDay: lecPerDay === null ? null : r1(lecPerDay), revPerDay: revPerDay === null ? null : r1(revPerDay),
    needPerDay: r1((lecPerDay ?? lecLeft) + (revPerDay ?? revLeft)),
    wdTargetHrs: r1(tot.wd), wdLecTargetHrs: rate('wdLec'), wdRevTargetHrs: rate('wdRev'),
    weekendNeedHrs: weTotal === null ? null : r1(Math.max(weTotal, weLec ?? 0)), weekendNeedLecHrs: weLec === null ? null : r1(weLec),
    planWeekendAvgHrs: r1((tot.sat + tot.sun) / 2),
    planCapHrs: r1(planCap), planLecCapHrs: r1(planLecCap), spareHrs: r1(planCap - (lecLeft + revLeft)),
    todayLeftHrs: r1(todayLecLeft + todayRevLeft), todayOpen: !todayClosed
  };
}
type Goal = ReturnType<typeof computeGoal_>;

const DOW_KEYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'] as const;
interface DowAcc { n: number; lA: number; lT: number; rA: number; rT: number }
interface EvalDay { iso: string; h: number; sH: number; tL: number; fT: number; pct: number; rawPct: number; isHit: boolean; isUnderHalf: boolean; isUnderHalfPlan: boolean; rH: number; dataTrust: DataTrust }
interface Last7Day {
  label: string; hrs: number; target: number; revHrs: number; revTarget: number; fairTarget?: number; fairMode?: FairMode;
  isToday: boolean; dataTrust: DataTrust; isRest?: true;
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

function computeStats_(facts: Facts, match: MatchResult, todayISO: string, plan: PlanConfig) {
  const { dailyRows } = facts;
  const defWdLec = numOrDefault(plan.wdLec, CONFIG.DEFAULT_PLAN.wdLec);
  const wdVals: number[] = [], satVals: number[] = [], sunVals: number[] = [], allVals: number[] = [], targetVals: number[] = [];
  const totWd: number[] = [], totSat: number[] = [], totSun: number[] = [], totAll: number[] = [], lecVals: number[] = [];
  const evalList: EvalDay[] = [], last7: Last7Day[] = [], underHalfPcts: number[] = [];
  let hitDays = 0, evalDays = 0, curStreak = 0, maxStreak = 0, curMissStreak = 0, maxMissStreak = 0;
  let bounceOpps = 0, bounceHits = 0, prevWasMiss = false, lossLib = 0, lossOffHome = 0, lossWknd = 0, combAct = 0, combTgt = 0;
  let wdAct = 0, wdTgt = 0, satAct = 0, satTgt = 0, sunAct = 0, sunTgt = 0, chapHrsSum = 0, chapDaysCnt = 0;
  const dowMap = new Map<string, DowAcc>(DOW_KEYS.map((k) => [k, { n: 0, lA: 0, lT: 0, rA: 0, rT: 0 }]));

  for (const d of dailyRows) {
    if (d.iso > todayISO) break;
    if (d.iso === todayISO && !d.done) continue;
    const label = d.dayShort !== '' ? d.dayShort.slice(0, 2) : d.iso.slice(-2);
    const isToday = d.iso === todayISO;
    // v12.8.9: study on a rest day counts in the trend and averages, never as a hit or miss
    const restStudy = (): void => {
      const lH = pos(d.creditedWatchedHrs), rvH = pos(d.revDoneHrs);
      if (lH + rvH <= 0.01) return;
      allVals.push(lH + rvH);
      last7.push({ label, hrs: r1(lH), target: 0, revHrs: r1(rvH), revTarget: 0, isToday, dataTrust: d.dataTrust, isRest: true });
    };
    if (d.isDayOff) { restStudy(); continue; }
    const dow = dowMap.get(d.dayShort.slice(0, 3));
    const tR = d.revTargetHrs;
    const rH = pos(d.revDoneHrs);
    if (d.testHrs > 0) {
      // Y3: revision on a test day still counts in the heatmap and combined totals
      if (dow) { dow.rA += rH; dow.rT += tR; }
      combAct += rH; combTgt += tR;
      continue;
    }
    const h = Math.max(0, d.creditedWatchedHrs);
    const tL = d.lecTargetHrs;
    const hT = dayTotCreditHrs_(d), sT = dayTotScoreHrs_(d), tT = dayTotTgtHrs_(d), fT = dayFairTgtHrs_(d);
    if (tT <= 0) { restStudy(); continue; }
    const planRawPct = (sT / tT) * 100;
    const rawPct = (sT / fT) * 100;
    const isHit = rawPct >= CONFIG.HIT_THRESHOLD_PCT;
    const underHalf = (p: number): boolean => d.dataTrust === 'unlogged' || (d.dataTrust === 'estimated' && p < CONFIG.HIT_THRESHOLD_PCT) || p < CONFIG.COLLAPSE_THRESHOLD_PCT;
    allVals.push(hT); targetVals.push(tL); lecVals.push(h);
    evalList.push({ iso: d.iso, h: hT, sH: sT, tL: tT, fT, pct: Math.min(100, (sT / tT) * 100), rawPct, isHit, isUnderHalf: underHalf(rawPct), isUnderHalfPlan: underHalf(planRawPct), rH, dataTrust: d.dataTrust });
    combAct += h + rH; combTgt += tL + tR;
    if (dow) { dow.n++; dow.lA += h; dow.lT += tL; dow.rA += rH; dow.rT += tR; }
    if (d.dayType === 'sat') { satVals.push(hT); satAct += hT; satTgt += tT; totSat.push(h + rH); }
    else if (d.dayType === 'sun') { sunVals.push(hT); sunAct += hT; sunTgt += tT; totSun.push(h + rH); }
    else { wdVals.push(hT); wdAct += hT; wdTgt += tT; totWd.push(h + rH); }
    totAll.push(h + rH);
    if (d.cumHrs > match.liveMatch.startHrs) { chapHrsSum += h; chapDaysCnt++; }

    evalDays++;
    if (prevWasMiss) { bounceOpps++; if (isHit) bounceHits++; }
    if (isHit) {
      hitDays++; curStreak++; maxStreak = Math.max(maxStreak, curStreak); curMissStreak = 0; prevWasMiss = false;
    } else {
      curStreak = 0; curMissStreak++; maxMissStreak = Math.max(maxMissStreak, curMissStreak); prevWasMiss = true;
      const loss = lossOf(d, fT, hT);
      lossWknd += loss.wknd; lossLib += loss.lib; lossOffHome += loss.offHome;
    }
    if (underHalf(rawPct)) underHalfPcts.push(rawPct);
    // hrs/target stay lectures-only on purpose (recent7LecAvg, Pace Gap); revHrs/revTarget feed the stacked chart
    last7.push({ label, hrs: r1(h), target: r1(numOrDefault(tL, defWdLec)), revHrs: r1(rH), revTarget: r1(tR), fairTarget: r2(fT), fairMode: d.fairMode ?? null, isToday, dataTrust: d.dataTrust });
  }

  const ovStats = calcStats_(allVals);
  let trend7d = 0;
  if (allVals.length >= 4) {
    const k = Math.min(7, Math.floor(allVals.length / 2));
    trend7d = r1(sum(allVals.slice(-k)) / k - sum(allVals.slice(-2 * k, -k)) / k);
  }
  let wSum = 0, wPctSum = 0;
  evalList.forEach((e, i) => {
    const w = Math.pow(0.85, evalList.length - 1 - i);
    wSum += w; wPctSum += w * e.pct;
  });
  const recentFormPct = wSum > 0 ? Math.round(wPctSum / wSum) : 0;
  const ptsLec = Math.round((recentFormPct / 100) * CONFIG.WEIGHTS.lec);
  const avgTarget = targetVals.length > 0 ? sum(targetVals) / targetVals.length : 4.6;
  const daysBehind = Math.round((Math.max(0, -facts.latestAheadHrs) / Math.max(1, avgTarget)) * 10) / 10;
  const ptsSched = Math.round(clamp((5 - daysBehind) / 5, 0, 1) * CONFIG.WEIGHTS.sched);
  const ptsRev = Math.round(clamp((10 - facts.revDebtMins / 60) / 9, 0, 1) * CONFIG.WEIGHTS.rev);
  const recent14 = evalList.slice(-14);
  const consecUnderHalf = recent14.filter((e, i) => i > 0 && e.isUnderHalfPlan && recent14[i - 1]?.isUnderHalfPlan === true).length;
  const ptsNmt = evalList.length > 0 ? Math.max(0, CONFIG.WEIGHTS.nmt - consecUnderHalf * 6) : CONFIG.WEIGHTS.nmt;
  const perfScore = Math.min(100, ptsLec + ptsSched + ptsRev + ptsNmt);
  const perfTier = perfScore >= 85 ? 'ELITE FORM' : perfScore >= 70 ? 'MATCH WINNER' : perfScore >= 55 ? 'BUILDING' : 'RECOVERING';
  const last7Days = last7.slice(-7);
  // v12.8.6: pace = lectures + revision
  const recent7Avg = last7Days.length > 0 ? r1(last7Days.reduce((s, x) => s + x.hrs + x.revHrs, 0) / last7Days.length) : ovStats.avg;
  const recent7LecAvg = last7Days.length > 0 ? r1(last7Days.reduce((s, x) => s + x.hrs, 0) / last7Days.length) : ovStats.avg;
  const oldest = oldestUnrevised(facts, todayISO);
  const lastRevIdx = evalList.map((e) => e.rH > 0.05).lastIndexOf(true);
  const lecOvStats = calcStats_(lecVals);
  const goal = computeGoal_(facts, todayISO, plan);
  const totalLoggedHrs = sum(allVals);
  const wkndLoggedHrs = sum(satVals) + sum(sunVals);
  const todayWatchedH = facts.todayObj?.iso === todayISO ? facts.todayObj.watchedHrs : 0;
  const firstStart = dailyRows[0]?.startPos ?? 0;
  const pctOf = (a: number, t: number): number => (t > 0 ? Math.round((a / t) * 100) : 0);

  return {
    weekday: calcStats_(wdVals), sat: calcStats_(satVals), sun: calcStats_(sunVals), overall: ovStats,
    hitRatePct: pctOf(hitDays, evalDays), hitDays, evalDays,
    consistencyPct: ovStats.n > 0 ? clamp(Math.round(100 - ovStats.cv), 0, 100) : 0, bestDayHrs: ovStats.max, minDayHrs: ovStats.min,
    streak: curStreak, maxStreak, maxMissStreak, trend7d,
    perfScore, perfTier, ptsBreakdown: { lec: ptsLec, sched: ptsSched, rev: ptsRev, nmt: ptsNmt },
    recentFormPct, daysBehind, badDayDepthPct: underHalfPcts.length > 0 ? Math.round(sum(underHalfPcts) / underHalfPcts.length) : 0,
    bounceBackPct: bounceOpps > 0 ? Math.round((bounceHits / bounceOpps) * 100) : 100, bounceHits, bounceOpps,
    oldestUnrevCode: oldest.code, oldestUnrevDays: oldest.days, noRevRunDays: evalList.length - 1 - lastRevIdx,
    chapPaceHrs: chapDaysCnt > 0 ? r1(chapHrsSum / chapDaysCnt) : lecOvStats.avg, lecAvgHrs: r1(lecOvStats.avg), combinedEffPct: pctOf(combAct, combTgt),
    hoursLost: { lib: r1(lossLib), offHome: r1(lossOffHome), wknd: r1(lossWknd), total: r1(lossLib + lossOffHome + lossWknd) },
    dowHeatmap: [...dowMap].map(([day, m]) => {
      return { day, n: m.n, lecPct: m.lT > 0 ? Math.round((m.lA / m.lT) * 100) : null, revPct: m.rT > 0 ? Math.round((m.rA / m.rT) * 100) : null, lecAvg: m.n > 0 ? r1(m.lA / m.n) : 0 };
    }),
    sharpe: ovStats.sd > 0.05 ? r2((ovStats.avg - 3.0) / ovStats.sd) : ovStats.avg > 3 ? 2.0 : 0,
    eff: { weekday: pctOf(wdAct, wdTgt), sat: pctOf(satAct, satTgt), sun: pctOf(sunAct, sunTgt) },
    recent7Avg, recent7LecAvg, reqPacePerDay: goal.needPerDay, paceGap: r1(recent7Avg - goal.needPerDay),
    goal, tot: { weekday: calcStats_(totWd), sat: calcStats_(totSat), sun: calcStats_(totSun), overall: calcStats_(totAll) },
    p25Floor: numOrDefault(ovStats.q1, 0), zeroDayRate: allVals.length > 0 ? Math.round((allVals.filter((v) => v < 0.1).length / allVals.length) * 100) : 0,
    weekendSharePct: pctOf(wkndLoggedHrs, totalLoggedHrs),
    // v12.8.6: real lecture hours per calendar week (days off count as 0)
    weeklyAvgHrs: facts.daysElapsed > 0 ? r1((Math.max(0, facts.latestCumHrs - todayWatchedH - firstStart) / facts.daysElapsed) * 7) : 0,
    rainDaysUsed: dailyRows.filter((d) => d.iso <= todayISO && d.isRainExplicit).length,
    ...weekTotals(dailyRows, todayISO),
    last7Days
  };
}
type StudyStats = ReturnType<typeof computeStats_>;
