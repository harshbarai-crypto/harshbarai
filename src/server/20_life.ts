// v12.8.7 Life tab (owner only): Time Audit, What Moves Your AFM (levers), Last 7 Days, Body & Focus. Plus the worm chart.

/** Commute minutes from one day's pings: Home -> (Library ->) Office -> Home. Only legs with both ends (≤ 4h) count. */
function lifeTravelMin_(h: LifeDay | undefined): number | null {
  if (!h) return null;
  const [hd, la, ld, oa, od, ha] = [h.homeDep, h.libArr, h.libDep, h.offArr, h.offDep, h.homeArr].map(lifeClockMin_);
  const legs = (la !== null && la !== undefined ? [[hd, la], [ld, oa]] : [[hd, oa]]).concat([[od, ha]])
    .flatMap(([a, b]) => (isNum(a) && isNum(b) && b > a && b - a <= 240 ? [b - a] : []));
  return legs.length > 0 ? sum(legs) : null;
}

const spanMin = (a: number | null, b: number | null): number | null => (a !== null && b !== null && b > a ? b - a : null);
const isWeekdayIso = (iso: string): boolean => isWeekdayDow(isoDow_(iso));

function lifeContext(facts: Facts, life: LifeData, todayISO: string) {
  const hist = life.history ?? [];
  return {
    facts, life, todayISO, hist, sp: sleepPlan_(life), settings: life.settings ?? null,
    byDate: indexBy(hist.filter((h) => h.date !== ''), (h) => h.date),
    rowByIso: indexBy(facts.dailyRows, (d) => d.iso),
    lateExitMin: life.settings?.lateExitMin ?? OFFICE_DLS_.NORMAL_OFF_DEP_MIN
  };
}
type LifeCtx = ReturnType<typeof lifeContext>;
const phoneOn = (c: LifeCtx, iso: string): number | null => c.byDate[addDaysISO_(iso, 1)]?.phonePrevMin ?? null;

/** One day's Time Audit (raw parts; the browser does the live clock maths). */
function timeAuditOf(c: LifeCtx, iso: string) {
  const { facts, settings } = c;
  const isToday = iso === c.todayISO;
  const t = c.byDate[iso], row = c.rowByIso[iso];
  // v12.8.12: shared gap hours (same as Form); v12.8.11: the need uses the Fair Target
  const studyMin = row ? Math.round((dayCreditLecHrs_(row) + Math.max(0, row.revDoneHrs)) * 60) : isToday ? Math.round(facts.todayWatchedMins + facts.todayRevDoneMins) : 0;
  const targetMin = row ? Math.round(dayFairTgtHrs_(row) * 60) : isToday ? Math.round(facts.todayTargetMins + facts.todayRevTargetMins) : 0;
  const offDep = lifeClockMin_(t?.offDep), trainLeave = lifeClockMin_(t?.trainLeave);
  // v12.8.16: the day's Train Ping leave time replaces the Settings library_plan_end when present
  const planStart = lifeClockMin_(settings?.libraryPlanStart), planEnd = trainLeave ?? lifeClockMin_(settings?.libraryPlanEnd);
  const la = lifeClockMin_(t?.libArr);
  return {
    date: iso, wakeMin: t?.wakeMin ?? null,
    capMin: isToday && facts.tonightCapMin !== undefined ? facts.tonightCapMin : c.sp.paceCapMin,
    sleepMin: t && isNum(t.sleepMin) && t.sleepMin > 0 ? Math.round(t.sleepMin) : null,
    pings: { homeDep: t?.homeDep ?? '', libArr: t?.libArr ?? '', libDep: t?.libDep ?? '', offArr: t?.offArr ?? '', offDep: t?.offDep ?? '', homeArr: t?.homeArr ?? '' },
    trainLeave: trainLeave !== null ? t?.trainLeave ?? '' : '',
    studyMin, targetMin, leftMin: Math.max(0, targetMin - studyMin), isPlannedOff: row?.isDayOff ?? false,
    travelMin: lifeTravelMin_(t), officeMin: spanMin(lifeClockMin_(t?.offArr), offDep), libMin: spanMin(la, lifeClockMin_(t?.libDep)),
    libPlanMin: spanMin(planStart, planEnd), libDeltaMin: la !== null && planStart !== null ? la - planStart : null,
    lateExitMin: c.lateExitMin, lateByMin: offDep !== null && offDep > c.lateExitMin ? offDep - c.lateExitMin : 0,
    settleMin: OFFICE_DLS_.SETTLE_MIN, planMin: row ? Math.round((row.lecTargetHrs + row.revTargetHrs) * 60) : targetMin,
    fairMode: row?.fairMode ?? null, libPlanStartMin: planStart, libPlanEndMin: planEnd, isWeekday: isWeekdayIso(iso)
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
  extra: { todaySide: LeverSide; ready?: boolean; method?: 'pings' | 'steps'; officePingDays?: number; splitMin?: number | null };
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
    extra: { method: usePings ? 'pings' : 'steps', officePingDays: pingOfficeDays, todaySide: isWeekdayIso(c.todayISO) && todayOffice ? 'b' : null }
  });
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
      extra: { todaySide: todayWake === null ? null : todayWake <= 270 ? 'a' : todayWake > 300 ? 'b' : null }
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
      extra: { ready: enough(phLo, phHi), splitMin: phMed !== null ? Math.round(phMed) : null, todaySide: null }
    })
  ];
}

