// AFM WC 27 · 20_life.ts · v13.0.0
// v12.8.7 Life tab (owner only): Time Audit, What Moves Your AFM (levers), Last 7 Days, Body & Focus. Plus the worm chart.

/** Commute minutes from one day's pings: Home -> (Library ->) Office -> Home. Only legs with both ends (≤ 4h) count. */
function lifeTravelMin_(h: LifeDay | undefined): number | null {
  if (!h) return null;
  const [hd, la, ld, oa, od, ha] = [h.homeDep, h.libArr, h.libDep, h.offArr, h.offDep, h.homeArr].map(lifeClockMin_);
  const legs = (la !== null && la !== undefined ? [[hd, la], [ld, oa]] : [[hd, oa]]).concat([[od, ha]])
    .flatMap(([a, b]) => (isNum(a) && isNum(b) && b > a && b - a <= 240 ? [b - a] : []));
  return legs.length > 0 ? sum(legs) : null;
}

const isWeekdayIso = (iso: string): boolean => isWeekdayDow(isoDow_(iso));

function lifeContext(facts: Facts, life: LifeData, todayISO: string) {
  const hist = life.history ?? [];
  return {
    facts, life, todayISO, hist, sp: sleepPlan_(life), settings: life.settings ?? null,
    byDate: indexBy(hist.filter((h) => h.date !== ''), (h) => h.date),
    rowByIso: indexBy(facts.dailyRows, (d) => d.iso),
    lateExitMin: life.settings?.lateExitMin ?? OFFICE_DLS_.NORMAL_OFF_DEP_MIN,
    planStartMin: lifeClockMin_(life.settings?.libraryPlanStart), planEndMin: lifeClockMin_(life.settings?.libraryPlanEnd)
  };
}
type LifeCtx = ReturnType<typeof lifeContext>;
const phoneOn = (c: LifeCtx, iso: string): number | null => c.byDate[addDaysISO_(iso, 1)]?.phonePrevMin ?? null;

/** One day's Time Audit (raw parts; the browser does the live clock maths). */
function timeAuditOf(c: LifeCtx, iso: string) {
  const isToday = iso === c.todayISO;
  const p = pingParts(c, c.byDate[iso]);
  const m = auditMinutes(c, iso);
  return {
    date: iso, wakeMin: p.wakeMin,
    capMin: isToday && c.facts.tonightCapMin !== undefined ? c.facts.tonightCapMin : c.sp.paceCapMin,
    sleepMin: p.sleepMin, pings: p.pings, trainLeave: p.trainLeave,
    studyMin: m.studyMin, isPlannedOff: m.isPlannedOff, travelMin: p.travelMin, libDeltaMin: p.libDeltaMin, lateByMin: p.lateByMin,
    settleMin: OFFICE_DLS_.SETTLE_MIN, planMin: m.planMin, libPlanStartMin: c.planStartMin, libPlanEndMin: p.libPlanEndMin, isWeekday: isWeekdayIso(iso)
  };
}

/** Study and target minutes from the Daily Plan row (shared gap hours, Fair Target), else today's live totals. */
function auditMinutes(c: LifeCtx, iso: string): { studyMin: number; isPlannedOff: boolean; planMin: number } {
  const row = c.rowByIso[iso], f = c.facts;
  // v12.8.12: shared gap hours (same as Form); v12.8.11: the need uses the Fair Target
  if (row) return { studyMin: Math.round((dayCreditLecHrs_(row) + Math.max(0, row.revDoneHrs)) * 60), isPlannedOff: row.isDayOff, planMin: Math.round((row.lecTargetHrs + row.revTargetHrs) * 60) };
  if (iso !== c.todayISO) return { studyMin: 0, isPlannedOff: false, planMin: 0 };
  return { studyMin: Math.round(f.todayWatchedMins + f.todayRevDoneMins), isPlannedOff: false, planMin: Math.round(f.todayTargetMins + f.todayRevTargetMins) };
}

const NO_PINGS = { homeDep: '', libArr: '', libDep: '', offArr: '', offDep: '', homeArr: '' };

