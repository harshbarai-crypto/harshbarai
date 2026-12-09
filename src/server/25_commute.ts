// AFM WC 27 · 25_commute.ts · v13.0.0
// v13.0.0 Commute tab (owner only): study vs commute by day type, every day benchmarked on Mon 7 Dec.
// Study = the app's own logged lectures + revision (the same numbers as Form and Stats). Commute, steps and health come
// from the Life Data 'Analysis' tab; the legs come from the Daily Raw pings. A missing number is null, never 0.

interface AnalysisDay {
  date: string; libraryMin: number | null; officeMin: number | null; commuteMin: number | null; routeType: string;
  steps: number | null; restingHrBpm: number | null; hrvSdnnMs: number | null; circuitStatus: CircuitStatus;
}

/** Header name first; the column letter from the spec when the header is missing (A, D, E, G, W, AB, AD, AE, AO). */
const ANALYSIS_COLS_ = {
  date: ['date', 0], lib: ['library_min', 3], off: ['office_min', 4], commute: ['commute_min', 6], route: ['route_type', 22],
  steps: ['steps', 27], rhr: ['resting_hr_bpm', 29], hrv: ['hrv_sdnn_ms', 30], circuit: ['circuit_status', 40]
} as const;

function parseAnalysisDays_(values: Grid, todayISO: string): AnalysisDay[] {
  const hdr = headerOf(values);
  const at = (k: keyof typeof ANALYSIS_COLS_): number => {
    const [name, letterIdx] = ANALYSIS_COLS_[k];
    return hdr.includes(name) ? hdr.indexOf(name) : letterIdx;
  };
  const out: AnalysisDay[] = [];
  for (const row of values.slice(1)) {
    const date = normalizeFeedDateIso_(cellOf(row, at('date')));
    if (date === '' || date < COMMUTE_.FROM_ISO || date > todayISO) continue;
    const n = (k: keyof typeof ANALYSIS_COLS_): number | null => toFiniteNumOrNull_(cellOf(row, at(k)));
    out.push({
      date, libraryMin: n('lib'), officeMin: n('off'), commuteMin: n('commute'), routeType: txt(cellOf(row, at('route'))),
      steps: n('steps'), restingHrBpm: n('rhr'), hrvSdnnMs: n('hrv'), circuitStatus: toCircuitStatus_(cellOf(row, at('circuit')))
    });
  }
  return out;
}

/** The Analysis tab is optional; a read error is kept, never thrown (the Life tab must still load). */
function readAnalysis_(lifeSs: Spreadsheet, todayISO: string): { days: AnalysisDay[]; error: string } {
  try {
    const sh = lifeSs.getSheetByName('Analysis');
    return { days: sh && sh.getLastRow() >= 2 ? parseAnalysisDays_(gridOf(sh, 1500, 41), todayISO) : [], error: '' };
  } catch (e) {
    return { days: [], error: errMsg(e) };
  }
}

// lib_office / office_only / home are the 3 groups. library_only and unknown (left home, but the library and office
// pings are missing) are listed day by day but kept out of the group averages, so a missed ping never counts as a home day.
type CommuteDayType = 'lib_office' | 'office_only' | 'home' | 'library_only' | 'unknown';
type CommuteGroupType = Extract<CommuteDayType, 'lib_office' | 'office_only' | 'home'>;

