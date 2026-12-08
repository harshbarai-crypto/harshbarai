// AFM WC 27 · 12_baseline.ts · v13.0.0
// Life workbook side tabs: the 6-month Health Baseline (RHR, HRV, social jetlag) and the Settings row in force.

/** Social jetlag = mean sleep midpoint on free mornings (Sat/Sun) minus work mornings (Mon-Fri), in hours. */
function socialJetlagFromMids_(mids: readonly { iso: string; mid: number }[]): Jetlag {
  let fS = 0, fN = 0, wS = 0, wN = 0;
  for (const m of mids) {
    const dow = isoDow_(m.iso);
    if (dow === 0 || dow === 6) { fS += m.mid; fN++; } else { wS += m.mid; wN++; }
  }
  if (fN < 2 || wN < 2) return { hrs: null, freeN: fN, workN: wN };
  return { hrs: Math.round((fS / fN - wS / wN) / 60 * 100) / 100, freeN: fN, workN: wN };
}
/** A night's sleep midpoint (minutes) when onset and wake make a sane night (under 16h). */
function sleepMid(on: number | null, wk: number | null): number | null {
  return on !== null && wk !== null && wk > on && wk - on <= 960 ? (on + wk) / 2 : null;
}

/** v12.8.7: 6-month baseline (last 183 days of the tab): mean RHR, HRV, and social jetlag. */
function parseHealthBaseline_(values: Grid): Baseline | null {
  if (values.length < 3) return null;
  const hdr = headerOf(values);
  const cols = ['date', 'sleep_onset_at', 'wake_at', 'resting_hr_bpm', 'hrv_sdnn_ms'].map((h) => hdr.indexOf(h)) as BaselineCols;
  const cD = cols[0];
  if (cD < 0) return null;
  const rows = values.slice(1).map((row) => ({ iso: normalizeFeedDateIso_(row[cD]), row })).filter((r) => r.iso !== '');
  if (rows.length === 0) return null;
  rows.sort((a, b) => Number(a.iso > b.iso) - Number(a.iso < b.iso));
  const toIso = rows[rows.length - 1]?.iso ?? '';
  const fromIso = addDaysISO_(toIso, -182);
  const s = baselineSamples(rows.filter((x) => x.iso >= fromIso), cols);
  const avg = (xs: number[]): number | null => (xs.length > 0 ? r1(sum(xs) / xs.length) : null);
  return { fromISO: fromIso, toISO: toIso, rhr: avg(s.rhr), hrv: avg(s.hrv), jetlag: socialJetlagFromMids_(s.mids) };
}
type BaselineCols = [date: number, onset: number, wake: number, rhr: number, hrv: number];

/** Plausible RHR and HRV readings and sane sleep midpoints. */
function baselineSamples(rows: readonly { iso: string; row: Cell[] }[], cols: BaselineCols) {
  const [, cOn, cWk, cR, cH] = cols;
  const rhr: number[] = [], hrv: number[] = [], mids: { iso: string; mid: number }[] = [];
  for (const { iso, row } of rows) {
    const r = toFiniteNumOrNull_(cellOf(row, cR)), h = toFiniteNumOrNull_(cellOf(row, cH));
    if (r !== null && r > 30 && r < 140) rhr.push(r);
    if (h !== null && h > 0 && h < 250) hrv.push(h);
    const mid = sleepMid(parseBedtimeRelMin_(cellOf(row, cOn)), parseClockMin_(cellOf(row, cWk)));
    if (mid !== null) mids.push({ iso, mid });
  }
  return { rhr, hrv, mids };
}

/** Settings tab: the row with the latest effective_from on or before today. */
function parseLifeSettings_(values: Grid, todayISO: string): LifeSettings | null {
  if (values.length < 2) return null;
  const hdr = headerOf(values);
  const c = (name: string): number => hdr.indexOf(name);
  let pick: Cell[] | null = null, pickIso = '';
  for (const row of values.slice(1)) {
    if (row.every((v) => v === '')) continue;
    const iso = c('effective_from') >= 0 ? normalizeFeedDateIso_(row[c('effective_from')]) : '';
    if (iso > todayISO) continue;
    if (!pick || (iso !== '' && iso >= pickIso)) { pick = row; pickIso = firstStr(iso, pickIso); }
  }
  if (!pick) return null;
  const p = pick;
  return {
    effectiveFrom: pickIso,
    wakeTargetMin: parseClockMin_(cellOf(p, c('wake_target_time'))),
    sleepTargetMin: toFiniteNumOrNull_(cellOf(p, c('sleep_target_min'))),
    lateExitMin: parseClockMin_(cellOf(p, c('late_exit_time'))),
    libraryPlanStart: normalizeFeedTimeStr_(cellOf(p, c('library_plan_start'))),
    libraryPlanEnd: normalizeFeedTimeStr_(cellOf(p, c('library_plan_end')))
  };
}