/** The day's pings and what they say: library arrival vs plan, minutes past the late-exit time. */
function pingParts(c: LifeCtx, t: LifeDay | undefined) {
  if (!t) return { wakeMin: null, sleepMin: null, pings: NO_PINGS, trainLeave: '', travelMin: null, libDeltaMin: null, lateByMin: 0, libPlanEndMin: c.planEndMin };
  const offDep = lifeClockMin_(t.offDep), trainLeave = lifeClockMin_(t.trainLeave), la = lifeClockMin_(t.libArr);
  return {
    wakeMin: t.wakeMin, sleepMin: isNum(t.sleepMin) && t.sleepMin > 0 ? Math.round(t.sleepMin) : null,
    pings: { homeDep: t.homeDep, libArr: t.libArr, libDep: t.libDep, offArr: t.offArr, offDep: t.offDep, homeArr: t.homeArr },
    trainLeave: trainLeave !== null ? t.trainLeave : '', travelMin: lifeTravelMin_(t),
    libDeltaMin: la !== null && c.planStartMin !== null ? la - c.planStartMin : null,
    lateByMin: offDep !== null && offDep > c.lateExitMin ? offDep - c.lateExitMin : 0,
    // v12.8.16: the day's Train Ping leave time replaces the Settings library_plan_end when present
    libPlanEndMin: trainLeave ?? c.planEndMin
  };
}

/** Usual weekday ping times (median of the last 10 earlier weekdays with that ping) and the office -> home commute. */
function usualPings(c: LifeCtx) {
  const prior = c.hist.filter((h) => h.date !== '' && h.date < c.todayISO && isWeekdayIso(h.date));
  const usualOf = (k: 'libArr' | 'offArr' | 'offDep' | 'homeArr') => {
    const vals = prior.map((h) => lifeClockMin_(h[k])).filter(isNum).slice(-10);
    const med = medianOf(vals);
    return med === null ? null : { min: Math.round(med), n: vals.length };
  };
  // v12.8.19: each weekday's own home arrival − office departure, 30-240 min, no library stop between; under 3 days = 2h
  const gaps = prior.flatMap((h) => {
    const od = lifeClockMin_(h.offDep), ha = lifeClockMin_(h.homeArr), la = lifeClockMin_(h.libArr);
    if (od === null || ha === null || (la !== null && la > od && la < ha)) return [];
    return ha - od >= 30 && ha - od <= 240 ? [ha - od] : [];
  }).slice(-10);
  const med = gaps.length >= 3 ? medianOf(gaps) : null;
  return {
    usual: { libArr: usualOf('libArr'), offArr: usualOf('offArr'), offDep: usualOf('offDep'), homeArr: usualOf('homeArr') },
    commuteHome: { min: med === null ? OFFICE_DLS_.NORMAL_COMMUTE_MIN : Math.round(med), n: gaps.length, fallback: med === null }
  };
}

interface LifeStudyDay { iso: string; dow: number; hrs: number; tgt: number; crash: boolean; wake: number | null; steps: number | null; office: boolean; library: boolean; phone: number | null }

/** Finished, non-off, non-test plan days joined with Life Data (crash = under 50% of the Fair Target). */
function lifeStudyDays(c: LifeCtx): LifeStudyDay[] {
  return c.facts.dailyRows
    .filter((d) => d.iso <= c.todayISO && !(d.iso === c.todayISO && !d.done) && !d.isDayOff && !(d.testHrs > 0) && dayFairTgtHrs_(d) > 0)
    .map((d) => {
      const h = c.byDate[d.iso], hrs = dayTotCreditHrs_(d), tgt = dayFairTgtHrs_(d);
      return {
        iso: d.iso, dow: isoDow_(d.iso), hrs, tgt, crash: hrs < tgt * (CONFIG.COLLAPSE_THRESHOLD_PCT / 100),
        wake: h?.wakeMin ?? null, steps: h?.steps ?? null, office: (h?.offArr ?? '') !== '', library: (h?.libArr ?? '') !== '', phone: phoneOn(c, d.iso)
      };
    });
}

