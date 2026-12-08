// AFM WC 27 · 18_coach.ts · v13.0.0
// Coach: up to 4 cards, most urgent first. Sleep guardrails override hero-marathon orders.

type Severity = 'CRITICAL' | 'HIGH' | 'WATCH';
interface CoachCard {
  id: string; priority: number; severity: Severity; tag: string;
  number: string; copy: string; tapeLine: string; rawMath: string; why: string; action: string;
}
const card = (c: Omit<CoachCard, 'tapeLine'> & { tapeLine?: string }): CoachCard => ({ ...c, tapeLine: c.tapeLine ?? c.copy });

function crashRiskLine_(v: V1146): string {
  const f = v.crashFactors;
  if (v.crashRiskPct === null || f.n === 0) return '';
  const wake = f.wakeLate === true ? ' late-wake' : ' on-time';
  const kind = (f.isWeekend ? 'weekend' : 'weekday') + (f.wakeKnown ? wake : '');
  return `Crash Risk ${v.crashRiskPct}% (${f.crashes} of ${f.n} ${kind} days crashed)`;
}
const riskSuffix = (v: V1146): string => (crashRiskLine_(v) !== '' ? ' · ' + crashRiskLine_(v) : '');

interface CoachIn { facts: Facts; stats: StudyStats; q: QuantStats; life: LifeData; g: Guardrails; v: V1146 }

function coachContext(i: CoachIn) {
  const { facts, stats, q, g, v } = i;
  const t = facts.todayObj;
  const sp = sleepPlan_(i.life);
  const todayIso = t?.iso ?? '';
  return {
    facts, stats, q, v, g, t, sp, todayIso, ...sleepFlags(g, v), ...dlsOf(t),
    istHour: new Date(Date.now() + 5.5 * 3600000).getUTCHours(),
    dlLabel: formatIsoToDayMon_(firstStr(q.deadlineISO, CONFIG.DEADLINE_ISO)) + ' + ' + formatIsoToDayMon_(firstStr(q.revDeadlineISO, q.deadlineISO, CONFIG.REV_DEADLINE_ISO)),
    nextCode: firstStr(shortLecCode_(stats.oldestUnrevCode), 'oldest chapter'),
    capLbl: g.hardCapLabel, wakeLbl: sp.wakeLabel,
    revHrs: v.revDebtHrs.toFixed(1), revDrought: v.revDroughtDays,
    probPct: q.monteCarlo.probByDeadlinePct, acwrVal: v.ewmaAcwr !== 0 ? v.ewmaAcwr : 1.0, mtbfDays: v.mtbfDays,
    waitStr: q.littlesLaw.waitDays >= 99 ? '>30d' : `${q.littlesLaw.waitDays}d`,
    daySeed: num(todayIso.slice(-2)), lecSpi: v.lecSpi !== 0 ? v.lecSpi : q.spi,
    sunTrap: v.sunN >= 2 && v.sunN - v.sunHits >= 2 && v.sunMedPct < 50
  };
}
type CoachCtx = ReturnType<typeof coachContext>;

/** Sleep guardrails that override hero-marathon orders. */
function sleepFlags(g: Guardrails, v: V1146) {
  const isRecovery = g.recovery.active, isChainBreaker = g.chainBreaker.active;
  const isSleepRedline = (v.sleepDebt7dHrs !== null && v.sleepDebt7dHrs >= 5.0) || v.wakeLate;
  return { isRecovery, isChainBreaker, isSleepRedline, sleepOverride: isRecovery || isChainBreaker || isSleepRedline };
}

