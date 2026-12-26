// Life Data Logger v13.1.2 (read-only export in fixtures/): bounce guards, retries, midnight, sleep. "BUG" = pins today's wrong behaviour.
import assert from 'node:assert/strict';
import { loggerWorld, read, suite } from './helpers.mjs';

const LOGGER = read('test/audit/fixtures/Logger.v13.1.2.gs');
const D = '2027-01-05'; // Tue
const world = (o) => loggerWorld([LOGGER], o);
/** Posts [field, time] pings in order and returns the last reply. */
const pings = (w, list, date = D) => list.map(([f, t]) => w.post({ date, [f + '_time']: t })).at(-1);
const day = (w, date = D) => Object.fromEntries(['home_departure', 'library_arrival', 'library_departure', 'office_arrival', 'office_departure', 'home_arrival'].map((f) => [f, w.cell(date, f + '_time')]));
const night = (start, end, stage = 'core') => ({ start, end, stage });

await suite('logger', {
  // ----- 1. lunch return -----
  'lunch return clears the lunch exit, and the evening exit is kept': () => {
    const w = world();
    const r = pings(w, [['office_arrival', '11:05'], ['office_departure', '13:30'], ['office_arrival', '14:10']]);
    assert.deepEqual(r.cleared_fields, ['office_departure_time']);
    assert.equal(day(w).office_departure, '');
    pings(w, [['office_departure', '18:20']]);
    assert.deepEqual([day(w).office_arrival, day(w).office_departure], ['11:05', '18:20']);
  },
  'lunch limits: 15 and 120 minutes count, 14 and 121 do not; 15:59 counts, 16:00 does not': () => {
    for (const [out, back, cleared] of [['13:00', '13:14', false], ['13:00', '13:15', true], ['13:00', '15:00', true], ['13:00', '15:01', false], ['15:00', '15:59', true], ['15:00', '16:00', false]]) {
      const w = world(), r = pings(w, [['office_arrival', '11:00'], ['office_departure', out], ['office_arrival', back]]);
      assert.equal('cleared_fields' in r, cleared, `${out} to ${back}`);
      assert.equal(day(w).office_departure, cleared ? '' : out);
    }
  },
  'a lunch exit that was not cleared is still replaced by the evening exit': () => {
    const w = world();
    pings(w, [['office_arrival', '11:00'], ['office_departure', '13:00'], ['office_arrival', '15:30'], ['office_departure', '18:00']]);
    assert.equal(day(w).office_departure, '18:00');
  },
  'lunch guard stays quiet without a first arrival, or once home is reached': () => {
    const a = world();
    assert.equal('cleared_fields' in pings(a, [['office_departure', '13:00'], ['office_arrival', '13:40']]), false);
    const b = world();
    assert.equal('cleared_fields' in pings(b, [['office_arrival', '11:00'], ['office_departure', '13:00'], ['home_arrival', '13:30'], ['office_arrival', '13:50']]), false);
    assert.equal(day(b).office_departure, '13:00');
  },
  'a late copy of the morning arrival never clears the real exit': () => {
    const w = world();
    pings(w, [['office_arrival', '11:00'], ['office_departure', '13:00'], ['office_arrival', '11:00']]);
    assert.equal(day(w).office_departure, '13:00');
  },
  'EDGE P2-9: pings out of order (return first, lunch exit after) leave the lunch exit until the evening one': () => {
    const w = world();
    pings(w, [['office_arrival', '11:00'], ['office_arrival', '14:00'], ['office_departure', '13:15']]);
    assert.equal(day(w).office_departure, '13:15');
    pings(w, [['office_departure', '18:00']]);
    assert.equal(day(w).office_departure, '18:00');
  },
  // ----- 2. library break -----
  'library break clears the first exit, inside 15 to 120 minutes only': () => {
    for (const [back, cleared] of [['08:14', false], ['08:15', true], ['10:00', true], ['10:01', false]]) {
      const w = world(), r = pings(w, [['library_arrival', '06:25'], ['library_departure', '08:00'], ['library_arrival', back]]);
      assert.equal('cleared_fields' in r, cleared, back);
      assert.equal(day(w).library_arrival, '06:25');
    }
  },
  'library guard stays quiet once the office or home has pinged': () => {
    for (const f of ['office_arrival', 'office_departure', 'home_arrival']) {
      const w = world(), r = pings(w, [['library_arrival', '06:25'], ['library_departure', '09:50'], [f, '11:05'], ['library_arrival', '11:30']]);
      assert.equal('cleared_fields' in r, false, f);
      assert.equal(day(w).library_departure, '09:50');
    }
  },
  'EDGE P2-9: after a library break with no second exit ping, the exit stays blank': () => {
    const w = world();
    pings(w, [['library_arrival', '06:25'], ['library_departure', '08:00'], ['library_arrival', '08:30'], ['office_arrival', '11:05']]);
    assert.equal(day(w).library_departure, '');
  },
  // ----- 3. home turn-back -----
  'home turn-back: only the second leave removes the first trip': () => {
    const w = world();
    pings(w, [['home_departure', '05:15'], ['home_arrival', '05:35']]);
    assert.deepEqual([day(w).home_departure, day(w).home_arrival], ['05:15', '05:35'], 'nothing removed yet');
    const r = pings(w, [['home_departure', '05:50']]);
    assert.deepEqual(r.cleared_fields, ['home_departure_time', 'home_arrival_time']);
    assert.deepEqual([day(w).home_departure, day(w).home_arrival], ['05:50', '']);
  },
  'home limits: 45 minutes counts, 46 does not; leaving again at 11:59 counts, 12:00 does not': () => {
    for (const [out, back, again, cleared] of [['05:00', '05:45', '06:00', true], ['05:00', '05:46', '06:00', false], ['11:20', '11:40', '11:59', true], ['11:20', '11:40', '12:00', false]]) {
      const w = world(), r = pings(w, [['home_departure', out], ['home_arrival', back], ['home_departure', again]]);
      assert.equal('cleared_fields' in r, cleared, [out, back, again].join(' '));
      assert.equal(day(w).home_departure, cleared ? again : out);
    }
  },
  'home guard: any library or office ping means the first trip was real': () => {
    for (const f of ['library_arrival', 'library_departure', 'office_arrival', 'office_departure']) {
      const w = world();
      pings(w, [['home_departure', '05:15'], [f, '05:25'], ['home_arrival', '05:40'], ['home_departure', '06:00']]);
      assert.equal(day(w).home_departure, '05:15', f);
    }
  },
  'home guard: leaving again in the same minute as coming back still counts': () => {
    const w = world();
    assert.ok(pings(w, [['home_departure', '05:15'], ['home_arrival', '05:35'], ['home_departure', '05:35']]).cleared_fields);
  },
  'two turn-backs in one morning keep only the last leave': () => {
    const w = world();
    pings(w, [['home_departure', '05:00'], ['home_arrival', '05:10'], ['home_departure', '05:20'], ['home_arrival', '05:30'], ['home_departure', '05:45']]);
    assert.deepEqual([day(w).home_departure, day(w).home_arrival], ['05:45', '']);
  },
  // ----- retries, midnight -----
  'an exact repeat of any ping changes nothing': () => {
    const w = world(), list = [['home_departure', '05:15'], ['library_arrival', '06:25'], ['library_departure', '09:50'], ['office_arrival', '11:05'], ['office_departure', '18:00'], ['home_arrival', '19:30']];
    pings(w, list);
    const before = day(w);
    for (const p of list) assert.equal(pings(w, [p]).action, 'unchanged', p[0]);
    assert.deepEqual(day(w), before);
  },
  'the same event_id twice is written once': () => {
    const w = world(), body = { date: D, office_arrival_time: '11:05', event_id: 'e1' };
    assert.equal(w.post(body).action, 'inserted');
    const n = w.writes();
    assert.equal(w.post(body).action, 'duplicate_event');
    assert.equal(w.writes(), n);
  },
  'earliest / latest: arrivals keep the first time, exits keep the last, in any order': () => {
    const w = world();
    pings(w, [['office_departure', '18:10'], ['office_departure', '17:00'], ['office_arrival', '11:20'], ['office_arrival', '11:05']]);
    assert.deepEqual([day(w).office_arrival, day(w).office_departure], ['11:05', '18:10']);
  },
  'EDGE P2-8: home at 00:30 sent under the old date is stored as the start of that day': () => {
    const w = world();
    pings(w, [['home_departure', '09:20'], ['home_arrival', '00:30']]);
    assert.equal(day(w).home_arrival, '00:30', 'earlier than the 09:20 leave, so Analysis leaves the day blank');
    const v = world();
    pings(v, [['home_arrival', '19:00'], ['home_arrival', '00:30']]);
    assert.equal(day(v).home_arrival, '19:00', 'the real, later arrival is ignored');
  },
  'EDGE P2-8: home at 00:30 sent under the new date switches off that day\'s lunch guard': () => {
    const w = world(), r = pings(w, [['home_arrival', '00:30'], ['office_arrival', '11:00'], ['office_departure', '13:00'], ['office_arrival', '13:40']]);
    assert.equal('cleared_fields' in r, false);
    assert.equal(day(w).office_departure, '13:00');
  },
  // ----- sleep: why a night can stay blank -----
  'a normal Sunday night is stored like any other: there is no weekday rule in the Logger': () => {
    for (const [d, p] of [['2027-01-03', '2027-01-02'], ['2027-01-05', '2027-01-04']]) { // Sun, Tue
      const w = world();
      w.post({ date: d, sleep_intervals: [night(`${p} 23:40`, `${d} 03:00`), night(`${d} 03:10`, `${d} 08:10`, 'rem')] });
      assert.equal(w.cell(d, 'sleep_overnight_min'), '500');
    }
  },
  'sleep across midnight and waking after noon still belong to the wake date': () => {
    const w = world();
    assert.equal(w.post({ date: D, sleep_intervals: [night('2027-01-05 02:00', '2027-01-05 11:50'), night('2027-01-05 12:05', '2027-01-05 13:00')] }).ok, true);
    assert.equal(w.cell(D, 'sleep_overnight_min'), '645');
  },
  'BUG P1-7: no usable sleep is answered with a plain ok, while the other fields are saved': () => {
    for (const intervals of [[], [night('2027-01-05 01:00', '2027-01-05 08:00', 'inBed')], [night('2027-01-05 14:00', '2027-01-05 15:30')]]) {
      const w = world(), r = w.post({ date: D, steps: 500, sleep_intervals: intervals });
      assert.deepEqual([r.ok, r.updated_fields, 'warning' in r], [true, ['steps'], false]);
      assert.equal(w.cell(D, 'sleep_overnight_min'), '');
    }
  },
  'BUG P1-7: a retry with the same event_id that now has the sleep is thrown away': () => {
    const w = world();
    w.post({ date: D, steps: 500, sleep_intervals: [], event_id: 'morning' });
    const r = w.post({ date: D, steps: 500, sleep_intervals: [night('2027-01-05 00:30', '2027-01-05 08:00')], event_id: 'morning' });
    assert.equal(r.action, 'duplicate_event');
    assert.equal(w.cell(D, 'sleep_overnight_min'), '');
  },
  'one bad field refuses the whole post, sleep included, and says why': () => {
    const good = [night('2027-01-05 00:30', '2027-01-05 08:00')];
    for (const [extra, error] of [[{ hrv_sdnn_ms: 0 }, 'out_of_range'], [{ resting_hr_bpm: 0 }, 'out_of_range'], [{ steps: '1,234' }, 'invalid_numeric_value'], [{ mood: 5 }, 'unknown_field'],
      [{ sleep_intervals: [...good, night('2027-01-05 08:05', '2027-01-05 08:20', 'dozing')] }, 'unknown_sleep_stage'],
      [{ sleep_intervals: [...good, night('2027-01-05 23:50', '2027-01-06 00:20')] }, 'wake_date_mismatch']]) {
      const w = world();
      assert.deepEqual(w.post({ date: D, sleep_intervals: good, ...extra }), { ok: false, error });
      assert.equal(w.cell(D, 'date'), null, 'no row was made');
    }
  },
  'last night sent under the wrong date is refused, never filed on the wrong day': () => {
    const w = world();
    const r = w.post({ date: '2027-01-04', sleep_intervals: [night('2027-01-03 00:30', '2027-01-03 08:00')] }); // Sunday's sleep, posted as Monday
    assert.deepEqual(r, { ok: false, error: 'no_valid_fields' });
    assert.equal(w.cell('2027-01-04', 'sleep_overnight_min'), null);
    assert.equal(w.cell('2027-01-03', 'sleep_overnight_min'), null);
  },
  'a break of over 2 hours in the night keeps only the longer half': () => {
    const w = world();
    w.post({ date: D, sleep_intervals: [night('2027-01-04 23:00', '2027-01-05 02:00'), night('2027-01-05 04:01', '2027-01-05 08:01')] });
    assert.equal(w.cell(D, 'sleep_overnight_min'), '240');
  },
  'a shorter late copy never replaces a longer night': () => {
    const w = world();
    w.post({ date: D, sleep_intervals: [night('2027-01-05 00:00', '2027-01-05 07:00')] });
    w.post({ date: D, sleep_intervals: [night('2027-01-05 02:00', '2027-01-05 07:00')] });
    assert.equal(w.cell(D, 'sleep_overnight_min'), '420');
  }
});
