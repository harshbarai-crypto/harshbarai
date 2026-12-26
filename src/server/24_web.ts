// AFM WC 27 · 24_web.ts · v13.4.7
// Web entry points (page, widget JSON, RPC) and the installed triggers / editor-only audits.

const ALLOWED_INCLUDES_ = ['Styles', 'AppScript'];
function include(filename: unknown): string {
  const name = str(filename).trim();
  if (!ALLOWED_INCLUDES_.includes(name)) throw new Error('Forbidden include target.');
  return HtmlService.createHtmlOutputFromFile(name).getContent();
}

/** ?api=1: the small JSON the iOS widget reads. Health numbers and the coach line only with the PIN. */
function widgetPayload(state: ReturnType<typeof getAppState>, isAuthed: boolean) {
  const s = state as AppState; // the friend view keeps every field read here; private ones are read only when authed
  const { liveMatch: lm, studyStats: st, v1146: v } = s;
  const trend = v.backlogTrend14;
  return {
    version: CONFIG.VERSION, todayISO: s.todayISO, generatedAt: new Date().toISOString(),
    todayLabel: s.todayLabel, todayDayShort: s.todayDayShort, todayIsRain: s.todayIsRain, todayIsPlannedOff: s.todayIsPlannedOff,
    todayWatchedMins: s.todayWatchedMins, todayRevDoneMins: s.todayRevDoneMins, todayTargetMins: s.todayTargetMins, todayRevTargetMins: s.todayRevTargetMins,
    score: `${lm.runs}-${lm.wickets}`, oppCode: firstStr(lm.code, 'OPP'), targetRuns: lm.target,
    perfScore: st.perfScore, daysBehind: st.daysBehind, cutoffProbPct: s.quantStats.monteCarlo.probByDeadlinePct,
    deadlineLabel: 'GOAL', // v12.8.6: the odds are for the whole goal
    weekLecHrs: st.thisWeekLecHrs, weekLecTarget: numOrDefault(st.thisWeekLecTargetHrs, 32),
    oldestUnrevCode: st.oldestUnrevCode, oldestUnrevDays: st.oldestUnrevDays,
    lecLeftHrs: Math.round(st.goal.lecLeftHrs), revLeftHrs: Math.round(st.goal.revLeftHrs), warningCount: s.warnings.length,
    ...widgetHealth(s, isAuthed),
    weekDays: trend.slice(-7).map((r) => ({
      day: r.dayShort.slice(0, 3), iso: r.iso, actualH: r1(r.totalActual), targetH: r1(r.totalTarget),
      pct: r.totalTarget > 0 ? Math.round((r.totalActual / r.totalTarget) * 100) : 0, isOff: r.isOff, isToday: r.iso === s.todayISO
    })),
    crashRiskPct: isAuthed ? v.crashRiskPct : null, sleepDebt7dHrs: isAuthed ? v.sleepDebt7dHrs : null,
    coachTop: isAuthed ? coachTopOf(s.coachCards[0]) : null, // friends never get coach cards
    revDroughtDays: v.revDroughtDays, wakeLabel: isAuthed ? v.wakeLabel : '',
    ...widgetBacklog(trend[trend.length - 1])
  };
}

/** Last night's sleep, screen time, HRV and resting HR: owner only. */
function widgetHealth(s: AppState, isAuthed: boolean) {
  if (!isAuthed) return { sleepMin: null, screenTimeMin: null, hrvMs: null, rhrBpm: null };
  const today = s.lifeData.today;
  return {
    sleepMin: isNum(today?.sleepMin) ? Math.round(today.sleepMin) : null,
    screenTimeMin: isNum(today?.screenTimeMin) ? Math.round(today.screenTimeMin) : null,
    hrvMs: s.lifeData.yesterdayHrv?.value ?? null, rhrBpm: s.lifeData.latestHr?.value ?? null
  };
}

const WIDGET_LEVEL: Record<Severity, 'alert' | 'warn' | 'info'> = { CRITICAL: 'alert', HIGH: 'warn', WATCH: 'info' };
function coachTopOf(top: CoachCard | undefined) {
  return top ? { level: WIDGET_LEVEL[top.severity], title: firstStr(top.number, top.tag), msg: firstStr(top.copy, top.tapeLine) } : null;
}

