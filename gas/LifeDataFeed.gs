/**
 * AFM World Cup Tracker — Read-Only Life Data Feed Reader (LifeDataFeed.gs · v12.2)
 * Reads:
 *   1) 'WC27 Feed' tab (cols A:Q; O:Q = Physical Circuit Breaker pass-through, v12.8.17) from the separate Life Data spreadsheet
 *   2) 'Daily Raw' tab (cols A:K: date, sleep, sleep_onset_at, wake_at, screen time, location times)
 * configured in Script Properties as LIFE_DATA_SPREADSHEET_ID.
 *
 * v11.0.2 fixes:
 *   - Rejects whitespace-only strings and spreadsheet error tokens (#N/A, #VALUE!, etc.) in numeric & time parsers
 *     while strictly preserving genuine numeric 0 (e.g. steps = 0).
 *   - Supports both 'sleep_7night_avg_min' and 'sleep_7d_avg_min' column headers.
 *   - Strictly read-only. Never writes to Life Data or Daily Plan.
 */

const LIFE_DATA_FEED_CACHE_TTL_SEC = 180;
const SHEET_ERROR_RE_ = /^#(?:N\/A|VALUE!|REF!|DIV\/0!|NAME\?|NUM!|NULL!|ERROR!|LOADING\.\.\.)$/i;

function isSheetErrorToken_(val) {
  if (typeof val !== 'string') return false;
  return SHEET_ERROR_RE_.test(val.trim());
}

function normalizeFeedDateIso_(val, tz) {
  if (val instanceof Date && !isNaN(val.getTime())) {
    if (typeof Utilities !== 'undefined' && Utilities && Utilities.formatDate) {
      return Utilities.formatDate(val, tz || 'Asia/Kolkata', 'yyyy-MM-dd');
    }
    const ms = val.getTime() + 5.5 * 3600000;
    return new Date(ms).toISOString().slice(0, 10);
  }
  if (isSheetErrorToken_(val)) return '';
  const s = String(val || '').trim();
  const m = s.match(/^(\d{4}-\d{2}-\d{2})/);
  if (!m) return '';
  const p = m[1].split('-').map(Number);
  const chk = new Date(Date.UTC(p[0], p[1] - 1, p[2]));
  return (chk.getUTCFullYear() === p[0] && (chk.getUTCMonth() + 1) === p[1] && chk.getUTCDate() === p[2]) ? m[1] : '';
}

/**
 * Finding E3 fix: Trims whitespace and rejects sheet error tokens (#N/A, #VALUE!, etc.)
 * so blank/whitespace cells NEVER parse as numeric 0, while preserving genuine 0 (0, "0", "0.0").
 */
function toFiniteNumOrNull_(val) {
  if (val === null || val === undefined) return null;
  if (typeof val === 'boolean') return null;
  if (typeof val === 'number') return isFinite(val) ? val : null;
  const s = String(val).trim();
  if (!s || isSheetErrorToken_(s)) return null;
  const cleaned = /^-?\d{1,3}(?:,\d{3})+(?:\.\d+)?$/.test(s) ? s.replace(/,/g, '') : s;
  const n = Number(cleaned);
  return isFinite(n) ? n : null;
}

// v12.8.17: Physical Circuit Breaker status from WC27 Feed!O. Only GREEN / AMBER / RED pass; anything else
// (blank, sheet error tokens, other text) becomes '' so a missing status never shows as GREEN.
const CIRCUIT_STATUSES_ = ['GREEN', 'AMBER', 'RED'];
function toCircuitStatus_(val) {
  if (typeof val !== 'string' || isSheetErrorToken_(val)) return '';
  const s = val.trim();
  return CIRCUIT_STATUSES_.indexOf(s) >= 0 ? s : '';
}

// v12.8.17: latest row on or before today with a circuit status, with its own date (never fakes today's status)
function latestCircuit_(rows, todayISO) {
  for (let i = rows.length - 1; i >= 0; i--) {
    const it = rows[i];
    if (todayISO && it.date > todayISO) continue;
    if (!it.circuitStatus) continue;
    return {
      status: it.circuitStatus,
      date: it.date,
      ageDays: todayISO ? feedDiffDaysIso_(todayISO, it.date) : null,
      rhrDelta28d: it.rhrDelta28d !== undefined ? it.rhrDelta28d : null,
      hrvLnZ28d: it.hrvLnZ28d !== undefined ? it.hrvLnZ28d : null,
      // v12.8.18: the same day's raw values, so the hero shows RHR / HRV / sleep from the day the status belongs to
      restingHrBpm: (it.restingHrBpm !== undefined && it.restingHrBpm !== null) ? it.restingHrBpm : null,
      hrvSdnnMs: (it.hrvSdnnMs !== undefined && it.hrvSdnnMs !== null) ? it.hrvSdnnMs : null,
      sleepMin: (it.sleepMin !== undefined && it.sleepMin !== null) ? it.sleepMin : null
    };
  }
  return { status: '', date: '', ageDays: null, rhrDelta28d: null, hrvLnZ28d: null, restingHrBpm: null, hrvSdnnMs: null, sleepMin: null };
}

function toBoolOrNull_(val) {
  if (val === null || val === undefined || val === '') return null;
  if (typeof val === 'boolean') return val;
  if (typeof val === 'number') return isFinite(val) ? (val !== 0) : null;
  const s = String(val).trim().toLowerCase();
  if (!s || isSheetErrorToken_(s)) return null;
  if (s === 'true' || s === 'yes' || s === 'y' || s === '1') return true;
  if (s === 'false' || s === 'no' || s === 'n' || s === '0') return false;
  return null;
}

