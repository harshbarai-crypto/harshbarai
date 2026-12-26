// AFM WC 27 · 00_config.ts · v13.4.3
// AFM World Cup Tracker: the Apps Script server. Settings and the shapes every other file shares.

type Cell = string | number | boolean | Date;
type Grid = Cell[][];
type Json = Record<string, unknown>;

interface Opponent {
  id: number; chapter: string; opp: string; code: string; color: string;
  lastLec: string; specialist: boolean; tier: 'A' | 'B' | 'C';
}

const OPPONENTS: readonly Opponent[] = [
  { id: 1, chapter: 'Portfolio Mgmt', opp: 'New Zealand', code: 'NZL', color: '#111827', lastLec: 'Amend_PM', specialist: false, tier: 'A' },
  { id: 2, chapter: 'Mutual Funds + VaR', opp: 'Sri Lanka', code: 'SL', color: '#1d4ed8', lastLec: 'Amend_MF', specialist: false, tier: 'B' },
  { id: 3, chapter: 'Valuation of Securities', opp: 'South Africa', code: 'RSA', color: '#15803d', lastLec: 'Amend_VoS', specialist: false, tier: 'A' },
  { id: 4, chapter: 'Business Valuation', opp: 'Zimbabwe', code: 'ZIM', color: '#b91c1c', lastLec: 'Amend_BV', specialist: false, tier: 'B' },
  { id: 5, chapter: 'Mergers & Restructuring', opp: 'Pakistan', code: 'PAK', color: '#166534', lastLec: 'Amend_Mergers', specialist: false, tier: 'A' },
  { id: 6, chapter: 'Adv Capital Budgeting', opp: 'West Indies', code: 'WI', color: '#7f1d1d', lastLec: 'Amend_ACB', specialist: false, tier: 'B' },
  { id: 7, chapter: 'Forex Exposure & Risk', opp: 'Australia', code: 'AUS', color: '#ca8a04', lastLec: 'Amend_Forex', specialist: true, tier: 'A' },
  { id: 8, chapter: 'Intl Financial Mgmt', opp: 'Bangladesh', code: 'BAN', color: '#047857', lastLec: 'Amend_IFM', specialist: false, tier: 'B' },
  { id: 9, chapter: 'Derivatives Analysis', opp: 'England', code: 'ENG', color: '#dc2626', lastLec: 'Amend_Deriv', specialist: true, tier: 'A' },
  { id: 10, chapter: 'Interest Rate Risk Mgmt', opp: 'Afghanistan', code: 'AFG', color: '#1e40af', lastLec: 'Amend_IRRM', specialist: false, tier: 'B' },
  { id: 11, chapter: 'Theory + AI Qs (Bonus)', opp: 'Ireland', code: 'IRE', color: '#15803d', lastLec: 'AI Qs Part 3', specialist: false, tier: 'C' }
];

interface PlanConfig {
  wdLec: number; satLec: number; sunLec: number; wdRev: number; satRev: number; sunRev: number;
  newHoursFromISO: string; deadlineISO: string; revDeadlineISO: string;
}

const SHEETS = { SUMMARY: 'Summary', DAILY: 'Daily Plan', LECTURES: 'Lectures', LOCK_BACKUP: 'Lock backup' } as const;
const MAIN_SYLLABUS_END_LEC = 'Amend_IRRM';

const CONFIG = {
  VERSION: '13.4.3',
  DEADLINE_ISO: '2026-12-31', // lectures finish line (Summary "Hard deadline" wins)
  REV_DEADLINE_ISO: '2027-01-05', // 3:1 revision finish line (Summary "Revision deadline" wins)
  DEFAULT_MAIN_SYLLABUS_HRS: 246.07,
  TZ: 'Asia/Kolkata',
  ROLLOVER_HOUR_IST: 1,
  REV_RATIO: 3,
  REV_MINS_PER_3HRS: 60,
  SURGE_CAP_HRS: 2.0,
  HIT_THRESHOLD_PCT: 90,
  COLLAPSE_THRESHOLD_PCT: 50,
  WEIGHTS: { lec: 35, sched: 25, rev: 20, nmt: 20 },
  BEHIND_DECAY_DAYS: 7, // k: Schedule and Lagging keep exp(-days behind / 7) of their points (5 days = 49%, 10 days = 24%)
  MAX_DAILY_ROWS: 300,
  MAX_LECTURE_ROWS: 400, // FR's list is 273 lectures long
  CACHE_KEY_LECS: 'afm_lecs_v5',
  BACKUP_FOLDER: 'AFM_WC27_Backups',
  DEFAULT_PLAN: {
    wdLec: 4.0, satLec: 6.25, sunLec: 5.0, wdRev: 1.0, satRev: 2.75, sunRev: 3.0,
    newHoursFromISO: '2026-11-30', deadlineISO: '2026-12-31', revDeadlineISO: '2027-01-05'
  } satisfies PlanConfig
} as const;

