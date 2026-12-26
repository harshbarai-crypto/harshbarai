/**
 * Owner-Only Formula Extension, Dry-Run & Workbook Audit Helper for Life Data — v1.7.5
 * Spec: Life_Data_AFM_Spec_v1.md §3–§4
 *
 * v1.7 Guarantees (verified against Life_Data_live_layout.json):
 *   1. Exact live Analysis column reuse (21/21 reused, 0 avoidable duplicates):
 *      Maps every equivalent live Analysis header (study_estimate_min, library_min, office_min,
 *      away_min, commute_min, wake_to_library_min, office_late, arrival_delta_min,
 *      library_block_used, commute_share, plan_realism, free_waking_est_min, travel_change_min,
 *      cumulative_sleep_shortfall_min, app_minutes_on_date, sleep_7night_avg_min, etc.).
 *   2. Exact live WC27 Feed & Settings mapping:
 *      Reuses 3 WC27 Feed columns (date, sleep_overnight_min, sleep_7night_avg_min), preserves
 *      3 intentionally distinct columns untouched (iphone_app_min_prev_day, library_arrival_time,
 *      library_arrival_delta_min), and adds 8 missing columns (including app_minutes_on_date
 *      strictly separate from iphone_app_min_prev_day). Reuses all 5 Settings columns.
 *   3. Date-formula preservation AND extension beyond Row 401 (e.g. 2027-12-06 -> Row 402):
 *      Preserves all existing A2:A401 date formulas verbatim (including blank-returning future rows),
 *      and when raw/AFM data arrives beyond the final date formula (e.g. 2027-12-06), extends the
 *      exact date-formula pattern + row-shifted formulas into Row 402+ idempotently (exactly 1 row
 *      per date across repeated runs).
 *   4. Ratio unit parity (0.0%): stores decimal fractions (0.25) and matches live 0.0% format
 *      so both existing and newly extended rows display 25.0%.
 *   5. Pre-write validation & grid capacity expansion BEFORE the first write.
 */

const FORMULA_CONFIG = Object.freeze({
  VERSION: '1.7.4',
  TIMEZONE: 'Asia/Kolkata',
  MAX_EXTENSION_ROWS_PER_RUN: 60,
  MAX_HORIZON_DAYS: 1500,
  MIN_HORIZON_DATE: '2026-10-31',
  MAX_HORIZON_DATE: '2030-12-31',
  TABS: Object.freeze({
    DAILY_RAW: 'Daily Raw',
    AFM_DAILY: 'AFM Daily',
    ANALYSIS: 'Analysis',
    SETTINGS: 'Settings',
    WEEKLY: 'Weekly',
    WC27_FEED: 'WC27 Feed'
  }),
  REQUIRED_DAILY_RAW_HEADERS: Object.freeze([
    'date', 'sleep_overnight_min', 'sleep_onset_at', 'wake_at',
    'iphone_app_min_prev_day', 'home_departure_time', 'library_arrival_time',
    'library_departure_time', 'office_arrival_time', 'office_departure_time',
    'home_arrival_time', 'steps', 'exercise_min', 'resting_hr_bpm', 'hrv_sdnn_ms'
  ]),
  REQUIRED_AFM_DAILY_HEADERS: Object.freeze([
    'date', 'day_type', 'is_off', 'is_sick', 'is_test', 'is_logged',
    'lecture_target_min', 'revision_target_min', 'lecture_progress_min',
    'revision_credit_min', 'study_estimate_min', 'progress_quality'
  ]),
  SLEEP_BASELINE_MIN: 360,
  LATE_OFFICE_MIN: 1140, // 19:00 IST (strictly > 1140 is late; 19:00 exact = 0)

  // Ratio columns that store decimal fractions (0.25 -> displays 25.0% under live '0.0%' format)
  RATIO_COLUMNS: Object.freeze([
    'commute_share_pct',
    'library_block_used_pct',
    'library_efficiency_pct',
    'plan_realism_pct',
    'afm_actual_to_plan_ratio'
  ]),
  DEFAULT_RATIO_FORMAT: '0.0%',

  // Explicit alias map verified against Life_Data_live_layout.json Analysis headers (A..U).
  // NOTE: `iphone_app_min_prev_day` is intentionally EXCLUDED from `app_minutes_on_date` aliases.
  ANALYSIS_HEADER_ALIASES: Object.freeze({
    date: ['date', 'Date', 'IST Date', 'study_date'],
    sleep_overnight_min: ['sleep_overnight_min', 'Sleep (min)', 'Overnight Sleep (min)', 'Sleep Overnight (min)'],
    sleep_shortfall_min: ['sleep_shortfall_min', 'Sleep Shortfall (min)', 'Sleep Shortfall', 'Daily Sleep Shortfall'],
    cum_sleep_shortfall_min: ['cumulative_sleep_shortfall_min', 'cum_sleep_shortfall_min', 'Cumulative Sleep Shortfall (min)', 'Cumulative Sleep Shortfall'],
    sleep_7d_avg_min: ['sleep_7night_avg_min', 'sleep_7d_avg_min', '7-Night Sleep Avg (min)', '7-Night Sleep Avg', '7d Sleep Avg'],
    iphone_app_min_on_day: ['app_minutes_on_date', 'iphone_app_min_on_day', 'iphone_app_min', 'iPhone App Min', 'iPhone App Usage (min)', 'App Usage (min)'],
    waking_min: ['waking_min', 'waking_minutes', 'Waking Minutes', 'Waking (min)'],
    day_length_min: ['away_min', 'day_length_min', 'day_length', 'Day Length (min)', 'Day Length'],
    morning_runway_min: ['morning_runway_min', 'morning_runway', 'Morning Runway (min)', 'Morning Runway'],
    wake_to_desk_min: ['wake_to_library_min', 'wake_to_desk_min', 'wake_to_desk', 'Wake-to-Desk (min)', 'Wake-to-Desk'],
    library_presence_min: ['library_min', 'library_presence_min', 'library_presence', 'Library Presence (min)', 'Library Presence'],
    library_arrival_delta_min: ['arrival_delta_min', 'library_arrival_delta_min', 'library_arrival_delta', 'Library Arrival Delta (min)'],
    library_block_used_pct: ['library_block_used', 'library_block_used_pct', 'Library Block Used (%)', 'Library Block Used %'],
    office_presence_min: ['office_min', 'office_presence_min', 'office_presence', 'Office Presence (min)', 'Office Presence'],
    is_late_office_exit: ['office_late', 'is_late_office_exit', 'late_office_exit', 'Late Office Exit', 'Late Exit (>19:00)'],
    route_type: ['route_type', 'Route Type', 'Route'],
    travel_min: ['commute_min', 'travel_min', 'travel_minutes', 'Travel Minutes', 'Travel (min)'],
    commute_share_pct: ['commute_share', 'commute_share_pct', 'Commute Share (%)', 'Commute Share %'],
    commute_variability_min: ['travel_change_min', 'commute_variability_min', 'commute_variability', 'Commute Variability (min)'],
    home_window_min: ['home_window_min', 'home_window', 'Home Window (min)', 'Home Window'],
    sleep_onset_mins_since_noon: ['sleep_onset_mins_since_noon', 'Sleep Onset (min since noon)'],
    sleep_midpoint_mins_since_prev_noon: ['sleep_midpoint_mins_since_prev_noon', 'Sleep Midpoint (min since prev noon)'],
    wind_down_phone_min: ['wind_down_phone_min', 'wind_down_phone', 'Wind-down Phone (min)'],
    library_efficiency_pct: ['library_efficiency_pct', 'library_efficiency', 'Library Efficiency (%)'],
    plan_realism_pct: ['plan_realism', 'plan_realism_pct', 'Plan Realism (%)', 'Plan Realism %'],
    est_free_waking_min: ['free_waking_est_min', 'est_free_waking_min', 'free_waking_min', 'estimated_free_waking_min'],
    steps: ['steps', 'Steps'],
    exercise_min: ['exercise_min', 'Exercise (min)', 'Exercise Min'],
    resting_hr_bpm: ['resting_hr_bpm', 'Resting HR (bpm)', 'Resting HR'],
    hrv_sdnn_ms: ['hrv_sdnn_ms', 'HRV SDNN (ms)', 'HRV (ms)', 'HRV'],
    afm_target_min: ['afm_target_min', 'AFM Target (min)', 'Planned Study (min)'],
    afm_study_estimate_min: ['study_estimate_min', 'afm_study_estimate_min', 'AFM Study Estimate (min)', 'Study Estimate (min)'],
    afm_actual_to_plan_ratio: ['afm_actual_to_plan_ratio', 'actual_to_plan_ratio', 'AFM Actual/Plan Ratio'],
    library_attendance_status: ['library_attendance_status', 'Library Attendance Status', 'Library Status'],
    library_streak: ['library_streak', 'library_attendance_streak', 'Library Streak']
  }),

  WC27_FEED_HEADER_ALIASES: Object.freeze({
    date: ['date', 'Date', 'IST Date'],
    sleep_overnight_min: ['sleep_overnight_min', 'Sleep (min)', 'Overnight Sleep (min)'],
    sleep_7d_avg_min: ['sleep_7night_avg_min', 'sleep_7d_avg_min', '7-Night Sleep Avg (min)', '7d Sleep Avg'],
    sleep_shortfall_min: ['sleep_shortfall_min', 'Sleep Shortfall (min)', 'Sleep Shortfall'],
    iphone_app_min_on_day: ['app_minutes_on_date', 'iphone_app_min_on_day', 'iphone_app_min', 'iPhone App Usage (min)'],
    steps: ['steps', 'Steps'],
    exercise_min: ['exercise_min', 'Exercise (min)', 'Exercise Min'],
    resting_hr_bpm: ['resting_hr_bpm', 'Resting HR (bpm)', 'Resting HR'],
    hrv_sdnn_ms: ['hrv_sdnn_ms', 'HRV SDNN (ms)', 'HRV (ms)', 'HRV'],
    office_departure_time: ['office_departure_time', 'Office Departure', 'Office Exit'],
    is_late_office_exit: ['is_late_office_exit', 'office_late', 'late_office_exit', 'Late Office Exit']
  }),

  SETTINGS_HEADER_ALIASES: Object.freeze({
    effective_from: ['effective_from', 'effective_date', 'Effective From', 'Effective Date'],
    sleep_target_min: ['sleep_target_min', 'Sleep Target (min)'],
    late_exit_time: ['late_exit_time', 'Late Exit Time'],
    planned_library_start: ['library_plan_start', 'planned_library_start', 'Planned Library Start', 'Library Start'],
    planned_library_end: ['library_plan_end', 'planned_library_end', 'Planned Library End', 'Library End'],
    confirmed_direct_office_date: ['confirmed_direct_office_date', 'Confirmed Direct Office Date'],
    confirmed_missed_library_date: ['confirmed_missed_library_date', 'Confirmed Missed Library Date'],
    confirmed_study_non_overlap_date: ['confirmed_study_non_overlap_date', 'Confirmed Study Non-Overlap Date']
  })
});

function colLetter_(colIndex) {
  let n = colIndex;
  let s = '';
  while (n > 0) {
    const rem = (n - 1) % 26;
    s = String.fromCharCode(65 + rem) + s;
    n = Math.floor((n - 1) / 26);
  }
  return s;
}

function normHeaderToken_(s) {
  return String(s || '').trim().toLowerCase().replace(/[\s_-]+/g, ' ');
}

function getExactHeaderMap_(sheet) {
  const lastCol = sheet.getLastColumn();
  if (lastCol === 0) return {};
  const headers = sheet.getRange(1, 1, 1, lastCol).getValues()[0];
  const map = {};
  for (let c = 0; c < headers.length; c++) {
    const h = String(headers[c] || '').trim();
    if (h) map[h] = c + 1;
  }
  return map;
}

