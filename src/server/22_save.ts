// AFM WC 27 · 22_save.ts · v13.4.7
// End-of-day save (also Rain Day and Undo). Guarded by: the PIN, a yesterday..today write window, per-row revision
// numbers (Undo never erases another device's newer save), a 10-ID mutation log (lost-ack retries) and a clock check.

type SaveKind = 'undo' | 'rain' | 'log';
interface SaveInput {
  kind: SaveKind; raw: Record<string, unknown>; targetISO: string;
  stopLecRaw: string; stopLec: string; stopTime: string; revTill: string; notes: string; isDone: boolean; isRain: boolean;
  clientTs: number; clientMutId: string;
}

function parseSave(p: Record<string, unknown>): SaveInput {
  return {
    kind: saveKindOf(p), raw: p, targetISO: str(p.targetISO), stopLecRaw: str(p.stopLec), stopLec: str(p.stopLec).trim(),
    stopTime: str(p.stopTime).trim(), revTill: str(p.revisedTill).trim(), notes: str(p.notes),
    isDone: Boolean(p.isDone), isRain: Boolean(p.isRain), clientTs: Number(p.clientTs ?? 0), clientMutId: str(p.clientMutationId).trim()
  };
}

function saveKindOf(p: Record<string, unknown>): SaveKind {
  if (Boolean(p.isUndo)) return 'undo';
  return Boolean(p.isRain) ? 'rain' : 'log';
}

/** The Daily Plan row by targetISO, else by sheetRow (must be a dated row). */
function resolveSaveRow(g: DailyLayout, s: SaveInput): DailyRowRef {
  const rows = datedRows(g);
  if (s.targetISO !== '' && g.col.date >= 0) {
    const hit = rows.find((x) => x.iso === s.targetISO);
    if (!hit) throw new Error(`No row for ${s.targetISO} in Daily Plan — add the date row first.`);
    return hit;
  }
  const n = Number(s.raw.sheetRow);
  const hit = rows.find((x) => x.r + 1 === n);
  if (!hit) throw new Error('Could not locate valid target row in Daily Plan (out of bounds or missing date).');
  return hit;
}

/** v11.1.6: writes only to yesterday..today (historical edits need allowHistoricalEdit). */
function assertSaveWindow(iso: string, allowHistorical: boolean): void {
  const today = getCurrentStudyDayISO_(), yest = addDaysISO_(today, -1);
  if (iso > today) throw new Error(`Future date write blocked: ${iso} is after study day ${today}.`);
  if (iso < yest && !allowHistorical) throw new Error(`Historical date write blocked: ${iso} is older than yesterday (${yest}).`);
}

// v12.6.5 (C6): cap the stored time at the server clock and allow 2 min of skew.
const SAVE_CLOCK_SKEW_MS_ = 2 * 60 * 1000;
function isStaleClientSave_(lastTsRaw: string | null, clientTs: number, serverNow: number): boolean {
  const lastTs = Math.min(Number(lastTsRaw ?? 0), serverNow);
  if (!(lastTs > 0)) return false;
  if (!isFinite(clientTs) || clientTs <= 0) return true;
  return clientTs < lastTs - SAVE_CLOCK_SKEW_MS_;
}

const stopCum = (l: Lecture, time: unknown): number => l.startHrs + Math.min(l.durHrs, toHours_(time));

/** Every row between the header and the target sheet row. */
const rowsBefore = (g: DailyLayout, sheetRow: number): Cell[][] => g.vals.slice(g.hdr + 1, Math.max(g.hdr + 1, sheetRow - 1));

/** A stop earlier than the furthest earlier stop needs confirmBackwards. */
function assertNotBackwards(g: DailyLayout, sheetRow: number, s: SaveInput, lecByCode: Partial<Record<string, Lecture>>): void {
  const newLec = lecByCode[s.stopLecRaw];
  if (!newLec) return;
  let prevMax = 0, prevCode = '';
  for (const x of rowsBefore(g, sheetRow)) {
    const code = txt(cellAt(x, g.col.stopLec));
    const l = code !== '' ? lecByCode[code] : undefined;
    const cum = l ? stopCum(l, cellAt(x, g.col.stopTime)) : 0;
    if (cum > prevMax) {
      prevMax = cum;
      prevCode = code;
    }
  }
  if (prevMax > 0 && stopCum(newLec, s.raw.stopTime) < prevMax - 0.02) {
    throw new Error(`BACKWARDS_STOP: "${s.stopLecRaw}" is earlier than previous position "${prevCode}". Confirm to move backwards.`);
  }
}

/** v11.1.4 (F-09): stopTime H:MM[:SS] in range; stopLec / revisedTill must be known lecture codes. */
function assertSaveFields(s: SaveInput, lectures: readonly Lecture[]): void {
  assertStopTime(s.stopTime);
  if (lectures.length === 0) return;
  const known = new Set(lectures.map((l) => l.code));
  if (s.stopLec !== '' && !known.has(s.stopLec)) throw new Error('Unknown lecture code: ' + s.stopLec.slice(0, 40));
  if (s.revTill !== '' && !known.has(s.revTill)) throw new Error('Unknown revision lecture code: ' + s.revTill.slice(0, 40));
}