/**
 * Finding E3 fix: Requires a valid HH:MM clock time (00:00..23:59).
 * Rejects #N/A, #ERROR!, and arbitrary non-clock strings so invalid cells never mark travel confirmed.
 */
function normalizeFeedTimeStr_(val, tz) {
  if (val instanceof Date && !isNaN(val.getTime())) {
    if (typeof Utilities !== 'undefined' && Utilities && Utilities.formatDate) {
      return Utilities.formatDate(val, tz || 'Asia/Kolkata', 'HH:mm');
    }
    const ms = val.getTime() + 5.5 * 3600000;
    return new Date(ms).toISOString().slice(11, 16);
  }
  if (val === null || val === undefined) return '';
  const s = String(val).trim();
  if (!s || isSheetErrorToken_(s)) return '';
  // v11.1.6 (F6): Validate calendar date + 00..59 time components before converting ISO Z/offset to Asia/Kolkata
  const isoTzM = s.match(/^(\d{4}-\d{2}-\d{2})[T\s](\d{2}):(\d{2})(?::(\d{2})(?:\.\d+)?)?(?:Z|[+-]\d{2}:?\d{2})$/i);
  if (isoTzM) {
    if (!normalizeFeedDateIso_(isoTzM[1], tz)) return '';
    const ih = parseInt(isoTzM[2], 10), im = parseInt(isoTzM[3], 10), isec = isoTzM[4] !== undefined ? parseInt(isoTzM[4], 10) : 0;
    if (ih < 0 || ih > 23 || im < 0 || im > 59 || isec < 0 || isec > 59) return '';
    const dt = new Date(s.replace(' ', 'T'));
    if (!isNaN(dt.getTime())) {
      if (typeof Utilities !== 'undefined' && Utilities && Utilities.formatDate) {
        return Utilities.formatDate(dt, tz || 'Asia/Kolkata', 'HH:mm');
      }
      const ms = dt.getTime() + 5.5 * 3600000;
      return new Date(ms).toISOString().slice(11, 16);
    }
    return '';
  }
  const m = s.match(/^(?:(\d{4}-\d{2}-\d{2})[T\s])?(\d{1,2}):(\d{2})(?::(\d{2})(?:\.\d+)?)?\s*(AM|PM)?$/i);
  if (!m) return '';
  if (m[1] && !normalizeFeedDateIso_(m[1], tz)) return '';
  let h = parseInt(m[2], 10);
  const mm = parseInt(m[3], 10);
  const ss = m[4] !== undefined ? parseInt(m[4], 10) : 0;
  if (ss < 0 || ss > 59) return '';
  const ap = m[5] ? m[5].toUpperCase() : '';
  if (ap) {
    if (h < 1 || h > 12) return '';
    if (ap === 'PM' && h < 12) h += 12;
    if (ap === 'AM' && h === 12) h = 0;
  }
  if (h < 0 || h > 23 || mm < 0 || mm > 59) return '';
  return String(h).padStart(2, '0') + ':' + String(mm).padStart(2, '0');
}

function extractHourMin_(val, tz) {
  const hhmm = normalizeFeedTimeStr_(val, tz);
  if (!hhmm) return null;
  const parts = hhmm.split(':');
  return { h: parseInt(parts[0], 10), m: parseInt(parts[1], 10) };
}

function parseBedtimeRelMin_(val, tz) {
  const hm = extractHourMin_(val, tz);
  if (!hm) return null;
  if (hm.h >= 18) return (hm.h - 24) * 60 + hm.m;
  if (hm.h < 12) return hm.h * 60 + hm.m;
  return null;
}

function parseClockMin_(val, tz) {
  const hm = extractHourMin_(val, tz);
  if (!hm) return null;
  return hm.h * 60 + hm.m;
}

function formatRelMinClock_(relMin) {
  if (relMin === null || relMin === undefined || !isFinite(relMin)) return '';
  const mNorm = ((Math.round(relMin) % 1440) + 1440) % 1440;
  const h24 = Math.floor(mNorm / 60);
  const mm = mNorm % 60;
  const h12 = h24 % 12 || 12;
  const ap = h24 >= 12 ? 'PM' : 'AM';
  return h12 + ':' + (mm < 10 ? '0' : '') + mm + ' ' + ap;
}

function feedAddDaysIso_(iso, deltaDays) {
  if (!iso) return '';
  const d = new Date(iso + 'T00:00:00Z');
  if (isNaN(d.getTime())) return '';
  d.setUTCDate(d.getUTCDate() + deltaDays);
  return d.toISOString().slice(0, 10);
}

function feedDiffDaysIso_(isoA, isoB) {
  if (!isoA || !isoB) return null;
  const a = new Date(isoA + 'T00:00:00Z').getTime();
  const b = new Date(isoB + 'T00:00:00Z').getTime();
  if (isNaN(a) || isNaN(b)) return null;
  return Math.round((a - b) / 86400000);
}

