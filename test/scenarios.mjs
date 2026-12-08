// Scenarios for the golden test. Each runs in a fresh fake Apps Script world. `now` is IST wall-clock time.
const K = "'1234'";
const AUTH = `{ apiKey: ${K} }`;
const A = { variant: 'A', lifeVariant: 'A', loggedThroughISO: '2026-12-06', lifeThroughISO: '2026-12-06' };
const B = { variant: 'B', lifeVariant: 'B', loggedThroughISO: '2026-12-06', lifeThroughISO: '2026-12-06' };
const PROPS = { API_KEY: '1234' };
const MODES = JSON.stringify({ rev: 3, dayMode: { mode: 'commute', iso: '2026-12-06' }, scenario: { mode: 'backlog', bkFromIso: '2026-12-07', bkToIso: '2026-12-20', bkBufferPct: 25, bkRatioMode: 'custom', bkWdL: 5, bkSatL: 7, bkSunL: '', bkWdR: 1.5, nrrMode: 'lectures', nrrDays: '14', nrrTargetPct: 80, bkWtWd: 1, updatedAt: 'x' } });
const EXP = JSON.stringify({ id: 'exp_1', name: 'No phone before 9', startISO: '2026-11-20', windowDays: 14, dayFilter: 'wd' });
const RICH = Object.assign({}, PROPS, { UI_MODES_JSON: MODES, ACTIVE_EXPERIMENT_JSON: EXP, LAST_BACKUP_ISO: '2026-11-30', LAST_AUTOCLOSE_TS: '2026-12-06T19:30:00Z', LAST_ONEDIT_ERROR: JSON.stringify({ ts: '2026-12-05 10:00:00', source: 'onEdit', message: 'boom' }) });
const TRIG = ['autoCloseDay_', 'weeklyBackupCsv_'];

const READS = [
  `getAppState(${AUTH})`,
  `getAppState({})`,
  `getAppState('0000')`,
  `doGet({ parameter: { api: '1', k: ${K} } })`,
  `doGet({ parameter: { api: '1' } })`,
  `getAppState({ apiKey: ${K}, forceFresh: true })`
];

function reads(name, now, world, props, extra) {
  return Object.assign({ name, now, world, props: props || RICH, triggers: TRIG, steps: READS }, extra || {});
}

const code = (i) => `__lecList[${i}].code`;

