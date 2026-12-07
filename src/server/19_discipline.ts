// Discipline Index and the personal before/after experiment.


/** Hours actually done on a day: shared gap lecture hours + revision (an unlogged gap day counts its share). */
function disciplineActual(d: DayRow): number {
  const lec = dayCreditLecHrs_(d);
  return d.logged || lec > 0 ? lec + Math.max(0, d.revDoneHrs) : 0;
}

/** v12.8.8: revision behind plan per date (revision planned to date − done to date, opening balance on the first log). */
function revBehindByIso(facts: Facts, todayISO: string): Record<string, number> {
  const rows = facts.dailyRows.filter((r) => r.iso <= todayISO);
  let perDay = 0;
  for (const r of rows) perDay += Math.max(0, r.revDoneHrs);
  const firstRev = Math.max(0, rows.findIndex((r) => r.revTill !== ''));
  const baseline = Math.max(0, facts.revDoneHrs - perDay);
  const out: Record<string, number> = {};
  let cumT = 0, cumD = 0;
  rows.forEach((r, i) => {
    if (!r.isDayOff) cumT += Math.max(0, r.revTargetHrs);
    cumD += Math.max(0, r.revDoneHrs) + (i === firstRev ? baseline : 0);
    out[r.iso] = Math.max(0, cumT - cumD);
  });
  return out;
}

/** Consistency: 1 − Gini of min(1, actual / Fair Target). */
function consistencyOf(u: readonly number[]): { C: number; gini: number } {
  const total = sum(u);
  if (total <= 1e-9) return { C: 0, gini: 0 };
  if (u.length === 1) return { C: u[0] ?? 0, gini: 0 };
  let absDiff = 0;
  for (const a of u) for (const b of u) absDiff += Math.abs(a - b);
  const gini = absDiff / (2 * u.length * total);
  return { C: clamp(1 - gini, 0, 1), gini };
}

/** Lagging: days with backlog > 0.5h (lectures behind + revision behind) and the longest such run. */
function backlogRuns(win: readonly DayRow[], revBehind: Record<string, number>): { days: number; maxRun: number } {
  let days = 0, run = 0, maxRun = 0;
  for (const d of win) {
    const lecBehind = d.aheadHrs !== null ? Math.max(0, -d.aheadHrs) : Math.max(0, (d.planPos ?? 0) - d.cumHrs);
    if (lecBehind + (revBehind[d.iso] ?? 0) > 0.5) {
      days++;
      maxRun = Math.max(maxRun, ++run);
    } else run = 0;
  }
  return { days, maxRun };
}

/** 0-100 over the last 28 study days: Consistency 40 + Discipline 35 (anti-cramming) + Lagging 25. */
function computeDisciplineIndex_(facts: Facts, todayISO: string) {
  const win = facts.dailyRows.filter((d) =>
    d.iso !== '' && d.iso <= todayISO && !(d.iso === todayISO && !d.logged && !d.done) &&
    !d.isDayOff && !(d.testHrs > 0) && d.dataTrust !== 'error' && dayTotTgtHrs_(d) > 0).slice(-28);
  const n = win.length;
  if (n === 0) return { score: 0, n: 0, windowMax: 28, C: 0, D: 0, L: 0, ptsC: 0, ptsD: 0, ptsL: 0, gini: 0, surgeShare: 0, daysInBacklog: 0, maxBacklogRun: 0 };
  const acts = win.map(disciplineActual);
  // v12.8.11: C on the Fair Target; D and L stay on the Plan Target
  const { C, gini } = consistencyOf(win.map((d, i) => clamp(dayFairTgtHrs_(d) > 0 ? (acts[i] ?? 0) / dayFairTgtHrs_(d) : 0, 0, 1)));
  // D (anti-cramming): 1 − EWMA0.15(surge over target) / EWMA0.15(actual)
  const alpha = 0.15;
  let ewmaSurge = 0, ewmaAct = 0;
  win.forEach((d, i) => {
    const a = acts[i] ?? 0, surge = Math.max(0, a - dayTotTgtHrs_(d));
    ewmaSurge = i === 0 ? surge : alpha * surge + (1 - alpha) * ewmaSurge;
    ewmaAct = i === 0 ? a : alpha * a + (1 - alpha) * ewmaAct;
  });
  const surgeShare = ewmaAct > 1e-9 ? ewmaSurge / ewmaAct : 0;
  const D = ewmaAct > 1e-9 ? clamp(1 - surgeShare, 0, 1) : 0;
  const bk = backlogRuns(win, revBehindByIso(facts, todayISO));
  const L = clamp(1 - 0.5 * (bk.days / n) - 0.5 * (bk.maxRun / n), 0, 1);
  return {
    score: clamp(Math.round(40 * C + 35 * D + 25 * L), 0, 100), n, windowMax: 28,
    C: r3(C), D: r3(D), L: r3(L), ptsC: r1(40 * C), ptsD: r1(35 * D), ptsL: r1(25 * L),
    gini: r3(gini), surgeShare: r3(surgeShare), daysInBacklog: bk.days, maxBacklogRun: bk.maxRun
  };
}

// ----- Experiment: credited hours before vs after a start date (observational, not causal) -----

type DayFilter = 'all' | 'wd' | 'wknd';
interface Experiment { id: string; name: string; startISO: string; windowDays: number; dayFilter: DayFilter }
const toDayFilter = (v: unknown): DayFilter => {
  const s = str(v).toLowerCase();
  return s === 'wd' || s === 'wknd' ? s : 'all';
};