function computeBedtime7d_(rows, todayISO) {
  const windowDays = 7;
  const minObs = 3;
  const endISO = todayISO || '';
  const startISO = endISO ? feedAddDaysIso_(endISO, -(windowDays - 1)) : '';

  const byDate = {};
  (rows || []).forEach(function(r) {
    if (!r || !r.date) return;
    if (r.bedtimeRelMin === null || r.bedtimeRelMin === undefined || !isFinite(r.bedtimeRelMin)) return;
    if (endISO && (r.date < startISO || r.date > endISO)) return;
    byDate[r.date] = r.bedtimeRelMin;
  });

  const dates = Object.keys(byDate).sort();
  const vals = dates.map(function(d) { return byDate[d]; }).sort(function(a, b) { return a - b; });
  const n = vals.length;
  const missingNights = Math.max(0, windowDays - n);

  if (!n) {
    return {
      windowStartISO: startISO,
      windowEndISO: endISO,
      windowDays: windowDays,
      minObs: minObs,
      n: 0,
      missingNights: windowDays,
      medianRelMin: null,
      medianLabel: '',
      swingMin: null,
      lateCount: 0,
      latePct: 0,
      isDrifting: false
    };
  }

  const mid = Math.floor(n / 2);
  const medianRelMin = (n % 2 === 1) ? vals[mid] : Math.round((vals[mid - 1] + vals[mid]) / 2);
  const mean = vals.reduce(function(s, v) { return s + v; }, 0) / n;
  const variance = n > 1 ? vals.reduce(function(s, v) { return s + Math.pow(v - mean, 2); }, 0) / n : 0;
  const swingMin = Math.round(Math.sqrt(variance));
  const lateCount = vals.filter(function(v) { return v >= 0; }).length;
  const latePct = Math.round((lateCount / n) * 100);
  const isDrifting = n >= minObs && (swingMin > 45 || latePct > 20);

  return {
    windowStartISO: startISO,
    windowEndISO: endISO,
    windowDays: windowDays,
    minObs: minObs,
    n: n,
    missingNights: missingNights,
    medianRelMin: medianRelMin,
    medianLabel: formatRelMinClock_(medianRelMin),
    swingMin: swingMin,
    lateCount: lateCount,
    latePct: latePct,
    isDrifting: isDrifting
  };
}

