// AFM WC 27 · 04_locks.ts · v13.4.7
// Past-day target locks (Daily Plan W/X + Summary!B10), their audit tab, and the onEdit trigger.

const LOCK_BACKUP_HEADERS = ['Timestamp (IST)', 'Function', 'Row date', 'Old W', 'Old X', 'Old B10', 'New W', 'New X', 'New B10'];

/** Audit rows go to the hidden "Lock backup" tab BEFORE any W/X/B10 write; a failure here aborts the write. */
function appendLockBackupRows_(ss: Spreadsheet, rows: Cell[][]): void {
  if (rows.length === 0) return;
  let sh = ss.getSheetByName(SHEETS.LOCK_BACKUP);
  if (!sh) {
    sh = ss.insertSheet(SHEETS.LOCK_BACKUP);
    sh.appendRow(LOCK_BACKUP_HEADERS);
    sh.hideSheet();
  } else {
    if (sh.getLastRow() === 0) sh.appendRow(LOCK_BACKUP_HEADERS);
    if (!sh.isSheetHidden()) sh.hideSheet();
  }
  for (const row of rows) sh.appendRow(row);
}

/**
 * How far the locks have got, from the "New B10" column of the audit tab ('' = no lock yet). Filled W/X cells alone don't
 * mean "locked": the AFM sheet has old numbers in them for days to come. Dates after todayISO (a typo in B10) don't count.
 */
function lockedUntil(ss: Spreadsheet, todayISO: string): string {
  const sh = ss.getSheetByName(SHEETS.LOCK_BACKUP);
  const rows = sh ? sh.getLastRow() - 1 : 0;
  if (!sh || rows < 1) return '';
  const vals = sh.getRange(2, LOCK_BACKUP_HEADERS.length, rows, 1).getValues() as Grid;
  return vals.map((r) => isoCell(r[0]) ?? '').reduce((max, iso) => (iso > max && iso <= todayISO ? iso : max), '');
}

/** skippedFrom: Summary!B10 itself was just moved by hand; days from here up to it are locked now, at the rates they showed. */
interface LockEditCtx { editedRow?: number; oldValue?: number | null; caller?: string; skippedFrom?: string }

/**
 * Locks Daily Plan W (lecture hrs) and X (revision hrs) for every unlocked day before cutoffISO
 * (B10 <= day < cutoff) at the rates in force before the edit, then moves Summary!B10 forward (never back).
 * Days a hand-moved B10 jumped over are caught up too. Without an edit, a missed day gets the rates it really had.
 */
function lockPastPlanTargets_(ss: Spreadsheet, cutoffISO: string, editCtx?: LockEditCtx): { lockedRows: number; cutoffISO?: string } {
  invalidateAppStateCache_();
  return withScriptLock('Busy locking past targets — please retry.', () => {
    const g = readDaily(ss);
    const sum = readSummary(ss);
    if (lockColsMissing(g)) return { lockedRows: 0 };
    const run = lockRunOf(sum.plan, cutoffISO, lockedUntil(ss, cutoffISO), editCtx);
    const { oldB10 } = run, advance = run.newB10 !== oldB10;
    const { updates, backup } = pastLockChanges(g, run);
    if (backup.length === 0 && advance) backup.push([run.ts, run.fnName, cutoffISO, '', '', oldB10, '', '', run.newB10]);
    appendLockBackupRows_(ss, backup);
    writeLockCells(g, updates);
    if (advance) {
      const [y, m, d] = isoParts(cutoffISO);
      sum.sheet.getRange(10, 2).setValue(new Date(y, m - 1, d));
    }
    SpreadsheetApp.flush();
    invalidateAppStateCache_(); // again: a load that ran during the writes may have cached the old targets
    return { lockedRows: updates.length, cutoffISO };
  });
}

function lockRunOf(plan: PlanConfig, cutoffISO: string, doneUntil: string, editCtx?: LockEditCtx): LockRun {
  const oldB10 = plan.newHoursFromISO, edited = editCtx?.editedRow !== undefined;
  const run = {
    cutoffISO, doneUntil, oldB10, newB10: cutoffISO > oldB10 ? cutoffISO : oldB10, ts: formatTimestampIST_(),
    skippedFrom: firstStr(editCtx?.skippedFrom, '9999'), ratesOn: edited ? () => ratesBeforeEdit(plan, editCtx) : ratesByDay(plan, cutoffISO),
    fnName: editCtx === undefined ? 'lockPastPlanTargets_' : firstStr(str(editCtx.caller), 'onEdit')
  };
  if (edited) noteRates_(plan, getCurrentStudyDayISO_());
  return run;
}