// v13.0.0 Commute tab: study (the app's own lectures + revision) vs commute, every day benchmarked on Mon 7 Dec.
const COMMUTE_ = {
  BENCHMARK_ISO: '2026-12-07',
  FROM_ISO: '2026-11-30', // the first day with geofence pings
  FLOOR_MIN: 270, // 4.5h study floor
  FAST_TRAIN_MAX_MIN: 90, // office -> home in 90 min or less (normal 120)
  LEG_MAX_MIN: 720, // a leg outside 0..12h is a bad ping (a long leg in range is a detour, below)
  DETOUR_LEG_MIN: 180, // any one leg over 3h (e.g. cricket after office, 18:00 -> 23:30) = a detour day, kept out of commute stats
  OVERNIGHT_HOME_MAX_MIN: 300, // a home arrival before 5:00 AM, earlier than the office exit, is the same night (18:00 -> 00:30)
  TRAVEL_STEPS: 5000, // no ping but this many steps = left home (commute days 7.8k-12k steps, home days under 4.6k)
  RECENT_DAYS: 14, // commute days only (home days are left out of the list)
  STRETCH_MIN: 15, // travel this far over (or under) its own route's median = stretched (or fast)
  STRETCH_SHOW_DAYS: 3, // the stretched-days study line needs at least this many stretched days
  NOTE_MAX: 80 // the day's Log-tab Notes text, one line, shown as context in Recent Days
} as const;

// v12.8.11 Office DLS ("Fair Target"): judges how a weekday went when office ran long or short.
const OFFICE_DLS_ = {
  NORMAL_OFF_DEP_MIN: 1080, // 6:00 PM normal office exit
  NORMAL_COMMUTE_MIN: 120, // 2h office -> home
  NORMAL_HOME_ARR_MIN: 1200, // 8:00 PM normal home arrival
  SETTLE_MIN: 45, // bath + dinner after reaching home
  MORNING_FLOOR_HRS: 3.75, // 3h morning + 45m lunch banked by 2:15 PM
  MAX_EARLY_EXTRA_HRS: 3.0 // an early day adds at most 3h
} as const;

interface Lecture { code: string; topic: string; concepts: string; startHrs: number; durHrs: number; endHrs: number }

type DayType = 'wd' | 'sat' | 'sun';
type WeekendMode = 'off' | 'wfh' | 'normal';
/** v13.4.0 Day Mode of a Daily Plan row, any day: off = Day off? Y (S); wfh = an override in AF / AG; else normal. Hours: null = blank cell. */
type DayPlanMode = 'off' | 'wfh' | 'normal';
interface DayPlan { mode: DayPlanMode; lecHrs: number | null; revHrs: number | null }
type DataTrust = 'real' | 'unlogged' | 'estimated' | 'error';
type FairMode = 'late_office' | 'early_office' | 'guardrail_cap' | null;

interface DayRow {
  sheetRow: number; iso: string; label: string; dayShort: string; dayType: DayType;
  lecTargetHrs: number; revTargetHrs: number; isDayOff: boolean; isRainExplicit: boolean; isPlannedOff: boolean;
  isSick: boolean; logged: boolean; dataTrust: DataTrust; done: boolean; stopLec: string; stopTimeHrs: number;
  watchedHrs: number; creditedWatchedHrs: number; scoreWatchedHrs: number; revDoneHrs: number;
  hasRevProgress: boolean; isRevOnlyWin: boolean; pct: number | null; cumHrs: number; planPos: number | null;
  startPos: number; aheadHrs: number | null; testHrs: number; revTill: string; notes: string;
  weekendMode: WeekendMode | null;
  dayPlan: DayPlan;
  // Office DLS, stamped by applyOfficeFairTargets_ (server only)
  fairTargetHrs?: number; fairMode?: FairMode; officeLostHrs?: number;
  dlsHomeArrMin?: number; fairCapMin?: number; capLostHrs?: number;
}

type Warning =
  | { code: 'sheet_error'; iso: string; field: string; value: string; message: string }
  | { code: 'unknown_code'; iso: string; field: 'stopLec' | 'revTill'; value: string; message: string }
  | { code: 'unlogged_day' | 'out_of_plan_range'; iso: string; message: string }
  | { code: 'onedit_error'; message: string };

interface Chapter extends Opponent {
  startHrs: number; endHrs: number; hrs: number; target: number;
  status?: 'WON' | 'LIVE' | 'UPCOMING'; result?: string;
}

interface Facts {
  lectures: Lecture[]; lecByCode: Record<string, Lecture | undefined>; mainSyllabusHrs: number;
  chapters: Chapter[]; dailyRows: DayRow[]; warnings: Warning[]; outOfPlanRange: boolean;
  todayObj: DayRow | null; todayRowIdx: number; basePrevCumHrs: number; latestCumHrs: number; latestAheadHrs: number;
  latestRevTill: string; prevRevLectureHrs: number; latestStopLec: string; latestStopTimeHrs: number;
  daysElapsed: number; offDates: string[]; testDates: string[];
  todayWatchedMins: number; todayTargetMins: number; todayRevTargetMins: number; todayRevDoneMins: number;
  revisedLectureHrs: number; revDebtMins: number; revDoneHrs: number;
  openHrs: number; // syllabus hours watched before the plan began (FR: 1_1 to 27_2; AFM: 0): watched, never revision or score
  revTotalHrs: number; // 3:1 revision of the lectures after openHrs
  tonightCapMin?: number;
}