function parseLifeDataFeedRows_(values, todayISO, tz, dailyRawValues) {
  const emptyResult = {
    configured: true,
    rowsRead: 0,
    latestDate: '',
    ageDays: null,
    isStale: true,
    today: null,
    yesterdayHrv: null,
    latestMovement: null,
    latestHr: null,
    bedtime7d: computeBedtime7d_([], todayISO),
    circuit: latestCircuit_([], todayISO),
    recent: []
  };

  const rawByDate = {};
  if (dailyRawValues && dailyRawValues.length >= 2) {
    const rHdr = dailyRawValues[0].map(function(h) { return String(h || '').trim().toLowerCase(); });
    const rCol = function(name, fallbackIdx) {
      const idx = rHdr.indexOf(name);
      return idx >= 0 ? idx : fallbackIdx;
    };
    const rcDate = rCol('date', 0);
    const rcSleep = rCol('sleep_overnight_min', 1);
    const rcOnset = rCol('sleep_onset_at', 2);
    const rcWake = rCol('wake_at', 3);
    const rcHomeDep = rHdr.indexOf('home_departure_time');
    const rcLibArr = rHdr.indexOf('library_arrival_time');
    const rcOffArr = rHdr.indexOf('office_arrival_time');
    const rcOffDep = rHdr.indexOf('office_departure_time');
    // v12.8.7: rest of the day's pings + raw Health columns (Life tab: Time Audit, levers, last-7 table)
    const rcLibDep = rHdr.indexOf('library_departure_time');
    const rcHomeArr = rHdr.indexOf('home_arrival_time');
    const rcTrain = rHdr.indexOf('train_ping_leave_time'); // v12.8.16: Train Ping shortcut's computed Leave time (col P)
    const rcPhonePrev = rHdr.indexOf('iphone_app_min_prev_day');
    const rcSteps = rHdr.indexOf('steps');
    const rcRhr = rHdr.indexOf('resting_hr_bpm');
    const rcHrv = rHdr.indexOf('hrv_sdnn_ms');
    const rTime = function(idx, row) { return (idx >= 0 && row.length > idx) ? normalizeFeedTimeStr_(row[idx], tz) : ''; };
    const rNum = function(idx, row) { return (idx >= 0 && row.length > idx) ? toFiniteNumOrNull_(row[idx]) : null; };

    for (let i = 1; i < dailyRawValues.length; i++) {
      const rr = dailyRawValues[i];
      if (!rr || rr.length === 0) continue;
      const iso = normalizeFeedDateIso_(rr[rcDate], tz);
      if (!iso) continue;
      if (todayISO && iso > todayISO) continue;
      const bedRel = rr.length > rcOnset ? parseBedtimeRelMin_(rr[rcOnset], tz) : null;
      const wakeM = rr.length > rcWake ? parseClockMin_(rr[rcWake], tz) : null;
      const rawSleep = rr.length > rcSleep ? toFiniteNumOrNull_(rr[rcSleep]) : null;
      const homeDep = (rcHomeDep >= 0 && rr.length > rcHomeDep) ? normalizeFeedTimeStr_(rr[rcHomeDep], tz) : '';
      const libArr = (rcLibArr >= 0 && rr.length > rcLibArr) ? normalizeFeedTimeStr_(rr[rcLibArr], tz) : '';
      const offArr = (rcOffArr >= 0 && rr.length > rcOffArr) ? normalizeFeedTimeStr_(rr[rcOffArr], tz) : '';
      const offDep = (rcOffDep >= 0 && rr.length > rcOffDep) ? normalizeFeedTimeStr_(rr[rcOffDep], tz) : '';
      const libDep = rTime(rcLibDep, rr);
      const homeArr = rTime(rcHomeArr, rr);
      const trainLeave = rTime(rcTrain, rr);
      const phonePrev = rNum(rcPhonePrev, rr);
      const rawSteps = rNum(rcSteps, rr);
      const rawRhr = rNum(rcRhr, rr);
      const rawHrv = rNum(rcHrv, rr);
      if (bedRel !== null || wakeM !== null || rawSleep !== null || homeDep || libArr || offArr || offDep || libDep || homeArr || trainLeave ||
          phonePrev !== null || rawSteps !== null || rawRhr !== null || rawHrv !== null) {
        rawByDate[iso] = {
          bedtimeRelMin: bedRel,
          bedtimeLabel: bedRel !== null ? formatRelMinClock_(bedRel) : '',
          wakeMin: wakeM,
          wakeLabel: wakeM !== null ? formatRelMinClock_(wakeM) : '',
          rawSleepMin: rawSleep,
          homeDepartureTime: homeDep,
          libraryArrivalTime: libArr,
          officeArrivalTime: offArr,
          officeDepartureTime: offDep,
          libraryDepartureTime: libDep,
          homeArrivalTime: homeArr,
          trainLeaveTime: trainLeave,
          phonePrevMin: phonePrev,
          steps: rawSteps,
          restingHrBpm: rawRhr,
          hrvSdnnMs: rawHrv
        };
      }
    }
  }

  if (!values || values.length < 2) {
    if (!Object.keys(rawByDate).length) return emptyResult;
  }

  const hdr = (values && values.length >= 1)
    ? values[0].map(function(h) { return String(h || '').trim().toLowerCase(); })
    : [];
  const col = function(name) { return hdr.indexOf(name); };
  const colAny = function(names) {
    for (let i = 0; i < names.length; i++) {
      const idx = hdr.indexOf(names[i]);
      if (idx >= 0) return idx;
    }
    return -1;
  };

  const cDate = col('date');
  const cSleep = col('sleep_overnight_min');
  // Support both documented header spellings: sleep_7night_avg_min and sleep_7d_avg_min
  const cSleep7d = colAny(['sleep_7night_avg_min', 'sleep_7d_avg_min']);
  const cScreenPrev = col('iphone_app_min_prev_day');
  const cLibArr = col('library_arrival_time');
  const cLibDelta = col('library_arrival_delta_min');
  const cAppOnDate = col('app_minutes_on_date');
  const cSteps = col('steps');
  const cExMin = col('exercise_min');
  const cRhr = col('resting_hr_bpm');
  const cHrv = col('hrv_sdnn_ms');
  const cOffDep = col('office_departure_time');
  const cLateExit = col('is_late_office_exit');
  // v12.8.17: Physical Circuit Breaker (computed in Life Data Analysis!AJ:AO, passed through to WC27 Feed!O:Q). Read only, never recomputed here.
  const cCircuit = col('circuit_status');
  const cRhrDelta28 = col('rhr_delta_28d');
  const cHrvLnZ28 = col('hrv_ln_z_28d');

  const byDate = {};
  if (values && values.length >= 2 && cDate >= 0) {
    for (let r = 1; r < values.length; r++) {
      const row = values[r];
      const iso = normalizeFeedDateIso_(row[cDate], tz);
      if (!iso) continue;
      if (todayISO && iso > todayISO) continue;

      const rawInfo = rawByDate[iso] || null;
      const feedSleepMin = cSleep >= 0 ? toFiniteNumOrNull_(row[cSleep]) : null;
      const sleepMin = feedSleepMin !== null ? feedSleepMin : (rawInfo ? rawInfo.rawSleepMin : null);
      const sleep7dAvgMin = cSleep7d >= 0 ? toFiniteNumOrNull_(row[cSleep7d]) : null;
      const screenPrevMin = cScreenPrev >= 0 ? toFiniteNumOrNull_(row[cScreenPrev]) : null;
      const appOnDateMin = cAppOnDate >= 0 ? toFiniteNumOrNull_(row[cAppOnDate]) : null;
      const feedLibArr = cLibArr >= 0 ? normalizeFeedTimeStr_(row[cLibArr], tz) : '';
      const libArrTime = feedLibArr || (rawInfo ? rawInfo.libraryArrivalTime : '');
      const libArrDeltaMin = cLibDelta >= 0 ? toFiniteNumOrNull_(row[cLibDelta]) : null;
      const feedSteps = cSteps >= 0 ? toFiniteNumOrNull_(row[cSteps]) : null;
      const steps = feedSteps !== null ? feedSteps : (rawInfo ? rawInfo.steps : null);
      const exerciseMin = cExMin >= 0 ? toFiniteNumOrNull_(row[cExMin]) : null;
      const feedRhr = cRhr >= 0 ? toFiniteNumOrNull_(row[cRhr]) : null;
      const restingHrBpm = feedRhr !== null ? feedRhr : (rawInfo ? rawInfo.restingHrBpm : null);
      const feedHrv = cHrv >= 0 ? toFiniteNumOrNull_(row[cHrv]) : null;
      const hrvSdnnMs = feedHrv !== null ? feedHrv : (rawInfo ? rawInfo.hrvSdnnMs : null);
      const feedOffDep = cOffDep >= 0 ? normalizeFeedTimeStr_(row[cOffDep], tz) : '';
      const officeDepartureTime = feedOffDep || (rawInfo ? rawInfo.officeDepartureTime : '');
      const isLateOfficeExit = cLateExit >= 0 ? toBoolOrNull_(row[cLateExit]) : null;
      const circuitStatus = (cCircuit >= 0 && row.length > cCircuit) ? toCircuitStatus_(row[cCircuit]) : '';
      const rhrDelta28d = (cRhrDelta28 >= 0 && row.length > cRhrDelta28) ? toFiniteNumOrNull_(row[cRhrDelta28]) : null;
      const hrvLnZ28d = (cHrvLnZ28 >= 0 && row.length > cHrvLnZ28) ? toFiniteNumOrNull_(row[cHrvLnZ28]) : null;
      const homeDepartureTime = rawInfo ? rawInfo.homeDepartureTime : '';
      const officeArrivalTime = rawInfo ? rawInfo.officeArrivalTime : '';
      const bedtimeRelMin = rawInfo ? rawInfo.bedtimeRelMin : null;
      const bedtimeLabel = rawInfo ? rawInfo.bedtimeLabel : '';
      const wakeMin = rawInfo ? rawInfo.wakeMin : null;
      const wakeLabel = rawInfo ? rawInfo.wakeLabel : '';

      const hasAny = sleepMin !== null || sleep7dAvgMin !== null || screenPrevMin !== null ||
        appOnDateMin !== null || !!libArrTime || steps !== null || exerciseMin !== null ||
        restingHrBpm !== null || hrvSdnnMs !== null || !!officeDepartureTime ||
        !!homeDepartureTime || !!officeArrivalTime ||
        isLateOfficeExit !== null || bedtimeRelMin !== null || wakeMin !== null ||
        !!circuitStatus || rhrDelta28d !== null || hrvLnZ28d !== null;
      if (!hasAny) continue;

      byDate[iso] = {
        date: iso,
        sleepMin: sleepMin,
        sleep7dAvgMin: sleep7dAvgMin,
        screenTimeMin: screenPrevMin !== null ? screenPrevMin : appOnDateMin,
        // v12.8.6: iphone_app_min_prev_day on this row is the PREVIOUS day's usage, so it carries that date
        screenTimeDate: screenPrevMin !== null ? feedAddDaysIso_(iso, -1) : iso,
        libraryArrivalTime: libArrTime,
        libraryArrivalDeltaMin: libArrDeltaMin,
        steps: steps,
        exerciseMin: exerciseMin,
        restingHrBpm: restingHrBpm,
        hrvSdnnMs: hrvSdnnMs,
        homeDepartureTime: homeDepartureTime,
        officeArrivalTime: officeArrivalTime,
        officeDepartureTime: officeDepartureTime,
        isLateOfficeExit: isLateOfficeExit,
        bedtimeRelMin: bedtimeRelMin,
        bedtimeLabel: bedtimeLabel,
        wakeMin: wakeMin,
        wakeLabel: wakeLabel,
        libraryDepartureTime: rawInfo ? rawInfo.libraryDepartureTime : '',
        homeArrivalTime: rawInfo ? rawInfo.homeArrivalTime : '',
        trainLeaveTime: rawInfo ? (rawInfo.trainLeaveTime || '') : '',
        phonePrevMin: rawInfo ? rawInfo.phonePrevMin : null,
        circuitStatus: circuitStatus,
        rhrDelta28d: rhrDelta28d,
        hrvLnZ28d: hrvLnZ28d
      };
    }
  }

  Object.keys(rawByDate).forEach(function(iso) {
    if (byDate[iso]) return;
    const rawInfo = rawByDate[iso];
    byDate[iso] = {
      date: iso,
      sleepMin: rawInfo.rawSleepMin,
      sleep7dAvgMin: null,
      screenTimeMin: null,
      libraryArrivalTime: rawInfo.libraryArrivalTime,
      libraryArrivalDeltaMin: null,
      steps: rawInfo.steps,
      exerciseMin: null,
      restingHrBpm: rawInfo.restingHrBpm,
      hrvSdnnMs: rawInfo.hrvSdnnMs,
      homeDepartureTime: rawInfo.homeDepartureTime,
      officeArrivalTime: rawInfo.officeArrivalTime,
      officeDepartureTime: rawInfo.officeDepartureTime,
      isLateOfficeExit: null,
      bedtimeRelMin: rawInfo.bedtimeRelMin,
      bedtimeLabel: rawInfo.bedtimeLabel,
      wakeMin: rawInfo.wakeMin,
      wakeLabel: rawInfo.wakeLabel,
      libraryDepartureTime: rawInfo.libraryDepartureTime,
      homeArrivalTime: rawInfo.homeArrivalTime,
      trainLeaveTime: rawInfo.trainLeaveTime || '',
      phonePrevMin: rawInfo.phonePrevMin,
      circuitStatus: '',
      rhrDelta28d: null,
      hrvLnZ28d: null
    };
  });

  const parsed = Object.keys(byDate).map(function(k) { return byDate[k]; });
  parsed.sort(function(a, b) { return a.date < b.date ? -1 : (a.date > b.date ? 1 : 0); });
  if (!parsed.length) return emptyResult;

  // v12.8.7: full history for the server-side Life analytics; computeAppState_ removes it before the state is sent
  const history = parsed.map(function(r) {
    return {
      date: r.date, sleepMin: r.sleepMin, wakeMin: r.wakeMin, bedtimeRelMin: r.bedtimeRelMin,
      phonePrevMin: r.phonePrevMin !== undefined ? r.phonePrevMin : null, steps: r.steps,
      restingHrBpm: r.restingHrBpm, hrvSdnnMs: r.hrvSdnnMs,
      homeDep: r.homeDepartureTime || '', libArr: r.libraryArrivalTime || '', libDep: r.libraryDepartureTime || '',
      offArr: r.officeArrivalTime || '', offDep: r.officeDepartureTime || '', homeArr: r.homeArrivalTime || '',
      trainLeave: r.trainLeaveTime || ''
    };
  });
  const recent = parsed.slice(-14).map(function(r) {
    const o = Object.assign({}, r);
    delete o.libraryDepartureTime; delete o.homeArrivalTime; delete o.phonePrevMin; delete o.trainLeaveTime;
    return o;
  });
  const latestRow = recent[recent.length - 1];
  const latestDate = latestRow.date;
  const ageDays = (todayISO && latestDate) ? feedDiffDaysIso_(todayISO, latestDate) : null;
  const isStale = ageDays === null ? true : ageDays > 2;
  // v12.8.4: Apple Health data has its own "last seen" date. Screen time arrives every day even when the
  // Health automations fail (iPhone locked), so the general isStale flag above never caught missing Health data.
  let latestHealthDate = '';
  for (let i = parsed.length - 1; i >= 0; i--) {
    const it = parsed[i];
    if (todayISO && it.date > todayISO) continue;
    if (it.sleepMin !== null || it.wakeMin !== null || it.steps !== null || it.restingHrBpm !== null || it.hrvSdnnMs !== null) {
      latestHealthDate = it.date;
      break;
    }
  }
  const healthAgeDays = (todayISO && latestHealthDate) ? feedDiffDaysIso_(todayISO, latestHealthDate) : null;
  const healthMissing = healthAgeDays === null ? true : healthAgeDays >= 2;

  const yestISO = todayISO ? feedAddDaysIso_(todayISO, -1) : '';
  const todayExactRow = todayISO ? (byDate[todayISO] || null) : null;
  const yestExactRow = yestISO ? (byDate[yestISO] || null) : null;

  const todaySleepMin = (todayExactRow && todayExactRow.sleepMin !== null)
    ? Math.round(todayExactRow.sleepMin)
    : null;
  const todaySleepDate = todaySleepMin !== null ? todayISO : '';

  let latestSleep7dRow = null;
  if (todayExactRow && todayExactRow.sleep7dAvgMin !== null) latestSleep7dRow = todayExactRow;
  else if (yestExactRow && yestExactRow.sleep7dAvgMin !== null) latestSleep7dRow = yestExactRow;

  let latestScreenRow = null;
  let latestLibRow = null;
  let latestMovement = null;
  let latestHr = null;

  for (let i = recent.length - 1; i >= 0; i--) {
    const item = recent[i];
    const dAge = todayISO ? feedDiffDaysIso_(todayISO, item.date) : 0;
    if (!latestScreenRow && item.screenTimeMin !== null && dAge <= 2) latestScreenRow = item;
    if (!latestLibRow && item.libraryArrivalTime && dAge <= 2) latestLibRow = item;
    if (!latestMovement && item.steps !== null) {
      latestMovement = {
        date: item.date,
        steps: Math.round(item.steps),
        exerciseMin: item.exerciseMin !== null ? Math.round(item.exerciseMin) : null
      };
    }
    if (!latestHr && item.restingHrBpm !== null) {
      latestHr = { date: item.date, value: Math.round(item.restingHrBpm) };
    }
  }

  let yesterdayHrv = null;
  if (yestExactRow && yestExactRow.hrvSdnnMs !== null) {
    yesterdayHrv = {
      date: yestISO,
      value: Math.round(yestExactRow.hrvSdnnMs * 10) / 10,
      isExactYesterday: true,
      isFallbackDate: false
    };
  } else {
    for (let i = recent.length - 1; i >= 0; i--) {
      const item = recent[i];
      if (item.hrvSdnnMs === null) continue;
      if (todayISO && item.date >= todayISO) continue;
      const dAge = todayISO ? feedDiffDaysIso_(todayISO, item.date) : 1;
      if (dAge <= 3) {
        yesterdayHrv = {
          date: item.date,
          value: Math.round(item.hrvSdnnMs * 10) / 10,
          isExactYesterday: false,
          isFallbackDate: true
        };
      }
      break;
    }
  }

  const bedtime7d = computeBedtime7d_(parsed, todayISO);
  const circuit = latestCircuit_(parsed, todayISO);
  const hasAnyRecentLocation = recent.some(function(r) {
    return Boolean(r.libraryArrivalTime || r.homeDepartureTime || r.officeArrivalTime || r.officeDepartureTime);
  });

  const todaySignals = {
    date: todayISO || latestDate,
    sleepMin: todaySleepMin,
    sleepDate: todaySleepDate,
    sleep7dAvgMin: latestSleep7dRow ? Math.round(latestSleep7dRow.sleep7dAvgMin) : null,
    screenTimeMin: latestScreenRow ? Math.round(latestScreenRow.screenTimeMin) : null,
    screenTimeDate: latestScreenRow ? (latestScreenRow.screenTimeDate || latestScreenRow.date) : '',
    libraryArrivalTime: latestLibRow ? latestLibRow.libraryArrivalTime : '',
    libraryArrivalDeltaMin: (latestLibRow && latestLibRow.libraryArrivalDeltaMin !== null) ? Math.round(latestLibRow.libraryArrivalDeltaMin) : null,
    libraryArrivalDate: latestLibRow ? latestLibRow.date : '',
    todayLibraryArrivalTime: todayExactRow ? todayExactRow.libraryArrivalTime : '',
    todayHomeDepartureTime: todayExactRow ? todayExactRow.homeDepartureTime : '',
    todayOfficeArrivalTime: todayExactRow ? todayExactRow.officeArrivalTime : '',
    todayOfficeDepartureTime: todayExactRow ? todayExactRow.officeDepartureTime : '',
    todaySteps: (todayExactRow && todayExactRow.steps !== null) ? Math.round(todayExactRow.steps) : null,
    hasAnyRecentLocation: hasAnyRecentLocation,
    bedtimeLabel: (todayExactRow && todayExactRow.bedtimeLabel) ? todayExactRow.bedtimeLabel : '',
    wakeMin: (todayExactRow && todayExactRow.wakeMin !== null) ? todayExactRow.wakeMin : null,
    wakeLabel: (todayExactRow && todayExactRow.wakeLabel) ? todayExactRow.wakeLabel : '',
    circuit: circuit
  };

  return {
    configured: true,
    rowsRead: recent.length,
    latestDate: latestDate,
    ageDays: ageDays,
    isStale: isStale,
    latestHealthDate: latestHealthDate,
    healthAgeDays: healthAgeDays,
    healthMissing: healthMissing,
    today: todaySignals,
    yesterdayHrv: yesterdayHrv,
    latestMovement: latestMovement,
    latestHr: latestHr,
    bedtime7d: bedtime7d,
    circuit: circuit,
    recent: recent,
    history: history
  };
}