/** Today's backlog and the share of it that is revision. */
function widgetBacklog(last: LedgerDay | undefined) {
  if (!last) return { backlogTotalHrs: null, backlogRevSharePct: 0 };
  const bkTot = r1(last.totalBacklog), bkRev = r1(last.revBacklog);
  return { backlogTotalHrs: bkTot, backlogRevSharePct: bkTot > 0 ? clamp(Math.round((bkRev / bkTot) * 100), 0, 100) : 0 };
}

function doGet(e?: { parameter?: Record<string, string | undefined> }) {
  const q = e?.parameter;
  if (q?.api === '1') {
    const reqKey = firstStr(q.k, q.key).trim();
    const isAuthed = reqKey !== '' && verifyApiKey_(reqKey);
    const state = getAppState({ apiKey: isAuthed ? reqKey : '', subject: str(q.subject) });
    return ContentService.createTextOutput(JSON.stringify(widgetPayload(state, isAuthed))).setMimeType(ContentService.MimeType.JSON);
  }
  return HtmlService.createTemplateFromFile('Index')
    .evaluate()
    .setTitle('AFM WC 27')
    .addMetaTag('viewport', 'width=device-width, initial-scale=1.0, maximum-scale=1.0, user-scalable=no, viewport-fit=cover')
    .setXFrameOptionsMode(HtmlService.XFrameOptionsMode.DEFAULT);
}

const RPC_: Record<string, (...args: unknown[]) => unknown> = {
  getAppState, saveEndOfDay, saveUiModes, setDayMode
};

/** Errors anyone may read. The page needs the last one to send a friend back to AFM. */
const PUBLIC_ERRORS_ = ['Read-only mode: owner PIN required.', 'Too many failed PIN attempts', 'FR sheet not connected yet'];

/** POST {fn, args}: the allowlisted RPCs. Errors are masked as 'Request failed.' unless the caller holds the PIN. */
function doPost(e?: { postData?: { contents?: unknown } }) {
  const reply = (body: object) => ContentService.createTextOutput(JSON.stringify(body)).setMimeType(ContentService.MimeType.JSON);
  try {
    REQUEST_AUTHED_ = false;
    const { handler, args } = rpcCall(rpcBody(e));
    return reply({ ok: true, data: handler(...args) });
  } catch (err) {
    console.error(err);
    const msg = errMsg(err);
    const shown = REQUEST_AUTHED_ || PUBLIC_ERRORS_.some((start) => msg.startsWith(start));
    return reply({ ok: false, error: shown ? msg : 'Request failed.' });
  }
}

function rpcBody(e?: { postData?: { contents?: unknown } }): unknown {
  const body = e?.postData?.contents;
  if (typeof body !== 'string' || body.trim() === '') throw new Error('Missing POST body.');
  return JSON.parse(body) as unknown;
}

function rpcCall(parsed: unknown): { handler: (...args: unknown[]) => unknown; args: unknown[] } {
  const fn = isObj(parsed) && typeof parsed.fn === 'string' ? parsed.fn.trim() : '';
  const args = isObj(parsed) && Array.isArray(parsed.args) ? (parsed.args as unknown[]) : [];
  const handler = hasOwn(RPC_, fn) ? RPC_[fn] : undefined;
  if (!handler) throw new Error('Forbidden RPC function: ' + firstStr(fn, '(empty)'));
  return { handler, args };
}

// ----- Installed triggers (trailing underscore: not callable from google.script.run) -----

/** Run fn under the script lock if it frees up within 10s; otherwise record why and skip. */
function tryScriptLock(onBusy: () => void, fn: () => void): void {
  const lock = LockService.getScriptLock();
  if (!lock.tryLock(10000)) {
    onBusy();
    return;
  }
  try {
    fn();
  } finally {
    lock.releaseLock();
  }
}