function tCdf_(t: number, df: number): number {
  const tail = 0.5 * betaInc_(df / 2, 0.5, df / (df + t * t));
  return t >= 0 ? 1 - tail : tail;
}
function tQuantile_(p: number, df: number): number {
  let lo = 0, hi = 200;
  for (let i = 0; i < 100; i++) {
    const mid = (lo + hi) / 2;
    if (tCdf_(mid, df) < p) lo = mid;
    else hi = mid;
  }
  return (lo + hi) / 2;
}

function experimentWindow(rows: readonly DayRow[], filter: DayFilter, asOfISO: string) {
  const excl = { offDays: 0, testDays: 0, unloggedDays: 0, futureDays: 0, revOnlyDays: 0 };
  const eligible: DayRow[] = [];
  for (const d of rows) {
    if (filter !== 'all' && (filter === 'wd') !== (d.dayType === 'wd')) continue;
    const why = exclusionOf(d, asOfISO);
    if (why !== null) {
      excl[why]++;
      continue;
    }
    if (d.isRevOnlyWin) excl.revOnlyDays++;
    eligible.push(d);
  }
  return { eligible, excl };
}

function exclusionOf(d: DayRow, asOfISO: string): 'futureDays' | 'offDays' | 'testDays' | 'unloggedDays' | null {
  if (d.iso > asOfISO) return 'futureDays';
  if (d.isDayOff) return 'offDays';
  if (d.testHrs > 0) return 'testDays';
  return d.logged ? null : 'unloggedDays';
}

function experimentSummary(rows: readonly DayRow[]) {
  const n = rows.length;
  if (n === 0) return { n: 0, meanHrs: 0, sd: 0, hitPct: 0, revDays: 0, meanRevHrs: 0 };
  const vals = rows.map(dayTotCreditHrs_);
  const mean = sum(vals) / n;
  const variance = n > 1 ? vals.reduce((s, v) => s + Math.pow(v - mean, 2), 0) / (n - 1) : 0;
  const hits = rows.filter((d) => (dayFairPct_(d) ?? 0) >= CONFIG.HIT_THRESHOLD_PCT).length; // v12.8.11 Fair
  return {
    n, meanHrs: r2(mean), sd: r2(Math.sqrt(variance)), hitPct: Math.round((hits / n) * 100),
    revDays: rows.filter((d) => d.revDoneHrs > 0.01).length, meanRevHrs: r2(rows.reduce((s, d) => s + d.revDoneHrs, 0) / n)
  };
}
type ExpSummary = ReturnType<typeof experimentSummary>;

/** v12.8.6: Welch t (not z = 1.645) for the 90% range on small samples. */
function welchCi90(pre: ExpSummary, post: ExpSummary, delta: number): [number, number] | null {
  if (!(pre.n > 1 && post.n > 1)) return null;
  const va = (pre.sd * pre.sd) / pre.n, vb = (post.sd * post.sd) / post.n;
  const se = Math.sqrt(va + vb);
  let tCrit = 1.645;
  if (se > 0) {
    const df = Math.pow(va + vb, 2) / ((va * va) / (pre.n - 1) + (vb * vb) / (post.n - 1));
    if (isFinite(df) && df > 0) tCrit = tQuantile_(0.95, df);
  }
  return [r2(delta - tCrit * se), r2(delta + tCrit * se)];
}

function verdictOf(pre: ExpSummary, post: ExpSummary, ci90: [number, number] | null, deltaHrs: number): string {
  if (pre.n < 3 || post.n < 3) return 'TOO EARLY (n < 3)';
  if (ci90 && ci90[0] > 0) return `HIGHER LECTURE HRS (+${deltaHrs}h/d)`;
  return ci90 && ci90[1] < 0 ? `LOWER LECTURE HRS (${deltaHrs}h/d)` : 'INCONCLUSIVE (CI crosses 0)';
}

function computeExperiment_(facts: Facts, exp: Experiment, todayISO: string) {
  const win = Math.max(3, exp.windowDays);
  const preStart = addDaysISO_(exp.startISO, -win), postEnd = addDaysISO_(exp.startISO, win - 1);
  const preCls = experimentWindow(facts.dailyRows.filter((d) => d.iso >= preStart && d.iso < exp.startISO), exp.dayFilter, todayISO);
  const postCls = experimentWindow(facts.dailyRows.filter((d) => d.iso >= exp.startISO && d.iso <= postEnd), exp.dayFilter, todayISO);
  const pre = experimentSummary(preCls.eligible), post = experimentSummary(postCls.eligible);
  const deltaHrs = r2(post.meanHrs - pre.meanHrs);
  const ci90 = welchCi90(pre, post, deltaHrs);
  const verdict = verdictOf(pre, post, ci90, deltaHrs);
  return {
    id: exp.id, name: exp.name, startISO: exp.startISO, windowDays: win, dayFilter: exp.dayFilter,
    outcomeMeasured: 'Credited lecture hrs & >=90% lecture-target hit rate (observational, not causal)',
    exclusions: { pre: preCls.excl, post: postCls.excl }, pre, post, deltaHrs, deltaHitPct: post.hitPct - pre.hitPct,
    ci90, lowSampleWarning: pre.n < 7 || post.n < 7, verdict
  };
}