/** Today's Office DLS numbers: plan, fair and done hours, and whether the morning floor is banked. */
function dlsOf(t: DayRow | null): { dlsMode: FairMode; dlsPlanH: number; dlsFairH: number; dlsDoneH: number; lateOfficeBanked: boolean; dlsOpen: boolean } {
  if (!t) return { dlsMode: null, dlsPlanH: 0, dlsFairH: 0, dlsDoneH: 0, lateOfficeBanked: false, dlsOpen: false };
  const dlsMode = t.isDayOff ? null : t.fairMode ?? null;
  const dlsPlanH = dayTotTgtHrs_(t), dlsFairH = dayFairTgtHrs_(t), dlsDoneH = dayTotScoreHrs_(t);
  return {
    dlsMode, dlsPlanH, dlsFairH, dlsDoneH,
    lateOfficeBanked: dlsMode === 'late_office' && dlsDoneH >= Math.min(dlsPlanH, OFFICE_DLS_.MORNING_FLOOR_HRS) - 0.01,
    dlsOpen: !t.done && dlsDoneH < dlsFairH - 0.01
  };
}

/** Recovery split for the hours the office ate: over the rest of this week's study days (through Sunday). */
function officeRecoveryLine(c: CoachCtx, lostHrs: number, who: string): string {
  const lostMin = Math.round(lostHrs * 60);
  if (lostMin <= 0 || c.todayIso === '') return '';
  const ate = who + ' ate ' + fmtHm(lostMin);
  const sundayISO = addDaysISO_(c.todayIso, (7 - isoDow_(c.todayIso)) % 7);
  const rest = c.facts.dailyRows.filter((r) => r.iso > c.todayIso && r.iso <= sundayISO && !r.isDayOff && !(r.testHrs > 0) && dayTotTgtHrs_(r) > 0);
  if (rest.length === 0) return ate + ": carry it into next week's first study day.";
  const sat = rest.some((r) => r.dayShort === 'Sat') ? ` or +${fmtHm(lostMin)} on Saturday` : '';
  return `${ate}: recover +${fmtHm(Math.ceil(lostMin / rest.length))}/day over the next ${rest.length} day${rest.length === 1 ? '' : 's'}${sat}.`;
}

function lateOfficeCard(c: CoachCtx): CoachCard | null {
  const { t, capLbl, dlsFairH: fair, dlsPlanH: plan, dlsDoneH: done } = c;
  if (!c.lateOfficeBanked || !t) return null;
  const capLost = t.capLostHrs ?? 0; // v12.8.12: hours tonight's earlier guardrail cap took
  const split = officeRecoveryLine(c, (t.officeLostHrs ?? 0) + capLost, capLost > 0.005 ? `Cipla + tonight's ${capLbl} cap` : 'Cipla');
  const splitTail = split !== '' ? ' ' + split : '';
  const msg = `Late Cipla exit — 2:15 PM target banked, protect ${capLbl} cap.`;
  return card({
    id: 'late_office_dls', priority: 1.15, severity: 'WATCH', tag: 'Office DLS',
    number: `Fair ${fmtHm(fair * 60)} of plan ${fmtHm(plan * 60)} · ${fmtHm(done * 60)} banked`,
    copy: msg + splitTail, tapeLine: msg,
    rawMath: `Fair target = 3h 45m morning floor + evening runway (home + 45m settle to ${capLbl}), capped at plan. Plan target stays for ahead/behind, worm and deadline maths.`,
    why: firstStr(split, 'Office ate the evening; the morning floor is banked.'),
    action: `Hard Call: Close books at ${capLbl}.` + splitTail
  });
}