function assertStopTime(t: string): void {
  if (t === '') return;
  const m = /^(\d{1,2}):(\d{2})(?::(\d{2}))?$/.exec(t);
  const ok = m !== null && Number(m[1]) <= 23 && Number(m[2]) <= 59 && Number(m[3] ?? 0) <= 59;
  if (!ok) throw new Error('Invalid stopTime format (expected H:MM or HH:MM:SS with 00-59 min/sec): ' + t.slice(0, 30));
}

/** The row as it stood before this save (so a post-rollover Undo never blanks a row). */
function priorSnapshotOf(g: DailyLayout, ref: DailyRowRef) {
  const at = (c: number): Cell | undefined => cellAt(ref.row, c);
  const t = at(g.col.stopTime);
  let stopTime = txt(t);
  if (t instanceof Date) stopTime = formatTimestampIST_(t).slice(11, 19);
  else if (typeof t === 'number' && isFinite(t) && t > 0) {
    const sec = Math.round(t * 86400);
    stopTime = [Math.floor(sec / 3600), Math.floor((sec % 3600) / 60), sec % 60].map((x) => String(x).padStart(2, '0')).join(':');
  }
  return {
    targetISO: ref.iso, sheetRow: ref.r + 1, isRain: isY(at(g.col.dayOff)), isDone: txt(at(g.col.done)).toLowerCase() === 'yes',
    stopLec: txt(at(g.col.stopLec)), stopTime, revisedTill: txt(at(g.col.revTill)), notes: str(at(g.col.notes)), isUndo: true
  };
}
type PriorSnapshot = ReturnType<typeof priorSnapshotOf>;

const SAVE_COLS = ['dayOff', 'stopLec', 'stopTime', 'revTill', 'done', 'notes'] as const;
type SaveWrites = Partial<Record<(typeof SAVE_COLS)[number], string>>;

const rainNote = (n: string): string => {
  if (n === '') return 'Rain';
  return /\brain\b/i.test(n) ? n : 'Rain · ' + n;
};

/** What to write, by kind. Missing fields are left as they are. */
function saveWrites(s: SaveInput, prior: PriorSnapshot): SaveWrites {
  switch (s.kind) {
    case 'undo': return undoWrites(s);
    case 'rain': return { dayOff: 'Y', done: '', notes: sanitizeSheetText_(rainNote(s.notes.trim()), 500) };
    case 'log': return logWrites(s, prior);
  }
}

/** Undo puts back the snapshot it was given, every field. */
function undoWrites(s: SaveInput): SaveWrites {
  return {
    dayOff: s.isRain ? 'Y' : '', stopLec: sanitizeSheetText_(s.stopLec, 40),
    stopTime: s.stopLec !== '' ? sanitizeSheetText_(firstStr(s.stopTime, '00:00:00'), 16) : '',
    revTill: sanitizeSheetText_(s.revTill, 40), done: s.isDone ? 'Yes' : '', notes: sanitizeSheetText_(s.notes, 500)
  };
}

function logWrites(s: SaveInput, prior: PriorSnapshot): SaveWrites {
  const w: SaveWrites = { dayOff: prior.isRain && s.stopLec === '' ? 'Y' : '', done: s.isDone ? 'Yes' : '', notes: sanitizeSheetText_(s.notes, 500) };
  if (s.stopLec !== '') {
    w.stopLec = sanitizeSheetText_(s.stopLec, 40);
    if (s.stopTime !== '') w.stopTime = sanitizeSheetText_(s.stopTime, 16);
    else if (prior.stopLec !== '' && prior.stopLec !== s.stopLec) w.stopTime = '00:00:00'; // moved to a new lecture
  }
  if (s.revTill !== '') w.revTill = sanitizeSheetText_(s.revTill, 40);
  return w;
}

/** Writes a save's cells, one call per run of side-by-side columns. Only these cells are written. */
function writeSaveCells(g: DailyGrid, row: number, writes: SaveWrites): void {
  const cells = SAVE_COLS.flatMap((key) => {
    const v = writes[key], col = g.col[key];
    return v !== undefined && col >= 0 ? [{ col, v }] : [];
  });
  for (const run of cellRuns(cells)) g.sheet.getRange(row, run.col + 1, 1, run.values.length).setValues([run.values]);
}

interface CellRun { col: number; values: string[] }
/** Groups cells into runs of strictly consecutive columns. Any gap starts a new run, so a column that isn't being
 *  written (a formula, say) is never covered by a run. */
function cellRuns(cells: readonly { col: number; v: string }[]): CellRun[] {
  const runs: CellRun[] = [];
  for (const c of [...cells].sort((a, b) => a.col - b.col)) {
    const last = runs[runs.length - 1];
    if (last !== undefined && c.col === last.col + last.values.length) last.values.push(c.v);
    else runs.push({ col: c.col, values: [c.v] });
  }
  return runs;
}