interface CommuteDay {
  date: string; dayType: CommuteDayType; studyMin: number | null; commuteMin: number | null; ratio: number | null;
  netYieldPct: number | null; minSavedVsBenchmark: number | null; hitFloor: boolean | null;
  rhr: number | null; hrv: number | null; circuitStatus: CircuitStatus;
  leg1Min: number | null; leg2Min: number | null; leg3Min: number | null; isFastTrain: boolean;
  stretchMin: number | null; studyVsRouteMin: number | null; // vs the day's own route median (Office-Only / Lib + Office only)
  isDetour: boolean; // a leg over 3h: legs kept for the drawer, travel not counted anywhere
  isPartial: boolean; // Office-Only / Lib + Office day with a leg missing (no home arrival yet, a missed ping): not counted either
  note: string; // the Log tab's Notes for that day (cricket, holiday, mega-block...), one line, max 80 chars; '' when none
}
interface CommuteGroup {
  days: number; avgStudyMin: number | null; avgCommuteMin: number | null; studyToCommuteRatio: number | null;
  netYieldPct: number | null; avgMinSavedVsBenchmark: number | null; floorHitPct: number | null; fastTrainDays: number;
  avgRhr: number | null; avgHrv: number | null; medStudyMin: number | null; medCommuteMin: number | null;
  bestCommuteMin: number | null; // fastest complete commute (both-way legs logged)
}
interface CommuteStretch { thresholdMin: number; minDays: number; days: number; medStudyDeltaMin: number | null }
interface CommuteBenchmark { date: string; studyMin: number | null; commuteMin: number | null; ratio: number | null; netYieldPct: number | null }
interface CommuteAnalysis {
  fromISO: string; floorMin: number; benchmark: CommuteBenchmark; byDayType: Record<CommuteGroupType, CommuteGroup>;
  unknownDays: number; libraryOnlyDays: number; stretch: CommuteStretch; recentDays: CommuteDay[];
}

/** Minutes between two 'HH:mm' pings, only when both exist and the gap is 0..12h (a leg over 3h makes a detour day).
 *  overnight: the evening leg may end after midnight (home before 5 AM), e.g. 18:00 -> 00:30 = 6h 30m. */
function legMin_(from: string, to: string, overnight = false): number | null {
  const a = lifeClockMin_(from), b0 = lifeClockMin_(to);
  if (a === null || b0 === null) return null;
  const b = overnight && b0 < a && b0 < COMMUTE_.OVERNIGHT_HOME_MAX_MIN ? b0 + 1440 : b0;
  return b - a >= 0 && b - a <= COMMUTE_.LEG_MAX_MIN ? b - a : null;
}

/** Leg 1 = home -> first stop, leg 2 = library -> office, leg 3 = office -> home. */
function legsOf(h: LifeDay | undefined, hasLib: boolean, hasOff: boolean) {
  if (!h) return { leg1Min: null, leg2Min: null, leg3Min: null };
  return {
    leg1Min: legMin_(h.homeDep, hasLib ? h.libArr : h.offArr),
    leg2Min: hasLib && hasOff ? legMin_(h.libDep, h.offArr) : null,
    leg3Min: hasOff ? legMin_(h.offDep, h.homeArr, true) : null
  };
}

const positive = (v: number | null | undefined): boolean => isNum(v) && v > 0;
const oneDecimalOrNull = (v: number | null | undefined): number | null => (isNum(v) ? r1(v) : null);

/** Left home that day: a home ping, an Analysis commute or route, or commute-level steps. */
function travelled(a: AnalysisDay | undefined, h: LifeDay | undefined, steps: number | null): boolean {
  const pinged = h !== undefined && (h.homeDep !== '' || h.homeArr !== '');
  return pinged || positive(a?.commuteMin) || (a?.routeType ?? '') !== '' || (steps ?? 0) >= COMMUTE_.TRAVEL_STEPS;
}

function commuteTypeOf(p: Presence, studyMin: number | null): CommuteDayType | null {
  const { hasLib, hasOff, left } = p;
  if (hasOff) return hasLib ? 'lib_office' : 'office_only';
  if (hasLib) return 'library_only';
  if (left) return 'unknown';
  return studyMin === null ? null : 'home'; // no ping, no travel, no study logged: not a study day
}

/** The day's Notes as one plain line, at most 80 characters. */
function noteOf(notes: string): string {
  const one = notes.replace(/\s+/g, ' ').trim();
  return one.length > COMMUTE_.NOTE_MAX ? one.slice(0, COMMUTE_.NOTE_MAX - 1).trimEnd() + '…' : one;
}