type LeverSide = 'a' | 'b' | null;
interface LeverSpec {
  key: string; label: string; aLabel: string; bLabel: string; a: LifeStudyDay[]; b: LifeStudyDay[];
  extra: { todaySide: LeverSide; ready?: boolean; method?: 'pings' | 'steps' };
}
const LEVER_MIN_N = 5;

function lever(s: LeverSpec) {
  const aMed = medianOf(s.a.map((x) => x.hrs)), bMed = medianOf(s.b.map((x) => x.hrs));
  const crashPct = (set: LifeStudyDay[]): number | null => (set.length > 0 ? Math.round((100 * set.filter((x) => x.crash).length) / set.length) : null);
  const ready = s.extra.ready ?? (s.a.length >= 1 && s.b.length >= 1);
  return {
    key: s.key, label: s.label, aLabel: s.aLabel, bLabel: s.bLabel, aN: s.a.length, bN: s.b.length, n: s.a.length + s.b.length,
    aMedHrs: aMed !== null ? r1(aMed) : null, bMedHrs: bMed !== null ? r1(bMed) : null,
    deltaHrs: aMed !== null && bMed !== null ? r1(aMed - bMed) : null, aCrashPct: crashPct(s.a), bCrashPct: crashPct(s.b),
    status: ready ? 'active' : 'collecting', collectN: Math.min(s.a.length, s.b.length), collectOf: LEVER_MIN_N,
    prelim: s.a.length + s.b.length < 40, ...s.extra
  };
}

/** Home vs Office weekdays: office pings once there are 5+ pinged office days (from the first ping), else >= 4000 steps. */
function homeLever(c: LifeCtx, wk: LifeStudyDay[]) {
  const pingOfficeDays = wk.filter((x) => x.office).length;
  const usePings = pingOfficeDays >= LEVER_MIN_N;
  const firstPing = wk.filter((x) => x.office).reduce((m, x) => (m === '' || x.iso < m ? x.iso : m), '');
  const byPing = (x: LifeStudyDay): boolean => usePings && firstPing !== '' && x.iso >= firstPing;
  const isOffice = (x: LifeStudyDay): boolean => (byPing(x) ? x.office : x.office || (x.steps !== null && x.steps >= 4000));
  const known = wk.filter((x) => byPing(x) || x.office || x.steps !== null);
  const t = c.byDate[c.todayISO];
  const todayOffice = (t?.offArr ?? '') !== '' || (!usePings && t !== undefined && isNum(t.steps) && t.steps >= 4000);
  return lever({
    key: 'home', label: 'Home vs Office weekdays', aLabel: 'Home', bLabel: 'Office', a: known.filter((x) => !isOffice(x)), b: known.filter(isOffice),
    extra: { method: usePings ? 'pings' : 'steps', todaySide: isWeekdayIso(c.todayISO) && todayOffice ? 'b' : null }
  });
}

/** Today's wake on the lever: a = by 4:30 AM, b = after 5:00 AM, null = between or unknown. */
function wakeSide(wake: number | null): 'a' | 'b' | null {
  if (wake === null) return null;
  if (wake <= 270) return 'a';
  return wake > 300 ? 'b' : null;
}