function earlyOfficeCard(c: CoachCtx): CoachCard | null {
  const { t, capLbl, dlsFairH: fair, dlsPlanH: plan, dlsDoneH: done } = c;
  if (c.dlsMode !== 'early_office' || !c.dlsOpen || !t) return null;
  const extraMin = Math.round((fair - plan) * 60);
  const homeLbl = t.dlsHomeArrMin !== undefined ? formatRelMinClock_(t.dlsHomeArrMin) : 'early';
  return card({
    id: 'early_office_runway', priority: 1.7, severity: 'HIGH', tag: 'Office DLS',
    number: `Fair ${fmtHm(fair * 60)} (plan ${fmtHm(plan * 60)} + ${fmtHm(extraMin)}) · ${fmtHm(done * 60)} done`,
    copy: `Early Cipla exit — home by ${homeLbl}, so you have ${fmtHm(extraMin)} of extra runway before ${capLbl}. Fair target today ${fmtHm(fair * 60)}, ${fmtHm((fair - done) * 60)} left.`,
    rawMath: 'Early home = extra evening runway (up to +3h, 1h per hour before 8:00 PM). Missing it counts as a miss on Form and lowers Discipline C.',
    why: 'The free runway is time you already have tonight.',
    action: `Hard Call: Use the extra ${fmtHm(extraMin)} before ${capLbl}.`
  });
}

/** P1: Recovery Lock > Chain-Breaker > Sleep Supply Line. */
function sleepCard(c: CoachCtx): CoachCard | null {
  const { v, g, nextCode, capLbl, wakeLbl } = c;
  if (c.isRecovery) {
    const recoveryLbl = formatRelMinClock_(c.sp.recoveryMin);
    return card({
      id: 'recovery_guard', priority: 1.0, severity: 'CRITICAL', tag: 'Recovery Lock',
      number: '2-day HRV/RHR dip · Recovery lock',
      copy: `Choose the most good and the least evil. HRV dropped two straight days, so do 1h on ${nextCode} only and close books by ${recoveryLbl}.`,
      rawMath: 'HRV <20 ms & RHR >82 bpm for 2 straight days beats your 0.25d bounce-back. Pushing full load triggers a multi-day crash.',
      why: 'HRV <20 ms & RHR >82 bpm for 2 straight days beats your 0.25d bounce-back.',
      action: `Hard Call: Do 1h on ${nextCode} only and close books by ${recoveryLbl}.`
    });
  }
  if (c.isChainBreaker) {
    const lastBed = firstStr(g.chainBreaker.lastBedtimeLabel, '>12 AM');
    const chainLbl = formatRelMinClock_(c.sp.chainBreakerMin);
    return card({
      id: 'chain_breaker', priority: 1.1, severity: 'CRITICAL', tag: 'Chain-Breaker',
      number: `Late night (${lastBed}) · ${chainLbl} cap`,
      copy: `Last bedtime passed ${lastBed}. Close books at ${chainLbl} sharp tonight so tomorrow's ${wakeLbl} wake-up holds.`,
      rawMath: 'Post-midnight weekdays lead to <5h sleep 84.8% of the time and lift next-day late odds 2.5x.',
      why: 'Post-midnight weekdays lead to <5h sleep 84.8% of the time.',
      action: `Hard Call: Stop studying at ${chainLbl} tonight to break Night 2.`
    });
  }
  if (!c.isSleepRedline) return null;
  // Sleep Supply-Line Breaker (7d sleep debt >= 5h or wake after wake target + 40m)
  const debtPart = v.sleepDebt7dHrs !== null ? `${v.sleepDebt7dHrs}h sleep debt` : 'sleep debt';
  const wakePart = v.wakeLabel !== '' ? 'woke ' + v.wakeLabel + (v.wakeIsYesterday ? ' yesterday' : '') : 'late wake';
  const f = v.crashFactors;
  const risk = crashRiskLine_(v);
  return card({
    id: 'wake_sunday_cliff', priority: 1.2, severity: 'CRITICAL', tag: 'Sleep Supply Line',
    number: c.sunTrap ? `${v.sunHits}/${v.sunN} Sundays · ${wakePart} · ${debtPart}` : `${wakePart.charAt(0).toUpperCase() + wakePart.slice(1)} · ${debtPart}`,
    copy: `Deal with it at the Accountability Mirror: phone down at ${capLbl} tonight so you're up at ${wakeLbl}.`,
    rawMath: (risk !== '' ? risk + ' · ' : '') + (f.lateN > 0 ? `Woke after ${f.lateAfterLabel}: ${f.lateC} of ${f.lateN} days crashed vs ${f.onC} of ${f.onN} on time. ` : '') + 'Pre-learning sleep loss cuts encoding (-0.62g).',
    why: firstStr(risk, 'Late wakes are your crash days') + '.',
    action: `Hard Call: Phone down at ${capLbl} tonight so you're up at ${wakeLbl}.`
  });
}

