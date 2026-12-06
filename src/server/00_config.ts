// AFM World Cup Tracker: the Apps Script server. Settings and the shapes every other file shares.

type Cell = string | number | boolean | Date;
type Grid = Cell[][];
type Json = Record<string, unknown>;

interface Opponent {
  id: number; chapterKey: string; chapter: string; opp: string; code: string; color: string;
  lastLec: string; specialist: boolean; tier: 'A' | 'B' | 'C';
}

const OPPONENTS: readonly Opponent[] = [
  { id: 1, chapterKey: 'Portfolio', chapter: 'Portfolio Mgmt', opp: 'New Zealand', code: 'NZL', color: '#111827', lastLec: 'Amend_PM', specialist: false, tier: 'A' },
  { id: 2, chapterKey: 'Mutual Funds', chapter: 'Mutual Funds + VaR', opp: 'Sri Lanka', code: 'SL', color: '#1d4ed8', lastLec: 'Amend_MF', specialist: false, tier: 'B' },
  { id: 3, chapterKey: 'Valuation', chapter: 'Valuation of Securities', opp: 'South Africa', code: 'RSA', color: '#15803d', lastLec: 'Amend_VoS', specialist: false, tier: 'A' },
  { id: 4, chapterKey: 'Business', chapter: 'Business Valuation', opp: 'Zimbabwe', code: 'ZIM', color: '#b91c1c', lastLec: 'Amend_BV', specialist: false, tier: 'B' },
  { id: 5, chapterKey: 'Mergers', chapter: 'Mergers & Restructuring', opp: 'Pakistan', code: 'PAK', color: '#166534', lastLec: 'Amend_Mergers', specialist: false, tier: 'A' },
  { id: 6, chapterKey: 'Capital', chapter: 'Adv Capital Budgeting', opp: 'West Indies', code: 'WI', color: '#7f1d1d', lastLec: 'Amend_ACB', specialist: false, tier: 'B' },
  { id: 7, chapterKey: 'Forex', chapter: 'Forex Exposure & Risk', opp: 'Australia', code: 'AUS', color: '#ca8a04', lastLec: 'Amend_Forex', specialist: true, tier: 'A' },
  { id: 8, chapterKey: 'IFM', chapter: 'Intl Financial Mgmt', opp: 'Bangladesh', code: 'BAN', color: '#047857', lastLec: 'Amend_IFM', specialist: false, tier: 'B' },
  { id: 9, chapterKey: 'Derivatives', chapter: 'Derivatives Analysis', opp: 'England', code: 'ENG', color: '#dc2626', lastLec: 'Amend_Deriv', specialist: true, tier: 'A' },
  { id: 10, chapterKey: 'Interest Rate', chapter: 'Interest Rate Risk Mgmt', opp: 'Afghanistan', code: 'AFG', color: '#1e40af', lastLec: 'Amend_IRRM', specialist: false, tier: 'B' },
  { id: 11, chapterKey: 'Theory', chapter: 'Theory + AI Qs (Bonus)', opp: 'Ireland', code: 'IRE', color: '#15803d', lastLec: 'AI Qs Part 3', specialist: false, tier: 'C' }
];

const PHASE_WEIGHTS = {
  R1_LECTURES: { label: 'R1 · Lectures + 3:1 Rev', lec: 35, sched: 25, rev: 20, nmt: 20, practice: 0 },
  R2_PRACTICE: { label: 'R2 · Full Practice + LDR', lec: 0, sched: 20, rev: 35, nmt: 15, practice: 30 },
  R3_MOCKS: { label: 'R3 · Timed Mocks + Errors', lec: 0, sched: 15, rev: 25, nmt: 15, practice: 45 },
  R4_SPRINT: { label: 'R4 · 1.5-Day Revision Lock', lec: 0, sched: 10, rev: 50, nmt: 10, practice: 30 }
};

interface PlanConfig {
  wdLec: number; satLec: number; sunLec: number; wdRev: number; satRev: number; sunRev: number;
  newHoursFromISO: string; deadlineISO: string; revDeadlineISO: string;
}

const SHEETS = { SUMMARY: 'Summary', DAILY: 'Daily Plan', LECTURES: 'Lectures', LOCK_BACKUP: 'Lock backup' } as const;
const MAIN_SYLLABUS_END_LEC = 'Amend_IRRM';

const CONFIG = {
  VERSION: '12.8.22',
  SUBJECT_ID: 'AFM',
  ACTIVE_PHASE: 'R1_LECTURES',
  DEADLINE_ISO: '2026-12-31', // lectures finish line (Summary "Hard deadline" wins)
  REV_DEADLINE_ISO: '2027-01-05', // 3:1 revision finish line (Summary "Revision deadline" wins)
  DEFAULT_TOTAL_VIDEO_HRS: 259.46,
  DEFAULT_MAIN_SYLLABUS_HRS: 246.07,
  TZ: 'Asia/Kolkata',
  ROLLOVER_HOUR_IST: 1,
  REV_RATIO: 3,
  REV_MINS_PER_3HRS: 60,
  SURGE_CAP_HRS: 2.0,
  HIT_THRESHOLD_PCT: 90,
  COLLAPSE_THRESHOLD_PCT: 50,
  WEIGHTS: { lec: 35, sched: 25, rev: 20, nmt: 20 },
  MAX_DAILY_ROWS: 300,
  CACHE_KEY_LECS: 'afm_lecs_v5',
  BACKUP_FOLDER: 'AFM_WC27_Backups',
  DEFAULT_PLAN: {
    wdLec: 4.0, satLec: 6.25, sunLec: 5.0, wdRev: 1.0, satRev: 2.75, sunRev: 3.0,
    newHoursFromISO: '2026-11-30', deadlineISO: '2026-12-31', revDeadlineISO: '2027-01-05'
  } satisfies PlanConfig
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
type DataTrust = 'real' | 'unlogged' | 'estimated' | 'error';
type FairMode = 'late_office' | 'early_office' | 'guardrail_cap' | null;

interface DayRow {
  sheetRow: number; iso: string; label: string; dayShort: string; dayType: DayType;
  lecTargetHrs: number; revTargetHrs: number; isDayOff: boolean; isRainExplicit: boolean; isPlannedOff: boolean;
  isSick: boolean; logged: boolean; dataTrust: DataTrust; done: boolean; stopLec: string; stopTimeHrs: number;
  watchedHrs: number; creditedWatchedHrs: number; scoreWatchedHrs: number; revDoneHrs: number;
  hasRevProgress: boolean; isRevOnlyWin: boolean; pct: number | null; cumHrs: number; planPos: number | null;
  whatToWatch: string; startPos: number; aheadHrs: number | null; testHrs: number; revTill: string; notes: string;
  weekendMode: WeekendMode | null;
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
  lectures: Lecture[]; lecByCode: Record<string, Lecture | undefined>; totalVideoHrs: number; mainSyllabusHrs: number;
  chapters: Chapter[]; dailyRows: DayRow[]; warnings: Warning[]; outOfPlanRange: boolean;
  todayObj: DayRow | null; todayRowIdx: number; basePrevCumHrs: number; latestCumHrs: number; latestAheadHrs: number;
  latestRevTill: string; prevRevLectureHrs: number; latestStopLec: string; latestStopTimeHrs: number;
  daysElapsed: number; daysOffRemaining: number; offDates: string[]; testDates: string[]; plannedRevHrs: number;
  todayWatchedMins: number; todayTargetMins: number; todayRevTargetMins: number; todayRevDoneMins: number;
  revisedLectureHrs: number; revDebtMins: number; revDoneHrs: number;
  tonightCapMin?: number;
}