function leversOf(c: LifeCtx, days: LifeStudyDay[], todayWake: number | null) {
  const wk = days.filter((x) => isWeekdayDow(x.dow));
  const libA = wk.filter((x) => x.library), libB = wk.filter((x) => !x.library);
  const ph = days.filter((x) => x.phone !== null);
  const phMed = medianOf(ph.map((x) => x.phone ?? 0));
  const phLo = phMed === null ? [] : ph.filter((x) => (x.phone ?? 0) <= phMed), phHi = phMed === null ? [] : ph.filter((x) => (x.phone ?? 0) > phMed);
  const enough = (a: unknown[], b: unknown[]): boolean => a.length >= LEVER_MIN_N && b.length >= LEVER_MIN_N;
  return [
    lever({
      key: 'wake', label: 'Wake ≤4:30 AM vs after 5:00 AM', aLabel: '≤4:30', bLabel: '>5:00',
      a: days.filter((x) => x.wake !== null && x.wake <= 270), b: days.filter((x) => x.wake !== null && x.wake > 300),
      extra: { todaySide: wakeSide(todayWake) }
    }),
    homeLever(c, wk),
    lever({
      key: 'weekday', label: 'Weekday vs Weekend', aLabel: 'Weekday', bLabel: 'Weekend', a: wk, b: days.filter((x) => !isWeekdayDow(x.dow)),
      extra: { todaySide: isWeekdayIso(c.todayISO) ? 'a' : 'b' }
    }),
    lever({
      key: 'library', label: 'Library ROI (weekdays)', aLabel: 'Library', bLabel: 'No library', a: libA, b: libB,
      extra: { ready: enough(libA, libB), todaySide: (c.byDate[c.todayISO]?.libArr ?? '') !== '' ? 'a' : null }
    }),
    lever({
      key: 'phone', label: 'Screen-Time Tax', aLabel: 'Lighter phone days', bLabel: 'Heavier phone days', a: phLo, b: phHi,
      extra: { ready: enough(phLo, phHi), todaySide: null }
    })
  ];
}

/** Last 7 calendar days (today included while open). */
function lifeLast7(c: LifeCtx) {
  return [6, 5, 4, 3, 2, 1, 0].map((k) => {
    const iso = addDaysISO_(c.todayISO, -k);
    const h = c.byDate[iso];
    const bed = h?.bedtimeRelMin ?? null, phone = phoneOn(c, iso);
    return {
      iso, dow: isoDow_(iso), isToday: iso === c.todayISO, wakeMin: h?.wakeMin ?? null,
      sleepMin: h && isNum(h.sleepMin) ? Math.round(h.sleepMin) : null,
      // v12.8.20: the night before (sleep onset on this date's row); bedRelMin < 0 = before midnight
      bedRelMin: bed !== null ? Math.round(bed) : null,
      phoneMin: phone !== null ? Math.round(phone) : null, travelMin: lifeTravelMin_(h),
      ...last7Study(c.rowByIso[iso])
    };
  });
}

function last7Study(d: DayRow | undefined) {
  if (!d) return { afmHrs: null, tgtHrs: null, fairTgtHrs: null, dls: false, isOff: false };
  return { afmHrs: r1(dayTotCreditHrs_(d)), tgtHrs: r1(d.lecTargetHrs + d.revTargetHrs), fairTgtHrs: r1(dayFairTgtHrs_(d)), dls: Boolean(d.fairMode), isOff: d.isDayOff };
}

/** Body & Focus extras: HRV and RHR vs the 6-month baseline, social jetlag. */
function lifeBody(c: LifeCtx) {
  const { hist, todayISO } = c;
  const base = c.life.baseline ?? null;
  const past = hist.filter((h) => h.date <= todayISO);
  const mids = past.filter((h) => h.date > addDaysISO_(todayISO, -28))
    .flatMap((h) => { const mid = sleepMid(h.bedtimeRelMin, h.wakeMin); return mid !== null ? [{ iso: h.date, mid }] : []; });
  const jet = socialJetlagFromMids_(mids);
  return {
    ...latestVitals(past), ...baselineParts(base),
    jetlagHrs: jet.hrs, jetlagFreeN: jet.freeN, jetlagWorkN: jet.workN, jetlagBaseHrs: base?.jetlag.hrs ?? null,
    showJetlag: [5, 6].includes(isoDow_(todayISO)) && jet.hrs !== null && jet.hrs > 1.5
  };
}

function latestVitals(past: readonly LifeDay[]) {
  const lastHrv = [...past].reverse().find((h) => h.hrvSdnnMs !== null), lastRhr = [...past].reverse().find((h) => h.restingHrBpm !== null);
  return {
    hrv: lastHrv ? { date: lastHrv.date, value: r1(lastHrv.hrvSdnnMs ?? 0) } : null,
    rhr: lastRhr ? { date: lastRhr.date, value: Math.round(lastRhr.restingHrBpm ?? 0) } : null
  };
}