/** P2: revision debt and drought (Kobe < Goggins < Hannibal as it ages). */
function revisionCard(c: CoachCtx): CoachCard | null {
  const { v, nextCode, revHrs, revDrought: drought } = c;
  const debt = Number(revHrs);
  if (!(debt >= 4 || c.stats.oldestUnrevDays >= 3 || drought >= 3)) return null;
  const tiers = ['I never get bored with the basics.', 'Denial is the ultimate comfort zone.', 'You know how to win victory, you do not know how to use it.'] as const;
  const lead = tiers[revTier(drought, debt)];
  const days = v.revTrackedDayCount;
  const gap = days > 0 ? `${v.zeroRevDays} of ${days} days you watched lectures and skipped revision.` : `Lectures ran while revision stalled for ${drought} days.`;
  const order = revOrder(c);
  const copy = `${lead} ${gap} ${order}`;
  const spis = `Lecture SPI ${c.lecSpi} vs Revision SPI ${v.revSpi}`;
  return card({
    id: 'rev_aging', priority: 2.0, severity: debt >= 8 || drought >= 4 ? 'CRITICAL' : 'HIGH', tag: 'Revision Debt',
    number: `${revHrs}h unrevised · ${drought}d zero`, copy,
    rawMath: `${spis} · Queue wait ${c.waitStr}` + (c.sleepOverride ? ' · Aligned to P1 sleep cutoff.' : ` · Oldest unrevised: ${nextCode}.`),
    why: `${spis} (${v.zeroRevDays}/${days} days had 0h revision).`,
    action: 'Hard Call: ' + order
  });
}

/** 0 = basics, 1 = denial (5+ dry days or 8h+ debt), 2 = a full week dry. */
function revTier(drought: number, debt: number): 0 | 1 | 2 {
  if (drought >= 7) return 2;
  return drought >= 5 || debt >= 8 ? 1 : 0;
}

/** What to revise first; under a sleep guardrail, a smaller ask that fits the cutoff. */
function revOrder(c: CoachCtx): string {
  if (!c.sleepOverride) return `Open ${c.nextCode} first, no new lectures.`;
  return c.isRecovery ? `Your single hour today goes to ${c.nextCode}, zero lectures.` : `Bank 45m on ${c.nextCode}, then sleep at ${c.capLbl}.`;
}

/** P3: recurring Sunday collapse (folded into the sleep card when that one already shows it). */
function sundayCard(c: CoachCtx): CoachCard | null {
  const { v, capLbl, nextCode } = c;
  if (!c.sunTrap || (c.isSleepRedline && !c.isRecovery && !c.isChainBreaker)) return null;
  const vs = `Sundays median ${v.sunMedPct}% vs weekdays ${v.wkdayMedPct}%`;
  return card({
    id: 'sunday_trap', priority: 2.4, severity: v.sunHits === 0 && v.sunN >= 3 ? 'CRITICAL' : 'HIGH', tag: 'Sunday Trap',
    number: `${v.sunHits}/${v.sunN} Sundays hit (${v.sunMedPct}%)`,
    copy: `You know how to win victory, you do not know how to use it. ${v.sunHits}/${v.sunN} Sundays hit (${v.sunMedPct}% vs ${v.wkdayMedPct}% weekday). Lock ${capLbl} tonight and open ${nextCode} first thing Sunday.`,
    rawMath: vs + riskSuffix(v) + '.', why: vs + '.',
    action: `Hard Call: Lock ${capLbl} tonight and start ${nextCode} first thing Sunday.`
  });
}