/**
 * v12.8.7: 6-month baseline from the "Health Baseline (Oct 25–Oct 26)" tab (last 183 days of the tab).
 * Means of resting HR and HRV, plus weekday vs weekend sleep midpoint (social jetlag), with sample sizes.
 */
function parseHealthBaseline_(values, tz) {
  if (!values || values.length < 3) return null;
  const hdr = values[0].map(function(h) { return String(h || '').trim().toLowerCase(); });
  const cD = hdr.indexOf('date'), cOn = hdr.indexOf('sleep_onset_at'), cWk = hdr.indexOf('wake_at');
  const cR = hdr.indexOf('resting_hr_bpm'), cH = hdr.indexOf('hrv_sdnn_ms');
  if (cD < 0) return null;
  const rows = [];
  for (let i = 1; i < values.length; i++) {
    const iso = normalizeFeedDateIso_(values[i][cD], tz);
    if (iso) rows.push({ iso: iso, row: values[i] });
  }
  if (!rows.length) return null;
  rows.sort(function(a, b) { return a.iso < b.iso ? -1 : (a.iso > b.iso ? 1 : 0); });
  const toIso = rows[rows.length - 1].iso;
  const fromIso = feedAddDaysIso_(toIso, -182);
  let rS = 0, rN = 0, hS = 0, hN = 0;
  const mids = [];
  rows.forEach(function(it) {
    if (it.iso < fromIso) return;
    const r = cR >= 0 ? toFiniteNumOrNull_(it.row[cR]) : null;
    const h = cH >= 0 ? toFiniteNumOrNull_(it.row[cH]) : null;
    if (r !== null && r > 30 && r < 140) { rS += r; rN++; }
    if (h !== null && h > 0 && h < 250) { hS += h; hN++; }
    const on = cOn >= 0 ? parseBedtimeRelMin_(it.row[cOn], tz) : null;
    const wk = cWk >= 0 ? parseClockMin_(it.row[cWk], tz) : null;
    if (on !== null && wk !== null && wk > on && wk - on <= 960) mids.push({ iso: it.iso, mid: (on + wk) / 2 });
  });
  return {
    fromISO: fromIso, toISO: toIso,
    rhr: rN ? Math.round((rS / rN) * 10) / 10 : null, rhrN: rN,
    hrv: hN ? Math.round((hS / hN) * 10) / 10 : null, hrvN: hN,
    jetlag: socialJetlagFromMids_(mids)
  };
}

