// AFM WC 27 · 19_discipline.ts · v13.0.0
// Discipline Index.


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
