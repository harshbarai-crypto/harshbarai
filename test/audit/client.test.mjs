// The phone side: widget study date, the offline queue and size limits of the server's 3-minute copies. "BUG" = pins today's wrong behaviour.
import assert from 'node:assert/strict';
import vm from 'node:vm';
import { appWorld, at, fnSource, LIMIT_CACHE, queuePage, read, refuseCache, suite, WIDGETS, widgetDate } from './helpers.mjs';

const page = read('gas/AppScript.html'), pwa = read('build_pwa.mjs');

await suite('client', {
  'widget date is right from 06:30 IST on': () => {
    for (const f of WIDGETS) assert.equal(widgetDate(read(f), '2026-12-26T06:30'), '2026-12-26');
  },
  'BUG P1-3: from 01:00 to 06:29 IST both widgets think it is still yesterday': () => {
    for (const f of WIDGETS) for (const t of ['01:00', '04:20', '06:29']) assert.equal(widgetDate(read(f), `2026-12-26T${t}`), '2026-12-25', 'should be 2026-12-26');
  },
  'offline: a queued save stays queued': async () => {
    const q = queuePage(page, pwa, { networkError: true });
    await q.flush();
    assert.deepEqual([q.queued(), q.rejected()], [['2026-12-26'], []]);
  },
  'online: the queued save is sent once and leaves the queue': async () => {
    const q = queuePage(page, pwa, { status: 200, text: JSON.stringify({ ok: true, data: { todayISO: '2026-12-26' } }) });
    await q.flush();
    assert.deepEqual([q.queued(), q.rejected(), q.sent()], [[], [], 1]);
  },
  'a real refusal (wrong PIN) moves the save to Sync Issues, where Retry keeps it': async () => {
    const q = queuePage(page, pwa, { status: 200, text: JSON.stringify({ ok: false, error: 'Read-only mode: owner PIN required.' }) });
    await q.flush();
    assert.deepEqual([q.queued(), q.rejected()], [[], ['2026-12-26']]);
  },
  'BUG P1-6: a short Google outage also takes the save out of the automatic queue': async () => {
    for (const res of [{ status: 503, text: '' }, { status: 429, text: '' }, { status: 200, text: '<html>Service invoked too many times</html>' }]) {
      const q = queuePage(page, pwa, res);
      await q.flush();
      assert.deepEqual([q.queued(), q.rejected()], [[], ['2026-12-26']], 'should stay queued');
    }
  },
  'both 3-minute copies fit in Google\'s 100 KB per value on the plan\'s last day': () => {
    const w = appWorld('2026-12-31T10:00', { through: '2026-12-31' });
    w.run(LIMIT_CACHE);
    assert.equal(w.call('getAppState').lifeData.error ?? '', '');
    assert.ok(w.run('Object.keys(__cache).length') >= 3);
  },
  'BUG P2-4: when the Life Data copy is refused as too large, the whole Life tab turns into an error': () => {
    const w = appWorld('2026-12-06T10:00');
    w.run(refuseCache('life_data_feed'));
    assert.match(w.call('getAppState').lifeData.error, /too large/);
  },
  'BUG P2-4: when the app\'s own quick copy is refused, the load itself fails': () => {
    const w = appWorld('2026-12-06T10:00');
    w.run(refuseCache('APPSTATE'));
    assert.throws(() => w.call('getAppState'), /too large/);
  },
  'every top-level function the timetable tests cut out of the page still exists': () => {
    for (const n of ['recalcTimetableFromNow_', 'getIstNowMins', 'flushOfflineQueue', 'getIstStudyDayISO']) new vm.Script(fnSource(page, n));
    assert.ok(at('2026-12-26T00:00') > 0);
  }
});