// Social jetlag = mean sleep midpoint on free mornings (wake on Sat/Sun) minus mean on work mornings (Mon–Fri), in hours.
function socialJetlagFromMids_(mids) {
  let fS = 0, fN = 0, wS = 0, wN = 0;
  (mids || []).forEach(function(m) {
    const dow = new Date(m.iso + 'T12:00:00Z').getUTCDay();
    if (dow === 0 || dow === 6) { fS += m.mid; fN++; } else { wS += m.mid; wN++; }
  });
  if (fN < 2 || wN < 2) return { hrs: null, freeN: fN, workN: wN };
  return { hrs: Math.round(((fS / fN) - (wS / wN)) / 60 * 100) / 100, freeN: fN, workN: wN };
}

function parseLifeSettings_(values, todayISO, tz) {
  if (!values || values.length < 2) return null;
  const hdr = values[0].map(function(h) { return String(h || '').trim().toLowerCase(); });
  const cFrom = hdr.indexOf('effective_from');
  const cWake = hdr.indexOf('wake_target_time');
  const cSleep = hdr.indexOf('sleep_target_min');
  const cLate = hdr.indexOf('late_exit_time');
  const cLibS = hdr.indexOf('library_plan_start');
  const cLibE = hdr.indexOf('library_plan_end');
  let pick = null, pickIso = '';
  for (let r = 1; r < values.length; r++) {
    const row = values[r];
    if (!row || row.every(function(v) { return v === '' || v === null; })) continue;
    const iso = cFrom >= 0 ? normalizeFeedDateIso_(row[cFrom], tz) : '';
    if (iso && todayISO && iso > todayISO) continue;
    if (!pick || (iso && iso >= pickIso)) { pick = row; pickIso = iso || pickIso; }
  }
  if (!pick) return null;
  const wakeMin = cWake >= 0 ? parseClockMin_(pick[cWake], tz) : null;
  const sleepMin = cSleep >= 0 ? toFiniteNumOrNull_(pick[cSleep]) : null;
  return {
    effectiveFrom: pickIso,
    wakeTargetMin: (wakeMin !== null && isFinite(wakeMin)) ? wakeMin : null,
    sleepTargetMin: (sleepMin !== null && isFinite(sleepMin)) ? sleepMin : null,
    // v12.8.7: office late-exit line and planned library block (blank cells stay '')
    lateExitMin: cLate >= 0 ? parseClockMin_(pick[cLate], tz) : null,
    libraryPlanStart: cLibS >= 0 ? normalizeFeedTimeStr_(pick[cLibS], tz) : '',
    libraryPlanEnd: cLibE >= 0 ? normalizeFeedTimeStr_(pick[cLibE], tz) : ''
  };
}

