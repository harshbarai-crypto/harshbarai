// Sleep plan and the guardrail ladder: Recovery > Chain-Breaker > Boom-Bust > Monday Guard > always-on pace cap.
// Tonight's hard cap is the earliest active cutoff, so a higher guardrail never relaxes a stricter one.

/** v12.8.5: pace cap = wake target − sleep target − 15m wind-down (8 PM..11:59 PM); Boom-Bust −15m, Chain-Breaker −30m, Recovery −45m. */
function sleepPlan_(life: LifeData | null) {
  const st = life?.settings;
  const pick = (v: number | null | undefined, lo: number, hi: number, dflt: number): number => (isNum(v) && v >= lo && v <= hi ? v : dflt);
  const wakeMin = pick(st?.wakeTargetMin, 180, 600, 260);
  const sleepMin = pick(st?.sleepTargetMin, 240, 600, 360);
  const windDownMin = 15;
  const paceCapMin = clamp(wakeMin + 1440 - sleepMin - windDownMin, 1200, 1439);
  return {
    wakeMin, wakeLabel: formatRelMinClock_(wakeMin), sleepMin, windDownMin, paceCapMin,
    boomBustMin: paceCapMin - 15, chainBreakerMin: paceCapMin - 30, recoveryMin: paceCapMin - 45,
    fromSettings: typeof st?.wakeTargetMin === 'number'
  };
}
type SleepPlan = ReturnType<typeof sleepPlan_>;

/** Boom-Bust: logged over 1.4x target (exact integer seconds) on under 4.5h sleep; null when it does not fire. */
function boomBustOf(loggedH: number, targetH: number, sleepMin: number | null, isDayOff: boolean): { ratio: number; sleepMin: number } | null {
  if (isDayOff || targetH <= 0 || sleepMin === null) return null;
  const fires = Math.round(loggedH * 3600) * 5 > Math.round(targetH * 3600) * 7 && sleepMin < 270;
  return fires ? { ratio: r2(loggedH / targetH), sleepMin: Math.round(sleepMin) } : null;
}

/** '17_1' -> 17. Amendments and reserve lectures have no teaching day. */
function teachingDayOf(code: string): number | null {
  const m = /^(\d+)_/.exec(code.trim());
  return m?.[1] !== undefined ? parseInt(m[1], 10) : null;
}

/** Revision-First Lock: watched teaching days run 6+ ahead of revised ones. */
function computeRevisionLock_(facts: Facts) {
  const { lectures, mainSyllabusHrs: mainCap, revisedLectureHrs: revHrs, latestCumHrs: cum } = facts;
  const main = lectures.filter((l) => !isReserveLecture_(l, mainCap));
  const unrev = main.filter((l) => l.endHrs > revHrs + 0.02 && l.startHrs < cum - 0.02);
  let watchedMaxDay = 0;
  let revisedMaxDay = teachingDayOf(facts.latestRevTill) ?? 0;
  for (const l of main) {
    const day = teachingDayOf(l.code);
    if (day === null) continue;
    if (l.startHrs < cum - 0.02) watchedMaxDay = Math.max(watchedMaxDay, day);
    if (revHrs > 0.02 && l.endHrs <= revHrs + 0.02) revisedMaxDay = Math.max(revisedMaxDay, day);
  }
  const dayGap = unrev.length > 0 ? Math.max(0, watchedMaxDay - revisedMaxDay) : 0;
  const next = unrev[0];
  return {
    active: dayGap >= 6, unit: 'teaching_days', unrevisedCount: dayGap, unrevisedPartsCount: unrev.length,
    watchedMaxDay, revisedMaxDay, threshold: 6,
    nextCode: next?.code ?? '', nextLabel: next ? shortLecCode_(next.code) : '', nextTopic: firstStr(next?.topic, next?.concepts).trim(),
    revDebtMins: facts.revDebtMins
  };
}

/** HRV < 20 ms and RHR > 82 bpm on two consecutive dates (today's complete reading decides; else the pair ending yesterday). */
function recoveryOf(byDate: Partial<Record<string, FeedRow>>, todayISO: string, cutoffMin: number) {
  interface Physio { date: string; hrv: number; rhr: number }
  const physio = (iso: string): Physio | null => {
    const r = byDate[iso];
    const hrv = r?.hrvSdnnMs ?? null, rhr = r?.restingHrBpm ?? null;
    return r && hrv !== null && rhr !== null ? { date: r.date, hrv, rhr } : null;
  };
  const isCrash = (p: Physio | null): p is Physio => p !== null && p.hrv < 20 && p.rhr > 82;
  const [d2, d1, d0] = [-2, -1, 0].map((n) => physio(addDaysISO_(todayISO, n)));
  const pair = d0 ? [d1 ?? null, d0] : [d2 ?? null, d1 ?? null];
  const days = pair.every(isCrash) ? pair.map((p) => ({ date: p.date, hrv: r1(p.hrv), rhr: Math.round(p.rhr) })) : [];
  const active = days.length > 0;
  return { active, consecutiveDays: active ? 2 : 0, days, cutoffMin, mvdRevMins: 60 };
}