/** P4: Surge Cap (lectures + revision >= target + 2h), else Boom-Bust watch. */
function surgeCard(c: CoachCtx): CoachCard | null {
  const { t, g, capLbl, acwrVal, mtbfDays } = c;
  const done = t ? dayCreditLecHrs_(t) + t.revDoneHrs : 0;
  const tgt = t ? dayTotTgtHrs_(t) : 0;
  if (t && !t.isDayOff && tgt > 0 && done >= tgt + CONFIG.SURGE_CAP_HRS) {
    const over = (done - tgt).toFixed(1);
    return card({
      id: 'surge_cap', priority: 2.2, severity: 'HIGH', tag: 'Surge Cap',
      number: `${done.toFixed(1)}h logged today · ${mtbfDays}d crash cycle`,
      copy: `The moment of greatest peril is the moment of victory. Bank the surplus and shut down at ${capLbl} instead of crashing tomorrow.`,
      rawMath: `+${over}h over target (lectures + revision) · EWMA ACWR ${acwrVal.toFixed(2)} · MTBF ${mtbfDays}d.`,
      why: `Over target by ${over}h (EWMA ACWR ${acwrVal.toFixed(2)}).`,
      action: `Hard Call: Bank the surplus and shut down at ${capLbl}.`
    });
  }
  if (!g.boomBust.active) return null;
  const boomLbl = formatRelMinClock_(c.sp.boomBustMin);
  return card({
    id: 'boom_bust', priority: 2.3, severity: 'HIGH', tag: 'Boom-Bust',
    number: `Boom-Bust watch (${g.boomBust.ratio}x on ${((g.boomBust.sleepMin ?? 0) / 60).toFixed(1)}h sleep)`,
    copy: `The moment of greatest peril is the moment of victory. Hold normal target today and close books by ${boomLbl}.`,
    rawMath: 'Output >1.4x target on <4.5h sleep reliably triggers a 24-48h dip.',
    why: 'Heavy output on under 4.5h sleep triggers a dip within 24-48 hours.',
    action: `Hard Call: Hold normal target today and close books by ${boomLbl}.`
  });
}

/** P5: weekday evening with nothing logged (post-office fatigue, not a sleep redline). */
function new100Card(c: CoachCtx): CoachCard | null {
  const { t, nextCode, capLbl } = c;
  if (!t || t.dayShort === 'Sat' || t.dayShort === 'Sun' || t.isDayOff || c.sleepOverride || c.lateOfficeBanked || c.istHour < 20 || t.watchedHrs + t.revDoneHrs > 0.1) return null;
  return card({
    id: 'new_100', priority: 1.8, severity: 'HIGH', tag: 'New 100%',
    number: '0h logged · late weekday window',
    copy: `We're either getting better or we're getting worse. Full target is gone tonight, so do 45 clean minutes on ${nextCode} and sleep by ${capLbl}.`,
    rawMath: 'Post-office mental fatigue inflates perceived effort, not encoding (Marcora et al., 2009). 45m floor holds the streak.',
    why: 'Full weekday target is compressed; 45m floor preserves momentum without losing sleep.',
    action: `Hard Call: Do 45 clean minutes on ${nextCode} and sleep by ${capLbl}.`
  });
}

/** What today's deadline card orders, most specific first. */
function deadlineOrder(c: CoachCtx): string {
  const { nextCode, capLbl, dlsFairH: fair, dlsDoneH: done } = c;
  const left = `${fmtHm((fair - done) * 60)} left of today's fair ${fmtHm(fair * 60)}`;
  if (c.sleepOverride) return c.isRecovery ? "Recover tonight so tomorrow's full block actually sticks." : `Fix sleep tonight and hit ${nextCode} first thing tomorrow.`;
  if (c.lateOfficeBanked) return `Late Cipla exit: today's fair target is banked. Protect ${capLbl} and hit ${nextCode} first thing tomorrow.`;
  if (c.dlsMode === 'late_office') return `Late Cipla exit, no free pass: ${left}. Do it before ${capLbl}.`;
  if (c.dlsMode === 'guardrail_cap' && c.dlsOpen) return `Tonight's cap is ${capLbl}: ${left}. Stop at the cap.`;
  if (c.dlsMode === 'early_office' && c.dlsOpen) return `Early Cipla exit: ${left}. Use the extra runway before ${capLbl}.`;
  return kobeTodayOrder_(c.q.leftToday);
}