interface LockRun { cutoffISO: string; doneUntil: string; oldB10: string; newB10: string; skippedFrom: string; ratesOn: (iso: string) => Rates; ts: string; fnName: string }
interface LockUpdate { row: number; w: number; x: number }

function lockColsMissing(g: DailyGrid): boolean {
  const { date, day, lockLec, lockRev } = g.col;
  return g.vals.length < 5 || g.width < 24 || [date, day, lockLec, lockRev].some((c) => c < 0);
}

/** The plan rates as they were before this edit (the edited Summary cell's old value). */
function ratesBeforeEdit(plan: PlanConfig, editCtx?: LockEditCtx): Rates {
  const rates: Rates = { ...plan };
  const key = RATE_KEYS[(editCtx?.editedRow ?? 0) - 4];
  if (key !== undefined && typeof editCtx?.oldValue === 'number') rates[key] = editCtx.oldValue;
  return rates;
}

// ----- Rates per day: when the plan rates change, the day they were first seen on is remembered (Script Property, last 12) -----
// FR's sheet has no edit trigger, so if the 1 AM job fails and a rate is then changed, this is how the missed day keeps its own rate.
interface RateNote { iso: string; r: number[] }

function rateNotes(): RateNote[] {
  try {
    const v = readJsonProp(subjectKey('RATE_HISTORY'));
    return Array.isArray(v) ? (v as RateNote[]).filter((n) => isObj(n) && typeof n.iso === 'string' && Array.isArray(n.r) && n.r.length === RATE_KEYS.length) : [];
  } catch {
    return [];
  }
}

/** Never throws: it runs while the app loads. Writes only when a rate differs from the last note. */
function noteRates_(rates: Rates, iso: string): void {
  try {
    const notes = rateNotes(), last = notes[notes.length - 1], r = RATE_KEYS.map((k) => rates[k]);
    if (last && (last.iso > iso || last.r.join() === r.join())) return;
    props().setProperty(subjectKey('RATE_HISTORY'), JSON.stringify([...notes.filter((n) => n.iso !== iso), { iso, r }].slice(-12)));
  } catch (e) {
    console.error('rate history:', errMsg(e));
  }
}

/** Yesterday (the day a normal 1 AM run locks) has the current rates; a day missed before that has the ones noted for it. */
function ratesByDay(plan: PlanConfig, cutoffISO: string): (iso: string) => Rates {
  const yesterday = addDaysISO_(cutoffISO, -1), notes = rateNotes();
  noteRates_(plan, yesterday);
  return (iso) => {
    const note = iso < yesterday ? notes.filter((n) => n.iso <= iso).pop() : undefined;
    return note ? (Object.fromEntries(RATE_KEYS.map((k, i) => [k, note.r[i]])) as Rates) : plan;
  };
}

/** Before B10: only days it was moved past by hand. Already filled ones stay, unless that move is the edit being handled. */
function staysAsIs(run: LockRun, iso: string, isFilled: boolean): boolean {
  if (iso < run.doneUntil && isFilled) return true; // locked before: a blank, broken or moved-back B10 never re-prices it
  if (run.oldB10 === '' || iso >= run.oldB10) return false;
  return run.doneUntil === '' || iso < run.doneUntil || (isFilled && iso < run.skippedFrom);
}

/** W/X for each unlocked day before the cutoff that changes, with one backup row per change. */
function pastLockChanges(g: DailyGrid, run: LockRun): { updates: LockUpdate[]; backup: Cell[][] } {
  const updates: LockUpdate[] = [];
  const backup: Cell[][] = [];
  for (const { r, iso, row } of datedRows(g)) {
    if (iso >= run.cutoffISO) break;
    const oldW = blankAsEmpty(row[g.col.lockLec]);
    const oldX = blankAsEmpty(row[g.col.lockRev]);
    if (staysAsIs(run, iso, oldW !== '' && oldX !== '')) continue;
    const { w, x } = lockedTargetsOf(g, row, run.ratesOn(iso));
    if (oldW === w && oldX === x) continue;
    updates.push({ row: r + 1, w, x });
    backup.push([run.ts, run.fnName, iso, oldW, oldX, run.oldB10, w, x, run.newB10]);
  }
  return { updates, backup };
}