export const SCENARIOS = [
  reads('A sun mid-dec', '2026-12-06T10:00', A),
  reads('A before rollover', '2026-12-05T00:30', A, PROPS),
  reads('A unlogged gap tue', '2026-12-08T21:00', A),
  reads('A before plan', '2026-09-10T12:00', A),
  reads('A after plan', '2027-01-12T12:00', A),
  reads('A deadline day', '2026-12-31T23:00', A),
  reads('A mid nov', '2026-11-15T09:00', A),
  reads('A sat future', '2026-12-12T14:00', A),
  reads('A rev window', '2027-01-03T08:00', A),
  reads('A early oct', '2026-10-02T07:00', A),
  reads('A commute bench', '2026-12-09T21:00', Object.assign({}, A, { loggedThroughISO: '2026-12-08', lifeThroughISO: '2026-12-09' })),
  // detour (18:00 -> 23:30 on 14 Dec), day notes, 2 stretched days (line hidden), Lib + Office under 3 days, today not logged
  reads('A commute detour', '2026-12-16T21:00', Object.assign({}, A, { loggedThroughISO: '2026-12-15', lifeThroughISO: '2026-12-16' })),
  reads('A commute stretch', '2026-12-22T21:00', Object.assign({}, A, { loggedThroughISO: '2026-12-21', lifeThroughISO: '2026-12-22' })),
  reads('A commute stretch 3+', '2026-12-31T21:00', Object.assign({}, A, { loggedThroughISO: '2026-12-30', lifeThroughISO: '2026-12-31' })),
  reads('A no life', '2026-12-06T10:00', Object.assign({}, A, { lifeVariant: 'none' })),
  reads('A no feed tab', '2026-12-06T10:00', Object.assign({}, A, { lifeVariant: 'nofeed' })),
  reads('A stale life', '2026-12-06T10:00', Object.assign({}, A, { lifeThroughISO: '2026-11-20' })),
  reads('A open mode', '2026-12-06T10:00', A, { UI_MODES_JSON: '{bad json' }, { steps: [`getAppState({})`, `doGet({})`, `doGet({ parameter: { api: '1' } })`] }),
  reads('B sun', '2026-12-06T10:00', B),
  reads('C crash today', '2026-12-06T20:00', Object.assign({}, B, { lifeVariant: 'C' })),
  reads('C crash weekday', '2026-12-04T21:30', Object.assign({}, A, { lifeVariant: 'C', lifeThroughISO: '2026-12-04', loggedThroughISO: '2026-12-04' })),
  reads('D crash pending', '2026-12-03T19:00', Object.assign({}, B, { lifeVariant: 'D', lifeThroughISO: '2026-12-03', loggedThroughISO: '2026-12-03' })),
  reads('D boom-bust', '2026-12-07T09:00', Object.assign({}, B, { lifeVariant: 'C', lifeThroughISO: '2026-12-07', loggedThroughISO: '2026-12-07' })),
  reads('B mid nov', '2026-11-20T08:00', B),
  reads('B late dec', '2026-12-20T19:00', B),
  reads('B first days', '2026-10-03T12:00', B),
  reads('B sun 27', '2026-12-27T06:00', B),
  reads('B wed', '2026-12-02T15:00', B),
  reads('B thu', '2026-11-26T22:30', B),
  reads('B mon', '2026-11-09T11:00', B, PROPS),
  {
    name: 'W save flow', now: '2026-12-06T22:00', world: A, props: PROPS, triggers: TRIG, steps: [
      `getAppState(${AUTH}).latestStopLec`,
      `saveEndOfDay({ apiKey: ${K}, targetISO: '2026-12-06', stopLec: ${code(95)}, stopTime: '0:45:00', revisedTill: ${code(60)}, isDone: true, notes: 'good day', clientTs: Date.now(), clientMutationId: 'm1' })`,
      `saveEndOfDay({ apiKey: ${K}, targetISO: '2026-12-06', stopLec: ${code(95)}, stopTime: '0:45:00', isDone: true, clientTs: Date.now(), clientMutationId: 'm1' })`,
      `saveEndOfDay(Object.assign({ apiKey: ${K}, expectedRowRevision: 'nope' }, __prev.lastWriteMeta && __prev.lastWriteMeta.priorSnapshot || {}))`,
      `saveEndOfDay({ apiKey: ${K}, targetISO: '2026-12-06', stopLec: ${code(96)}, stopTime: '1:05', clientTs: Date.now(), clientMutationId: 'm2' })`,
      `saveEndOfDay(Object.assign({ apiKey: ${K}, expectedRowRevision: __prev.lastWriteMeta.rowRevision }, __prev.lastWriteMeta.priorSnapshot))`,
      `saveEndOfDay({ apiKey: ${K}, targetISO: '2026-12-06', stopLec: ${code(5)}, stopTime: '0:10:00', clientTs: Date.now() })`,
      `saveEndOfDay({ apiKey: ${K}, targetISO: '2026-12-06', stopLec: ${code(5)}, stopTime: '0:10:00', confirmBackwards: true, clientTs: Date.now() })`,
      `saveEndOfDay({ apiKey: ${K}, targetISO: '2026-12-06', stopLec: ${code(97)}, stopTime: '25:00', clientTs: Date.now() })`,
      `saveEndOfDay({ apiKey: ${K}, targetISO: '2026-12-06', stopLec: 'XX_1', clientTs: Date.now() })`,
      `saveEndOfDay({ apiKey: ${K}, targetISO: '2026-12-06', revisedTill: 'XX_2', clientTs: Date.now() })`,
      `saveEndOfDay({ apiKey: ${K}, targetISO: '2026-12-08', stopLec: ${code(97)}, clientTs: Date.now() })`,
      `saveEndOfDay({ apiKey: ${K}, targetISO: '2026-12-01', notes: 'old', clientTs: Date.now() })`,
      `saveEndOfDay({ apiKey: ${K}, targetISO: '2026-12-01', notes: '=old', allowHistoricalEdit: true, clientTs: Date.now() })`,
      `saveEndOfDay({ apiKey: ${K}, targetISO: '2026-12-05', isRain: true, notes: 'heavy', clientTs: Date.now() })`,
      `saveEndOfDay({ apiKey: ${K}, targetISO: '2026-12-05', isRain: true, notes: 'rain again', clientTs: Date.now() })`,
      `saveEndOfDay({ apiKey: ${K}, targetISO: '2026-12-05', stopLec: ${code(97)}, stopTime: '0:20:00', clientTs: Date.now() - 10 * 60000 })`,
      `saveEndOfDay({ apiKey: ${K}, targetISO: '2026-12-05', clientTs: 0, isDone: true })`,
      `saveEndOfDay({ apiKey: ${K}, targetISO: '2026-12-09' })`,
      `saveEndOfDay({ apiKey: ${K}, targetISO: '2030-01-01' })`,
      `saveEndOfDay({ apiKey: ${K}, sheetRow: 99, stopLec: ${code(98)}, clientTs: Date.now() + 999999 })`,
      `saveEndOfDay({ apiKey: ${K}, sheetRow: 2 })`,
      `saveEndOfDay({ apiKey: ${K}, sheetRow: getAppState(${AUTH}).todaySheetRow, notes: 'via row', isDone: true, clientTs: Date.now() })`,
      `saveEndOfDay({ apiKey: ${K}, isUndo: true, targetISO: '2026-12-06', expectedRowRevision: '' })`,
      `saveEndOfDay(null)`,
      `saveEndOfDay({ apiKey: '9' })`,
      `saveEndOfDay({ apiKey: ${K}, targetISO: '2026-12-06', isUndo: true, isRain: true, stopLec: ${code(98)}, stopTime: '1:00:00', revisedTill: ${code(61)}, isDone: true, expectedRowRevision: __props.LAST_SAVE_REV_2026_12_06 || __props['LAST_SAVE_REV_2026-12-06'] })`
    ]
  },
  {
    name: 'W modes', now: '2026-12-12T09:00', world: A, props: Object.assign({}, PROPS, { UI_MODES_JSON: MODES }), triggers: [], steps: [
      `setDayMode({ apiKey: ${K}, targetISO: '2026-12-12', mode: 'wfh' })`,
      `setDayMode('2026-12-13', 'off', { apiKey: ${K} })`,
      `setDayMode('2026-12-13', 'normal', ${K})`,
      `setDayMode('2026-12-14', 'wfh', ${K})`,
      `setDayMode('2026-12-12', 'party', ${K})`,
      `setDayMode('2026-02-30', 'wfh', ${K})`,
      `setDayMode('2027-03-06', 'wfh', ${K})`,
      `setDayMode({ apiKey: ${K}, mode: 'normal' })`,
      `saveUiModes({ apiKey: ${K}, dayMode: 'recovery' })`,
      `saveUiModes({ apiKey: ${K}, dayMode: { mode: 'home', iso: '2026-12-11' } })`,
      `saveUiModes({ apiKey: ${K}, dayMode: { mode: 'home', iso: '2026-12-11' }, scenarioMode: 'nrr' })`,
      `saveUiModes({ apiKey: ${K}, dayMode: 'auto', scenario: { mode: 'backlog', bkBufferPct: 400, nrrDays: 0, bkSatR: 'x' } })`,
      `saveUiModes({ apiKey: ${K}, dayMode: 'flying' })`,
      `saveUiModes({ apiKey: ${K}, scenarioMode: 'chaos' })`,
      `saveUiModes({ apiKey: ${K}, dayMode: null, scenarioMode: 'normal' })`,
      `saveUiModes('nope')`,
      `(__props.UI_MODES_JSON = '{oops', saveUiModes({ apiKey: ${K}, dayMode: 'home' }))`,
      `getAppState(${AUTH})`
    ]
  },
  {
    name: 'W auth+rpc', now: '2026-12-06T12:00', world: A, props: PROPS, triggers: TRIG, steps: [
      `doPost({ postData: { contents: JSON.stringify({ fn: 'getAppState', args: [{ apiKey: '1234' }] }) } }).text.length > 1000`,
      `doPost({ postData: { contents: JSON.stringify({ fn: 'evil', args: [] }) } }).text`,
      `doPost({ postData: { contents: '' } }).text`,
      `doPost({}).text`,
      `doPost({ postData: { contents: JSON.stringify({ fn: 'saveUiModes', args: [{ apiKey: '1234', dayMode: 'zz' }] }) } }).text`,
      `doPost({ postData: { contents: JSON.stringify({ fn: 'saveUiModes', args: [{ apiKey: 'bad', dayMode: 'home' }] }) } }).text`,
      `doPost({ postData: { contents: JSON.stringify({ fn: 'setDayMode', args: ['2026-12-12', 'off', '1234'] }) } }).text`,
      `doPost({ postData: { contents: '{bad' } }).text`,
      ...Array.from({ length: 10 }, () => `saveUiModes({ apiKey: '9999', dayMode: 'home' })`),
      `saveUiModes({ apiKey: ${K}, dayMode: 'home' })`,
      `doPost({ postData: { contents: JSON.stringify({ fn: 'clearExperiment', args: [{ apiKey: '1234' }] }) } }).text`, // removed feature: refused
      `getAppState(${AUTH}).readOnly`,
      `(__cache = {}, __props.API_KEY = '', saveUiModes({ apiKey: '', dayMode: 'home' }))`,
      `getAppState('').readOnly`,
      `include('Styles')`, `include('Index')`, `include()`,
      `extractApiKey_({ key: ' 12 ' }) + '|' + extractApiKey_({ k: 3 }) + '|' + extractApiKey_({ k: '4' }) + '|' + extractApiKey_(5)`,
      `runLiveAudits()`
    ]
  },
  {
    name: 'W triggers', now: '2026-12-07T01:05', world: B, props: Object.assign({}, PROPS, { UI_MODES_JSON: MODES }), triggers: TRIG, activeEmail: 'owner@example.com', steps: [
      `autoCloseDay_()`,
      `getAppState(${AUTH}).uiModes`,
      `repairLockedTargets_()`,
      `repairLockedTargets_({ dryRun: false })`,
      `weeklyBackupCsv_()`,
      `weeklyBackupCsv_()`,
      `auditErrorSweep_()`,
      `auditInvariants_()`,
      `runLiveAudits()`,
      `(setupTriggers_(), __triggers)`,
      `onEdit({ range: __books.AFM_BOOK.getSheetByName('Lectures').getRange(3, 1) })`,
      `onEdit({ range: __books.AFM_BOOK.getSheetByName('Summary').getRange(4, 2), oldValue: '3.5' })`,
      `onEdit({ range: __books.AFM_BOOK.getSheetByName('Summary').getRange(7, 2), oldValue: '' })`,
      `onEdit({ range: __books.AFM_BOOK.getSheetByName('Summary').getRange(4, 1, 3, 2) })`,
      `onEdit({ range: __books.AFM_BOOK.getSheetByName('Summary').getRange(12, 2), oldValue: '1' })`,
      `onEdit({ range: __books.AFM_BOOK.getSheetByName('AFM Daily Plan').getRange(9, 10) })`,
      `onEdit(null)`,
      [`2026-12-20T01:10`, `(__lockOk = false, autoCloseDay_())`],
      [`2026-12-20T01:10`, `(__lockOk = true, lockPastPlanTargets_(__books.AFM_BOOK, '2026-12-20', { caller: 'test', editedRow: 9, oldValue: 2 }))`],
      `getAppState(${AUTH}).health`
    ]
  },
  {
    name: 'W autoclose A', now: '2026-12-07T01:20', world: A, props: Object.assign({}, PROPS, { UI_MODES_JSON: JSON.stringify({ rev: 1, dayMode: { mode: 'home', iso: '2026-12-07' } }) }), triggers: [], steps: [
      `autoCloseDay_()`,
      `(__props.UI_MODES_JSON = 'x{', autoCloseDay_())`,
      `getAppState(${AUTH}).todayDone`,
      `(__books.AFM_BOOK.sheets = __books.AFM_BOOK.sheets.filter((s) => s.name !== 'Lock backup'), lockPastPlanTargets_(__books.AFM_BOOK, '2026-12-09'))`
    ]
  },
  {
    // Writing the "auto-close ran at" note fails (quota): yesterday must still be closed as Done.
    name: 'W autoclose stamp fails', now: '2026-12-07T01:20', world: A, props: PROPS, triggers: [], steps: [
      `(__failProps = ['LAST_AUTOCLOSE_TS'], autoCloseDay_())`,
      `(__failProps = [], getAppState(${AUTH}).todayDone)`
    ]
  }
];