/** Night-2 Chain-Breaker: today's sleep onset was past midnight, unless today was a genuine late office exit. */
function chainBreakerOf(byDate: Partial<Record<string, FeedRow>>, life: LifeData, todayISO: string, cutoffMin: number) {
  const todayLd = byDate[todayISO];
  const yestISO = addDaysISO_(todayISO, -1);
  const lateLine = life.settings?.lateExitMin ?? OFFICE_DLS_.NORMAL_OFF_DEP_MIN;
  const isLateExit = (ld: FeedRow | undefined): boolean => {
    if (!ld) return false;
    const dep = lifeClockMin_(ld.officeDepartureTime);
    return ld.isLateOfficeExit === true || (dep !== null && dep > lateLine);
  };
  let shortNightStreak = 0;
  for (let iso = todayLd && todayLd.sleepMin !== null ? todayISO : yestISO; ; iso = addDaysISO_(iso, -1)) {
    const s = byDate[iso]?.sleepMin;
    if (s === undefined || s === null || s >= 300) break;
    shortNightStreak++;
  }
  const bed = todayLd?.bedtimeRelMin ?? null;
  const todayGenuineLateOffice = isLateExit(todayLd);
  return {
    active: bed !== null && bed >= 0 && !todayGenuineLateOffice,
    lastBedtimeRelMin: bed,
    lastBedtimeLabel: bed !== null ? firstStr(todayLd?.bedtimeLabel, formatRelMinClock_(bed)) : '',
    lastBedtimeDate: bed !== null ? todayISO : '',
    wasGenuineLateOffice: isLateExit(byDate[yestISO]), todayGenuineLateOffice, shortNightStreak, cutoffMin
  };
}

/** Today's Boom-Bust, else yesterday's (same formula either side of the rollover). */
function boomBustGuard(facts: Facts, byDate: Partial<Record<string, FeedRow>>, todayISO: string, cutoffMin: number) {
  const t = facts.todayObj;
  const today = t
    ? boomBustOf(dayCreditLecHrs_(t) + t.revDoneHrs, t.lecTargetHrs + t.revTargetHrs, byDate[todayISO]?.sleepMin ?? null, t.isDayOff)
    : boomBustOf(facts.todayWatchedMins / 60 + facts.todayRevDoneMins / 60, facts.todayTargetMins / 60 + facts.todayRevTargetMins / 60, byDate[todayISO]?.sleepMin ?? null, false);
  const yestISO = addDaysISO_(todayISO, -1);
  const y = facts.dailyRows.find((d) => d.iso === yestISO);
  const yest = !today && y ? boomBustOf(dayCreditLecHrs_(y) + y.revDoneHrs, y.lecTargetHrs + y.revTargetHrs, byDate[yestISO]?.sleepMin ?? null, y.isDayOff) : null;
  const hit = today ?? yest;
  return { active: hit !== null, triggerDate: today ? todayISO : yest ? yestISO : '', ratio: hit?.ratio ?? 0, sleepMin: hit?.sleepMin ?? null, cutoffMin };
}

/** Travel-safe Day Mode metadata from today's pings. */
function dayModeOf(todayLd: FeedRow | undefined, life: LifeData, isWeekend: boolean, recoveryActive: boolean) {
  const sig = life.today;
  const libArr = firstStr(todayLd?.libraryArrivalTime, sig?.todayLibraryArrivalTime);
  const homeDep = firstStr(todayLd?.homeDepartureTime, sig?.todayHomeDepartureTime);
  const offArr = firstStr(todayLd?.officeArrivalTime, sig?.todayOfficeArrivalTime);
  const offDep = firstStr(todayLd?.officeDepartureTime, sig?.todayOfficeDepartureTime);
  const steps = todayLd?.steps ?? sig?.todaySteps ?? null;
  const confirmed = [libArr, offArr, offDep, homeDep].some((x) => x !== '') || (steps !== null && steps >= 2500);
  return {
    defaultMode: recoveryActive ? 'recovery' : 'commute', isWeekend,
    travelState: isWeekend ? 'weekend' : confirmed ? 'commute_confirmed' : 'uncertain',
    confirmedOfficeOrTravel: confirmed, hasLibraryArrivalToday: libArr !== '', todayLibraryArrivalTime: libArr,
    todayOfficeArrivalTime: offArr, hasAnyRecentLocation: sig?.hasAnyRecentLocation ?? false
  };
}