function lockedTargetsOf(g: DailyGrid, row: Cell[], rates: Rates): { w: number; x: number } {
  if (isY(cellAt(row, g.col.dayOff))) return { w: 0, x: 0 };
  const base = rateFor(rates, dayTypeOf(txt(row[g.col.day])));
  return { w: numCell(cellAt(row, g.col.ovLec)) ?? base.lec, x: numCell(cellAt(row, g.col.ovRev)) ?? base.rev };
}

type DayPlanCells = Record<'dayOff' | 'ovLec' | 'ovRev', Cell | undefined>;

function samePlanCells(a: DayPlanCells, b: DayPlanCells): boolean {
  return isY(a.dayOff) === isY(b.dayOff) && numCell(a.ovLec) === numCell(b.ovLec) && numCell(a.ovRev) === numCell(b.ovRev);
}

/**
 * Off, Normal or WFH is about to change on a day that is already locked: lock it again, with a backup row. Call it before
 * the day's own cells are written, so a failed try can simply be sent again. The day's old rate isn't stored, so Normal
 * gets today's rate. A day whose off mark and overrides stay as they are is never re-priced.
 */
function relockDay_(ss: Spreadsheet, g: DailyGrid, ref: DailyRowRef, next: DayPlanCells): void {
  const { col } = g;
  const old: DayPlanCells = { dayOff: cellAt(ref.row, col.dayOff), ovLec: cellAt(ref.row, col.ovLec), ovRev: cellAt(ref.row, col.ovRev) };
  if (lockColsMissing(g) || samePlanCells(old, next)) return;
  const { plan } = readSummary(ss), b10 = plan.newHoursFromISO;
  if (ref.iso >= b10 && ref.iso >= lockedUntil(ss, getCurrentStudyDayISO_())) return; // not locked yet: the nightly run will do it
  const row = [...ref.row];
  for (const k of ['dayOff', 'ovLec', 'ovRev'] as const) if (col[k] >= 0) row[col[k]] = next[k] ?? '';
  const { w, x } = lockedTargetsOf(g, row, plan);
  const oldW = blankAsEmpty(ref.row[col.lockLec]), oldX = blankAsEmpty(ref.row[col.lockRev]);
  if (oldW === w && oldX === x) return;
  appendLockBackupRows_(ss, [[formatTimestampIST_(), 'relockDay_', ref.iso, oldW, oldX, b10, w, x, b10]]);
  writeLockCells(g, [{ row: ref.r + 1, w, x }]);
}

function writeLockCells(g: DailyGrid, updates: readonly LockUpdate[]): void {
  const { lockLec, lockRev } = g.col;
  for (const u of updates) {
    if (lockRev === lockLec + 1) {
      g.sheet.getRange(u.row, lockLec + 1, 1, 2).setValues([[u.w, u.x]]);
    } else {
      g.sheet.getRange(u.row, lockLec + 1).setValue(u.w);
      g.sheet.getRange(u.row, lockRev + 1).setValue(u.x);
    }
  }
}

interface LockIssue { iso: string; row: number; field: 'W'; current: number; curX: Cell; expected: number }

function findDoubleDeductedTestDays(g: DailyGrid, plan: PlanConfig): LockIssue[] {
  const issues: LockIssue[] = [];
  for (const { r, iso, row } of datedRows(g)) {
    if (plan.newHoursFromISO !== '' && iso >= plan.newHoursFromISO) break;
    const testH = num(cellAt(row, g.col.testHrs));
    if (testH <= 0 || isY(cellAt(row, g.col.dayOff)) || typeof cellAt(row, g.col.ovLec) === 'number') continue;
    const current = num(cellAt(row, g.col.lockLec));
    const curX = g.col.lockRev >= 0 ? blankAsEmpty(row[g.col.lockRev]) : '';
    const expected = rateFor(plan, dayTypeOf(txt(row[g.col.day]))).lec;
    if (Math.abs(current - Math.max(0, expected - testH)) < 0.05 && current < expected - 0.1) {
      issues.push({ iso, row: r + 1, field: 'W', current, curX, expected });
    }
  }
  return issues;
}

