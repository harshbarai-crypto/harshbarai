// How a day is judged. Plan Target = lectures + revision target (syllabus truth). Fair Target (office DLS)
// lowers it when office ran late and raises it when office ended early; it judges hits, streaks and crashes only.

const dayTotTgtHrs_ = (d: DayRow): number => pos(d.lecTargetHrs) + pos(d.revTargetHrs);
const dayTotCreditHrs_ = (d: DayRow): number => pos(d.creditedWatchedHrs) + pos(d.revDoneHrs);
const dayTotScoreHrs_ = (d: DayRow): number => pos(d.scoreWatchedHrs) + pos(d.revDoneHrs);
const dayFairTgtHrs_ = (d: DayRow): number => (isNum(d.fairTargetHrs) ? Math.max(0, d.fairTargetHrs) : dayTotTgtHrs_(d));
function dayFairPct_(d: DayRow): number | null {
  const t = dayFairTgtHrs_(d);
  return t > 0 ? (dayTotScoreHrs_(d) / t) * 100 : null;
}
function dayTotPct_(d: DayRow): number | null {
  const t = dayTotTgtHrs_(d);
  return t > 0 ? (dayTotScoreHrs_(d) / t) * 100 : null;
}
/** Lecture hours with an unlogged gap shared across its days. */
const dayCreditLecHrs_ = (d: DayRow): number => pos(d.creditedWatchedHrs);

/** Effective home arrival for an office weekday (a library stop after office counts as study, not office). */
function officeHomeArrMin(h: LifeDay): number | null {
  if (h.offArr === '' && h.offDep === '') return null; // no office ping = no DLS (WFH / personal outing)
  const offArr = lifeClockMin_(h.offArr), offDep = lifeClockMin_(h.offDep);
  const libArr = lifeClockMin_(h.libArr), homeArr = lifeClockMin_(h.homeArr);
  const officeRef = offDep ?? offArr;
  const viaOffice = offDep !== null ? offDep + OFFICE_DLS_.NORMAL_COMMUTE_MIN : null;
  if (libArr !== null && officeRef !== null && libArr > officeRef) return viaOffice;
  return homeArr ?? viaOffice;
}

/** Stamps fairTargetHrs / fairMode / officeLostHrs on every row. Only weekday study days with an office ping. */
function applyOfficeFairTargets_(facts: Facts, life: LifeData | null): void {
  const byDate = indexBy(life?.history ?? [], (h) => h.date);
  const capMin = sleepPlan_(life).paceCapMin;
  for (const d of facts.dailyRows) {
    const planT = dayTotTgtHrs_(d);
    d.fairTargetHrs = planT;
    d.fairMode = null;
    d.officeLostHrs = 0;
    const h = byDate[d.iso];
    const homeArr = h && !skipsOfficeFair(d, planT) ? officeHomeArrMin(h) : null;
    if (homeArr !== null) stampOfficeFair(d, planT, homeArr, capMin);
  }
}

function skipsOfficeFair(d: DayRow, planT: number): boolean {
  return d.dayType !== 'wd' || d.isDayOff || d.testHrs > 0 || planT <= 0;
}

/** Home late: the evening runway to the cap sets the target (never below the morning floor). Home early: a bit more. */
function stampOfficeFair(d: DayRow, planT: number, homeArr: number, capMin: number): void {
  const K = OFFICE_DLS_;
  d.dlsHomeArrMin = homeArr;
  if (homeArr < K.NORMAL_HOME_ARR_MIN) {
    const fair = r2(planT + Math.min(K.MAX_EARLY_EXTRA_HRS, (K.NORMAL_HOME_ARR_MIN - homeArr) / 60));
    if (fair > planT + 0.05) {
      d.fairTargetHrs = fair;
      d.fairMode = 'early_office';
    }
    return;
  }
  if (!(homeArr > K.NORMAL_HOME_ARR_MIN)) return;
  const floor = Math.min(planT, K.MORNING_FLOOR_HRS);
  const runway = Math.max(0, (capMin - (homeArr + K.SETTLE_MIN)) / 60);
  const fair = r2(Math.max(floor, Math.min(planT, floor + runway)));
  if (fair >= planT - 0.05) return;
  d.fairTargetHrs = fair;
  d.fairMode = 'late_office';
  d.officeLostHrs = r2(planT - fair);
}

/**
 * v12.8.12: when a guardrail pulls tonight's cap before the pace cap, today's Fair Target uses that cap for its
 * evening runway, so obeying it never turns today red. Today, office days only; never raises, never below the floor.
 */
function applyGuardrailCapToFair_(facts: Facts, life: LifeData | null, hardCapMin: number | null, todayISO: string): void {
  const sp = sleepPlan_(life);
  const hard = hardCapMin ?? sp.paceCapMin;
  facts.tonightCapMin = hard;
  const d = facts.todayObj?.iso === todayISO ? facts.todayObj : null;
  if (!d || !(hard < sp.paceCapMin) || d.dlsHomeArrMin === undefined) return;
  const planT = dayTotTgtHrs_(d);
  if (planT <= 0) return;
  const floor = Math.min(planT, OFFICE_DLS_.MORNING_FLOOR_HRS);
  const preCap = dayFairTgtHrs_(d);
  const runway = Math.max(0, (hard - (d.dlsHomeArrMin + OFFICE_DLS_.SETTLE_MIN)) / 60);
  const capped = r2(Math.max(floor, Math.min(preCap, floor + runway)));
  if (capped >= preCap - 0.005) return;
  d.fairTargetHrs = capped;
  d.fairCapMin = hard;
  d.capLostHrs = r2(preCap - capped);
  settleCapMode(d, capped, planT);
}

function settleCapMode(d: DayRow, capped: number, planT: number): void {
  if (capped > planT + 0.05) d.fairMode = 'early_office';
  else if (capped < planT - 0.05) d.fairMode = d.fairMode === 'late_office' ? 'late_office' : 'guardrail_cap';
  else {
    d.fairMode = null;
    d.fairTargetHrs = planT;
  }
}