/** Last 7 calendar days (today included while open). */
function lifeLast7(c: LifeCtx) {
  return [6, 5, 4, 3, 2, 1, 0].map((k) => {
    const iso = addDaysISO_(c.todayISO, -k);
    const d = c.rowByIso[iso], h = c.byDate[iso];
    const bed = h?.bedtimeRelMin ?? null, phone = phoneOn(c, iso);
    return {
      iso, dow: isoDow_(iso), isToday: iso === c.todayISO, wakeMin: h?.wakeMin ?? null,
      sleepMin: h && isNum(h.sleepMin) ? Math.round(h.sleepMin) : null,
      // v12.8.20: the night before (sleep onset on this date's row); bedRelMin < 0 = before midnight
      bedRelMin: bed !== null ? Math.round(bed) : null, bedtimeLabel: bed !== null ? formatRelMinClock_(bed) : '',
      phoneMin: phone !== null ? Math.round(phone) : null, travelMin: lifeTravelMin_(h),
      afmHrs: d ? r1(dayTotCreditHrs_(d)) : null, tgtHrs: d ? r1(d.lecTargetHrs + d.revTargetHrs) : null,
      fairTgtHrs: d ? r1(dayFairTgtHrs_(d)) : null, dls: Boolean(d?.fairMode), isOff: d?.isDayOff ?? false
    };
  });
}

/** Body & Focus extras: HRV and RHR vs the 6-month baseline, social jetlag. */
function lifeBody(c: LifeCtx) {
  const { hist, todayISO } = c;
  const base = c.life.baseline ?? null;
  const baseRhr = base?.rhr ?? null, baseHrv = base?.hrv ?? null;
  const past = hist.filter((h) => h.date <= todayISO);
  const recentH = past.filter((h) => h.date > addDaysISO_(todayISO, -7));
  const rhr7 = meanOf(recentH.map((h) => h.restingHrBpm)), hrv7 = meanOf(recentH.map((h) => h.hrvSdnnMs));
  const lastHrv = [...past].reverse().find((h) => h.hrvSdnnMs !== null), lastRhr = [...past].reverse().find((h) => h.restingHrBpm !== null);
  const mids = past.filter((h) => h.date > addDaysISO_(todayISO, -28))
    .flatMap((h) => { const mid = sleepMid(h.bedtimeRelMin, h.wakeMin); return mid !== null ? [{ iso: h.date, mid }] : []; });
  const jet = socialJetlagFromMids_(mids);
  return {
    hrv: lastHrv ? { date: lastHrv.date, value: r1(lastHrv.hrvSdnnMs ?? 0) } : null,
    rhr: lastRhr ? { date: lastRhr.date, value: Math.round(lastRhr.restingHrBpm ?? 0) } : null,
    hrv7: hrv7 !== null ? r1(hrv7) : null, rhr7: rhr7 !== null ? r1(rhr7) : null, n7: recentH.length,
    baseRhr, baseHrv, baseFrom: base?.fromISO ?? '', baseTo: base?.toISO ?? '',
    rhrDelta: baseRhr !== null && rhr7 !== null ? Math.round(rhr7 - baseRhr) : null,
    hrvPct: baseHrv !== null && baseHrv !== 0 && hrv7 !== null ? Math.round(((hrv7 - baseHrv) / baseHrv) * 100) : null,
    jetlagHrs: jet.hrs, jetlagFreeN: jet.freeN, jetlagWorkN: jet.workN, jetlagBaseHrs: base?.jetlag.hrs ?? null,
    showJetlag: [5, 6].includes(isoDow_(todayISO)) && jet.hrs !== null && jet.hrs > 1.5
  };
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
