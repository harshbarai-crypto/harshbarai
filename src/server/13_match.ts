// AFM WC 27 · 13_match.ts · v13.4.1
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

type DayJudgement = ReturnType<typeof judgeDay>;
const BATTING: DayJudgement = { badge: 'batting', dismissal: 'batting (in progress)', wickets: 0, pct: null };

function computeMatch_(facts: Facts, todayISO: string) {
  const { chapters, dailyRows, latestCumHrs } = facts;
  const found = chapters.findIndex((ch) => latestCumHrs < ch.endHrs - 0.05);
  const liveIdx = found === -1 ? chapters.length - 1 : found;
  const live = chapters[liveIdx];
  if (!live) throw new Error('No chapters.');
  markChapters(chapters, liveIdx, latestCumHrs);
  const innings = matchInningsOf(facts, todayISO, live, chapters[liveIdx - 1]);
  return { liveChapterIdx: liveIdx, liveMatch: live, wins: liveIdx, ...innings, weekBalls: weekBallsOf(dailyRows, todayISO) };
}

function markChapters(chapters: Chapter[], liveIdx: number, latestCumHrs: number): void {
  chapters.forEach((ch, idx) => {
    if (idx < liveIdx) { ch.status = 'WON'; ch.result = `Chased ${ch.target}`; }
    else if (idx === liveIdx) {
      const need = Math.max(0, ch.target - Math.max(0, Math.round((latestCumHrs - ch.startHrs) * 6)));
      ch.status = 'LIVE';
      ch.result = `Need ${need} (${(need / 6).toFixed(1)}h)`;
    } else { ch.status = 'UPCOMING'; ch.result = `Target ${ch.target}`; }
  });
}

interface MatchCtx { live: Chapter; prevChapter: Chapter | undefined; todayISO: string }
const runsIn = (live: Chapter, hrs: number): number => Math.round((hrs - live.startHrs) * 6);

function matchInningsOf(facts: Facts, todayISO: string, live: Chapter, prevChapter: Chapter | undefined) {
  const m: MatchCtx = { live, prevChapter, todayISO };
  const matchInnings: Innings[] = [], fow: string[] = [];
  let matchWickets = 0, matchOversDec = 0, cumStart = facts.openHrs; // runs from before the plan belong to no innings
  for (const d of facts.dailyRows) {
    const dayStart = cumStart;
    cumStart = d.cumHrs;
    if (!inLiveMatch(d, dayStart, live, todayISO)) continue;
    const { inn, j, overs } = inningsOf(m, d, dayStart);
    matchOversDec += overs;
    // v12.8.6: no new fall of wicket once all 10 are down
    if (j.wickets > 0 && matchWickets < 10) {
      matchWickets = Math.min(10, matchWickets + j.wickets);
      fow.push(`${matchWickets}-${Math.max(0, runsIn(live, d.cumHrs))} (${d.dayShort}, ${j.pct === null ? 'unlogged' : `${j.pct}%`})`);
    }
    matchInnings.push(inn);
  }
  return { matchInnings, fow, matchWickets, matchOversDec };
}

/** One day's innings; today bats on (no verdict) until it is marked done. */
function inningsOf(m: MatchCtx, d: DayRow, dayStart: number): { inn: Innings; j: DayJudgement; overs: number } {
  const { live, prevChapter } = m;
  const plannedHrs = plannedInMatch(d, live);
  const runs = Math.max(0, runsIn(live, Math.max(d.cumHrs, live.startHrs)) - runsIn(live, Math.max(dayStart, live.startHrs)));
  const batting = d.iso === m.todayISO && !d.done;
  const j = batting ? BATTING : judgeDay(d);
  const carried = prevChapter && dayStart < live.startHrs && d.cumHrs > live.startHrs ? carryNote(d, runs, prevChapter) : '';
  return {
    inn: { day: d.label, badge: j.badge, dismissal: j.dismissal + carried, runs, balls: Math.round(plannedHrs * 6), isShort: j.wickets > 0, dls: Boolean(d.fairMode) && !batting },
    j, overs: batting ? Math.min(plannedHrs, d.creditedWatchedHrs) : plannedHrs
  };
}

/** v12.8.19: a day belongs to this match by where its batting STARTED (0.05h = the 3-minute chapter tolerance). */
function inLiveMatch(d: DayRow, dayStart: number, live: Chapter, todayISO: string): boolean {
  if (d.iso > todayISO || d.isDayOff) return false;
  return !(dayStart < live.startHrs - 0.05 && d.cumHrs <= live.startHrs + 0.05);
}

/** Planned lecture hours inside this match (a day's plan can start in the previous one). */
function plannedInMatch(d: DayRow, live: Chapter): number {
  return d.planPos !== null && d.planPos > live.startHrs ? Math.min(d.lecTargetHrs, Math.max(0, d.planPos - live.startHrs)) : d.lecTargetHrs;
}

/** A day that crossed into this match notes the runs it scored in the previous one. */
function carryNote(d: DayRow, runs: number, prevChapter: Chapter): string {
  const priorRuns = Math.max(0, Math.round(d.creditedWatchedHrs * 6) - runs);
  return priorRuns > 0 ? ` · ${priorRuns} runs in M${prevChapter.id}` : '';
}

function weekBallsOf(dailyRows: readonly DayRow[], todayISO: string) {
  const rawTodayIdx = dailyRows.findIndex((d) => d.iso === todayISO);
  const todayListIdx = rawTodayIdx >= 0 ? rawTodayIdx : Math.max(0, dailyRows.length - 1);
  return dailyRows.slice(Math.max(0, todayListIdx - 6), Math.min(dailyRows.length, todayListIdx + 2)).map((d) => ballOf(d, todayISO));
}

function ballOf(d: DayRow, todayISO: string): { label: string; status: BallStatus; dls?: boolean } {
  const pending = { label: d.dayShort, status: 'pending' as BallStatus };
  if (d.iso > todayISO || (d.iso === todayISO && !d.done) || d.isDayOff) return pending;
  if (d.testHrs > 0) return { label: d.dayShort, status: 'hit' };
  const pct = dayFairPct_(d);
  if (pct === null) return pending; // no target = rest day, never a free hit
  return { label: d.dayShort, status: pct < CONFIG.HIT_THRESHOLD_PCT ? 'short' : 'hit', dls: Boolean(d.fairMode) };
}
type MatchResult = ReturnType<typeof computeMatch_>;