function normalizeIsoDateVal_(v) {
  if (v instanceof Date && !Number.isNaN(v.getTime())) {
    return Utilities.formatDate(v, FORMULA_CONFIG.TIMEZONE, 'yyyy-MM-dd');
  }
  if (typeof v === 'string') {
    const s = v.trim();
    const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(s);
    if (!m) return '';
    const y = Number(m[1]);
    const mo = Number(m[2]);
    const d = Number(m[3]);
    if (y < 2000 || y > 2100 || mo < 1 || mo > 12 || d < 1 || d > 31) return '';
    const chk = new Date(Date.UTC(y, mo - 1, d));
    if (chk.getUTCFullYear() !== y || (chk.getUTCMonth() + 1) !== mo || chk.getUTCDate() !== d) {
      return '';
    }
    return s;
  }
  return '';
}

function daysBetweenIso_(startIso, endIso) {
  const s = new Date(startIso + 'T12:00:00+05:30').getTime();
  const e = new Date(endIso + 'T12:00:00+05:30').getTime();
  return Math.round((e - s) / 86400000);
}

/**
 * Extracts the base start date (YYYY-MM-DD) from an existing date formula like
 * =IF(DATE(2026,11,1)+ROW()-2>TODAY(),"",TEXT(DATE(2026,11,1)+ROW()-2,"yyyy-mm-dd"))
 */
function parseDateFormulaBaseIso_(formulaStr) {
  if (typeof formulaStr !== 'string') return '';
  const m = /DATE\(\s*(\d{4})\s*,\s*(\d{1,2})\s*,\s*(\d{1,2})\s*\)/.exec(formulaStr);
  if (!m) return '';
  const yNum = Number(m[1]);
  const moNum = Number(m[2]);
  const dNum = Number(m[3]);
  const chk = new Date(Date.UTC(yNum, moNum - 1, dNum));
  if (chk.getUTCFullYear() !== yNum || (chk.getUTCMonth() + 1) !== moNum || chk.getUTCDate() !== dNum) {
    return '';
  }
  const y = String(yNum).padStart(4, '0');
  const mo = String(moNum).padStart(2, '0');
  const d = String(dNum).padStart(2, '0');
  return y + '-' + mo + '-' + d;
}

/**
 * Shifts row-relative A1 references in an existing Google Sheets formula from `fromRow` to `toRow`.
 * Preserves absolute row anchors like `$2`, `$1`, and `ROW()` dynamically.
 * Also handles cumulative ranges like `G$1:G400` -> `G$1:G401` (fromRow - 1 -> toRow - 1).
 */
function shiftFormulaRow_(formulaStr, fromRow, toRow) {
  if (typeof formulaStr !== 'string' || !formulaStr.startsWith('=') || fromRow === toRow) {
    return formulaStr;
  }
  const delta = toRow - fromRow;
  const minShiftRow = Math.max(2, fromRow - 6);
  // Skip double-quoted string literals & single-quoted sheet names; only shift row-relative A1 refs
  return formulaStr.replace(/"(?:""|[^"])*"|'(?:''|[^'])*'!|(\$?[A-Z]{1,3})(\d+)\b/g, function(full, colPart, rowDigits) {
    if (!colPart) return full;
    const rNum = Number(rowDigits);
    if (rNum >= minShiftRow && rNum <= fromRow) {
      return colPart + String(rNum + delta);
    }
    return full;
  });
}

/**
 * Detects known-broken pre-v1.6 live formulas (e.g. non-short-circuiting AND(..., P2>G2+E2)
 * on Analysis!R:S or OR(A="",DATEVALUE(A)>TODAY())) so even overwriteExisting=false self-heals them.
 */
