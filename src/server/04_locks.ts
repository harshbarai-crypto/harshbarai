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

interface LockEditCtx { editedRow?: number; oldValue?: number | null; caller?: string }

/**
 * Locks Daily Plan W (lecture hrs) and X (revision hrs) for every unlocked day before cutoffISO
 * (B10 <= day < cutoff) at the rates in force before the edit, then moves Summary!B10 forward (never back).
 */
function lockPastPlanTargets_(ss: Spreadsheet, cutoffISO: string, editCtx?: LockEditCtx): { lockedRows: number; cutoffISO?: string } {
  invalidateAppStateCache_();
  return withScriptLock('Busy locking past targets — please retry.', () => {
    const g = readDaily(ss);
    const sum = readSummary(ss);
    const { lockLec, lockRev } = g.col;
    if (g.vals.length < 5 || g.width < 24 || g.col.date < 0 || g.col.day < 0 || lockLec < 0 || lockRev < 0) return { lockedRows: 0 };

    const preRates: Rates = { ...sum.plan };
    const key = RATE_KEYS[(editCtx?.editedRow ?? 0) - 4];
    if (key !== undefined && typeof editCtx?.oldValue === 'number') preRates[key] = editCtx.oldValue;
    const oldB10 = sum.plan.newHoursFromISO;
    const advance = oldB10 === '' || cutoffISO > oldB10;
    const newB10 = advance ? cutoffISO : oldB10;
    const fnName = editCtx === undefined ? 'lockPastPlanTargets_' : firstStr(str(editCtx.caller), 'onEdit');
    const ts = formatTimestampIST_();

    const updates: { row: number; w: number; x: number }[] = [];
    const backup: Cell[][] = [];
    for (const { r, iso, row } of datedRows(g)) {
      if (iso >= cutoffISO) break;
      if (oldB10 !== '' && iso < oldB10) continue;
      const base = rateFor(preRates, dayTypeOf(txt(row[g.col.day])));
      const off = isY(cellAt(row, g.col.dayOff));
      const w = off ? 0 : numCell(cellAt(row, g.col.ovLec)) ?? base.lec;
      const x = off ? 0 : numCell(cellAt(row, g.col.ovRev)) ?? base.rev;
      const oldW = blankAsEmpty(row[lockLec]);
      const oldX = blankAsEmpty(row[lockRev]);
      if (oldW === w && oldX === x) continue;
      updates.push({ row: r + 1, w, x });
      backup.push([ts, fnName, iso, oldW, oldX, oldB10, w, x, newB10]);
    }
    if (backup.length === 0 && advance) backup.push([ts, fnName, cutoffISO, '', '', oldB10, '', '', newB10]);
    appendLockBackupRows_(ss, backup);

    for (const u of updates) {
      if (lockRev === lockLec + 1) {
        g.sheet.getRange(u.row, lockLec + 1, 1, 2).setValues([[u.w, u.x]]);
      } else {
        g.sheet.getRange(u.row, lockLec + 1).setValue(u.w);
        g.sheet.getRange(u.row, lockRev + 1).setValue(u.x);
      }
    }
    if (advance) {
      const [y, m, d] = isoParts(cutoffISO);
      sum.sheet.getRange(10, 2).setValue(new Date(y, m - 1, d));
    }
    SpreadsheetApp.flush();
    return { lockedRows: updates.length, cutoffISO };
  });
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
    const ss = getAfmSpreadsheet_();
    const { plan } = readSummary(ss);
    const g = readDaily(ss);
    const issues = findDoubleDeductedTestDays(g, plan);
    if (!isDry && issues.length > 0 && g.col.lockLec >= 0) {
      const ts = formatTimestampIST_();
      const b10 = plan.newHoursFromISO;
      appendLockBackupRows_(ss, issues.map((i) => [ts, 'repairLockedTargets', i.iso, i.current, i.curX, b10, i.expected, i.curX, b10]));
      for (const i of issues) g.sheet.getRange(i.row, g.col.lockLec + 1).setValue(i.expected);
      SpreadsheetApp.flush();
    }
    const result = { dryRun: isDry, issues: issues.map(({ iso, row, field, current, expected }) => ({ iso, row, field, current, expected })) };
    Logger.log(JSON.stringify(result));
    return result;
  };
  return isDry ? scan() : withScriptLock('Busy repairing locked targets — please retry.', scan);
}

/** Simple trigger: drop caches; a Summary!B4:B9 rate edit first locks past days at the old rate. */
function onEdit(e: GoogleAppsScript.Events.SheetsOnEdit | null): void {
  try {
    if (!e?.range) return;
    const sh = e.range.getSheet();
    invalidateAppStateCache_();
    const name = sh.getName().toLowerCase();
    if (name.includes(SHEETS.LECTURES.toLowerCase())) {
      cache().remove(CONFIG.CACHE_KEY_LECS);
      return;
    }
    if (!name.includes(SHEETS.SUMMARY.toLowerCase())) return;
    const r = e.range.getRow(), c = e.range.getColumn(), nRows = e.range.getNumRows(), nCols = e.range.getNumColumns();
    if (!(c <= 2 && c + nCols - 1 >= 2 && r <= 9 && r + nRows - 1 >= 4)) return;
    const old = e.oldValue as string | undefined;
    if ((nRows > 1 || nCols > 1) && (old === undefined || old === '')) {
      recordOnEditError_(new Error('Multi-cell paste on Summary!B4:B9 skipped past-day lock — edit one cell at a time so prior targets are preserved.'));
      return;
    }
    const oldValue = old !== undefined && old !== '' && !isNaN(Number(old)) ? Number(old) : null;
    lockPastPlanTargets_(sh.getParent(), getCurrentStudyDayISO_(), { editedRow: r, oldValue, caller: 'onEdit' });
    props().deleteProperty('LAST_ONEDIT_ERROR');
  } catch (err) {
    recordOnEditError_(err);
  }
}