/** The day's study minutes as Form counts them; null when the day was never logged. */
function studyMinOf(d: DayRow): number | null {
  if (!d.logged || d.dataTrust === 'unlogged' || d.dataTrust === 'error') return null;
  return Math.round(dayTotCreditHrs_(d) * 60);
}

/** Home = no commute; unknown = commute not known; else the Analysis commute, or the legs when all of them exist. */
function commuteMinOf(type: CommuteDayType, a: AnalysisDay | undefined, legs: ReturnType<typeof legsOf>): number | null {
  if (type === 'home') return 0;
  if (notACommute(type, legs)) return null;
  if (positive(a?.commuteMin)) return Math.round(a?.commuteMin ?? 0);
  const need = type === 'lib_office' ? [legs.leg1Min, legs.leg2Min, legs.leg3Min] : [legs.leg1Min, legs.leg3Min];
  return need.every(isNum) ? sum(need.filter(isNum)) : null;
}

/** Any one leg over 3h (cricket, a hangout): the raw pings stay as they are, the day just isn't a commute sample. */
const isDetourOf = (legs: ReturnType<typeof legsOf>): boolean =>
  [legs.leg1Min, legs.leg2Min, legs.leg3Min].some((m) => m !== null && m > COMMUTE_.DETOUR_LEG_MIN);

/** The legs a route needs for a full both-way total: morning, (Lib -> Office,) evening with home_arrival_time. */
function routeLegs(type: CommuteDayType, legs: ReturnType<typeof legsOf>): (number | null)[] {
  if (type === 'lib_office') return [legs.leg1Min, legs.leg2Min, legs.leg3Min];
  return type === 'office_only' ? [legs.leg1Min, legs.leg3Min] : [];
}
/** A route day with a leg missing (home arrival not in yet, a missed ping): its total is only part of the trip. */
const isPartialOf = (type: CommuteDayType, legs: ReturnType<typeof legsOf>): boolean =>
  !isDetourOf(legs) && routeLegs(type, legs).some((m) => m === null);

/** Unknown (pings missed), a detour or a partial day: there is no full commute total to count. */
const notACommute = (type: CommuteDayType, legs: ReturnType<typeof legsOf>): boolean =>
  type === 'unknown' || isDetourOf(legs) || isPartialOf(type, legs);

const ratioOf = (study: number | null, commute: number | null): number | null =>
  study !== null && commute !== null && commute > 0 ? r2(study / commute) : null;
const yieldOf = (study: number | null, commute: number | null): number | null =>
  study !== null && commute !== null && study + commute > 0 ? r1((study / (study + commute)) * 100) : null;

interface CommuteInputs { d: DayRow; a: AnalysisDay | undefined; h: LifeDay | undefined }

interface Presence { hasLib: boolean; hasOff: boolean; left: boolean }
/** At the library / office when the Analysis minutes say so or the arrival ping exists. */
function presenceOf(a: AnalysisDay | undefined, h: LifeDay | undefined): Presence {
  const at = (mins: number | null | undefined, ping: string | undefined): boolean => positive(mins) || (ping ?? '') !== '';
  return { hasLib: at(a?.libraryMin, h?.libArr), hasOff: at(a?.officeMin, h?.offArr), left: travelled(a, h, stepsOf(a, h)) };
}
const stepsOf = (a: AnalysisDay | undefined, h: LifeDay | undefined): number | null => a?.steps ?? h?.steps ?? null;

/** Analysis values first, the Daily Raw / WC27 Feed values when the Analysis cell is blank. */
function healthOf(a: AnalysisDay | undefined, h: LifeDay | undefined) {
  return { rhr: roundOrNull(a?.restingHrBpm ?? h?.restingHrBpm), hrv: oneDecimalOrNull(a?.hrvSdnnMs ?? h?.hrvSdnnMs), circuitStatus: a?.circuitStatus ?? '' };
}