function baselineParts(base: Baseline | null) {
  if (!base) return { baseRhr: null, baseHrv: null, baseFrom: '', baseTo: '' };
  return { baseRhr: base.rhr, baseHrv: base.hrv, baseFrom: base.fromISO, baseTo: base.toISO };
}

function computeLife_(facts: Facts, life: LifeData, todayISO: string) {
  if (!life.configured) return null;
  const c = lifeContext(facts, life, todayISO);
  // v12.8.20: one builder per day, so the Life tab can step back through the last 5 days
  const timeAudit = { ...timeAuditOf(c, todayISO), normalHomeMin: OFFICE_DLS_.NORMAL_HOME_ARR_MIN, ...usualPings(c) };
  const days = lifeStudyDays(c);
  return {
    timeAudit, timeAuditHistory: [...[4, 3, 2, 1].map((k) => timeAuditOf(c, addDaysISO_(todayISO, -k))), timeAudit],
    levers: leversOf(c, days, timeAudit.wakeMin), last7: lifeLast7(c), body: lifeBody(c), studyDayN: days.length
  };
}

/**
 * Worm chart, first plan day to the revision deadline: plan (the sheet's plan as it stood), actual (logged lectures capped
 * at the main syllabus + revision), required (the goal's even pace from your last logged day to each deadline).
 */
function computeWorm_(facts: Facts, goal: Goal, todayISO: string) {
  const mainHrs = facts.mainSyllabusHrs, revTotal = goal.revTotalHrs;
  const endISO = goal.revDeadlineISO, lecISO = goal.lecDeadlineISO;
  const span = facts.dailyRows.filter((d) => d.iso <= endISO);
  const first = span[0];
  if (!first) return null;
  const past = span.filter((d) => d.iso <= todayISO);
  // Revision before the first "Revised till" log is an opening balance: it goes on the first logged revision day
  const revBaseline = Math.max(0, facts.revDoneHrs - past.reduce((s, d) => s + Math.max(0, d.revDoneHrs), 0));
  const firstRevIdx = Math.max(0, span.findIndex((d) => d.iso <= todayISO && d.revTill !== ''));
  const plan: number[] = [], actual: number[] = [];
  let planRev = 0, actRev = 0, lastCum = 0;
  span.forEach((d, i) => {
    if (d.iso <= todayISO) {
      planRev += d.revTargetHrs;
      plan.push(r1(Math.min(mainHrs, d.planPos ?? 0) + Math.min(revTotal, planRev)));
    }
    if (d.iso < todayISO || (d.iso === todayISO && (d.done || d.creditedWatchedHrs > 0 || d.revDoneHrs > 0))) {
      actRev += Math.max(0, d.revDoneHrs) + (i === firstRevIdx ? revBaseline : 0);
      if (d.cumHrs > 0) lastCum = d.cumHrs;
      actual.push(r1(Math.min(mainHrs, lastCum) + Math.min(revTotal, actRev)));
    }
  });
  const lecIdx = span.findIndex((d) => d.iso === lecISO);
  const startIdx = actual.length - 1, endIdx = span.length - 1;
  const required: { i: number; v: number }[] = [];
  if (startIdx >= 0) {
    const lec0 = Math.min(mainHrs, lastCum), rev0 = Math.min(revTotal, actRev);
    const lecSteps = Math.max(1, (lecIdx >= 0 ? lecIdx : endIdx) - startIdx), revSteps = Math.max(1, endIdx - startIdx);
    for (let i = startIdx; i <= endIdx; i++) {
      const k = i - startIdx;
      required.push({ i, v: r1(lec0 + (mainHrs - lec0) * Math.min(1, k / lecSteps) + (rev0 + (revTotal - rev0) * Math.min(1, k / revSteps))) });
    }
  }
  return {
    startISO: first.iso, endISO, lecDeadlineISO: lecISO, days: span.length, todayIdx: span.findIndex((d) => d.iso === todayISO),
    lecDeadlineIdx: lecIdx, target: r1(mainHrs + revTotal), plan, actual, required, requiredEnd: required[required.length - 1]?.v ?? null
  };
}