/** C1f: finds locked test days whose W had the test hours taken off twice. dryRun (default) writes nothing. */
function repairLockedTargets_(dryRun?: boolean | { dryRun?: boolean }): { dryRun: boolean; issues: Omit<LockIssue, 'curX'>[] } {
  invalidateAppStateCache_();
  const isDry = !(dryRun === false || (typeof dryRun === 'object' && dryRun.dryRun === false));
  const scan = (): ReturnType<typeof repairLockedTargets_> => {
    const ss = getSubjectSpreadsheet_();
    const { plan } = readSummary(ss);
    const g = readDaily(ss);
    const issues = findDoubleDeductedTestDays(g, plan);
    if (!isDry && issues.length > 0 && g.col.lockLec >= 0) {
      const ts = formatTimestampIST_();
      const b10 = plan.newHoursFromISO;
      appendLockBackupRows_(ss, issues.map((i) => [ts, 'repairLockedTargets', i.iso, i.current, i.curX, b10, i.expected, i.curX, b10]));
      for (const i of issues) g.sheet.getRange(i.row, g.col.lockLec + 1).setValue(i.expected);
      SpreadsheetApp.flush();
      invalidateAppStateCache_();
    }
    const result = { dryRun: isDry, issues: issues.map(({ iso, row, field, current, expected }) => ({ iso, row, field, current, expected })) };
    Logger.log(JSON.stringify(result));
    return result;
  };
  return isDry ? scan() : withScriptLock('Busy repairing locked targets — please retry.', scan);
}

/** Simple trigger: drop caches; a Summary!B4:B9 rate edit, or a new B10, first locks past days at the old rate. */
function onEdit(e: GoogleAppsScript.Events.SheetsOnEdit | null): void {
  try {
    if (!e?.range) return;
    const sh = e.range.getSheet();
    invalidateAppStateCache_();
    const name = sh.getName().toLowerCase();
    if (name.includes(SHEETS.LECTURES.toLowerCase())) {
      cache().remove(subjectKey(CONFIG.CACHE_KEY_LECS));
      return;
    }
    if (name.includes(SHEETS.SUMMARY.toLowerCase()) && touchesRateCells(e.range)) lockAfterRateEdit(e.range, e.oldValue);
  } catch (err) {
    recordOnEditError_(err);
  }
}

/** The edit overlaps Summary!B4:B10: the plan rates and the day they apply from. */
function touchesRateCells(range: Range): boolean {
  const r = range.getRow(), c = range.getColumn();
  return c <= 2 && c + range.getNumColumns() - 1 >= 2 && r <= 10 && r + range.getNumRows() - 1 >= 4;
}

function lockAfterRateEdit(range: Range, old: string | undefined): void {
  const hasOld = old !== undefined && old !== '';
  if ((range.getNumRows() > 1 || range.getNumColumns() > 1) && !hasOld) {
    recordOnEditError_(new Error('Multi-cell paste on Summary!B4:B10 skipped past-day lock — edit one cell at a time so prior targets are preserved.'));
    return;
  }
  const oldValue = hasOld && !isNaN(Number(old)) ? Number(old) : null;
  if (range.getRow() === 10) {
    lockDaysJumpedOver(range.getSheet().getParent(), oldValue);
    return;
  }
  lockPastPlanTargets_(range.getSheet().getParent(), getCurrentStudyDayISO_(), { editedRow: range.getRow(), oldValue, caller: 'onEdit' });
  props().deleteProperty(subjectKey('LAST_ONEDIT_ERROR'));
}

/** B10 was just moved by hand. Past days between its old and new date showed the plan rates until now, so they are locked at those. B10 stays as typed. */
function lockDaysJumpedOver(ss: Spreadsheet, oldSerial: number | null): void {
  const today = getCurrentStudyDayISO_(), typed = readSummary(ss).plan.newHoursFromISO;
  const from = oldSerial === null ? '' : utcIso(new Date(Date.UTC(1899, 11, 30) + Math.floor(oldSerial) * 86400000)); // a date cell's old value is a day number
  lockPastPlanTargets_(ss, typed < today ? typed : today, { editedRow: 10, caller: 'onEdit', skippedFrom: from });
}