/** One day before the benchmark is known (minSavedVsBenchmark is filled in afterwards). */
function commuteDayOf({ d, a, h }: CommuteInputs): CommuteDay | null {
  const p = presenceOf(a, h);
  const studyMin = studyMinOf(d);
  const type = commuteTypeOf(p, studyMin);
  if (type === null) return null;
  const legs = type === 'unknown' ? legsOf(undefined, false, false) : legsOf(h, p.hasLib, p.hasOff);
  const commuteMin = commuteMinOf(type, a, legs);
  return {
    date: d.iso, dayType: type, studyMin, commuteMin, ratio: ratioOf(studyMin, commuteMin), netYieldPct: yieldOf(studyMin, commuteMin),
    minSavedVsBenchmark: null, hitFloor: studyMin === null ? null : studyMin >= COMMUTE_.FLOOR_MIN, ...healthOf(a, h), ...legs,
    isFastTrain: legs.leg3Min !== null && legs.leg3Min > 0 && legs.leg3Min <= COMMUTE_.FAST_TRAIN_MAX_MIN,
    stretchMin: null, studyVsRouteMin: null, isDetour: isDetourOf(legs), isPartial: isPartialOf(type, legs), note: noteOf(d.notes)
  };
}

const medOrNull = (xs: readonly (number | null)[]): number | null => {
  const m = medianOf(xs.filter(isNum));
  return m === null ? null : Math.round(m);
};
const avgOrNull = (xs: readonly (number | null)[]): number | null => {
  const ok = xs.filter(isNum);
  return ok.length > 0 ? r1(sum(ok) / ok.length) : null;
};

/** Fastest commute over complete, non-detour days only: every leg logged (home_arrival_time included) and no leg over
 *  3h, so a day still in progress, a missed ping or a detour never sets the best. */
function bestCommuteOf(days: readonly CommuteDay[]): number | null {
  const done = days.filter((d) => !d.isDetour && !d.isPartial && d.leg1Min !== null && d.leg3Min !== null && positive(d.commuteMin)).map((d) => d.commuteMin ?? 0);
  return done.length > 0 ? Math.min(...done) : null;
}

function groupOf(days: readonly CommuteDay[]): CommuteGroup {
  const paired = days.filter((d) => d.studyMin !== null && d.commuteMin !== null);
  const pStudy = sum(paired.map((d) => d.studyMin ?? 0)), pCommute = sum(paired.map((d) => d.commuteMin ?? 0));
  const studied = days.filter((d) => d.hitFloor !== null);
  return {
    days: days.length, avgStudyMin: avgOrNull(days.map((d) => d.studyMin)), avgCommuteMin: avgOrNull(days.map((d) => d.commuteMin)),
    studyToCommuteRatio: pCommute > 0 ? r2(pStudy / pCommute) : null, netYieldPct: yieldOf(paired.length > 0 ? pStudy : null, pCommute),
    avgMinSavedVsBenchmark: avgOrNull(days.map((d) => d.minSavedVsBenchmark)),
    floorHitPct: studied.length > 0 ? r1((studied.filter((d) => d.hitFloor === true).length / studied.length) * 100) : null,
    fastTrainDays: days.filter((d) => d.isFastTrain).length,
    avgRhr: avgOrNull(days.map((d) => d.rhr)), avgHrv: avgOrNull(days.map((d) => d.hrv)),
    medStudyMin: medOrNull(days.map((d) => d.studyMin)), medCommuteMin: medOrNull(days.map((d) => d.commuteMin)),
    bestCommuteMin: bestCommuteOf(days)
  };
}