/** Per-row bookkeeping in Script Properties: client time, row revision and the last 10 mutation IDs. */
function saveKeys(iso: string) {
  const key = (name: string): string => subjectKey(name) + iso;
  return { ts: key('LAST_SAVE_TS_'), rev: key('LAST_SAVE_REV_'), mut: key('LAST_MUT_ID_'), mutList: key('LAST_MUT_IDS_') };
}
function committedMutIds(k: ReturnType<typeof saveKeys>): string[] {
  let ids: string[] = [];
  try {
    const parsed = readJsonProp(k.mutList);
    if (Array.isArray(parsed)) ids = parsed.map(String);
  } catch {
    ids = [];
  }
  const legacy = prop(k.mut).trim();
  return legacy !== '' && !ids.includes(legacy) ? [...ids, legacy] : ids;
}

type SaveKeys = ReturnType<typeof saveKeys>;
interface SaveCtx { s: SaveInput; iso: string; k: SaveKeys; currentRev: string }

function saveEndOfDay(payload: unknown) {
  if (!isObj(payload)) throw new Error('Invalid payload.');
  useSubject_(payload);
  assertClientAuthorized_(payload);
  invalidateAppStateCache_();
  return withScriptLock(null, () => {
    const s = parseSave(payload);
    const ss = getSubjectSpreadsheet_();
    const g = readDaily(ss);
    const ref = resolveSaveRow(g, s);
    assertSaveWindow(ref.iso, Boolean(payload.allowHistoricalEdit));
    const k = saveKeys(ref.iso);
    const c: SaveCtx = { s, iso: ref.iso, k, currentRev: prop(k.rev).trim() };
    const mutIds = committedMutIds(k);
    if (s.clientMutId !== '' && mutIds.includes(s.clientMutId)) return alreadyCommittedReply(c);
    assertNoNewerSave(c);
    assertSaveInput(ss, g, ref, s);
    const prior = priorSnapshotOf(g, ref);
    const writes = saveWrites(s, prior);
    relockDay_(ss, g, ref, { dayOff: writes.dayOff, ovLec: cellAt(ref.row, g.col.ovLec), ovRev: cellAt(ref.row, g.col.ovRev) });
    writeSaveCells(g, ref.r + 1, writes);
    SpreadsheetApp.flush();
    const nextRev = recordSave(c, mutIds);
    invalidateAppStateCache_();
    return { ...appStateFor(payload, true), lastWriteMeta: { targetISO: ref.iso, rowRevision: nextRev, clientMutationId: s.clientMutId, priorSnapshot: prior } };
  });
}

/** Lost-ack retry: report, never re-write. currentRev only when this mutation is still the latest (Undo safety). */
function alreadyCommittedReply(c: SaveCtx) {
  const isLatest = prop(c.k.mut).trim() === c.s.clientMutId;
  return {
    ...getAppState(c.s.raw),
    lastWriteMeta: { targetISO: c.iso, rowRevision: c.currentRev, isLatestRevision: isLatest, superseded: !isLatest, clientMutationId: c.s.clientMutId, deduplicated: true, alreadyCommitted: true }
  };
}

/** Undo needs the row revision it saw; other saves lose to a newer save from another device. */
function assertNoNewerSave(c: SaveCtx): void {
  const { s, iso, currentRev } = c;
  if (s.kind === 'undo' && currentRev !== '' && str(s.raw.expectedRowRevision).trim() !== currentRev) {
    throw new Error(`UNDO_CONFLICT: a newer save exists for ${formatIsoToShort_(iso)} from another device. Refresh first.`);
  }
  if (s.kind !== 'undo' && isStaleClientSave_(props().getProperty(c.k.ts), s.clientTs, Date.now())) {
    throw new Error(`Conflict: a newer save already exists for ${formatIsoToShort_(iso)} from another device. Please refresh first.`);
  }
}

/** Backwards-stop check (unless confirmed) and known lecture codes; the Lectures tab is read only when needed. */
function assertSaveInput(ss: Spreadsheet, g: DailyLayout, ref: DailyRowRef, s: SaveInput): void {
  const checkBackwards = s.kind === 'log' && !Boolean(s.raw.confirmBackwards) && s.stopLecRaw !== '';
  const checkCodes = s.kind !== 'rain' && (s.stopLec !== '' || s.revTill !== '');
  const lectures = checkBackwards || checkCodes ? readLectures_(ss) : [];
  if (checkBackwards) assertNotBackwards(g, ref.r + 1, s, indexBy(lectures, (l) => l.code));
  if (s.kind !== 'rain') assertSaveFields(s, lectures);
}

/** Bumps the row revision and remembers this mutation ID (the last 10). */
function recordSave(c: SaveCtx, mutIds: readonly string[]): string {
  const { s, k } = c;
  const nextRev = String(Math.max(Date.now(), numOrDefault(c.currentRev, 0) + 1));
  if (s.clientTs > 0) props().setProperty(k.ts, String(Math.min(s.clientTs, Date.now())));
  props().setProperty(k.rev, nextRev);
  if (s.clientMutId !== '') {
    props().setProperty(k.mut, s.clientMutId);
    props().setProperty(k.mutList, JSON.stringify([...mutIds, s.clientMutId].slice(-10)));
  }
  return nextRev;
}