/** A stale day mode (set on an earlier study day) is pruned at the rollover. */
function pruneStaleDayMode(todayISO: string): void {
  const parsed = readJsonProp(subjectKey('UI_MODES_JSON'));
  if (parsed === null) return;
  const clean = normalizeUiModes_(parsed, todayISO);
  if (isObj(parsed) && Boolean(parsed.dayMode) && !clean.dayMode) props().setProperty(subjectKey('UI_MODES_JSON'), JSON.stringify({ ...clean, rev: clean.rev + 1 }));
}

/** Yesterday is closed as Done only if a lecture or revision was logged (and it was not an off day). */
function autoMarkYesterdayDone(ss: Spreadsheet, endedISO: string): void {
  const g = readDaily(ss);
  const { col } = g;
  if (col.date < 0 || col.done < 0) return;
  const hit = datedRows(g).find((x) => x.iso === endedISO);
  if (!hit) return;
  const lecH = cellAt(hit.row, col.lecHrs) ?? 0, revH = cellAt(hit.row, col.revHrs) ?? 0;
  if (isSheetErrorVal_(lecH) || isSheetErrorVal_(revH)) {
    recordOnEditError_(new Error(`Sheet formula error on ${endedISO} blocked autoCloseDay Done check.`), '1 AM run');
    return;
  }
  if (!loggedButOpen(hit.row, col, num(lecH) <= 0 && num(revH) <= 0)) return;
  g.sheet.getRange(hit.r + 1, col.done + 1).setValue('Yes');
  SpreadsheetApp.flush();
}

/** Not an off day (Y, or no lecture and no revision target), something logged, and not yet marked Done. */
function loggedButOpen(row: Cell[], col: Record<DailyCol, number>, noTarget: boolean): boolean {
  const isOff = isY(cellAt(row, col.dayOff)) || noTarget;
  const hasLog = txt(cellAt(row, col.stopLec)) !== '' || txt(cellAt(row, col.revTill)) !== '';
  return !isOff && hasLog && txt(cellAt(row, col.done)) === '';
}

/** 1:00 AM IST, for each subject: lock past targets, stamp the run, prune a stale day mode, auto-close yesterday. */
function autoCloseDay_(): void {
  runForSubjects_('1 AM run', closeSubjectDay);
}

function closeSubjectDay(): void {
  invalidateAppStateCache_();
  const ss = getSubjectSpreadsheet_();
  const todayISO = getCurrentStudyDayISO_();
  try {
    lockPastPlanTargets_(ss, todayISO, { caller: 'autoCloseDay' });
    props().deleteProperty(subjectKey('LAST_ONEDIT_ERROR'));
  } catch (err) {
    recordOnEditError_(err, '1 AM run');
  }
  try {
    props().setProperty(subjectKey('LAST_AUTOCLOSE_TS'), new Date().toISOString());
  } catch {
    // only a health note: a failed write must not stop the prune and the Done check below
  }
  try {
    tryScriptLock(
      () => { recordOnEditError_(new Error('autoCloseDay modes lock timeout — stale dayMode prune skipped.'), '1 AM modes prune'); },
      () => { pruneStaleDayMode(todayISO); }
    );
  } catch (e) {
    recordOnEditError_(e, '1 AM modes prune');
  }
  // v11.1.4: exactly yesterday's study day, even if the trigger fires late
  tryScriptLock(
    () => { recordOnEditError_(new Error('autoCloseDay Done lock timeout — please verify yesterday Done? status.'), '1 AM run'); },
    () => { autoMarkYesterdayDone(ss, addDaysISO_(todayISO, -1)); }
  );
  invalidateAppStateCache_(); // again: a load that ran meanwhile may have cached yesterday as not done
}