/** P6: deadline maths when odds < 85% or TCPI > 100%; else P8 pace lock. */
function paceCard(c: CoachCtx): CoachCard {
  const { v, q, probPct, dlLabel, capLbl, nextCode, wakeLbl } = c;
  const mc = q.monteCarlo;
  const p50 = firstStr(mc.p50Label, dlLabel);
  if (probPct < 85 || q.tcpiPct > 100) {
    const order = deadlineOrder(c);
    const lead = probPct < 60 ? "I don't do fate." : 'Collect your whole force. Dispense with nothing.';
    const lecP50 = firstStr(mc.lecP50Label, p50);
    const signed = (x: number): string => `${x >= 0 ? '+' : ''}${x}h`;
    return card({
      id: 'tcpi_forecast', priority: 3.0, severity: probPct < 60 ? 'HIGH' : 'WATCH', tag: 'Deadline Math',
      number: `${probPct}% odds · ${dlLabel}`, copy: `${lead} ${order}`,
      rawMath: `Lectures P50: ${lecP50} · All done P50: ${p50} · 14d forecast ${signed(v.fcEndSqBacklog)} status quo vs ${signed(v.fcEndPrBacklog)} if weekends hold (SPI ${q.spi}).`,
      why: `Lectures P50: ${lecP50} · All done P50: ${p50} · SPI ${q.spi}.`,
      action: 'Hard Call: ' + order
    });
  }
  const even = c.daySeed % 2 === 0;
  return card({
    id: 'pace_lock', priority: 4.5, severity: 'WATCH', tag: 'Pace Lock',
    number: `${probPct}% odds · ${dlLabel} · on pace`,
    copy: `${even ? "Job's not finished." : "I'm haunted by my future goals, not my past failures."} Hold the ${capLbl} cutoff tonight and open ${nextCode} at ${wakeLbl} tomorrow.`,
    rawMath: `P50: ${p50} · Lecture SPI ${c.lecSpi} · Revision SPI ${v.revSpi}${riskSuffix(v)}.`,
    why: `Pace clears ${dlLabel} without heroics (P50: ${p50}).`,
    action: `Hard Call: Hold ${capLbl} tonight and open ${nextCode} at ${wakeLbl}.`
  });
}

type Cadence = 'overload' | 'crashing' | 'steady';
function cadenceOf(c: CoachCtx): Cadence {
  if (c.acwrVal > 1.5) return 'overload';
  return c.v.crashCount > 0 && c.mtbfDays < 7 ? 'crashing' : 'steady';
}

