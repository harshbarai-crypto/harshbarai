// The live match: each chapter is a match (6 runs per lecture hour); each study day is an innings.

type BallStatus = 'pending' | 'hit' | 'short';
interface Innings { day: string; badge: string; dismissal: string; runs: number; balls: number; isShort: boolean; dls: boolean }

/** How a finished day bats: badge, dismissal text and wickets lost (0-2). */
function judgeDay(d: DayRow): { badge: string; dismissal: string; wickets: number; pct: number | null } {
  if (d.testHrs > 0) return { badge: 'test day', dismissal: `not out (Mock Test ${d.testHrs}h)`, wickets: 0, pct: null };
  if (d.dataTrust === 'unlogged') return { badge: 'b unlogged', dismissal: 'b Unlogged (2W)', wickets: 2, pct: null };
  const tgt = dayFairTgtHrs_(d);
  if (tgt <= 0) return { badge: 'rest', dismissal: 'rest (no target)', wickets: 0, pct: null };
  const pct = Math.round((dayTotCreditHrs_(d) / tgt) * 100);
  if (pct >= 115) return { badge: '6s 1', dismissal: `not out (${pct}%)`, wickets: 0, pct };
  if (pct >= CONFIG.HIT_THRESHOLD_PCT) return { badge: pct >= 100 ? '4s 1' : 'safe', dismissal: `not out (${pct}%)`, wickets: 0, pct };
  const wickets = pct >= 65 ? 1 : 2;
  const kind = pct < CONFIG.COLLAPSE_THRESHOLD_PCT ? 'Collapse' : 'Short';
  return { badge: 'b ' + kind.toLowerCase(), dismissal: `b ${kind} (${pct}% · ${wickets}W)`, wickets, pct };
}

function computeMatch_(facts: Facts, todayISO: string) {
  const { chapters, dailyRows, latestCumHrs } = facts;
  let liveIdx = chapters.findIndex((ch) => latestCumHrs < ch.endHrs - 0.05);
  if (liveIdx === -1) liveIdx = chapters.length - 1;
  const live = chapters[liveIdx];
  if (!live) throw new Error('No chapters.');
  chapters.forEach((ch, idx) => {
    if (idx < liveIdx) { ch.status = 'WON'; ch.result = `Chased ${ch.target}`; }
    else if (idx === liveIdx) {
      const need = Math.max(0, ch.target - Math.max(0, Math.round((latestCumHrs - ch.startHrs) * 6)));
      ch.status = 'LIVE';
      ch.result = `Need ${need} (${(need / 6).toFixed(1)}h)`;
    } else { ch.status = 'UPCOMING'; ch.result = `Target ${ch.target}`; }
  });

  const runsAt = (hrs: number): number => Math.round((hrs - live.startHrs) * 6);
  const prevChapter = liveIdx > 0 ? chapters[liveIdx - 1] : undefined;
  const matchInnings: Innings[] = [], fow: string[] = [];
  let matchWickets = 0, matchOversDec = 0, cumStart = 0;
  for (const d of dailyRows) {
    const cumEnd = d.cumHrs;
    const dayStart = cumStart;
    cumStart = cumEnd;
    if (d.iso > todayISO || d.isDayOff) continue;
    // v12.8.19: a day belongs to this match by where its batting STARTED (0.05h = the 3-minute chapter tolerance)
    if (dayStart < live.startHrs - 0.05 && cumEnd <= live.startHrs + 0.05) continue;
    const plannedHrs = d.planPos !== null && d.planPos > live.startHrs ? Math.min(d.lecTargetHrs, Math.max(0, d.planPos - live.startHrs)) : d.lecTargetHrs;
    const runs = Math.max(0, runsAt(Math.max(cumEnd, live.startHrs)) - runsAt(Math.max(dayStart, live.startHrs)));
    const priorRuns = prevChapter && dayStart < live.startHrs && cumEnd > live.startHrs ? Math.max(0, Math.round(d.creditedWatchedHrs * 6) - runs) : 0;
    const batting = d.iso === todayISO && !d.done;
    let j = { badge: 'batting', dismissal: 'batting (in progress)', wickets: 0, pct: null as number | null };
    if (batting) matchOversDec += Math.min(plannedHrs, d.creditedWatchedHrs);
    else {
      matchOversDec += plannedHrs;
      j = judgeDay(d);
    }
    if (j.wickets > 0) {
      const before = matchWickets;
      matchWickets = Math.min(10, matchWickets + j.wickets);
      // v12.8.6: no new fall of wicket once all 10 are down
      if (matchWickets > before) fow.push(`${matchWickets}-${Math.max(0, runsAt(d.cumHrs))} (${d.dayShort}, ${j.pct === null ? 'unlogged' : `${j.pct}%`})`);
    }
    const dismissal = priorRuns > 0 && prevChapter ? `${j.dismissal} · ${priorRuns} runs in M${prevChapter.id}` : j.dismissal;
    matchInnings.push({ day: d.label, badge: j.badge, dismissal, runs, balls: Math.round(plannedHrs * 6), isShort: j.wickets > 0, dls: Boolean(d.fairMode) && !batting });
  }

  const rawTodayIdx = dailyRows.findIndex((d) => d.iso === todayISO);
  const todayListIdx = rawTodayIdx >= 0 ? rawTodayIdx : Math.max(0, dailyRows.length - 1);
  const weekBalls = dailyRows.slice(Math.max(0, todayListIdx - 6), Math.min(dailyRows.length, todayListIdx + 2)).map((d) => {
    const pending = { label: d.dayShort, status: 'pending' as BallStatus };
    if (d.iso > todayISO || (d.iso === todayISO && !d.done) || d.isDayOff) return pending;
    if (d.testHrs > 0) return { label: d.dayShort, status: 'hit' as BallStatus };
    const pct = dayFairPct_(d);
    if (pct === null) return pending; // no target = rest day, never a free hit
    return { label: d.dayShort, status: (pct < CONFIG.HIT_THRESHOLD_PCT ? 'short' : 'hit') as BallStatus, dls: Boolean(d.fairMode) };
  });

  return { liveChapterIdx: liveIdx, liveMatch: live, wins: liveIdx, matchInnings, fow, matchWickets, matchOversDec, weekBalls };
}
type MatchResult = ReturnType<typeof computeMatch_>;
