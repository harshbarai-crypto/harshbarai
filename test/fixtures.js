// Synthetic workbooks shaped like the live AFM Daily Plan + Life Data sheets. Evaluated inside the test vm context.
/* eslint-disable */
function __rng(seed) {
  let a = seed >>> 0;
  return function () { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
function __istDate(iso, h, m, s) {
  const p = iso.split('-').map(Number);
  let ms = Date.UTC(p[0], p[1] - 1, p[2], h || 0, m || 0, s || 0) - 5.5 * 3600000;
  for (let k = 0; k < 3; k++) {
    const q = __parts(new Date(ms), 'Asia/Kolkata');
    const got = Date.UTC(Number(q.year), Number(q.month) - 1, Number(q.day), Number(q.hour), Number(q.minute), Number(q.second));
    ms += Date.UTC(p[0], p[1] - 1, p[2], h || 0, m || 0, s || 0) - got;
  }
  return new Date(ms);
}
function __timeCell(hours) {
  const tot = Math.round(hours * 3600), h = Math.floor(tot / 3600), m = Math.floor((tot % 3600) / 60), s = tot % 60;
  return __istDate('1899-12-30', h, m, s);
}
function __hms(hours) {
  const tot = Math.round(hours * 3600);
  return Math.floor(tot / 3600) + ':' + __pad(Math.floor((tot % 3600) / 60)) + ':' + __pad(tot % 60);
}
function __addDays(iso, n) { const d = new __RealDate(iso + 'T00:00:00Z'); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); }
function __dow(iso) { return new __RealDate(iso + 'T12:00:00Z').getUTCDay(); }
var __DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

var __lecList = [];
var __CHAPTERS = [
  ['Portfolio', 'PM', 'Amend_PM', 30], ['Mutual Funds', 'MF', 'Amend_MF', 18], ['Valuation', 'VoS', 'Amend_VoS', 16],
  ['Business', 'BV', 'Amend_BV', 22], ['Mergers', 'MnA', 'Amend_Mergers', 26], ['Capital', 'ACB', 'Amend_ACB', 20],
  ['Forex', 'FX', 'Amend_Forex', 34], ['IFM', 'IFM', 'Amend_IFM', 14], ['Derivatives', 'DER', 'Amend_Deriv', 36],
  ['Interest Rate', 'IRR', 'Amend_IRRM', 28], ['Theory', 'TH', 'AI Qs Part 3', 13]
];

function __buildLectures(rnd) {
  const rows = [['AFM lecture list', '', '', '', '', ''], ['Lecture', 'Topic', 'Concepts', 'Duration', 'Time @ speed', 'Cum. start']];
  const list = [];
  let cum = 0, day = 1, part = 1;
  __CHAPTERS.forEach(function (ch, ci) {
    const n = Math.round(ch[3] / 2.3);
    for (let j = 1; j <= n; j++) {
      let code;
      if (j === n) code = ch[2];
      else if (ci === 10) code = j % 2 ? 'Theory_' + j : (j % 4 === 0 ? 'AI_' + j : 'AI Qs Part ' + j);
      else { code = day + '_' + part; part++; if (part > 2) { part = 1; day++; } }
      const dur = Math.round((1.2 + rnd() * 2.2) * 1000) / 1000;
      const topic = ch[0] + ' part ' + j;
      const concepts = j % 4 === 0 ? 'Long concept list for ' + ch[0] + ': risk, return, hedging, valuation, arbitrage, payoff, basis, convexity ' + j : (j % 4 === 1 ? '' : 'Concepts ' + ch[1] + ' ' + j);
      const durCell = (j % 3 === 0) ? __hms(dur) : (j % 5 === 0 ? dur : __timeCell(dur));
      const cumCell = (ci === 3 && j === 2) ? '' : Math.round(cum * 1000) / 1000;
      rows.push([code, topic, concepts, '', durCell, cumCell]);
      list.push({ code: code, start: cum, dur: dur });
      cum += dur;
    }
  });
  rows.push(['TOTAL', '', '', '', '', '']);
  return { rows: rows, list: list, total: cum };
}

function __lecAt(list, pos) {
  for (let i = 0; i < list.length; i++) if (pos < list[i].start + list[i].dur - 1e-9) return { lec: list[i], off: Math.max(0, pos - list[i].start) };
  const last = list[list.length - 1];
  return { lec: last, off: last.dur };
}

// variant: 'A' steady, 'B' messy (gaps, errors, unknown codes, backwards, overrides, tests)
function __buildDaily(rnd, lec, variant, loggedThroughISO) {
  const H = ['Date', 'Day', 'Phase', 'Lecture hrs', 'Revision hrs', 'Total hrs', 'What to watch', 'Plan position', 'Start pos', 'Done?', 'Notes',
    'Stopped at: Lecture', 'Stopped at: Time', 'Revised till', 'Ahead / behind (hrs)', 'P', 'Q', 'R', 'Day off?', 'T', 'U', 'V',
    'Locked lecture hrs', 'Locked revision hrs', 'Y', 'Z', 'AA', 'AB', 'Test hrs', 'AD', 'AE', 'Override lecture hrs', 'Override revision hrs', 'AH', 'AI', 'AJ'];
  const rows = [['AFM Daily Plan'], ['World Cup 27'], [''], H];
  const start = variant === 'A' ? '2026-10-05' : '2026-10-01';
  const end = '2027-01-05';
  let planPos = 0, watched = 0, revPos = 0;
  for (let iso = start, k = 0; iso <= end; iso = __addDays(iso, 1), k++) {
    const dow = __dow(iso), day = __DAYS[dow];
    const isSat = dow === 6, isSun = dow === 0;
    let lecT = isSat ? 6.25 : (isSun ? 5 : 4), revT = isSat ? 2.75 : (isSun ? 3 : 1);
    let off = '', notes = '', test = '', ovL = '', ovR = '';
    const r = rnd();
    if (k % 17 === 5) { off = 'Y'; notes = k % 34 === 5 ? 'rain all day' : 'family trip'; }
    else if (variant === 'B' && k % 13 === 7) { test = 2; lecT = Math.max(0, lecT - 2); }
    else if ((isSat || isSun) && k % 3 === 0) { ovL = 5; ovR = 0; lecT = 5; revT = 0; }
    else if (variant === 'B' && k % 29 === 11) { ovL = '2.5'; lecT = 2.5; }
    if (off === 'Y') { lecT = 0; revT = 0; }
    // v13 Commute day notes (the Log tab's Notes): a short one, and a long one with HTML and extra spaces (escaped, cut at 80)
    if (off !== 'Y' && iso === '2026-12-14') notes = 'cricket with the office team';
    if (off !== 'Y' && iso === '2026-12-09') notes = '<b>mega-block</b> & 40m train delay,   Harbour line\nthen a slow local back home and a very late dinner';
    if (variant === 'B' && k % 41 === 9) { revT = 0; lecT = 0; } // zero-target buffer day
    const startPos = planPos;
    planPos = Math.min(lec.total, planPos + lecT);
    const watchTo = __lecAt(lec.list, planPos);
    let lecCell = lecT, revCell = revT, planCell = Math.round(planPos * 100) / 100, aheadCell = '';
    if (variant === 'B' && k === 23) lecCell = '#REF!';
    if (variant === 'B' && k === 24) planCell = '#N/A';
    if (variant === 'B' && k === 25) revCell = '#VALUE!';
    const row = [__istDate(iso), day, 'R1', lecCell, revCell, (Number(lecT) || 0) + (Number(revT) || 0) + (Number(test) || 0), 'Watch to ' + watchTo.lec.code,
      planCell, Math.round(startPos * 100) / 100, '', notes, '', '', '', aheadCell, '', '', '', off, '', '', '', '', '', '', '', '', '', test, '', '', ovL, ovR, '', '', ''];
    if (iso <= loggedThroughISO && off !== 'Y') {
      const skip = (variant === 'B' && (k % 11 === 3 || k % 11 === 4)) || (variant === 'A' && k % 23 === 9);
      let factor = variant === 'A' ? 0.45 + r * 0.8 : 0.35 + r * 1.05;
      if (variant === 'B' && __addDays(iso, 1) === loggedThroughISO) factor = 2.1;
      if (!skip) {
        watched = Math.min(lec.total, watched + lecT * factor);
        if (variant === 'B' && k % 19 === 6) watched = Math.max(0, watched - 3); // went backwards
        const at = __lecAt(lec.list, watched);
        row[11] = at.lec.code;
        row[12] = k % 2 === 0 ? __hms(at.off) : __timeCell(at.off);
        if (variant === 'B' && k === 30) row[11] = 'BOGUS_99';
        if (variant === 'B' && k === 31) row[12] = '#N/A';
      }
      if (rnd() < 0.55 || (variant === 'B' && skip && k % 2 === 0)) {
        revPos = Math.min(watched, revPos + revT * 3 * (0.4 + rnd()));
        row[13] = __lecAt(lec.list, revPos).lec.code;
        if (variant === 'B' && k === 33) row[13] = 'NOPE_1';
      }
      if (iso < loggedThroughISO && k % 10 !== 7) row[9] = 'Yes';
      if (k % 9 === 4) row[10] = 'felt sick, fever';
      if (k % 15 === 2) row[10] = 'Late start, =SUM(A1)';
      row[14] = Math.round((watched - planPos) * 100) / 100;
    }
    rows.push(row);
  }
  return rows;
}

function __buildSummary(variant) {
  const b10 = variant === 'A' ? __istDate('2026-11-30') : '2026-11-20';
  return [
    ['AFM Summary', ''], ['Plan', ''], ['', ''],
    ['Weekday lecture hrs', 4], ['Saturday lecture hrs', 6.25], ['Sunday lecture hrs', 5],
    ['Weekday revision hrs', 1], ['Saturday revision hrs', variant === 'A' ? 2.75 : '2.75'], ['Sunday revision hrs', 3],
    ['New hours apply from', b10], ['Hard deadline', __istDate('2026-12-31')],
    ['Revision deadline', variant === 'A' ? __istDate('2027-01-05') : '2026-12-20'], ['', '']
  ];
}

function __timeVal(rnd, iso, h, m, style) {
  if (style === 0) return __istDate(iso, h, m);
  if (style === 1) return __pad(h) + ':' + __pad(m);
  if (style === 2) { const h12 = h % 12 || 12; return h12 + ':' + __pad(m) + (h >= 12 ? ' PM' : ' AM'); }
  return iso + 'T' + __pad(h) + ':' + __pad(m) + ':00+05:30';
}

function __buildLife(rnd, throughISO, variant) {
  const feedH = ['date', 'sleep_overnight_min', variant === 'A' ? 'sleep_7night_avg_min' : 'sleep_7d_avg_min', 'iphone_app_min_prev_day', 'library_arrival_time',
    'library_arrival_delta_min', 'app_minutes_on_date', 'steps', 'exercise_min', 'resting_hr_bpm', 'hrv_sdnn_ms', 'office_departure_time',
    'is_late_office_exit', 'n', 'circuit_status', 'rhr_delta_28d', 'hrv_ln_z_28d'];
  const rawH = ['date', 'sleep_overnight_min', 'sleep_onset_at', 'wake_at', 'home_departure_time', 'library_arrival_time', 'office_arrival_time',
    'office_departure_time', 'library_departure_time', 'home_arrival_time', 'iphone_app_min_prev_day', 'steps', 'resting_hr_bpm', 'hrv_sdnn_ms', 'train_ping_leave_time'];
  const feed = [feedH], raw = [rawH], base = [['date', 'sleep_onset_at', 'wake_at', 'resting_hr_bpm', 'hrv_sdnn_ms']];
  // v13.0.0: the live Analysis tab's 41 headers (A..AO); the Commute tab reads A, D, E, G, W, AB, AD, AE, AO
  const analysisH = ['date', 'app_minutes_on_date', 'study_estimate_min', 'library_min', 'office_min', 'away_min', 'commute_min', 'morning_runway_min',
    'wake_to_library_min', 'home_window_min', 'office_late', 'sleep_shortfall_min', 'sleep_7night_avg_min', 'arrival_delta_min', 'library_block_used',
    'waking_min', 'commute_share', 'plan_realism', 'free_waking_est_min', 'travel_change_min', 'cumulative_sleep_shortfall_min', 'sleep_overnight_min',
    'route_type', 'sleep_onset_mins_since_noon', 'sleep_midpoint_mins_since_prev_noon', 'wind_down_phone_min', 'library_efficiency_pct', 'steps',
    'exercise_min', 'resting_hr_bpm', 'hrv_sdnn_ms', 'afm_target_min', 'afm_actual_to_plan_ratio', 'library_attendance_status', 'library_streak',
    'rhr_delta_28d', 'hrv_ln_z_28d', 'p1_rhr_flag', 'p2_hrv_flag', 'p3_sleep_flag', 'circuit_status'];
  const analysis = [analysisH];
  const startISO = variant === 'A' ? '2026-10-01' : '2026-11-10';
  for (let iso = startISO, k = 0; iso <= throughISO; iso = __addDays(iso, 1), k++) {
    const dow = __dow(iso), we = dow === 0 || dow === 6;
    const sleep = Math.round(300 + rnd() * 200);
    const onsetH = rnd() < 0.2 ? 0 : (rnd() < 0.5 ? 22 : 23), onsetM = Math.floor(rnd() * 60);
    const wakeH = 4 + Math.floor(rnd() * 4), wakeM = Math.floor(rnd() * 60);
    const office = !we && k % 5 !== 2;
    const lib = we || k % 5 === 2;
    const st = k % 4;
    const rrow = [k % 6 === 0 ? iso : __istDate(iso), k % 10 === 3 ? '' : sleep, __timeVal(rnd, iso, onsetH, onsetM, st), __timeVal(rnd, iso, wakeH, wakeM, (st + 1) % 4),
      office ? __timeVal(rnd, iso, 7, 30 + Math.floor(rnd() * 20), st) : '', lib ? __timeVal(rnd, iso, 5, 10 + Math.floor(rnd() * 40), st) : '',
      office ? __timeVal(rnd, iso, 9, Math.floor(rnd() * 30), st) : '', office ? __timeVal(rnd, iso, 17 + Math.floor(rnd() * 3), Math.floor(rnd() * 60), st) : '',
      lib ? __timeVal(rnd, iso, 12, Math.floor(rnd() * 59), st) : '', __timeVal(rnd, iso, 19 + Math.floor(rnd() * 2), Math.floor(rnd() * 59), st),
      Math.round(60 + rnd() * 200), Math.round(3000 + rnd() * 9000), Math.round(55 + rnd() * 15), Math.round((25 + rnd() * 40) * 10) / 10,
      k % 7 === 1 ? __timeVal(rnd, iso, 17, 45, 1) : ''];
    if (variant === 'B' && k % 9 === 4) { rrow[3] = '#N/A'; rrow[2] = 'garbage'; }
    const back = (new __RealDate(throughISO + 'T00:00:00Z') - new __RealDate(iso + 'T00:00:00Z')) / 86400000;
    if (variant === 'C' && back <= 2) { rrow[1] = 250; rrow[2] = __timeVal(rnd, iso, 0, 40, 1); rrow[12] = 88; rrow[13] = 15; rrow[7] = ''; }
    if (variant === 'D' && back >= 1 && back <= 2) { rrow[12] = 90; rrow[13] = 12; rrow[1] = 260; }
    if (variant === 'D' && back === 0) { rrow[12] = ''; rrow[13] = ''; rrow[1] = 250; rrow[7] = __timeVal(rnd, iso, 19, 30, 1); }
    // v13.0.0 Commute tab, from 30 Nov only (no extra rnd() calls, so every other value stays the same):
    // home days (no pings), library + office days, and office days whose library / office pings were missed
    const inWin = iso >= '2026-11-30';
    const home = inWin && we && k % 3 === 0;
    const libOff = inWin && office && k % 5 === 3;
    const missed = inWin && office && !libOff && k % 4 === 0;
    if (home) { for (let i = 4; i <= 9; i++) rrow[i] = ''; }
    if (libOff) { rrow[4] = __timeVal(null, iso, 5, 15, st); rrow[5] = __timeVal(null, iso, 6, 20 + (k % 7), st); rrow[8] = __timeVal(null, iso, 9, 50, st); rrow[6] = __timeVal(null, iso, 11, 5, st); }
    if (missed) { rrow[5] = ''; rrow[6] = ''; }
    // v13 best commute: an office day with the morning leg only (no home_arrival_time, partial 95-min Analysis commute) must never be the best
    const half = inWin && office && !libOff && !missed && iso === '2026-12-10';
    if (half) rrow[9] = '';
    // detour guard: office 18:00 -> home 23:30 (5h 30m leg, cricket) is a detour day, kept out of every commute stat
    const detour = inWin && office && !libOff && !missed && (iso === '2026-12-14' || iso === '2026-12-29');
    if (detour) { rrow[7] = __timeVal(null, iso, 18, 0, st); rrow[9] = iso === '2026-12-29' ? __timeVal(null, iso, 0, 30, st) : __timeVal(null, iso, 23, 30, st); } // 29 Dec: home after midnight
    const libNow = (lib && !home) || libOff, offNow = office && !missed;
    const an = analysisH.map(() => '');
    an[0] = k % 2 === 0 ? iso : __istDate(iso);
    an[3] = libNow ? 200 + (k % 30) : '';
    an[4] = offNow ? 420 + (k % 40) : '';
    const swing = k % 7 === 1 ? 45 : (k % 7 === 5 ? -30 : 0); // some stretched (+45m) and fast (-30m) commutes
    an[6] = k % 13 === 6 ? '' : (offNow ? (libNow ? 250 : 190) + (k % 25) + swing : (libNow ? 140 : ''));
    if (half) an[6] = 95;
    if (detour) an[6] = 431; // Analysis adds the whole 18:00 -> 23:30 gap to the commute
    an[22] = offNow ? (libNow ? 'full' : 'direct_office') : '';
    an[27] = home ? 300 + k : (missed ? 9500 : 8000 + (k % 9) * 400);
    an[29] = k % 9 === 4 ? '#N/A' : 70 + (k % 10);
    an[30] = k % 7 === 3 ? '' : 20.5 + (k % 12);
    an[40] = ['GREEN', 'AMBER', '', 'RED'][k % 4];
    analysis.push(an);
    raw.push(rrow);
    const circ = ['GREEN', 'AMBER', 'RED', '', 'green', '#N/A'][k % 6];
    const crash = (variant === 'C' && back <= 2) || (variant === 'D' && back >= 1 && back <= 2);
    if (!(variant === 'B' && k % 8 === 0)) {
      if (crash) { feed.push([__istDate(iso), 250, 300, 100, '', '', 50, 2000, 0, variant === 'D' ? 90 : 88, variant === 'D' ? 12 : 15, '', '', '', 'RED', 5, -2]); continue; }
      if (variant === 'D' && back === 0) { feed.push([__istDate(iso), 250, 300, '', '', '', '', '', '', '', '', __timeVal(rnd, iso, 19, 30, 1), true, '', '', '', '']); continue; }
      feed.push([__istDate(iso), k % 10 === 3 ? '' : sleep, Math.round(sleep * 0.95), k % 5 === 1 ? '' : Math.round(80 + rnd() * 150), lib ? __timeVal(rnd, iso, 5, 20, st) : '',
        lib ? Math.round(rnd() * 40 - 20) : '', Math.round(30 + rnd() * 100), k % 7 === 0 ? '1,234' : Math.round(3000 + rnd() * 9000), Math.round(rnd() * 60),
        k % 11 === 5 ? '' : Math.round(55 + rnd() * 15), k % 6 === 2 ? '#VALUE!' : Math.round((25 + rnd() * 40) * 10) / 10,
        office ? __timeVal(rnd, iso, 18, Math.floor(rnd() * 59), st) : '', office ? (k % 3 === 0 ? 'TRUE' : (k % 3 === 1 ? false : 'n')) : '', '',
        circ, Math.round((rnd() * 6 - 3) * 10) / 10, Math.round((rnd() * 3 - 1.5) * 100) / 100]);
      if (home) feed[feed.length - 1][4] = '';
      if (detour) feed[feed.length - 1][11] = __timeVal(null, iso, 18, 0, st);
    }
  }
  for (let iso = '2025-10-01', k = 0; iso <= '2026-09-30'; iso = __addDays(iso, 1), k++) {
    base.push([__istDate(iso), __timeVal(rnd, iso, k % 3 === 0 ? 0 : 23, Math.floor(rnd() * 59), 1), __timeVal(rnd, iso, 5 + (k % 3), Math.floor(rnd() * 59), 1),
      k % 13 === 0 ? 200 : Math.round(55 + rnd() * 15), Math.round((25 + rnd() * 40) * 10) / 10]);
  }
  const settings = [['effective_from', 'wake_target_time', 'sleep_target_min', 'late_exit_time', 'library_plan_start', 'library_plan_end'],
    [__istDate('2026-10-01'), '04:30', 420, '18:30', '05:30', '07:30'],
    [__istDate('2026-11-30'), __istDate('2026-11-30', 4, 15), 405, '18:00', '05:15', '07:45'],
    ['', '', '', '', '', ''],
    [__istDate('2027-02-01'), '05:00', 400, '19:00', '', '']];
  return { feed: feed, raw: raw, base: base, settings: settings, analysis: analysis };
}

// opts: { variant: 'A'|'B', lifeVariant: 'A'|'B'|'none'|'nofeed', loggedThroughISO, lifeThroughISO }
function __buildWorld(opts) {
  const rnd = __rng(opts.variant === 'A' ? 42 : 7);
  const lec = __buildLectures(rnd);
  __lecList = lec.list;
  const book = new __Book('AFM_BOOK');
  book.add('Summary', __buildSummary(opts.variant));
  book.add('Lectures', lec.rows);
  book.add('AFM Daily Plan', __buildDaily(rnd, lec, opts.variant, opts.loggedThroughISO));
  if (opts.variant === 'A') book.add('Lock backup', []);
  __books.AFM_BOOK = book;
  __activeBook = book;
  __props.AFM_SPREADSHEET_ID = 'AFM_BOOK';
  if (opts.lifeVariant !== 'none') {
    const life = __buildLife(__rng(99), opts.lifeThroughISO, opts.lifeVariant === 'nofeed' ? 'A' : opts.lifeVariant);
    const lb = new __Book('LIFE_BOOK');
    if (opts.lifeVariant !== 'nofeed') lb.add('WC27 Feed', life.feed);
    lb.add('Daily Raw', life.raw);
    lb.add('Settings', life.settings);
    lb.add('Health Baseline (Oct 25–Oct 26)', life.base);
    if (opts.lifeVariant !== 'B') lb.add('Analysis', life.analysis); // B: no Analysis tab (legs + Daily Raw fallback)
    __books.LIFE_BOOK = lb;
    __props.LIFE_DATA_SPREADSHEET_ID = 'LIFE_BOOK';
  }
}

// ---- FR WC 27 world: the real FR 10 Regular lecture codes and lengths (code:seconds), a plan from 16 Jan 2027, 27_2 already watched ----
var __FR_LECS = ("1_1:6549,1_2:3405,2_1:5727,2_2:5006,3_1:5565,3_2:5039,4_1:5470,4_2:4935,5_1:5124,5_2:5410,6_1:5060,6_2:5468,7_1:5106,7_2:5151,8_1:6974,8_2:3284,9_1:5604,9_2:4778,10_1:2750,10_2:2893,10_3:4701,11_1:5415,11_2:5069,12_1:5838,12_2:4915,13_1:5069,13_2:4984,14_1:5857,14_2:4892,15_1:5936,15_2:4528,16_1:5355,16_2:4982,17_1:6103,17_2:4072,18_1:5560,18_2:5045,19_1:5627,19_2:4686,20_1:5935,20_2:4176,21_1:5623,21_2:4494,22_1:5694,22_2:4823,23_1:5964,23_2:4579,24_1:5829,24_2:4250,25_1:5386,25_2:5305,26_1:5469,26_2:4886,27_1:6124,27_2:3820,28_1:2322,28_2:3504,29_1:6309,29_2:4520,30_1:6654,30_2:4192,31_1:5145,31_2:5141,32_1:6673,32_2:4121,33_1:4865,33_2:4804,34_1:6034,34_2:5315,35_1:5981,35_2:4068,36_1:6226,36_2:4746,37_1:5206,37_2:3956,38_1:7214,38_2:3401,39_1:6452,39_2:4285,40_1:5921,40_2:4454,41_1:5606,41_2:5562,42_1:5817,42_2:4629,43_1:6074,43_2:4484,44_1:9539,45_1:5986,45_2:3726,46_1:5815,46_3:4383,47_1:3945,47_2:1829,47_3:4693,48_1:6247,48_2:2859,48_3:1594,49_1:6339,49_2:4271,50_1:6387,50_2:4463,51_1:5940,51_2:4853,52_1:1534,52_2:4867,52_3:4429,53_1:5941,53_2:4148,54_1:6107,54_2:4498,55_1:5665,55_2:4499,56_1:5919,56_2:4924,57_1:6718,57_2:4343,58_1:6122,58_2:3586,59_1:5509,59_2:4702,60_1:6859,60_2:3744,61_1:6430,61_2:4394,62_1:4700,62_2:4118,63_1:6159,63_2:4683,64_1:5985,64_2:4652,65_1:5858,65_2:4087,66_1:6009,66_2:4590,67_1:6147,67_2:4079,68_1:6378,68_2:3896,69_1:6073,69_2:4248,70_1:6546,70_2:3705,71_1:6659,71_2:4207,72_1:4300,72_2:1532,72_3:4152,73_1:5567,73_2:5101,74_1:6701,74_2:3927,75_1:4243,75_2:2515,75_3:3931,76_1:1641,76_2:4091,76_3:4848,77_1:8235,77_2:2747,78_1:4849,78_2:5056,79_1:5915,79_2:5590,80_1:3696,80_2:2078,80_3:4426,81_1:4161,81_2:4175,82_1:6745,82_2:3507,83_1:6131,83_2:3999,84_1:6167,84_2:4087,85_1:5318,85_2:5213,86_1:6083,86_2:4221,87_1:5579,87_2:4507,88_1:6166,88_2:3946,89_1:5705,89_2:4680,90_1:4851,90_2:5141,91_1:6238,91_2:4483,92_1:5236,92_2:5956,93_1:5912,93_2:4337,94_1:6005,94_2:4534,95_1:6268,95_2:4058,96_1:5524,96_2:5001,97_1:5991,97_2:4407,98_1:6220,98_2:3854,99_1:6809,99_2:3737,100_1:6160,100_2:4640,101_1:7723,101_2:2329,102_1:6903,102_2:3781,103_1:5787,103_2:4302,104_1:5245,104_2:5319,105_1:5999,105_2:4550,106_1:7360,106_2:2509,107_1:5823,107_2:4308,108_1:6985,108_1b:2570,108_2:3495,109_1:6418,109_2:4319,110_1:6368,110_2:3442,111_1:7588,111_2:2676,112_1:5346,112_2:5757,113_1:4920,113_2:5656,114_1:5637,114_2:4946,115_1:5204,115_2:5035,116_1:6436,116_2:4303,117_1:6056,117_2:4088,118_1:7281,118_2:3463,119_1:5682,120_1:4173,121_1:5262,121_2:5150,122_1:5513,122_2:4980,123_1:5409,123_2:5220,124_1:6542,124_2:3487,125_1:5820,125_2:5028,126_1:5300,126_2:3602,127_1:7049,127_2:1796,127_3:1456,128_1:5692,128_2:4751,129_1:5557,129_2:4699,130_1:4743,130_2:3104,130_3:2160,131_1:3809,131_2:4245,131_3:6198,131_4:4810,131_5:1675")
  .split(',').map(function (x) { const p = x.split(':'); return { code: p[0], dur: Number(p[1]) / 3600 }; });

// opts.fr: { days: ISO date the last log is on ('' = none), start: first FR day }
function __buildFrBook(opts) {
  const start = opts.start || '2027-01-16', book = new __Book('FR_BOOK');
  let cum = 0;
  const lecRows = [['FR lecture list'], [''], ['Day', 'Lecture', 'Topic', 'Book', 'Book chapter', 'Duration (h:mm:ss)', 'Time @ speed', 'Planned finish', '', 'Question nos.', 'Concepts', 'Exam-hot', 'Cum. start (video hrs)']];
  __FR_LECS.forEach(function (l) {
    l.start = cum;
    lecRows.push([Number(l.code.split('_')[0]), l.code, 'Topic ' + l.code, '', '', __timeCell(l.dur), __timeCell(l.dur), '', '', '', 'Concept ' + l.code, '', cum]);
    cum += l.dur;
  });
  lecRows.push(['', '', 'TOTAL', '', '', '', '', '', '', '', '', '', '']);
  const open = __FR_LECS.find(function (l) { return l.code === '27_2'; });
  let pos = open.start + open.dur, watched = pos;
  const H = ['Date', 'Day', 'Week', 'Lecture hrs', 'Revision hrs', 'Total hrs', 'Lecture Days', 'Book', 'What to watch (video timestamps)', 'Revision', 'Done?', 'Notes',
    'Concepts covered', 'Exam-hot today', 'Stopped at: lecture', 'Stopped at: time', 'Ahead (+) / behind (−) hrs', 'Plan position (video hrs)', 'Day off? (Y)', 'Start pos (hrs)',
    'Start lecture #', 'End lecture #', 'Locked lecture hrs (days before apply-from)', 'Locked revision hrs (days before apply-from)', 'Week start #', 'Chapter-end note', 'Week priority',
    'Week concepts', 'Test hrs', 'Test', 'Revised till: lecture', 'Override lecture hrs (before tests; blank = normal)', 'Override revision hrs (blank = normal)'];
  const daily = [['FR Daily Plan'], [''], [''], H];
  for (let i = 0; i < 120; i++) {
    const iso = __addDays(start, i), dow = __dow(iso);
    const lec = Math.min(cum - pos, dow === 6 ? 3.5 : (dow === 0 ? 3 : 5)), rev = pos >= cum ? 0 : (dow === 6 ? 5.5 : (dow === 0 ? 5 : 0));
    const row = H.map(function () { return ''; });
    row[0] = __istDate(iso); row[1] = __DAYS[dow]; row[3] = lec; row[4] = rev; row[5] = lec + rev; row[19] = pos;
    pos = Math.min(cum, pos + lec); row[17] = pos;
    if (opts.days && iso <= opts.days) {
      watched = Math.min(cum, watched + lec * 0.9);
      const at = __lecAt(__FR_LECS, watched);
      row[14] = at.lec.code; row[15] = __timeCell(at.off); row[16] = watched - pos;
      if (iso < opts.days) row[10] = 'Yes';
    }
    daily.push(row);
  }
  book.add('Summary', [['FR Plan Summary', ''], ['', ''], ['INPUTS', ''], ['Weekday lecture hrs', 5], ['Saturday lecture hrs', 3.5], ['Sunday lecture hrs', 3],
    ['Weekday revision hrs', 0], ['Saturday revision hrs', 5.5], ['Sunday revision hrs', 5], ['New hours apply from', __istDate(start)],
    ['Hard deadline', __istDate('2027-04-30')], ['Revision deadline', __istDate('2027-05-23')], ['OUTPUT', '']]);
  book.add('Daily Plan', daily);
  book.add('Lectures', lecRows);
  book.add('Lock backup', []);
  __books.FR_BOOK = book;
  __props.FR_SPREADSHEET_ID = 'FR_BOOK';
}