function readLifeDataFeed_(todayISO, tz, forceFresh) {
  const unconfigured = {
    configured: false, rowsRead: 0, latestDate: '', ageDays: null, isStale: false,
    today: null, yesterdayHrv: null, latestMovement: null, latestHr: null,
    bedtime7d: computeBedtime7d_([], todayISO), circuit: latestCircuit_([], todayISO), recent: []
  };
  try {
    if (typeof PropertiesService === 'undefined' || !PropertiesService || !PropertiesService.getScriptProperties) {
      return unconfigured;
    }
    const sheetId = String(PropertiesService.getScriptProperties().getProperty('LIFE_DATA_SPREADSHEET_ID') || '').trim();
    if (!sheetId) return unconfigured;

    const cacheKey = 'wc27_life_data_feed_v9_' + String(todayISO || ''); // v12.8.17: v9 = adds the Physical Circuit Breaker fields
    let cache = null;
    try {
      if (typeof CacheService !== 'undefined' && CacheService && CacheService.getScriptCache) {
        cache = CacheService.getScriptCache();
        const cached = forceFresh ? null : cache.get(cacheKey); // v12.8.14: pull-to-refresh skips the cached feed (then refreshes it)
        if (cached) return JSON.parse(cached);
      }
    } catch (e) {}

    const lifeSs = SpreadsheetApp.openById(sheetId);
    const feedSheet = lifeSs.getSheetByName('WC27 Feed');
    if (!feedSheet) {
      return Object.assign({}, unconfigured, { configured: true, isStale: true, error: 'WC27 Feed tab not found' });
    }
    const MAX_FEED_ROWS = 1500;
    const lastRow = Math.min(feedSheet.getLastRow(), MAX_FEED_ROWS);
    const lastCol = Math.min(feedSheet.getLastColumn(), 20);
    const feedValues = (lastRow >= 2 && lastCol >= 1)
      ? feedSheet.getRange(1, 1, lastRow, lastCol).getValues()
      : [];

    let dailyRawValues = null;
    let rawReadError = '';
    try {
      const rawSheet = lifeSs.getSheetByName('Daily Raw');
      if (rawSheet) {
        const rawLastRow = Math.min(rawSheet.getLastRow(), MAX_FEED_ROWS);
        const rawLastCol = Math.min(rawSheet.getLastColumn(), 16);
        if (rawLastRow >= 2 && rawLastCol >= 4) {
          dailyRawValues = rawSheet.getRange(1, 1, rawLastRow, rawLastCol).getValues();
        }
      }
    } catch (eRaw) {
      rawReadError = String(eRaw && eRaw.message ? eRaw.message : eRaw);
      try { if (typeof console !== 'undefined' && console && console.error) console.error('Daily Raw read error:', rawReadError); } catch (eLog) {}
    }

    const result = parseLifeDataFeedRows_(feedValues, todayISO, tz, dailyRawValues);
    if (rawReadError) result.rawError = rawReadError;
    // v12.8.5: sleep plan targets from the Settings tab (row with the latest effective_from <= today)
    try {
      const setSheet = lifeSs.getSheetByName('Settings');
      if (setSheet && setSheet.getLastRow() >= 2) {
        const sv = setSheet.getRange(1, 1, Math.min(setSheet.getLastRow(), 60), Math.min(setSheet.getLastColumn(), 20)).getValues();
        result.settings = parseLifeSettings_(sv, todayISO, tz);
      }
    } catch (eSet) {}
    // v12.8.7: 6-month Health baseline (read once per cache window; small tab)
    try {
      const baseSheet = lifeSs.getSheets().filter(function(sh) { return /^health baseline/i.test(String(sh.getName() || '')); })[0];
      if (baseSheet && baseSheet.getLastRow() >= 3) {
        const bv = baseSheet.getRange(1, 1, Math.min(baseSheet.getLastRow(), 800), Math.min(baseSheet.getLastColumn(), 10)).getValues();
        result.baseline = parseHealthBaseline_(bv, tz);
      }
    } catch (eBase) {}
    try {
      if (cache) cache.put(cacheKey, JSON.stringify(result), LIFE_DATA_FEED_CACHE_TTL_SEC);
    } catch (e) {}
    return result;
  } catch (err) {
    return Object.assign({}, unconfigured, {
      configured: true,
      isStale: true,
      error: String(err && err.message ? err.message : err)
    });
  }
}