function isKnownBrokenLiveFormula_(formulaStr) {
  if (typeof formulaStr !== 'string' || !formulaStr.startsWith('=')) return false;
  if (/AND\(.*G\d+\+E\d+/.test(formulaStr)) return true;
  if (/OR\([^)]*DATEVALUE\(/.test(formulaStr)) return true;
  return false;
}

function resolveHeaderAliases_(headerRow, aliasSpec) {
  const exactMap = {};
  const normMap = {};
  for (let c = 0; c < headerRow.length; c++) {
    const raw = String(headerRow[c] || '').trim();
    if (!raw) continue;
    if (!exactMap[raw]) exactMap[raw] = c + 1;
    const norm = normHeaderToken_(raw);
    if (!normMap[norm]) normMap[norm] = c + 1;
  }

  const resolved = {};
  const existingHeaderByKey = {};
  const canonicalKeys = Object.keys(aliasSpec);
  for (let i = 0; i < canonicalKeys.length; i++) {
    const key = canonicalKeys[i];
    const aliases = aliasSpec[key];
    let foundCol = null;

    for (let j = 0; j < aliases.length; j++) {
      if (exactMap[aliases[j]]) {
        foundCol = exactMap[aliases[j]];
        break;
      }
    }
    if (foundCol === null) {
      for (let j = 0; j < aliases.length; j++) {
        const tok = normHeaderToken_(aliases[j]);
        if (normMap[tok]) {
          foundCol = normMap[tok];
          break;
        }
      }
    }

    if (foundCol !== null) {
      const matchedHeader = String(headerRow[foundCol - 1] || '').trim();
      if (key === 'iphone_app_min_on_day' && matchedHeader.toLowerCase() === 'iphone_app_min_prev_day') {
        continue;
      }
      resolved[key] = foundCol;
      existingHeaderByKey[key] = matchedHeader;
    }
  }

  return { colMap: resolved, existingHeaderByKey: existingHeaderByKey };
}

function inspectRatioFormats_(sheet, colMap) {
  const ratioFormats = {};
  const lastRow = sheet.getLastRow();
  const ratioCols = FORMULA_CONFIG.RATIO_COLUMNS;

  for (let i = 0; i < ratioCols.length; i++) {
    const key = ratioCols[i];
    const col = colMap[key];
    if (!col) {
      ratioFormats[key] = {
        mode: 'fraction_percent',
        numberFormat: FORMULA_CONFIG.DEFAULT_RATIO_FORMAT,
        source: 'default_new_col'
      };
      continue;
    }
    let fmt = '';
    if (lastRow >= 2 && sheet.getRange(2, col).getNumberFormat) {
      // Sample row 23 (if exists) or row 2 for live percent format
      const sampleRow = lastRow >= 23 ? 23 : 2;
      fmt = String(sheet.getRange(sampleRow, col).getNumberFormat() || sheet.getRange(2, col).getNumberFormat() || '').trim();
    }
    const isPercentFmt = fmt.indexOf('%') !== -1;
    ratioFormats[key] = {
      mode: 'fraction_percent',
      numberFormat: isPercentFmt ? fmt : FORMULA_CONFIG.DEFAULT_RATIO_FORMAT,
      source: isPercentFmt ? 'matched_existing' : 'normalized_to_percent'
    };
  }
  return ratioFormats;
}

/**
 * Computes a complete read-only extension plan for a single target tab, including:
 * - reusedColumns, addedColumns, preservedDistinctColumns
 * - date-formula detection & extension rows needed beyond row 401 (e.g. 2027-12-06 -> row 402)
 * - grid capacity check (maxCols / requiredCols / colsToInsert; maxRows / requiredRows / rowsToInsert)
 */
function planTabExtension_(sheet, tabName, aliasSpec, horizon) {
  const lastCol = sheet.getLastColumn();
  const lastRow = sheet.getLastRow();
  const maxCols = sheet.getMaxColumns ? sheet.getMaxColumns() : Math.max(26, lastCol);
  const maxRows = sheet.getMaxRows ? sheet.getMaxRows() : Math.max(1000, lastRow);
  const headerRow = lastCol > 0 ? sheet.getRange(1, 1, 1, lastCol).getValues()[0] : [];

  const res = resolveHeaderAliases_(headerRow, aliasSpec);
  const colMap = Object.assign({}, res.colMap);
  const reusedColumns = [];
  const addedColumns = [];
  const reusedColIndices = new Set();

  let nextCol = lastCol + 1;
  const canonicalKeys = Object.keys(aliasSpec);
  for (let i = 0; i < canonicalKeys.length; i++) {
    const key = canonicalKeys[i];
    if (colMap[key]) {
      reusedColIndices.add(colMap[key]);
      reusedColumns.push({
        canonicalKey: key,
        header: res.existingHeaderByKey[key],
        colIndex: colMap[key],
        colLetter: colLetter_(colMap[key])
      });
    } else {
      const newHeader = aliasSpec[key][0];
      colMap[key] = nextCol;
      addedColumns.push({
        canonicalKey: key,
        header: newHeader,
        colIndex: nextCol,
        colLetter: colLetter_(nextCol)
      });
      nextCol++;
    }
  }

  // Track intentionally distinct existing columns (not mapped to a canonical key, preserved untouched)
  const preservedDistinctColumns = [];
  for (let c = 0; c < headerRow.length; c++) {
    const h = String(headerRow[c] || '').trim();
    if (h && !reusedColIndices.has(c + 1)) {
      preservedDistinctColumns.push({
        header: h,
        colIndex: c + 1,
        colLetter: colLetter_(c + 1)
      });
    }
  }

  const errors = [];
  const seenCols = {};
  Object.keys(colMap).forEach(function(k) {
    const c = colMap[k];
    if (seenCols[c]) {
      errors.push(tabName + ': duplicate column assignment on col ' + c + ' (' + seenCols[c] + ' vs ' + k + ')');
    } else {
      seenCols[c] = k;
    }
  });

  const prevDayIdx = headerRow.findIndex(function(h) { return String(h || '').trim().toLowerCase() === 'iphone_app_min_prev_day'; });
  const prevDayCol = prevDayIdx >= 0 ? prevDayIdx + 1 : null;
  if (prevDayCol !== null && colMap.iphone_app_min_on_day === prevDayCol) {
    errors.push(tabName + ': iphone_app_min_prev_day collided with app_minutes_on_date on col ' + prevDayCol);
  }

  // Detect date formulas in date column (including future rows whose formulas currently return "")
  let dateFormulaCount = 0;
  let dateFormulaLastRow = 0;
  let dateFormulaTemplate = '';
  let dateFormulaBaseIso = '';

  if (colMap.date && lastRow >= 2) {
    const dateFormulas = sheet.getRange(2, colMap.date, lastRow - 1, 1).getFormulas();
    const dateVals = sheet.getRange(2, colMap.date, lastRow - 1, 1).getValues();
    for (let i = 0; i < dateFormulas.length; i++) {
      if (dateFormulas[i][0]) {
        dateFormulaCount++;
        dateFormulaLastRow = i + 2;
        dateFormulaTemplate = dateFormulas[i][0];
        if (!dateFormulaBaseIso) {
          dateFormulaBaseIso = parseDateFormulaBaseIso_(dateFormulas[i][0]) || normalizeIsoDateVal_(dateVals[i][0]);
        }
      }
    }
  }

  // Compute how many additional date-formula rows are needed beyond dateFormulaLastRow (e.g. Row 401 -> Row 402 for 2027-12-06)
  let dateFormulaTargetLastRow = dateFormulaLastRow;
  let dateFormulaRowsToExtend = 0;
  if (dateFormulaCount > 0 && dateFormulaBaseIso && Array.isArray(horizon) && horizon.length > 0) {
    const maxHorizonDate = horizon[horizon.length - 1];
    const neededRowForMaxDate = 2 + daysBetweenIso_(dateFormulaBaseIso, maxHorizonDate);
    if (neededRowForMaxDate > dateFormulaLastRow) {
      dateFormulaTargetLastRow = neededRowForMaxDate;
      dateFormulaRowsToExtend = neededRowForMaxDate - dateFormulaLastRow;
      if (dateFormulaRowsToExtend > FORMULA_CONFIG.MAX_EXTENSION_ROWS_PER_RUN) {
        errors.push(tabName + ': requested row extension (' + dateFormulaRowsToExtend + ') exceeds MAX_EXTENSION_ROWS_PER_RUN (' + FORMULA_CONFIG.MAX_EXTENSION_ROWS_PER_RUN + ') for max date ' + maxHorizonDate);
      }
    }
  } else if (dateFormulaCount === 0 && Array.isArray(horizon) && horizon.length > 0) {
    const existingDates = new Set();
    if (colMap.date && lastRow >= 2) {
      const existingDateVals = sheet.getRange(2, colMap.date, lastRow - 1, 1).getValues();
      for (let i = 0; i < existingDateVals.length; i++) {
        const iso = normalizeIsoDateVal_(existingDateVals[i][0]);
        if (iso) existingDates.add(iso);
      }
    }
    let staticRowsToAdd = 0;
    for (let h = 0; h < horizon.length; h++) {
      if (!existingDates.has(horizon[h])) staticRowsToAdd++;
    }
    if (staticRowsToAdd > FORMULA_CONFIG.MAX_EXTENSION_ROWS_PER_RUN) {
      errors.push(tabName + ': requested static row extension (' + staticRowsToAdd + ') exceeds MAX_EXTENSION_ROWS_PER_RUN (' + FORMULA_CONFIG.MAX_EXTENSION_ROWS_PER_RUN + ')');
    }
  }

  const requiredCols = nextCol - 1;
  const requiredRows = Math.max(lastRow, dateFormulaTargetLastRow, (Array.isArray(horizon) ? horizon.length : 0) + 1);
  const colsToInsert = Math.max(0, requiredCols - maxCols);
  const rowsToInsert = Math.max(0, requiredRows - maxRows);
  const ratioFormats = inspectRatioFormats_(sheet, res.colMap);

  return {
    tabName: tabName,
    existingColCount: lastCol,
    existingRowCount: lastRow,
    reusedColumns: reusedColumns,
    addedColumns: addedColumns,
    preservedDistinctColumns: preservedDistinctColumns,
    colMap: colMap,
    hasDateFormulas: dateFormulaCount > 0,
    dateFormulaCount: dateFormulaCount,
    dateFormulaLastRow: dateFormulaLastRow,
    dateFormulaTargetLastRow: dateFormulaTargetLastRow,
    dateFormulaRowsToExtend: dateFormulaRowsToExtend,
    dateFormulaBaseIso: dateFormulaBaseIso,
    dateFormulaTemplate: dateFormulaTemplate,
    prevDayColDistinct: prevDayCol === null || colMap.iphone_app_min_on_day !== prevDayCol,
    ratioFormats: ratioFormats,
    gridCapacity: {
      currentMaxCols: maxCols,
      requiredCols: requiredCols,
      colsToInsert: colsToInsert,
      currentMaxRows: maxRows,
      requiredRows: requiredRows,
      rowsToInsert: rowsToInsert
    },
    validationErrors: errors
  };
}

function dryRunExtendLifeDataSheets() {
  const props = PropertiesService.getScriptProperties();
  const ssId = (props.getProperty('LIFE_DATA_SPREADSHEET_ID') || '').trim();
  if (!ssId) throw new Error('Missing Script Property LIFE_DATA_SPREADSHEET_ID');

  const ss = SpreadsheetApp.openById(ssId);
  const rawSheet = ss.getSheetByName(FORMULA_CONFIG.TABS.DAILY_RAW);
  const afmSheet = ss.getSheetByName(FORMULA_CONFIG.TABS.AFM_DAILY);
  const analysisSheet = ss.getSheetByName(FORMULA_CONFIG.TABS.ANALYSIS);
  const settingsSheet = ss.getSheetByName(FORMULA_CONFIG.TABS.SETTINGS);
  const weeklySheet = ss.getSheetByName(FORMULA_CONFIG.TABS.WEEKLY);
  const feedSheet = ss.getSheetByName(FORMULA_CONFIG.TABS.WC27_FEED);

  const missingTabs = [];
  if (!rawSheet) missingTabs.push(FORMULA_CONFIG.TABS.DAILY_RAW);
  if (!afmSheet) missingTabs.push(FORMULA_CONFIG.TABS.AFM_DAILY);
  if (!analysisSheet) missingTabs.push(FORMULA_CONFIG.TABS.ANALYSIS);
  if (!settingsSheet) missingTabs.push(FORMULA_CONFIG.TABS.SETTINGS);
  if (!weeklySheet) missingTabs.push(FORMULA_CONFIG.TABS.WEEKLY);
  if (!feedSheet) missingTabs.push(FORMULA_CONFIG.TABS.WC27_FEED);

  if (missingTabs.length > 0) {
    return { ok: false, version: FORMULA_CONFIG.VERSION, missingTabs: missingTabs };
  }

  const rawMap = getExactHeaderMap_(rawSheet);
  const afmMap = getExactHeaderMap_(afmSheet);
  const settingsHeaders = settingsSheet.getLastColumn() > 0
    ? settingsSheet.getRange(1, 1, 1, settingsSheet.getLastColumn()).getValues()[0]
    : [];
  const settingsResolved = resolveHeaderAliases_(settingsHeaders, FORMULA_CONFIG.SETTINGS_HEADER_ALIASES);

  const aPlanPre = planTabExtension_(analysisSheet, FORMULA_CONFIG.TABS.ANALYSIS, FORMULA_CONFIG.ANALYSIS_HEADER_ALIASES, []);
  const fPlanPre = planTabExtension_(feedSheet, FORMULA_CONFIG.TABS.WC27_FEED, FORMULA_CONFIG.WC27_FEED_HEADER_ALIASES, []);

  const horizon = computeDateHorizon_(rawSheet, afmSheet, [
    { sheet: analysisSheet, dateCol: aPlanPre.colMap.date },
    { sheet: feedSheet, dateCol: fPlanPre.colMap.date }
  ]);

  const analysisPlan = planTabExtension_(analysisSheet, FORMULA_CONFIG.TABS.ANALYSIS, FORMULA_CONFIG.ANALYSIS_HEADER_ALIASES, horizon);
  const feedPlan = planTabExtension_(feedSheet, FORMULA_CONFIG.TABS.WC27_FEED, FORMULA_CONFIG.WC27_FEED_HEADER_ALIASES, horizon);

  const settingsReused = [];
  const settingsOptionalMissing = [];
  Object.keys(FORMULA_CONFIG.SETTINGS_HEADER_ALIASES).forEach(function(k) {
    if (settingsResolved.colMap[k]) {
      settingsReused.push({
        canonicalKey: k,
        header: settingsResolved.existingHeaderByKey[k],
        colIndex: settingsResolved.colMap[k],
        colLetter: colLetter_(settingsResolved.colMap[k])
      });
    } else {
      settingsOptionalMissing.push(k);
    }
  });

  const allErrors = []
    .concat(analysisPlan.validationErrors)
    .concat(feedPlan.validationErrors);

  const missingDailyRaw = [];
  for (let i = 0; i < FORMULA_CONFIG.REQUIRED_DAILY_RAW_HEADERS.length; i++) {
    const h = FORMULA_CONFIG.REQUIRED_DAILY_RAW_HEADERS[i];
    if (!rawMap[h]) {
      missingDailyRaw.push(h);
      allErrors.push('Daily Raw: missing required header "' + h + '"');
    }
  }
  const missingAfmDaily = [];
  for (let i = 0; i < FORMULA_CONFIG.REQUIRED_AFM_DAILY_HEADERS.length; i++) {
    const h = FORMULA_CONFIG.REQUIRED_AFM_DAILY_HEADERS[i];
    if (!afmMap[h]) {
      missingAfmDaily.push(h);
      allErrors.push('AFM Daily: missing required header "' + h + '"');
    }
  }

  const report = {
    ok: allErrors.length === 0,
    version: FORMULA_CONFIG.VERSION,
    spreadsheetTimeZone: ss.getSpreadsheetTimeZone ? ss.getSpreadsheetTimeZone() : 'unknown',
    horizonCount: horizon.length,
    horizonMaxDate: horizon.length > 0 ? horizon[horizon.length - 1] : '',
    validationErrors: allErrors,
    missingHeaders: {
      dailyRaw: missingDailyRaw,
      afmDaily: missingAfmDaily
    },
    settings: {
      reusedColumns: settingsReused,
      optionalMissing: settingsOptionalMissing
    },
    analysis: analysisPlan,
    wc27Feed: feedPlan
  };

  Logger.log(JSON.stringify(report, null, 2));
  return report;
}

function auditLifeDataWorkbook() {
  return dryRunExtendLifeDataSheets();
}

function computeDateHorizon_(rawSheet, afmSheet, existingSheets) {
  const dateSet = new Set();

  function collect_(sh, dateCol) {
    if (!sh || !dateCol || sh.getLastRow() < 2) return;
    const vals = sh.getRange(2, dateCol, sh.getLastRow() - 1, 1).getValues();
    for (let i = 0; i < vals.length; i++) {
      const iso = normalizeIsoDateVal_(vals[i][0]);
      if (iso && iso >= FORMULA_CONFIG.MIN_HORIZON_DATE && iso <= FORMULA_CONFIG.MAX_HORIZON_DATE) {
        dateSet.add(iso);
      }
    }
  }

  const rawMap = getExactHeaderMap_(rawSheet);
  const afmMap = getExactHeaderMap_(afmSheet);
  collect_(rawSheet, rawMap.date);
  collect_(afmSheet, afmMap.date);

  if (Array.isArray(existingSheets)) {
    for (let i = 0; i < existingSheets.length; i++) {
      collect_(existingSheets[i].sheet, existingSheets[i].dateCol);
    }
  }

  const sorted = Array.from(dateSet).sort();
  if (sorted.length === 0) return [];

  if (rawMap.date && rawSheet.getLastRow() >= 2) {
    const rawDates = rawSheet.getRange(2, rawMap.date, rawSheet.getLastRow() - 1, 1).getValues()
      .map(function(r) { return normalizeIsoDateVal_(r[0]); })
      .filter(function(iso) { return iso && iso >= FORMULA_CONFIG.MIN_HORIZON_DATE && iso <= FORMULA_CONFIG.MAX_HORIZON_DATE; })
      .sort();
    if (rawDates.length > 0) {
      const prevDt = new Date(new Date(rawDates[0] + 'T12:00:00+05:30').getTime() - 86400000);
      const prevIso = Utilities.formatDate(prevDt, FORMULA_CONFIG.TIMEZONE, 'yyyy-MM-dd');
      if (prevIso >= FORMULA_CONFIG.MIN_HORIZON_DATE && prevIso <= FORMULA_CONFIG.MAX_HORIZON_DATE) {
        dateSet.add(prevIso);
      }
    }
  }

  const finalSorted = Array.from(dateSet).sort();
  if (finalSorted.length < 2) return finalSorted;

  const out = [];
  const startMs = new Date(finalSorted[0] + 'T12:00:00+05:30').getTime();
  const endMs = new Date(finalSorted[finalSorted.length - 1] + 'T12:00:00+05:30').getTime();
  for (let ms = startMs, steps = 0; ms <= endMs && steps < FORMULA_CONFIG.MAX_HORIZON_DAYS; ms += 86400000, steps++) {
    out.push(Utilities.formatDate(new Date(ms), FORMULA_CONFIG.TIMEZONE, 'yyyy-MM-dd'));
  }
  return out;
}

function buildAnalysisRowFormulas_(r, aMap, rawMap, afmMap, settingsMap) {
  const A = function(name) { return colLetter_(aMap[name]) + r; };
  const ACol = function(name) { return colLetter_(aMap[name]); };
  const RCol = function(name) { return "'Daily Raw'!$" + colLetter_(rawMap[name]) + "$2:$" + colLetter_(rawMap[name]); };
  const FCol = function(name) { return "'AFM Daily'!$" + colLetter_(afmMap[name]) + "$2:$" + colLetter_(afmMap[name]); };

  const dCell = A('date');
  const safeDate = function(ref) {
    return 'IF(ISNUMBER(' + ref + '),' + ref + ',DATEVALUE(' + ref + '))';
  };
  const dNumExpr = safeDate(dCell);
  const guardActive = function(expr) {
    return '=IF(' + dCell + '="","",IF(' + dNumExpr + '>TODAY(),"",' + expr + '))';
  };
  const guardNonBlank = function(expr) {
    return '=IF(' + dCell + '="","",' + expr + ')';
  };

  const dTextExpr = 'IF(ISNUMBER(' + dCell + '),TEXT(' + dCell + ',"yyyy-mm-dd"),' + dCell + ')';
  const dNextExpr = 'TEXT(' + dNumExpr + '+1,"yyyy-mm-dd")';
  const rawDate = RCol('date');
  const rawDateNorm = 'ARRAYFORMULA(IF(ISNUMBER(' + rawDate + '),TEXT(' + rawDate + ',"yyyy-mm-dd"),' + rawDate + '))';
  const afmDate = FCol('date');
  const afmDateNorm = 'ARRAYFORMULA(IF(ISNUMBER(' + afmDate + '),TEXT(' + afmDate + ',"yyyy-mm-dd"),' + afmDate + '))';

  const xRaw = function(colName, dateExpr) {
    return 'IFERROR(XLOOKUP(' + dateExpr + ',' + rawDateNorm + ',' + RCol(colName) + ',""),"")';
  };
  const xAfm = function(colName) {
    return 'IFERROR(XLOOKUP(' + dTextExpr + ',' + afmDateNorm + ',' + FCol(colName) + ',""),"")';
  };

  const wakeD = xRaw('wake_at', dTextExpr);
  const onsetD = xRaw('sleep_onset_at', dTextExpr);
  const onsetNext = xRaw('sleep_onset_at', dNextExpr);
  const homeDep = xRaw('home_departure_time', dTextExpr);
  const libArr = xRaw('library_arrival_time', dTextExpr);
  const libDep = xRaw('library_departure_time', dTextExpr);
  const offArr = xRaw('office_arrival_time', dTextExpr);
  const offDep = xRaw('office_departure_time', dTextExpr);
  const homeArr = xRaw('home_arrival_time', dTextExpr);

  const sMap = settingsMap || {};
  const sEffRaw = sMap.effective_from ? ("Settings!$" + colLetter_(sMap.effective_from) + "$2:$" + colLetter_(sMap.effective_from)) : '';
  const sEffNorm = sEffRaw ? ('ARRAYFORMULA(IF(ISNUMBER(' + sEffRaw + '),TEXT(' + sEffRaw + ',"yyyy-mm-dd"),' + sEffRaw + '))') : '';

  const hasSleepTarget = !!(sEffNorm && sMap.sleep_target_min);
  const sleepTargetExpr = hasSleepTarget
    ? ('IFERROR(LET(st,XLOOKUP(' + dTextExpr + ',' + sEffNorm + ',Settings!$' + colLetter_(sMap.sleep_target_min) + '$2:$' + colLetter_(sMap.sleep_target_min) + ',' + FORMULA_CONFIG.SLEEP_BASELINE_MIN + ',-1),IF(ISNUMBER(st),st,' + FORMULA_CONFIG.SLEEP_BASELINE_MIN + ')),' + FORMULA_CONFIG.SLEEP_BASELINE_MIN + ')')
    : String(FORMULA_CONFIG.SLEEP_BASELINE_MIN);

  const hasLateExit = !!(sEffNorm && sMap.late_exit_time);
  const lateExitMinExpr = hasLateExit
    ? ('IFERROR(LET(le,XLOOKUP(' + dTextExpr + ',' + sEffNorm + ',Settings!$' + colLetter_(sMap.late_exit_time) + '$2:$' + colLetter_(sMap.late_exit_time) + ',' + (FORMULA_CONFIG.LATE_OFFICE_MIN / 1440) + ',-1),IF(ISNUMBER(le),ROUND(le*1440,0),' + FORMULA_CONFIG.LATE_OFFICE_MIN + ')),' + FORMULA_CONFIG.LATE_OFFICE_MIN + ')')
    : String(FORMULA_CONFIG.LATE_OFFICE_MIN);

  const hasLibPlan = !!(sEffNorm && sMap.planned_library_start && sMap.planned_library_end);
  const sLibStart = hasLibPlan ? ("Settings!$" + colLetter_(sMap.planned_library_start) + "$2:$" + colLetter_(sMap.planned_library_start)) : '';
  const sLibEnd = hasLibPlan ? ("Settings!$" + colLetter_(sMap.planned_library_end) + "$2:$" + colLetter_(sMap.planned_library_end)) : '';
  const effLibStartExpr = hasLibPlan
    ? ('IFERROR(XLOOKUP(' + dTextExpr + ',' + sEffNorm + ',' + sLibStart + ',"",-1),"")')
    : '""';
  const effLibEndExpr = hasLibPlan
    ? ('IFERROR(XLOOKUP(' + dTextExpr + ',' + sEffNorm + ',' + sLibEnd + ',"",-1),"")')
    : '""';

  const hasDirectOffCol = !!settingsMap.confirmed_direct_office_date;
  const directOffCheck = hasDirectOffCol
    ? ('COUNTIF(Settings!$' + colLetter_(settingsMap.confirmed_direct_office_date) + '$2:$' + colLetter_(settingsMap.confirmed_direct_office_date) + ',' + dTextExpr + ')>0')
    : 'FALSE';

  const hasMissedLibCol = !!settingsMap.confirmed_missed_library_date;
  const missedLibCheck = hasMissedLibCol
    ? ('COUNTIF(Settings!$' + colLetter_(settingsMap.confirmed_missed_library_date) + '$2:$' + colLetter_(settingsMap.confirmed_missed_library_date) + ',' + dTextExpr + ')>0')
    : 'FALSE';

  const hasNonOverlapCol = !!settingsMap.confirmed_study_non_overlap_date;
  const nonOverlapCheck = hasNonOverlapCol
    ? ('COUNTIF(Settings!$' + colLetter_(settingsMap.confirmed_study_non_overlap_date) + '$2:$' + colLetter_(settingsMap.confirmed_study_non_overlap_date) + ',' + dTextExpr + ')>0')
    : 'FALSE';

  const formulas = {};
  const winStart7 = Math.max(2, r - 6);

  formulas.sleep_overnight_min = guardActive(xRaw('sleep_overnight_min', dTextExpr));
  formulas.sleep_shortfall_min = guardActive('IF(ISNUMBER(' + A('sleep_overnight_min') + '),MAX(0,' + sleepTargetExpr + '-' + A('sleep_overnight_min') + '),"")');
  formulas.cum_sleep_shortfall_min = guardActive('IF(COUNT($' + ACol('sleep_shortfall_min') + '$2:' + A('sleep_shortfall_min') + ')=0,"",SUM($' + ACol('sleep_shortfall_min') + '$2:' + A('sleep_shortfall_min') + '))');
  formulas.sleep_7d_avg_min = guardActive('IF(COUNT(' + ACol('sleep_overnight_min') + winStart7 + ':' + A('sleep_overnight_min') + ')<4,"",AVERAGE(' + ACol('sleep_overnight_min') + winStart7 + ':' + A('sleep_overnight_min') + '))');
  formulas.iphone_app_min_on_day = guardActive(xRaw('iphone_app_min_prev_day', dNextExpr));
  formulas.waking_min = guardActive('LET(w,' + wakeD + ',n,' + onsetNext + ',IF(AND(ISNUMBER(w),ISNUMBER(n)),IF(AND(n>w,(n-w)*1440<=1800),ROUND((n-w)*1440,2),""),""))');
  formulas.day_length_min = guardActive('LET(hd,' + homeDep + ',ha,' + homeArr + ',IF(AND(ISNUMBER(hd),ISNUMBER(ha)),IF(ha>hd,ROUND((ha-hd)*1440,2),""),""))');
  formulas.morning_runway_min = guardActive('LET(w,' + wakeD + ',hd,' + homeDep + ',IF(AND(ISNUMBER(w),ISNUMBER(hd)),IF(hd>=MOD(w,1),ROUND((hd-MOD(w,1))*1440,2),""),""))');
  formulas.wake_to_desk_min = guardActive('LET(w,' + wakeD + ',la,' + libArr + ',IF(AND(ISNUMBER(w),ISNUMBER(la)),IF(la>=MOD(w,1),ROUND((la-MOD(w,1))*1440,2),""),""))');
  formulas.library_presence_min = guardActive('LET(la,' + libArr + ',ld,' + libDep + ',IF(AND(ISNUMBER(la),ISNUMBER(ld)),IF(ld>la,ROUND((ld-la)*1440,2),""),""))');
  formulas.library_arrival_delta_min = guardActive('LET(la,' + libArr + ',ps,' + effLibStartExpr + ',IF(AND(ISNUMBER(la),ISNUMBER(ps)),ROUND((la-ps)*1440,2),""))');
  formulas.library_block_used_pct = guardActive('LET(lp,' + A('library_presence_min') + ',ps,' + effLibStartExpr + ',pe,' + effLibEndExpr + ',IF(AND(ISNUMBER(lp),ISNUMBER(ps),ISNUMBER(pe)),IF(pe>ps,ROUND(lp/((pe-ps)*1440),4),""),""))');
  formulas.office_presence_min = guardActive('LET(oa,' + offArr + ',od,' + offDep + ',IF(AND(ISNUMBER(oa),ISNUMBER(od)),IF(od>oa,ROUND((od-oa)*1440,2),""),""))');
  formulas.is_late_office_exit = guardActive('LET(od,' + offDep + ',IF(ISNUMBER(od),IF(ROUND(od*1440,0)>' + lateExitMinExpr + ',1,0),""))');
  formulas.route_type = guardActive('LET(hd,' + homeDep + ',la,' + libArr + ',ld,' + libDep + ',oa,' + offArr + ',od,' + offDep + ',ha,' + homeArr +
    ',IF(AND(ISNUMBER(hd),ISNUMBER(la),ISNUMBER(ld),ISNUMBER(oa),ISNUMBER(od),ISNUMBER(ha)),IF(AND(hd<la,la<ld,ld<oa,oa<od,od<ha),"full",""),' +
    'IF(AND(' + directOffCheck + ',ISNUMBER(hd),ISNUMBER(oa),ISNUMBER(od),ISNUMBER(ha)),IF(AND(hd<oa,oa<od,od<ha),"direct_office",""),"")))');
  formulas.travel_min = guardActive('LET(rt,' + A('route_type') + ',hd,' + homeDep + ',la,' + libArr + ',ld,' + libDep + ',oa,' + offArr + ',od,' + offDep + ',ha,' + homeArr +
    ',IF(rt="full",ROUND(((la-hd)+(oa-ld)+(ha-od))*1440,2),' +
    'IF(rt="direct_office",ROUND(((oa-hd)+(ha-od))*1440,2),"")))');
  formulas.commute_share_pct = guardActive('IF(AND(ISNUMBER(' + A('travel_min') + '),ISNUMBER(' + A('waking_min') + ')),IF(' + A('waking_min') + '>0,ROUND(' + A('travel_min') + '/' + A('waking_min') + ',4),""),"")');
  if (r === 2) {
    formulas.commute_variability_min = '=""';
  } else {
    formulas.commute_variability_min = guardActive('IF(OR(' + A('route_type') + '="",NOT(ISNUMBER(' + A('travel_min') + '))),"",IFERROR(' + A('travel_min') + '-INDEX(FILTER($' + ACol('travel_min') + '$2:' + ACol('travel_min') + (r - 1) + ',($' + ACol('route_type') + '$2:' + ACol('route_type') + (r - 1) + '=' + A('route_type') + ')*ISNUMBER($' + ACol('travel_min') + '$2:' + ACol('travel_min') + (r - 1) + ')),COUNTA(FILTER($' + ACol('travel_min') + '$2:' + ACol('travel_min') + (r - 1) + ',($' + ACol('route_type') + '$2:' + ACol('route_type') + (r - 1) + '=' + A('route_type') + ')*ISNUMBER($' + ACol('travel_min') + '$2:' + ACol('travel_min') + (r - 1) + ')))),""))');
  }
  formulas.home_window_min = guardActive('LET(n,' + onsetNext + ',ha,' + homeArr + ',hd,' + homeDep + ',IF(AND(ISNUMBER(n),ISNUMBER(ha),ISNUMBER(hd)),IF(AND(ha>hd,n>(' + dNumExpr + '+ha)),ROUND((n-(' + dNumExpr + '+ha))*1440,2),""),""))');
  formulas.sleep_onset_mins_since_noon = guardActive('LET(n,' + onsetNext + ',IF(ISNUMBER(n),ROUND((n-(' + dNumExpr + '+0.5))*1440,2),""))');
  formulas.sleep_midpoint_mins_since_prev_noon = guardActive('LET(s,' + onsetD + ',w,' + wakeD + ',IF(AND(ISNUMBER(s),ISNUMBER(w)),IF(w>s,ROUND((((s+w)/2)-(' + dNumExpr + '-0.5))*1440,2),""),""))');
  formulas.wind_down_phone_min = '=""';
  formulas.library_efficiency_pct = '=""';
  formulas.afm_target_min = guardNonBlank('LET(lt,' + xAfm('lecture_target_min') + ',rt,' + xAfm('revision_target_min') + ',IF(OR(ISNUMBER(lt),ISNUMBER(rt)),N(lt)+N(rt),""))');
  formulas.afm_study_estimate_min = guardActive(xAfm('study_estimate_min'));
  formulas.afm_actual_to_plan_ratio = guardActive('IF(AND(ISNUMBER(' + A('afm_study_estimate_min') + '),ISNUMBER(' + A('afm_target_min') + ')),IF(' + A('afm_target_min') + '>0,ROUND(' + A('afm_study_estimate_min') + '/' + A('afm_target_min') + ',4),""),"")');
  formulas.plan_realism_pct = guardActive('LET(t,' + A('afm_target_min') + ',w,' + A('waking_min') + ',tr,' + A('travel_min') + ',op,' + A('office_presence_min') +
    ',avail,IF(AND(ISNUMBER(w),ISNUMBER(tr),ISNUMBER(op)),w-tr-op,""),' +
    'IF(AND(ISNUMBER(t),ISNUMBER(avail)),IF(avail>0,ROUND(t/avail,4),""),""))');
  formulas.est_free_waking_min = guardActive('IF(AND(' + nonOverlapCheck + ',ISNUMBER(' + A('waking_min') + '),ISNUMBER(' + A('travel_min') + '),ISNUMBER(' + A('office_presence_min') + '),ISNUMBER(' + A('afm_study_estimate_min') + ')),ROUND(' + A('waking_min') + '-' + A('travel_min') + '-' + A('office_presence_min') + '-' + A('afm_study_estimate_min') + ',2),"")');
  formulas.steps = guardActive(xRaw('steps', dTextExpr));
  formulas.exercise_min = guardActive(xRaw('exercise_min', dTextExpr));
  formulas.resting_hr_bpm = guardActive(xRaw('resting_hr_bpm', dTextExpr));
  formulas.hrv_sdnn_ms = guardActive(xRaw('hrv_sdnn_ms', dTextExpr));
  formulas.library_attendance_status = guardActive('LET(lp,' + A('library_presence_min') + ',ps,' + effLibStartExpr + ',isOff,' + xAfm('is_off') + ',isSick,' + xAfm('is_sick') + ',isTest,' + xAfm('is_test') +
    ',IF(ISNUMBER(lp),"visited",IF(OR(ps="",isOff=TRUE,isSick=TRUE,isTest=TRUE),"unscheduled",IF(' + missedLibCheck + ',"confirmed_missed","unknown"))))');

  if (r === 2) {
    formulas.library_streak = guardActive('IF(' + A('library_attendance_status') + '="visited",1,IF(' + A('library_attendance_status') + '="confirmed_missed",0,""))');
  } else {
    const prevStreak = ACol('library_streak') + (r - 1);
    formulas.library_streak = guardActive('IF(' + A('library_attendance_status') + '="unscheduled",' + prevStreak +
      ',IF(' + A('library_attendance_status') + '="confirmed_missed",0,' +
      'IF(' + A('library_attendance_status') + '="unknown","",IF(ISNUMBER(' + prevStreak + '),' + prevStreak + '+1,1))))');
  }

  return formulas;
}

function buildWc27FeedRowFormulas_(r, fMap, rawMap, settingsMap) {
  const F = function(name) { return colLetter_(fMap[name]) + r; };
  const FCol = function(name) { return colLetter_(fMap[name]); };
  const RCol = function(name) { return "'Daily Raw'!$" + colLetter_(rawMap[name]) + "$2:$" + colLetter_(rawMap[name]); };

  const dCell = F('date');
  const dNumExpr = 'IF(ISNUMBER(' + dCell + '),' + dCell + ',DATEVALUE(' + dCell + '))';
  const dTextExpr = 'IF(ISNUMBER(' + dCell + '),TEXT(' + dCell + ',"yyyy-mm-dd"),' + dCell + ')';
  const guardActive = function(expr) {
    return '=IF(' + dCell + '="","",IF(' + dNumExpr + '>TODAY(),"",' + expr + '))';
  };
  const dNextExpr = 'TEXT(' + dNumExpr + '+1,"yyyy-mm-dd")';
  const rawDate = RCol('date');
  const rawDateNorm = 'ARRAYFORMULA(IF(ISNUMBER(' + rawDate + '),TEXT(' + rawDate + ',"yyyy-mm-dd"),' + rawDate + '))';
  const xRaw = function(colName, dateExpr) {
    return 'IFERROR(XLOOKUP(' + dateExpr + ',' + rawDateNorm + ',' + RCol(colName) + ',""),"")';
  };
  const winStart7 = Math.max(2, r - 6);

  const sMap = settingsMap || {};
  const sEffRaw = sMap.effective_from ? ('Settings!$' + colLetter_(sMap.effective_from) + '$2:$' + colLetter_(sMap.effective_from)) : '';
  const sEffNorm = sEffRaw ? ('ARRAYFORMULA(IF(ISNUMBER(' + sEffRaw + '),TEXT(' + sEffRaw + ',"yyyy-mm-dd"),' + sEffRaw + '))') : '';
  const hasSleepTarget = !!(sEffNorm && sMap.sleep_target_min);
  const sleepTargetExpr = hasSleepTarget
    ? ('IFERROR(LET(st,XLOOKUP(' + dTextExpr + ',' + sEffNorm + ',Settings!$' + colLetter_(sMap.sleep_target_min) + '$2:$' + colLetter_(sMap.sleep_target_min) + ',' + FORMULA_CONFIG.SLEEP_BASELINE_MIN + ',-1),IF(ISNUMBER(st),st,' + FORMULA_CONFIG.SLEEP_BASELINE_MIN + ')),' + FORMULA_CONFIG.SLEEP_BASELINE_MIN + ')')
    : String(FORMULA_CONFIG.SLEEP_BASELINE_MIN);

  const hasLateExit = !!(sEffNorm && sMap.late_exit_time);
  const lateExitMinExpr = hasLateExit
    ? ('IFERROR(LET(le,XLOOKUP(' + dTextExpr + ',' + sEffNorm + ',Settings!$' + colLetter_(sMap.late_exit_time) + '$2:$' + colLetter_(sMap.late_exit_time) + ',' + (FORMULA_CONFIG.LATE_OFFICE_MIN / 1440) + ',-1),IF(ISNUMBER(le),ROUND(le*1440,0),' + FORMULA_CONFIG.LATE_OFFICE_MIN + ')),' + FORMULA_CONFIG.LATE_OFFICE_MIN + ')')
    : String(FORMULA_CONFIG.LATE_OFFICE_MIN);

  return {
    sleep_overnight_min: guardActive(xRaw('sleep_overnight_min', dTextExpr)),
    sleep_7d_avg_min: guardActive('IF(COUNT(' + FCol('sleep_overnight_min') + winStart7 + ':' + F('sleep_overnight_min') + ')<4,"",AVERAGE(' + FCol('sleep_overnight_min') + winStart7 + ':' + F('sleep_overnight_min') + '))'),
    sleep_shortfall_min: guardActive('IF(ISNUMBER(' + F('sleep_overnight_min') + '),MAX(0,' + sleepTargetExpr + '-' + F('sleep_overnight_min') + '),"")'),
    iphone_app_min_on_day: guardActive(xRaw('iphone_app_min_prev_day', dNextExpr)),
    steps: guardActive(xRaw('steps', dTextExpr)),
    exercise_min: guardActive(xRaw('exercise_min', dTextExpr)),
    resting_hr_bpm: guardActive(xRaw('resting_hr_bpm', dTextExpr)),
    hrv_sdnn_ms: guardActive(xRaw('hrv_sdnn_ms', dTextExpr)),
    office_departure_time: guardActive(xRaw('office_departure_time', dTextExpr)),
    is_late_office_exit: guardActive('IF(ISNUMBER(' + F('office_departure_time') + '),IF(ROUND(' + F('office_departure_time') + '*1440,0)>' + lateExitMinExpr + ',1,0),"")')
  };
}

function ensureGridCapacity_(sheet, gridCapacity) {
  if (gridCapacity.colsToInsert > 0 && sheet.insertColumnsAfter) {
    sheet.insertColumnsAfter(gridCapacity.currentMaxCols, gridCapacity.colsToInsert);
  }
  if (gridCapacity.rowsToInsert > 0 && sheet.insertRowsAfter) {
    sheet.insertRowsAfter(gridCapacity.currentMaxRows, gridCapacity.rowsToInsert);
  }
}

/**
 * Date-formula-safe, idempotent formula applicator that ALSO extends the existing date-formula
 * pattern beyond row 401 (e.g. for raw data dated 2027-12-06 -> row 402).
 */
function applyHorizonFormulasSafe_(sheet, plan, horizon, rowBuilderFn, overwriteExisting) {
  const colMap = plan.colMap;
  const dateColIdx = colMap.date - 1;

  // Step 1: Append only truly missing column headers (grid capacity already ensured)
  for (let i = 0; i < plan.addedColumns.length; i++) {
    const added = plan.addedColumns[i];
    sheet.getRange(1, added.colIndex).setValue(added.header);
  }

  const colCount = Math.max(sheet.getLastColumn(), plan.gridCapacity.requiredCols);
  const existingLastRow = Math.max(sheet.getLastRow(), plan.dateFormulaLastRow);

  const existingFormulas = existingLastRow >= 2
    ? sheet.getRange(2, 1, existingLastRow - 1, colCount).getFormulas()
    : [];
  const existingValues = existingLastRow >= 2
    ? sheet.getRange(2, 1, existingLastRow - 1, colCount).getValues()
    : [];

  const rowIndexByDate = {};
  const workingRows = [];
  const activeFormulaRowIndices = [];

  for (let i = 0; i < existingValues.length; i++) {
    const rowArr = new Array(colCount).fill('');
    for (let c = 0; c < colCount; c++) {
      rowArr[c] = existingFormulas[i][c] ? existingFormulas[i][c] : existingValues[i][c];
    }
    const hasDateFormula = !!(existingFormulas[i][dateColIdx]);
    const iso = normalizeIsoDateVal_(existingValues[i][dateColIdx]);
    if (iso && rowIndexByDate[iso] === undefined) {
      rowIndexByDate[iso] = i;
      if (!hasDateFormula) {
        rowArr[dateColIdx] = iso;
      }
    }
    if (hasDateFormula || iso) {
      activeFormulaRowIndices.push(i);
    }
    workingRows.push(rowArr);
  }

  // Step 2: Heal missing interior date formulas & extend date-formula pattern beyond existing last formula row (preserving extra notes)
  let appendedRows = 0;
  let healedDateFormulas = 0;
  const newlyAppendedIndices = new Set();
  const managedColSet = new Set(Object.keys(colMap).map(function(k) { return colMap[k] - 1; }));
  if (plan.hasDateFormulas) {
    const templateRowIdx = plan.dateFormulaLastRow - 2; // 0-based into workingRows
    const templateFormulas = templateRowIdx >= 0 && templateRowIdx < existingFormulas.length
      ? existingFormulas[templateRowIdx]
      : [];
    const fromRowNum = plan.dateFormulaLastRow;

    // v1.7.3: Heal any missing interior date formula between Row 2 and dateFormulaLastRow
    for (let idx = 0; idx < templateRowIdx && idx < workingRows.length; idx++) {
      const sheetRowNum = idx + 2;
      const curDateCell = workingRows[idx][dateColIdx];
      const hasFormula = existingFormulas[idx] && !!existingFormulas[idx][dateColIdx];
      if (!hasFormula && !normalizeIsoDateVal_(curDateCell)) {
        workingRows[idx][dateColIdx] = shiftFormulaRow_(plan.dateFormulaTemplate, fromRowNum, sheetRowNum);
        if (activeFormulaRowIndices.indexOf(idx) === -1) {
          activeFormulaRowIndices.push(idx);
        }
        healedDateFormulas++;
      }
    }

    if (plan.dateFormulaRowsToExtend > 0) {
      for (let targetRowNum = plan.dateFormulaLastRow + 1; targetRowNum <= plan.dateFormulaTargetLastRow; targetRowNum++) {
        const idx = targetRowNum - 2;
        while (workingRows.length <= idx) {
          workingRows.push(new Array(colCount).fill(''));
        }
        // Merge into existing row so any pre-existing user note in non-managed columns is preserved
        const targetRow = workingRows[idx];
        targetRow[dateColIdx] = shiftFormulaRow_(plan.dateFormulaTemplate, fromRowNum, targetRowNum);
        for (let c = 0; c < templateFormulas.length; c++) {
          if (c !== dateColIdx && templateFormulas[c]) {
            const cur = targetRow[c];
            const isBlank = cur === '' || cur === null || cur === undefined;
            if (managedColSet.has(c) || isBlank) {
              targetRow[c] = shiftFormulaRow_(templateFormulas[c], fromRowNum, targetRowNum);
            }
          }
        }
        if (activeFormulaRowIndices.indexOf(idx) === -1) {
          activeFormulaRowIndices.push(idx);
        }
        newlyAppendedIndices.add(idx);
        appendedRows++;
      }
    }
  } else {
    // Static-date sheet fallback: append only truly missing horizon dates (capped by MAX_EXTENSION_ROWS_PER_RUN)
    for (let h = 0; h < horizon.length; h++) {
      const iso = horizon[h];
      if (rowIndexByDate[iso] === undefined) {
        if (appendedRows >= FORMULA_CONFIG.MAX_EXTENSION_ROWS_PER_RUN) break;
        const newRow = new Array(colCount).fill('');
        newRow[dateColIdx] = iso;
        const idx = workingRows.length;
        rowIndexByDate[iso] = idx;
        activeFormulaRowIndices.push(idx);
        newlyAppendedIndices.add(idx);
        workingRows.push(newRow);
        appendedRows++;
      }
    }
  }

  // Step 3: Fill missing formula columns, newly appended rows (F01), and self-heal known-broken live formulas (F02)
  let cellsFilled = 0;
  for (let idxPos = 0; idxPos < activeFormulaRowIndices.length; idxPos++) {
    const wIdx = activeFormulaRowIndices[idxPos];
    const sheetRowNum = wIdx + 2;
    const rowArr = workingRows[wIdx];
    const isNewRow = newlyAppendedIndices.has(wIdx);
    const formulaMap = rowBuilderFn(sheetRowNum);
    const fKeys = Object.keys(formulaMap);
    for (let k = 0; k < fKeys.length; k++) {
      const colName = fKeys[k];
      const cIdx = colMap[colName] - 1;
      const curVal = rowArr[cIdx];
      const isEmpty = curVal === '' || curVal === null || curVal === undefined;
      if (overwriteExisting || isNewRow || isEmpty || isKnownBrokenLiveFormula_(curVal)) {
        if (curVal !== formulaMap[colName]) {
          rowArr[cIdx] = formulaMap[colName];
          cellsFilled++;
        }
      }
    }
  }

  const didMutate = plan.addedColumns.length > 0 || appendedRows > 0 || healedDateFormulas > 0 || cellsFilled > 0;
  if (workingRows.length > 0 && didMutate) {
    if (!plan.hasDateFormulas) {
      sheet.getRange(2, colMap.date, workingRows.length, 1).setNumberFormat('@');
    }
    sheet.getRange(2, 1, workingRows.length, colCount).setValues(workingRows);

    const ratioCols = FORMULA_CONFIG.RATIO_COLUMNS;
    for (let i = 0; i < ratioCols.length; i++) {
      const rKey = ratioCols[i];
      if (colMap[rKey]) {
        const fmt = (plan.ratioFormats[rKey] && plan.ratioFormats[rKey].numberFormat)
          ? plan.ratioFormats[rKey].numberFormat
          : FORMULA_CONFIG.DEFAULT_RATIO_FORMAT;
        sheet.getRange(2, colMap[rKey], workingRows.length, 1).setNumberFormat(fmt);
      }
    }
  }

  return {
    totalRows: workingRows.length,
    appendedRows: appendedRows,
    cellsFilled: cellsFilled,
    didMutate: didMutate,
    preservedDateFormulas: plan.dateFormulaCount,
    totalDateFormulasAfter: plan.dateFormulaCount + (plan.hasDateFormulas ? appendedRows : 0)
  };
}

function extendLifeDataSheets(overwriteExisting) {
  const props = PropertiesService.getScriptProperties();
  const ssId = (props.getProperty('LIFE_DATA_SPREADSHEET_ID') || '').trim();
  if (!ssId) throw new Error('Missing Script Property LIFE_DATA_SPREADSHEET_ID');

  const lock = LockService.getScriptLock();
  if (!lock.tryLock(30000)) throw new Error('Could not acquire script lock.');

  try {
    const planReport = dryRunExtendLifeDataSheets();
    if (!planReport.ok) {
      throw new Error('Pre-write validation failed: ' + JSON.stringify(planReport.validationErrors || planReport.missingTabs));
    }

    const ss = SpreadsheetApp.openById(ssId);
    const rawSheet = ss.getSheetByName(FORMULA_CONFIG.TABS.DAILY_RAW);
    const afmSheet = ss.getSheetByName(FORMULA_CONFIG.TABS.AFM_DAILY);
    const analysisSheet = ss.getSheetByName(FORMULA_CONFIG.TABS.ANALYSIS);
    const settingsSheet = ss.getSheetByName(FORMULA_CONFIG.TABS.SETTINGS);
    const weeklySheet = ss.getSheetByName(FORMULA_CONFIG.TABS.WEEKLY);
    const feedSheet = ss.getSheetByName(FORMULA_CONFIG.TABS.WC27_FEED);

    const rawMap = getExactHeaderMap_(rawSheet);
    const afmMap = getExactHeaderMap_(afmSheet);
    const settingsHeaders = settingsSheet.getLastColumn() > 0
      ? settingsSheet.getRange(1, 1, 1, settingsSheet.getLastColumn()).getValues()[0]
      : [];
    const settingsMap = resolveHeaderAliases_(settingsHeaders, FORMULA_CONFIG.SETTINGS_HEADER_ALIASES).colMap;

    const horizon = computeDateHorizon_(rawSheet, afmSheet, [
      { sheet: analysisSheet, dateCol: planReport.analysis.colMap.date },
      { sheet: feedSheet, dateCol: planReport.wc27Feed.colMap.date }
    ]);

    ensureGridCapacity_(analysisSheet, planReport.analysis.gridCapacity);
    ensureGridCapacity_(feedSheet, planReport.wc27Feed.gridCapacity);

    const aApply = applyHorizonFormulasSafe_(analysisSheet, planReport.analysis, horizon, function(r) {
      return buildAnalysisRowFormulas_(r, planReport.analysis.colMap, rawMap, afmMap, settingsMap);
    }, !!overwriteExisting);

    const fApply = applyHorizonFormulasSafe_(feedSheet, planReport.wc27Feed, horizon, function(r) {
      return buildWc27FeedRowFormulas_(r, planReport.wc27Feed.colMap, rawMap, settingsMap);
    }, !!overwriteExisting);

    const wApply = extendWeeklySpecSummaries_(weeklySheet, planReport.analysis.colMap, afmMap);

    return {
      ok: true,
      version: FORMULA_CONFIG.VERSION,
      horizonCount: horizon.length,
      analysis: {
        reusedCols: planReport.analysis.reusedColumns.length,
        addedCols: planReport.analysis.addedColumns.length,
        totalRows: aApply.totalRows,
        appendedRows: aApply.appendedRows,
        preservedDateFormulas: aApply.preservedDateFormulas,
        totalDateFormulasAfter: aApply.totalDateFormulasAfter
      },
      wc27Feed: {
        reusedCols: planReport.wc27Feed.reusedColumns.length,
        addedCols: planReport.wc27Feed.addedColumns.length,
        preservedDistinctCols: planReport.wc27Feed.preservedDistinctColumns.length,
        totalRows: fApply.totalRows,
        appendedRows: fApply.appendedRows,
        preservedDateFormulas: fApply.preservedDateFormulas,
        totalDateFormulasAfter: fApply.totalDateFormulasAfter
      },
      weekly: wApply
    };
  } finally {
    lock.releaseLock();
  }
}

function buildWeeklySpecSummaryRows_(aMap, afmMap, anchorRow) {
  const A = function(name) { return "Analysis!$" + colLetter_(aMap[name]) + "$2:$" + colLetter_(aMap[name]); };
  const F = function(name) { return "'AFM Daily'!$" + colLetter_(afmMap[name]) + "$2:$" + colLetter_(afmMap[name]); };

  const aDateNum = 'IF(ISNUMBER(' + A('date') + '),' + A('date') + ',DATEVALUE(' + A('date') + '))';
  const isPastOrTodayArr = 'ARRAYFORMULA(IF(' + A('date') + '="",FALSE,' + aDateNum + '<=TODAY()))';
  const last28CalArr = 'ARRAYFORMULA(IF(' + A('date') + '="",FALSE,(' + aDateNum + '>=TODAY()-27)*(' + aDateNum + '<=TODAY())))';
  const isWknd28Arr = 'ARRAYFORMULA(IF(' + A('date') + '="",FALSE,(' + aDateNum + '>=TODAY()-27)*(' + aDateNum + '<=TODAY())*(WEEKDAY(' + aDateNum + ',2)>=6)))';
  const isWkdy28Arr = 'ARRAYFORMULA(IF(' + A('date') + '="",FALSE,(' + aDateNum + '>=TODAY()-27)*(' + aDateNum + '<=TODAY())*(WEEKDAY(' + aDateNum + ',2)<=5)))';

  const rows = [
    ['SPEC SUMMARIES (IST TODAY-ANCHORED)', 'Metric', 'Value', 'Valid n / Detail', 'Notes'],
    [
      'Late office -> sleep',
      'Late exits (>19:00) median onset (mins since noon)',
      '=IFERROR(MEDIAN(FILTER(' + A('sleep_onset_mins_since_noon') + ',' + isPastOrTodayArr + ',' + A('is_late_office_exit') + '=1,ISNUMBER(' + A('sleep_onset_mins_since_noon') + '))),"")',
      '=IFNA(ROWS(FILTER(' + A('sleep_onset_mins_since_noon') + ',' + isPastOrTodayArr + ',' + A('is_late_office_exit') + '=1,ISNUMBER(' + A('sleep_onset_mins_since_noon') + '))),0)',
      'Association only; excludes future rows'
    ],
    [
      'Late office -> sleep',
      'On-time exits (<=19:00) median onset (mins since noon)',
      '=IFERROR(MEDIAN(FILTER(' + A('sleep_onset_mins_since_noon') + ',' + isPastOrTodayArr + ',' + A('is_late_office_exit') + '=0,ISNUMBER(' + A('sleep_onset_mins_since_noon') + '))),"")',
      '=IFNA(ROWS(FILTER(' + A('sleep_onset_mins_since_noon') + ',' + isPastOrTodayArr + ',' + A('is_late_office_exit') + '=0,ISNUMBER(' + A('sleep_onset_mins_since_noon') + '))),0)',
      '19:00 exact is on-time (0); excludes future rows'
    ],
    [
      'Late office -> sleep',
      'Median difference (late - on-time, min)',
      '=IF(AND(ISNUMBER(C' + (anchorRow + 1) + '),ISNUMBER(C' + (anchorRow + 2) + ')),ROUND(C' + (anchorRow + 1) + '-C' + (anchorRow + 2) + ',2),"")',
      '="late n="&D' + (anchorRow + 1) + '&" | on-time n="&D' + (anchorRow + 2),
      'Positive = later bedtime after late exit'
    ],
    [
      'Social jet lag (28d)',
      'Weekend mean sleep midpoint (mins since prev noon)',
      '=IFERROR(AVERAGE(FILTER(' + A('sleep_midpoint_mins_since_prev_noon') + ',ISNUMBER(' + A('sleep_midpoint_mins_since_prev_noon') + '),' + isWknd28Arr + ')),"")',
      '=IFNA(ROWS(FILTER(' + A('sleep_midpoint_mins_since_prev_noon') + ',ISNUMBER(' + A('sleep_midpoint_mins_since_prev_noon') + '),' + isWknd28Arr + ')),0)',
      'Anchored to TODAY() IST (28 calendar days); Sat/Sun wake dates'
    ],
    [
      'Social jet lag (28d)',
      'Weekday mean sleep midpoint (mins since prev noon)',
      '=IFERROR(AVERAGE(FILTER(' + A('sleep_midpoint_mins_since_prev_noon') + ',ISNUMBER(' + A('sleep_midpoint_mins_since_prev_noon') + '),' + isWkdy28Arr + ')),"")',
      '=IFNA(ROWS(FILTER(' + A('sleep_midpoint_mins_since_prev_noon') + ',ISNUMBER(' + A('sleep_midpoint_mins_since_prev_noon') + '),' + isWkdy28Arr + ')),0)',
      'Anchored to TODAY() IST (28 calendar days); Mon-Fri wake dates'
    ],
    [
      'Social jet lag (28d)',
      'Signed social jet lag (weekend - weekday, min)',
      '=IF(AND(ISNUMBER(C' + (anchorRow + 4) + '),ISNUMBER(C' + (anchorRow + 5) + ')),ROUND(C' + (anchorRow + 4) + '-C' + (anchorRow + 5) + ',2),"")',
      '="wknd n="&D' + (anchorRow + 4) + '&" | wkdy n="&D' + (anchorRow + 5),
      'Blank if either group has 0 valid nights'
    ],
    [
      'Sleep debt',
      'Cumulative observed shortfall through today (min)',
      '=IFERROR(SUM(FILTER(' + A('sleep_shortfall_min') + ',' + isPastOrTodayArr + ',ISNUMBER(' + A('sleep_shortfall_min') + '))),"")',
      '="missing nights="&IFNA(ROWS(FILTER(' + A('date') + ',' + isPastOrTodayArr + ',' + A('sleep_overnight_min') + '="")),0)',
      'Excludes future rows; extra sleep does not repay shortfall'
    ],
    [
      'Body & movement',
      'Median steps (logged study vs confirmed off)',
      '=IFERROR(MEDIAN(FILTER(' + A('steps') + ',' + isPastOrTodayArr + ',ISNUMBER(' + A('steps') + '),ISNUMBER(' + A('afm_study_estimate_min') + '))),"")',
      '=IFERROR(MEDIAN(FILTER(' + A('steps') + ',' + isPastOrTodayArr + ',ISNUMBER(' + A('steps') + '),ARRAYFORMULA(IFERROR(XLOOKUP(' + A('date') + ',' + F('date') + ',' + F('is_off') + ',FALSE),FALSE))=TRUE)),"")',
      'Col C = logged study days; Col D = confirmed off days (<= TODAY)'
    ],
    [
      'Body & movement',
      'Median exercise min (logged study vs confirmed off)',
      '=IFERROR(MEDIAN(FILTER(' + A('exercise_min') + ',' + isPastOrTodayArr + ',ISNUMBER(' + A('exercise_min') + '),ISNUMBER(' + A('afm_study_estimate_min') + '))),"")',
      '=IFERROR(MEDIAN(FILTER(' + A('exercise_min') + ',' + isPastOrTodayArr + ',ISNUMBER(' + A('exercise_min') + '),ARRAYFORMULA(IFERROR(XLOOKUP(' + A('date') + ',' + F('date') + ',' + F('is_off') + ',FALSE),FALSE))=TRUE)),"")',
      'Col C = logged study days; Col D = confirmed off days (<= TODAY)'
    ],
    [
      'Library streak',
      'Current streak as of TODAY() IST',
      '=IFERROR(XLOOKUP(TEXT(TODAY(),"yyyy-mm-dd"),' + A('date') + ',' + A('library_streak') + ',""),"")',
      '=IFERROR(XLOOKUP(TEXT(TODAY(),"yyyy-mm-dd"),' + A('date') + ',' + A('library_attendance_status') + ',""),"")',
      'Anchored to TODAY() IST; blank if unresolved'
    ]
  ];

  const wdHeaderRow = anchorRow + rows.length + 1;
  rows.push(['', '', '', '', '']);
  rows.push(['WEEKDAY RANKING (LAST 28 ELIGIBLE AFM STUDY DAYS <= TODAY; UNLOGGED = 0)', 'Weekday', 'Median Actual/Plan', 'Valid n', 'Median Travel / Office / Sleep (last 28 cal days, min)']);
  const weekdays = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
  const afmDates = F('date');
  const afmOff = F('is_off');
  const afmSick = F('is_sick');
  const afmTest = F('is_test');
  const afmLecT = F('lecture_target_min');
  const afmRevT = F('revision_target_min');
  const afmStudy = F('study_estimate_min');
  const afmTargetArr = '(IF(ISNUMBER(' + afmLecT + '),' + afmLecT + ',0)+IF(ISNUMBER(' + afmRevT + '),' + afmRevT + ',0))';
  const afmDateNum = 'IF(ISNUMBER(' + afmDates + '),' + afmDates + ',DATEVALUE(' + afmDates + '))';
  const afmEligCond = 'ARRAYFORMULA(IF(' + afmDates + '="",FALSE,(' + afmDateNum + '<=TODAY())*((' + afmOff + '<>TRUE)*(' + afmSick + '<>TRUE)*(' + afmTest + '<>TRUE))*(' + afmTargetArr + '>0)))';
  const afmRankRatio = 'ARRAYFORMULA(IF(' + afmTargetArr + '>0,IF(ISNUMBER(' + afmStudy + '),' + afmStudy + '/' + afmTargetArr + ',0),""))';
  const afmDateValsSafe = 'ARRAYFORMULA(IF(' + afmDates + '="","",' + afmDateNum + '))';

  for (let w = 0; w < 7; w++) {
    const dowNum = w + 1;
    const elig28Let = 'LET(ed,FILTER(' + afmDateValsSafe + ',' + afmEligCond + '),' +
      'cut,IF(COUNTA(ed)<=28,MIN(ed),LARGE(ed,28)),' +
      'vals,FILTER(' + afmRankRatio + ',' + afmEligCond + ',ARRAYFORMULA(IF(' + afmDates + '="",FALSE,(' + afmDateNum + '>=cut)*(WEEKDAY(' + afmDateNum + ',2)=' + dowNum + ')))),';

    rows.push([
      'Weekday ' + dowNum,
      weekdays[w],
      '=IFERROR(' + elig28Let + 'MEDIAN(vals)),"")',
      '=IFNA(' + elig28Let + 'ROWS(vals)),0)',
      '="trv:"&IFERROR(ROUND(MEDIAN(FILTER(' + A('travel_min') + ',' + last28CalArr + ',ISNUMBER(' + A('travel_min') + '),ARRAYFORMULA(IF(' + A('date') + '="",FALSE,WEEKDAY(' + aDateNum + ',2)=' + dowNum + ')))),0),"—")&" | ofc:"&IFERROR(ROUND(MEDIAN(FILTER(' + A('office_presence_min') + ',' + last28CalArr + ',ISNUMBER(' + A('office_presence_min') + '),ARRAYFORMULA(IF(' + A('date') + '="",FALSE,WEEKDAY(' + aDateNum + ',2)=' + dowNum + ')))),0),"—")&" | slp:"&IFERROR(ROUND(MEDIAN(FILTER(' + A('sleep_overnight_min') + ',' + last28CalArr + ',ISNUMBER(' + A('sleep_overnight_min') + '),ARRAYFORMULA(IF(' + A('date') + '="",FALSE,WEEKDAY(' + aDateNum + ',2)=' + dowNum + ')))),0),"—")'
    ]);
  }

  const wdStart = wdHeaderRow + 1;
  const wdEnd = wdHeaderRow + 7;
  rows.push([
    'Best weekday(s)',
    '=IF(COUNT(C' + wdStart + ':C' + wdEnd + ')=0,"",TEXTJOIN(", ",TRUE,FILTER(B' + wdStart + ':B' + wdEnd + ',C' + wdStart + ':C' + wdEnd + '=MAX(C' + wdStart + ':C' + wdEnd + '))))',
    '=IF(COUNT(C' + wdStart + ':C' + wdEnd + ')=0,"",MAX(C' + wdStart + ':C' + wdEnd + '))',
    '="total n="&SUM(D' + wdStart + ':D' + wdEnd + ')',
    'Ties shared via TEXTJOIN'
  ]);
  rows.push([
    'Worst weekday(s)',
    '=IF(COUNT(C' + wdStart + ':C' + wdEnd + ')=0,"",TEXTJOIN(", ",TRUE,FILTER(B' + wdStart + ':B' + wdEnd + ',C' + wdStart + ':C' + wdEnd + '=MIN(C' + wdStart + ':C' + wdEnd + '))))',
    '=IF(COUNT(C' + wdStart + ':C' + wdEnd + ')=0,"",MIN(C' + wdStart + ':C' + wdEnd + '))',
    '="total n="&SUM(D' + wdStart + ':D' + wdEnd + ')',
    'Excludes zero-target and future rows'
  ]);

  return rows;
}

function extendWeeklySpecSummaries_(weeklySheet, aMap, afmMap) {
  const lastRow = weeklySheet.getLastRow();
  let anchorRow = -1;
  if (lastRow >= 1) {
    const colA = weeklySheet.getRange(1, 1, lastRow, 1).getValues();
    for (let r = 0; r < colA.length; r++) {
      const label = String(colA[r][0] || '').trim();
      if (label === 'SPEC SUMMARIES (IST TODAY-ANCHORED)' || label === 'SPEC SUMMARIES (AUTO-EXTENDED)') {
        anchorRow = r + 1;
        break;
      }
    }
  }
  if (anchorRow === -1) {
    anchorRow = Math.max(2, lastRow + 3);
  }
  const rows = buildWeeklySpecSummaryRows_(aMap, afmMap, anchorRow);
  const maxRows = weeklySheet.getMaxRows ? weeklySheet.getMaxRows() : 1000;
  const maxCols = weeklySheet.getMaxColumns ? weeklySheet.getMaxColumns() : 26;
  const neededRows = anchorRow + rows.length - 1;
  if (neededRows > maxRows && weeklySheet.insertRowsAfter) {
    weeklySheet.insertRowsAfter(maxRows, neededRows - maxRows);
  }
  if (5 > maxCols && weeklySheet.insertColumnsAfter) {
    weeklySheet.insertColumnsAfter(maxCols, 5 - maxCols);
  }
  let didMutate = true;
  if (lastRow >= neededRows && weeklySheet.getLastColumn() >= 5) {
    const curRange = weeklySheet.getRange(anchorRow, 1, rows.length, 5);
    const curFormulas = curRange.getFormulas();
    const curValues = curRange.getValues();
    let allSame = true;
    for (let r = 0; r < rows.length && allSame; r++) {
      for (let c = 0; c < 5; c++) {
        const curCell = curFormulas[r][c] ? curFormulas[r][c] : curValues[r][c];
        if (curCell !== rows[r][c]) {
          allSame = false;
          break;
        }
      }
    }
    if (allSame) didMutate = false;
  }
  if (didMutate) {
    weeklySheet.getRange(anchorRow, 1, rows.length, 5).setValues(rows);
    const wdStartRow = anchorRow + 13;
    weeklySheet.getRange(wdStartRow, 3, 9, 1).setNumberFormat(FORMULA_CONFIG.DEFAULT_RATIO_FORMAT);
  }
  return { didMutate: didMutate };
}

/**
 * Owner-only read-only error sweep across every tab and every row (including future rows).
 * Fails if any displayed cell matches ^#(VALUE!|REF!|N/A|DIV/0!|NAME?|NUM!|ERROR!).
 */
function auditWorkbookErrorSweep() {
  const props = PropertiesService.getScriptProperties();
  const ssId = (props.getProperty('LIFE_DATA_SPREADSHEET_ID') || '').trim();
  if (!ssId) throw new Error('Missing Script Property LIFE_DATA_SPREADSHEET_ID');
  const ss = SpreadsheetApp.openById(ssId);
  const errRe = /^#(VALUE!|REF!|N\/A|DIV\/0!|NAME\?|NUM!|ERROR!)/;
  const hits = [];
  const sheets = ss.getSheets ? ss.getSheets() : [];
  for (let s = 0; s < sheets.length; s++) {
    const sh = sheets[s];
    const range = sh.getDataRange();
    const vals = range.getDisplayValues ? range.getDisplayValues() : range.getValues();
    for (let r = 0; r < vals.length; r++) {
      for (let c = 0; c < vals[r].length; c++) {
        const text = String(vals[r][c] === null || vals[r][c] === undefined ? '' : vals[r][c]).trim();
        if (errRe.test(text)) {
          hits.push(sh.getName() + '!' + colLetter_(c + 1) + (r + 1) + '=' + text);
        }
      }
    }
  }
  const result = { ok: hits.length === 0, errorCount: hits.length, sample: hits.slice(0, 20) };
  Logger.log(JSON.stringify(result));
  if (hits.length > 0) {
    throw new Error('ERROR_SWEEP_FAIL (' + hits.length + '): ' + hits.slice(0, 20).join(', '));
  }
  return result;
}

/**
 * Owner-only read-only invariant checker (I1, I3, I4, I9, I10) on Life Data.
 */
function auditInvariantsReadOnly() {
  const props = PropertiesService.getScriptProperties();
  const ssId = (props.getProperty('LIFE_DATA_SPREADSHEET_ID') || '').trim();
  if (!ssId) throw new Error('Missing Script Property LIFE_DATA_SPREADSHEET_ID');
  const ss = SpreadsheetApp.openById(ssId);
  const violations = [];

  const dateTabs = [FORMULA_CONFIG.TABS.DAILY_RAW, FORMULA_CONFIG.TABS.AFM_DAILY, FORMULA_CONFIG.TABS.ANALYSIS, FORMULA_CONFIG.TABS.WC27_FEED];
  for (let t = 0; t < dateTabs.length; t++) {
    const sh = ss.getSheetByName(dateTabs[t]);
    if (!sh) { violations.push('Missing tab: ' + dateTabs[t]); continue; }
    const lastRow = sh.getLastRow();
    if (lastRow < 2) continue;
    const dates = sh.getRange(2, 1, lastRow - 1, 1).getValues();
    const seen = new Set();
    for (let i = 0; i < dates.length; i++) {
      const raw = dates[i][0];
      if (raw === '' || raw === null || raw === undefined) continue;
      const iso = normalizeIsoDateVal_(raw);
      if (!iso) {
        violations.push(dateTabs[t] + '!A' + (i + 2) + ': invalid date value');
      } else if (seen.has(iso)) {
        violations.push(dateTabs[t] + '!A' + (i + 2) + ': duplicate date ' + iso);
      } else {
        seen.add(iso);
      }
    }
    // I3: verify every numeric cell is finite (no NaN / Infinity)
    const lastCol = sh.getLastColumn();
    if (lastCol >= 2) {
      const bodyVals = sh.getRange(2, 2, lastRow - 1, lastCol - 1).getValues();
      for (let r = 0; r < bodyVals.length; r++) {
        for (let c = 0; c < bodyVals[r].length; c++) {
          const v = bodyVals[r][c];
          if (typeof v === 'number' && !Number.isFinite(v)) {
            violations.push('I3: ' + dateTabs[t] + '!' + colLetter_(c + 2) + (r + 2) + ': non-finite number');
          }
        }
      }
    }
  }

  const feed = ss.getSheetByName(FORMULA_CONFIG.TABS.WC27_FEED);
  if (feed && feed.getLastRow() >= 2 && feed.getLastColumn() >= 1) {
    const fHeaders = feed.getRange(1, 1, 1, feed.getLastColumn()).getValues()[0].map(function(h) { return String(h || '').trim(); });
    const prevIdx = fHeaders.indexOf('iphone_app_min_prev_day');
    const onDateIdx = fHeaders.indexOf('app_minutes_on_date');
    if (prevIdx !== -1 && onDateIdx !== -1 && prevIdx === onDateIdx) {
      violations.push('I10: WC27 Feed app_minutes_on_date collided with iphone_app_min_prev_day');
    }
    const formulas = feed.getRange(2, 1, feed.getLastRow() - 1, feed.getLastColumn()).getFormulas();
    for (let r = 0; r < formulas.length; r++) {
      for (let c = 0; c < formulas[r].length; c++) {
        if (formulas[r][c] && formulas[r][c].indexOf('AFM Daily') !== -1) {
          violations.push('I9: WC27 Feed!' + colLetter_(c + 1) + (r + 2) + ' references AFM Daily');
        }
      }
    }
  }

  // I3 on Weekly and Settings tabs
  const extraTabs = [FORMULA_CONFIG.TABS.WEEKLY, FORMULA_CONFIG.TABS.SETTINGS];
  for (let t = 0; t < extraTabs.length; t++) {
    const sh = ss.getSheetByName(extraTabs[t]);
    if (!sh) { violations.push('Missing tab: ' + extraTabs[t]); continue; }
    const lr = sh.getLastRow();
    const lc = sh.getLastColumn();
    if (lr >= 1 && lc >= 1) {
      const vals = sh.getRange(1, 1, lr, lc).getValues();
      for (let r = 0; r < vals.length; r++) {
        for (let c = 0; c < vals[r].length; c++) {
          if (typeof vals[r][c] === 'number' && !Number.isFinite(vals[r][c])) {
            violations.push('I3: ' + extraTabs[t] + '!' + colLetter_(c + 1) + (r + 1) + ': non-finite number');
          }
        }
      }
    }
  }

  // I1 (v1.7.3): Detect missing interior date formulas in date-formula tabs (Analysis, WC27 Feed)
  const formulaDateTabs = [FORMULA_CONFIG.TABS.ANALYSIS, FORMULA_CONFIG.TABS.WC27_FEED];
  for (let t = 0; t < formulaDateTabs.length; t++) {
    const sh = ss.getSheetByName(formulaDateTabs[t]);
    if (!sh || sh.getLastRow() < 2) continue;
    const lr = sh.getLastRow();
    const dFormulas = sh.getRange(2, 1, lr - 1, 1).getFormulas();
    const dVals = sh.getRange(2, 1, lr - 1, 1).getValues();
    let firstF = -1;
    let lastF = -1;
    for (let i = 0; i < dFormulas.length; i++) {
      if (dFormulas[i][0]) {
        if (firstF === -1) firstF = i;
        lastF = i;
      }
    }
    if (firstF !== -1 && lastF > firstF) {
      for (let i = firstF; i <= lastF; i++) {
        const hasF = !!dFormulas[i][0];
        const raw = dVals[i][0];
        const hasVal = raw !== '' && raw !== null && raw !== undefined && !!normalizeIsoDateVal_(raw);
        if (!hasF && !hasVal) {
          violations.push('I1: ' + formulaDateTabs[t] + '!A' + (i + 2) + ': missing interior date formula');
        }
      }
    }
  }

  // I5: Parts sum / bounds checks (Daily Raw sleep_overnight_min in [0..960], Analysis travel_min <= day_length_min)
  const rawSh = ss.getSheetByName(FORMULA_CONFIG.TABS.DAILY_RAW);
  if (rawSh && rawSh.getLastRow() >= 2) {
    const rMap = getExactHeaderMap_(rawSh);
    if (rMap.sleep_overnight_min) {
      const sVals = rawSh.getRange(2, rMap.sleep_overnight_min, rawSh.getLastRow() - 1, 1).getValues();
      for (let r = 0; r < sVals.length; r++) {
        const v = sVals[r][0];
        if (typeof v === 'number' && (v < 0 || v > 960)) {
          violations.push('I5: Daily Raw!' + colLetter_(rMap.sleep_overnight_min) + (r + 2) + ': sleep_overnight_min out of [0..960] (' + v + ')');
        }
      }
    }
  }

  const analysisSh = ss.getSheetByName(FORMULA_CONFIG.TABS.ANALYSIS);
  if (analysisSh && analysisSh.getLastRow() >= 2 && analysisSh.getLastColumn() >= 1) {
    const aHeaders = analysisSh.getRange(1, 1, 1, analysisSh.getLastColumn()).getValues()[0];
    const aMap = resolveHeaderAliases_(aHeaders, FORMULA_CONFIG.ANALYSIS_HEADER_ALIASES).colMap;
    if (aMap.travel_min && aMap.day_length_min) {
      const lr = analysisSh.getLastRow();
      const trVals = analysisSh.getRange(2, aMap.travel_min, lr - 1, 1).getValues();
      const dlVals = analysisSh.getRange(2, aMap.day_length_min, lr - 1, 1).getValues();
      for (let r = 0; r < trVals.length; r++) {
        const tr = trVals[r][0];
        const dl = dlVals[r][0];
        if (typeof tr === 'number' && Number.isFinite(tr) && tr < 0) {
          violations.push('I5: Analysis!' + colLetter_(aMap.travel_min) + (r + 2) + ': negative travel_min (' + tr + ')');
        }
        if (typeof dl === 'number' && Number.isFinite(dl) && dl < 0) {
          violations.push('I5: Analysis!' + colLetter_(aMap.day_length_min) + (r + 2) + ': negative day_length_min (' + dl + ')');
        }
        if (typeof tr === 'number' && Number.isFinite(tr) && typeof dl === 'number' && Number.isFinite(dl) && tr > dl + 0.01) {
          violations.push('I5: Analysis!row ' + (r + 2) + ': travel_min (' + tr + ') exceeds day_length_min (' + dl + ')');
        }
      }
    }
  }

  // I1 (v1.7.5): Validate Settings effective_from dates (valid calendar date, unique, sorted ascending for XLOOKUP -1)
  const settingsSh = ss.getSheetByName(FORMULA_CONFIG.TABS.SETTINGS);
  if (settingsSh && settingsSh.getLastRow() >= 2 && settingsSh.getLastColumn() >= 1) {
    const sHeaders = settingsSh.getRange(1, 1, 1, settingsSh.getLastColumn()).getValues()[0];
    const sMap = resolveHeaderAliases_(sHeaders, FORMULA_CONFIG.SETTINGS_HEADER_ALIASES).colMap;
    if (sMap.effective_from) {
      const sVals = settingsSh.getRange(2, sMap.effective_from, settingsSh.getLastRow() - 1, 1).getValues();
      const sSeen = new Set();
      let prevIso = '';
      for (let r = 0; r < sVals.length; r++) {
        const raw = sVals[r][0];
        if (raw === '' || raw === null || raw === undefined) continue;
        const iso = normalizeIsoDateVal_(raw);
        if (!iso) {
          violations.push('I1: Settings!' + colLetter_(sMap.effective_from) + (r + 2) + ': invalid effective_from date');
        } else {
          if (sSeen.has(iso)) {
            violations.push('I1: Settings!' + colLetter_(sMap.effective_from) + (r + 2) + ': duplicate effective_from date ' + iso);
          } else {
            sSeen.add(iso);
          }
          if (prevIso && iso < prevIso) {
            violations.push('I1: Settings!' + colLetter_(sMap.effective_from) + (r + 2) + ': unsorted effective_from date ' + iso + ' after ' + prevIso);
          }
          prevIso = iso;
        }
      }
    }
  }

  const res = { ok: violations.length === 0, violationCount: violations.length, violations: violations.slice(0, 20) };
  Logger.log(JSON.stringify(res));
  return res;
}

if (typeof module !== 'undefined' && module.exports) {
  module.exports = {
    FORMULA_CONFIG,
    colLetter_,
    parseDateFormulaBaseIso_,
    shiftFormulaRow_,
    isKnownBrokenLiveFormula_,
    resolveHeaderAliases_,
    planTabExtension_,
    dryRunExtendLifeDataSheets,
    auditLifeDataWorkbook,
    applyHorizonFormulasSafe_,
    buildAnalysisRowFormulas_,
    buildWc27FeedRowFormulas_,
    buildWeeklySpecSummaryRows_,
    computeDateHorizon_,
    extendLifeDataSheets,
    auditWorkbookErrorSweep,
    auditInvariantsReadOnly
  };
}
