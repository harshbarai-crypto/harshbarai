// Draft direct-commute fix: SheetFormulas.gs + SheetFormulas.direct_route.patch. The real formula texts are evaluated.
import assert from 'node:assert/strict';
import vm from 'node:vm';
import { applyPatches, plain, RAW_HEADERS, read, suite } from '../../../test/audit/helpers.mjs';
import { evaluate } from './formula-eval.mjs';

const before = read('test/audit/fixtures/SheetFormulas.gs');
const { 'SheetFormulas.gs': draft } = applyPatches({ 'SheetFormulas.gs': before }, ['drafts/jan2027/direct-commute/SheetFormulas.direct_route.patch']);
const FLAG = 'DIRECT_ROUTE_FROM_PINGS: false';
const on = draft.replace(FLAG, 'DIRECT_ROUTE_FROM_PINGS: true');

const col = (n) => (n > 26 ? String.fromCharCode(64 + Math.floor((n - 1) / 26)) : '') + String.fromCharCode(65 + ((n - 1) % 26));
const ANALYSIS = ['date', 'app_minutes_on_date', 'afm_study_estimate_min', 'library_presence_min', 'office_presence_min', 'day_length_min', 'travel_min', 'route_type'];
const RAW_MAP = Object.fromEntries(RAW_HEADERS.map((h, i) => [h, i + 1]));
/** All builder columns get a letter; only the ones above matter here. */
function rowFormulas(src, r, settingsMap = {}) {
  const ctx = vm.createContext({ console });
  vm.runInContext(src, ctx);
  ctx.args = [r, new Proxy({}, { get: (_t, k) => (ANALYSIS.includes(k) ? ANALYSIS.indexOf(k) + 1 : 30) }), RAW_MAP, new Proxy({}, { get: () => 1 }), settingsMap];
  return plain(vm.runInContext('buildAnalysisRowFormulas_(...args)', ctx));
}
const hm = (t) => (t === '' ? null : (Number(t.slice(0, 2)) * 60 + Number(t.slice(3))) / 1440);
const FIELDS = ['home_departure_time', 'library_arrival_time', 'library_departure_time', 'office_arrival_time', 'office_departure_time', 'home_arrival_time'];
const D = '2027-01-06';

/** [route_type, travel_min] for one day of six "HH:MM" or '' pings. */
function route(src, times, { settingsMap = {}, settings = {}, today = '2027-01-10', dateCell = D } = {}) {
  const f = rowFormulas(src, 2, settingsMap);
  const raw = { A2: '2027-01-05', A3: D };
  FIELDS.forEach((h, i) => { raw[col(RAW_MAP[h]) + '3'] = hm(times[i]); });
  const sheets = { Analysis: { A2: dateCell, G2: f.travel_min, H2: f.route_type }, 'Daily Raw': raw, Settings: settings };
  return [evaluate(f.route_type, sheets, 'Analysis', today), evaluate(f.travel_min, sheets, 'Analysis', today)];
}
const DIRECT = ['09:20', '', '', '11:05', '18:00', '19:30'];
const FULL = ['05:15', '06:25', '09:50', '11:05', '18:00', '19:30'];
const CASES = {
  direct: DIRECT, full: FULL,
  onlyLibraryIn: ['05:15', '06:25', '', '11:05', '18:00', '19:30'], onlyLibraryOut: ['05:15', '', '09:50', '11:05', '18:00', '19:30'],
  noHomeArrival: ['09:20', '', '', '11:05', '18:00', ''], noOfficeExit: ['09:20', '', '', '11:05', '', '19:30'], noLeave: ['', '', '', '11:05', '18:00', '19:30'],
  homeAfterMidnight: ['09:20', '', '', '11:05', '22:30', '00:30'], outOfOrder: ['11:30', '', '', '11:05', '18:00', '19:30'], errand: ['11:00', '', '', '', '', '13:00'], nothing: ['', '', '', '', '', '']
};

await suite('direct commute draft', {
  'today\'s script: a direct day has no route and no commute': () => {
    assert.deepEqual(route(before, DIRECT), ['', '']);
  },
  'draft on: Home, Office, Home with no library pings counts as direct_office with both legs': () => {
    assert.deepEqual(route(on, DIRECT), ['direct_office', 195]); // 1h45 there, 1h30 back
  },
  'draft on: a full day is unchanged': () => {
    assert.deepEqual(route(on, FULL), ['full', 70 + 75 + 90]);
    assert.deepEqual(route(on, FULL), route(before, FULL));
  },
  'draft on: one library ping without the other stays blank, never counted as direct': () => {
    for (const k of ['onlyLibraryIn', 'onlyLibraryOut']) assert.deepEqual(route(on, CASES[k]), ['', ''], k);
  },
  'draft on: a missing office or home ping, times out of order and errands stay blank': () => {
    for (const k of ['noHomeArrival', 'noOfficeExit', 'noLeave', 'homeAfterMidnight', 'outOfOrder', 'errand', 'nothing']) assert.deepEqual(route(on, CASES[k]), ['', ''], k);
  },
  'draft on: future dates and blank rows stay blank': () => {
    assert.deepEqual(route(on, DIRECT, { today: '2027-01-05' }), ['', '']);
    assert.deepEqual(route(on, DIRECT, { dateCell: null }), ['', '']);
  },
  'flag off: every formula the script writes is letter for letter as before': () => {
    for (const s of [{}, { confirmed_direct_office_date: 5 }]) assert.deepEqual(rowFormulas(draft, 7, s), rowFormulas(before, 7, s));
  },
  'flag on: only route_type changes': () => {
    const a = rowFormulas(before, 7), b = rowFormulas(on, 7);
    assert.deepEqual(Object.keys(b).filter((k) => a[k] !== b[k]), ['route_type']);
  },
  'a date confirmed by hand in Settings still counts, flag on or off': () => {
    const o = { settingsMap: { confirmed_direct_office_date: 7 }, settings: { G2: D } };
    for (const src of [draft, on]) {
      assert.deepEqual(route(src, DIRECT, o), ['direct_office', 195]);
      assert.deepEqual(route(src, CASES.onlyLibraryIn, o), ['direct_office', 440]);
    }
  },
  'the draft gives the same answer as the formula already in the sheet (22 Dec backup) for every case': () => {
    const f = rowFormulas(before, 2).route_type;
    const live = f.replace('AND(FALSE,ISNUMBER(hd)', 'AND(NOT(ISNUMBER(la)),NOT(ISNUMBER(ld)),ISNUMBER(hd)'); // the backup's text
    assert.notEqual(live, f);
    for (const [name, times] of Object.entries(CASES)) {
      const raw = { A2: D };
      FIELDS.forEach((h, i) => { raw[col(RAW_MAP[h]) + '2'] = hm(times[i]); });
      assert.equal(evaluate(live, { Analysis: { A2: D }, 'Daily Raw': raw }, 'Analysis', '2027-01-10'), route(on, times)[0], name);
    }
  },
  'the script\'s "known broken formula" repair never touches the draft formula': () => {
    const ctx = vm.createContext({});
    vm.runInContext(on, ctx);
    for (const s of [{}, { confirmed_direct_office_date: 5 }]) { ctx.f = rowFormulas(on, 7, s).route_type; assert.equal(vm.runInContext('isKnownBrokenLiveFormula_(f)', ctx), false); }
  }
});