/** P7: workload cadence (EWMA ACWR) and crash cycle, unless a surge card already speaks. */
function cadenceCard(c: CoachCtx): CoachCard {
  const { v, acwrVal, mtbfDays } = c;
  const acwr = `EWMA ACWR ${acwrVal.toFixed(2)}`;
  const mode = cadenceOf(c);
  const isOverload = mode === 'overload';
  const peril = 'The moment of greatest peril is the moment of victory.';
  const number: Record<Cadence, string> = { overload: `${acwr} · Overload`, crashing: `Crashing every ${mtbfDays} days`, steady: `${acwr} · MTBF ${mtbfDays}d` };
  const copy: Record<Cadence, string> = {
    overload: `${peril} Pull back inside 0.8-1.3 ACWR tomorrow before a fatigue cliff hits.`,
    crashing: `${peril} Drop the 10h spikes and do 6.5h two days straight.`,
    steady: "I'm a carthorse when it comes to work. Keep stacking clean days inside the 0.8-1.3 band."
  };
  return card({
    id: 'acwr_pulse', priority: isOverload ? 2.1 : 4.0, severity: isOverload ? 'HIGH' : 'WATCH', tag: 'Cadence',
    number: number[mode], copy: copy[mode],
    rawMath: `${acwr} · 7d acute ${v.acuteHrs}h vs 28d chronic ${v.chronicHrs}h · MTBF ${mtbfDays} study days.`,
    why: `7d acute ${v.acuteHrs}h vs 28d chronic ${v.chronicHrs}h · MTBF ${mtbfDays}d.`,
    action: 'Hard Call: ' + (isOverload ? 'Pull back inside 0.8-1.3 ACWR tomorrow.' : 'Stack steady 6.5h days back-to-back.')
  });
}

/** Fallback anchors so the coach always has 3-4 signals. */
function anchorCards(c: CoachCtx): CoachCard[] {
  const { v, capLbl, wakeLbl, nextCode } = c;
  const sleepMsg = (v.crashRiskPct !== null ? `Crash risk is ${v.crashRiskPct}% today. ` : '') + `Close books at ${capLbl} to keep ${wakeLbl} locked.`;
  return [
    card({
      id: 'sleep_anchor', priority: 5.5, severity: 'WATCH', tag: 'Sleep Cutoff',
      number: 'Sleep cutoff · ' + capLbl, copy: sleepMsg,
      rawMath: `7d sleep debt ${v.sleepDebt7dHrs !== null ? `${v.sleepDebt7dHrs}h` : 'untracked'} · Last wake ${firstStr(v.wakeLabel, 'untracked')}.`,
      why: 'Guarding bedtime protects tomorrow morning.', action: `Hard Call: Close books at ${capLbl}.`
    }),
    card({
      id: 'rev_rhythm', priority: 6.0, severity: 'WATCH', tag: 'Revision Queue',
      number: `Revision queue · ${c.revHrs}h waiting`,
      copy: `I never get bored with the basics. Clear ${nextCode} before adding extra lectures.`,
      rawMath: `Queue wait ${c.waitStr} · 3:1 revision track.`,
      why: 'Daily revision prevents multi-day droughts.', action: `Hard Call: Clear ${nextCode} first.`
    })
  ];
}

function dayOffCard(c: CoachCtx): CoachCard {
  const { capLbl, wakeLbl } = c;
  return card({
    id: 'day_off_rest', priority: 0.5, severity: 'WATCH', tag: 'Planned Off',
    number: `Planned off day · ${c.dlLabel} at ${c.probPct}%`,
    copy: `Recharge cleanly today. Keep tonight's ${capLbl} bedtime so tomorrow opens on time at ${wakeLbl}.`,
    tapeLine: `Planned off day. Hold ${capLbl} bedtime for tomorrow's ${wakeLbl} start.`,
    rawMath: `Day off = Y excluded from streak & crash metrics · Next up: ${c.nextCode}.`,
    why: 'Planned off day.', action: `Hard Call: Protect tonight's ${capLbl} bedtime.`
  });
}

function computeCoach_(i: CoachIn): CoachCard[] {
  const c = coachContext(i);
  const cards = [lateOfficeCard(c), earlyOfficeCard(c), sleepCard(c), revisionCard(c), sundayCard(c), surgeCard(c), new100Card(c), paceCard(c)]
    .filter((x): x is CoachCard => x !== null);
  if (!cards.some((x) => x.id === 'surge_cap' || x.id === 'boom_bust')) cards.push(cadenceCard(c));
  cards.push(...anchorCards(c).slice(0, Math.max(0, 3 - cards.length)));
  if (c.t?.isDayOff === true) cards.unshift(dayOffCard(c));
  return cards.sort((a, b) => a.priority - b.priority).slice(0, 4);
}