const csvCell = (s: string): string => {
  return /[,"\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
};

/** Monday 2 AM: each subject's Daily Plan as CSV into Drive. */
function weeklyBackupCsv_() {
  return runForSubjects_('weekly backup', backupSubjectCsv);
}

function backupSubjectCsv() {
  const daily = getSheet_(getSubjectSpreadsheet_(), SHEETS.DAILY);
  const csv = daily.getDataRange().getDisplayValues().map((row) => row.map(csvCell).join(',')).join('\n');
  const todayISO = getCurrentStudyDayISO_();
  const folders = DriveApp.getFoldersByName(CONFIG.BACKUP_FOLDER);
  const folder = folders.hasNext() ? folders.next() : DriveApp.createFolder(CONFIG.BACKUP_FOLDER);
  folder.createFile(SUBJECT_.id + '_Daily_Plan_' + todayISO + '.csv', csv, MimeType.CSV);
  props().setProperty(subjectKey('LAST_BACKUP_ISO'), todayISO);
  return { ok: true, backupISO: todayISO };
}

/** Editor only: (re)install the two time triggers. */
function setupTriggers_(): void {
  const ours = ['autoCloseDay', 'weeklyBackupCsv', 'autoCloseDay_', 'weeklyBackupCsv_'];
  for (const t of ScriptApp.getProjectTriggers()) if (ours.includes(t.getHandlerFunction())) ScriptApp.deleteTrigger(t);
  ScriptApp.newTrigger('autoCloseDay_').timeBased().atHour(1).everyDays(1).inTimezone(CONFIG.TZ).create();
  ScriptApp.newTrigger('weeklyBackupCsv_').timeBased().onWeekDay(ScriptApp.WeekDay.MONDAY).atHour(2).inTimezone(CONFIG.TZ).create();
}

/** Editor only, read-only: every tab and row for sheet errors. */
function auditErrorSweep_() {
  const errRe = /^#(VALUE!|REF!|N\/A|DIV\/0!|NAME\?|NUM!|NULL!|ERROR!|LOADING\.\.\.)/i;
  const hits: string[] = [];
  for (const sh of getSubjectSpreadsheet_().getSheets()) {
    sh.getDataRange().getDisplayValues().forEach((row, r) => {
      row.forEach((cell, c) => {
        const s = cell.trim();
        if (errRe.test(s)) hits.push(`${sh.getName()}!R${r + 1}C${c + 1}=${s}`);
      });
    });
  }
  Logger.log(`Error sweep hits: ${hits.length}${hits.length > 0 ? ' -> ' + hits.join(', ') : ' (CLEAN)'}`);
  if (hits.length > 0) throw new Error('Error sweep FAILED: ' + hits.slice(0, 20).join(', '));
  return { ok: true, hits: 0 };
}

/** Editor only, read-only: Daily Plan invariants (I1 one row per date, no gaps; I3/I4 types; I5 D + E + AC = F). */
function auditInvariants_() {
  const sh = getSheet_(getSubjectSpreadsheet_(), SHEETS.DAILY);
  const n = Math.max(0, sh.getLastRow() - 4);
  const vals = n > 0 ? (sh.getRange(5, 1, n, Math.min(sh.getLastColumn(), 33)).getValues() as Grid) : [];
  const seen = new Set<string>();
  const issues: string[] = [];
  let prevIso = '';
  for (const [i, row] of vals.entries()) {
    const d = row[0];
    if (!(d instanceof Date)) {
      issues.push(`I4 row ${i + 5} not Date`);
      continue;
    }
    const iso = formatDateISO_(d);
    if (seen.has(iso)) issues.push('I1 dup date ' + iso);
    if (prevIso !== '' && diffDaysISO_(prevIso, iso) !== 1) issues.push(`I1 gap ${prevIso}->${iso}`);
    seen.add(iso);
    prevIso = iso;
    const sumErr = sumIssue(row, i + 5);
    if (sumErr !== null) issues.push(sumErr);
  }
  Logger.log(`Invariant issues: ${issues.length}${issues.length > 0 ? ' -> ' + issues.join('; ') : ' (CLEAN)'}`);
  return { ok: issues.length === 0, issues };
}

/** I3 types and I5 D + E + AC = F for one row. */
function sumIssue(row: Cell[], rowNo: number): string | null {
  const [dH, eH, fH, ac] = [row[3], row[4], row[5], row[28]];
  if (isSheetErrorVal_(ac) || typeof dH !== 'number' || typeof eH !== 'number' || typeof fH !== 'number') return `I3 err/non-num row ${rowNo}`;
  return Math.abs(dH + eH + num(ac) - fH) > 0.001 ? `I5 sum mismatch row ${rowNo}` : null;
}

function runLiveAudits(): void {
  assertOwnerOnly_();
  runForSubjects_('audit', () => {
    auditErrorSweep_();
    auditInvariants_();
  });
}