/** Closed days from 30 Nov (today only once it is closed), days off left out. */
function commuteDays(facts: Facts, life: LifeData, todayISO: string): CommuteDay[] {
  const aBy = indexBy(life.analysis ?? [], (a) => a.date);
  const hBy = indexBy((life.history ?? []).filter((h) => h.date !== ''), (h) => h.date);
  return facts.dailyRows
    .filter((d) => d.iso >= COMMUTE_.FROM_ISO && !d.isDayOff && (d.iso < todayISO || (d.iso === todayISO && d.done)))
    .flatMap((d) => {
      const day = commuteDayOf({ d, a: aBy[d.iso], h: hBy[d.iso] });
      return day ? [day] : [];
    });
}

function benchmarkOf(b: CommuteDay | undefined): CommuteBenchmark {
  if (!b) return { date: COMMUTE_.BENCHMARK_ISO, studyMin: null, commuteMin: null, ratio: null, netYieldPct: null };
  return { date: b.date, studyMin: b.studyMin, commuteMin: b.commuteMin, ratio: b.ratio, netYieldPct: b.netYieldPct };
}

const minusOrNull = (a: number | null, b: number | null): number | null => (a !== null && b !== null ? a - b : null);

/** Each Office-Only / Lib + Office day against its own route's median travel and study (other day types stay null). */
function stampRouteDeltas(days: readonly CommuteDay[], groups: Record<CommuteGroupType, CommuteGroup>): void {
  for (const d of days) {
    if (d.isDetour || d.isPartial || (d.dayType !== 'lib_office' && d.dayType !== 'office_only')) continue;
    const g = groups[d.dayType];
    d.stretchMin = minusOrNull(d.commuteMin, g.medCommuteMin);
    d.studyVsRouteMin = minusOrNull(d.studyMin, g.medStudyMin);
  }
}

/** Stretched days (travel 15m+ over their own route median) and their median study change vs that route's median. */
function stretchOf(days: readonly CommuteDay[]): CommuteStretch {
  const hit = days.filter((d) => d.stretchMin !== null && d.stretchMin >= COMMUTE_.STRETCH_MIN);
  return {
    thresholdMin: COMMUTE_.STRETCH_MIN, minDays: COMMUTE_.STRETCH_SHOW_DAYS, days: hit.length,
    medStudyDeltaMin: medOrNull(hit.map((d) => d.studyVsRouteMin))
  };
}

function computeCommute_(facts: Facts, life: LifeData, todayISO: string): CommuteAnalysis | null {
  if (!life.configured) return null;
  const days = commuteDays(facts, life, todayISO);
  const benchmark = benchmarkOf(days.find((d) => d.date === COMMUTE_.BENCHMARK_ISO));
  const bc = benchmark.commuteMin;
  for (const d of days) d.minSavedVsBenchmark = bc !== null && d.commuteMin !== null ? bc - d.commuteMin : null;
  const ofType = (t: CommuteDayType): CommuteDay[] => days.filter((d) => d.dayType === t);
  const counted = (t: CommuteGroupType): CommuteDay[] => ofType(t).filter((d) => !d.isDetour && !d.isPartial); // out of medians, best, verdict
  const byDayType = { lib_office: groupOf(counted('lib_office')), office_only: groupOf(counted('office_only')), home: groupOf(counted('home')) };
  stampRouteDeltas(days, byDayType);
  return {
    fromISO: COMMUTE_.FROM_ISO, floorMin: COMMUTE_.FLOOR_MIN, benchmark, byDayType,
    unknownDays: ofType('unknown').length, libraryOnlyDays: ofType('library_only').length, stretch: stretchOf(days),
    recentDays: days.filter((d) => d.dayType !== 'home').slice(-COMMUTE_.RECENT_DAYS)
  };
}

/** The Commute tab never breaks the whole reply. */
function safeCommute_(facts: Facts, life: LifeData, todayISO: string): CommuteAnalysis | { error: string } | null {
  try {
    return computeCommute_(facts, life, todayISO);
  } catch (e) {
    return { error: errMsg(e) };
  }
}