type GuardPriority = 'recovery' | 'chain_breaker' | 'boom_bust' | 'monday_guard' | 'pace_cap';
interface Banner { id: GuardPriority; pill: string; tone: 'rose' | 'amber' | 'indigo'; title: string; sub: string }

function computeGuardrails_(facts: Facts, life: LifeData, todayISO: string) {
  const sp = sleepPlan_(life);
  const byDate = indexBy(life.recent.filter((r) => r.date !== '' && r.date <= todayISO), (r) => r.date);
  const dayShort = firstStr(facts.todayObj?.dayShort.trim(), DAY_NAMES[isoDow_(todayISO)]);
  const isWeekend = ['sat', 'sun'].includes(dayShort.toLowerCase());
  const recovery = recoveryOf(byDate, todayISO, sp.recoveryMin);
  const chainBreaker = chainBreakerOf(byDate, life, todayISO, sp.chainBreakerMin);
  const boomBust = boomBustGuard(facts, byDate, todayISO, sp.boomBustMin);
  const mondayGuard = {
    active: isWeekend, isWeekend, dayShort, bedCapLabel: formatRelMinClock_(Math.min(1410, sp.paceCapMin)), sunWakeCapLabel: '6:30 AM'
  };
  const ladder = [recovery, chainBreaker, boomBust].filter((g) => g.active);
  const hardCapMin = Math.min(sp.paceCapMin, ...ladder.map((g) => g.cutoffMin));
  const cap = formatRelMinClock_(hardCapMin);
  const banners: [boolean, Banner][] = [
    [recovery.active, {
      id: 'recovery', pill: 'RECOVERY · ' + cap, tone: 'rose',
      title: `2-day HRV/RHR dip — Minimum Viable Day (1h Rev + ${formatRelMinClock_(sp.recoveryMin)} sleep)`,
      sub: 'HRV <20 ms & RHR >82 bpm on 2 consecutive calendar days. Protect tomorrow.'
    }],
    [chainBreaker.active, {
      id: 'chain_breaker', pill: 'CHAIN-BREAKER · ' + cap, tone: 'amber',
      title: chainBreaker.wasGenuineLateOffice
        ? `Late Cipla night cleared — cap study at ${cap} tonight`
        : `Last night hit ${chainBreaker.lastBedtimeLabel} — cap study at ${cap} tonight`,
      sub: 'Night-2 reset breaks the 2.5× late-night drift chain.'
    }],
    [boomBust.active, {
      id: 'boom_bust', pill: 'BOOM-BUST · ' + cap, tone: 'amber',
      title: `Boom-Bust Risk (${boomBust.ratio}× target on ${((boomBust.sleepMin ?? 0) / 60).toFixed(1)}h sleep)`,
      sub: `Lock normal target + ${cap} sleep to prevent a crash.`
    }],
    [mondayGuard.active, {
      id: 'monday_guard', pill: 'MONDAY GUARD', tone: 'indigo',
      title: `Bed ≤ ${mondayGuard.bedCapLabel} · Sun wake ≤ 6:30 AM`,
      sub: 'Protects Monday from the weekend jetlag drop (4.79h / 21.9 ms).'
    }]
  ];
  const activeBanner = banners.find(([on]) => on)?.[1] ?? null;
  return {
    version: '11.1.4', priority: activeBanner?.id ?? 'pace_cap', hardCapMin, hardCapLabel: cap, sleepPlan: sp,
    activeBanner, recovery, chainBreaker, boomBust, mondayGuard, revisionLock: computeRevisionLock_(facts),
    dayMode: dayModeOf(byDate[todayISO], life, isWeekend, recovery.active),
    bedtimeDrift: { ...life.bedtime7d, weekNum: 0 }
  };
}
type Guardrails = ReturnType<typeof computeGuardrails_>;

/** The plain order for what is left today. */
function kobeTodayOrder_(left: { lecHrs: number; revHrs: number }): string {
  const { lecHrs: lec, revHrs: rev } = left;
  if (lec > 0 && rev > 0) return `Clear ${lec}h lectures plus ${rev}h revision today.`;
  if (lec > 0) return `Clear ${lec}h lectures today.`;
  if (rev > 0) return `Clear ${rev}h revision today.`;
  return "Today's target is done. Protect sleep and start early tomorrow.";
}
