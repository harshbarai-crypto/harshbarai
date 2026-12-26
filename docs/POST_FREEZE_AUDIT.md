# Post-freeze audit, January 2027

Audited: app v13.4.4 (`627a367`), widgets 07a / 07b v12.5, Life Data Logger v13.1.2.
This branch changes no app code, Google Sheet or deployment.

**Update, 26 Dec 2026:** P1-1, P1-2 (with P2-2), P1-3, P1-4 and P1-6 are fixed in **v13.4.5** on `main` (`c5802e1`). P1-5 and P1-7 are in the Logger project, which is updated by hand. The rest of this page describes v13.4.4, as audited.

**Update 2, 26 Dec 2026:** P2-1, P2-3, P2-4, P2-5, P2-6, P2-7, P2-10 and P2-11 are fixed in **v13.4.7** on `main` (`27ce313`). P2-8 is fixed in Logger v13.1.4, which is pasted by hand: a home arrival between 00:00 and 03:59 is not stored, and the reply says so. P2-9 is left as it is: when a ping is missing, any time filled in would be a guess.

**Correction:** the first draft of patch 01 was wrong and was never released. It took any filled W/X cell as "locked", but the AFM sheet has old numbers in W/X for days to come, so those days would have kept them. Patches 01 and 08 below are the corrected, released versions: they read how far the locks have got from the "Lock backup" tab.

## In short

- **No P0.** Nothing found loses or corrupts data in normal use.
- **7 P1s.** Fix these first. All seven have a tested fix.
- **11 P2s.** Small, rare or cosmetic.
- **Sunday sleep:** the Logger has no weekday rule. It can lose a night without telling you, on any day (P1-7).
- **Direct commute:** the sheet already had the right formula in the 22 Dec backup. The script that writes formulas still has the old one and can bring it back (P1-5).

| ID | What goes wrong | Where | Fix |
|---|---|---|---|
| P1-1 | A blank or broken `Summary!B10` re-prices days that were already locked | `src/server/04_locks.ts:78` | patch 01 |
| P1-2 | `RECALC FROM NOW` after 1 AM throws the timetable back 24 hours | `gas/AppScript.html:3465-3473` | patch 03 |
| P1-3 | Both widgets think it is yesterday from 1:00 to 6:29 AM | `widgets/07a…:242`, `07b…:249` | patch 04 |
| P1-4 | Changing a day to or from Off after its lock leaves the old target | `src/server/21_modes.ts:169-191` | patch 08 |
| P1-5 | The formula script can undo the direct-commute fix | `SheetFormulas.gs:707-740, 966` | direct_route patch |
| P1-6 | A short Google outage takes a queued save out of automatic sync | `build_pwa.mjs:226`, `gas/AppScript.html:650-660` | patch 06 |
| P1-7 | The Logger says "ok" when the night's sleep was missing, then ignores the retry | `Logger.gs:187, 219, 374, 535, 589` | patch 07 |

**Ranks:** P0 = data lost or wrong in normal use. P1 = wrong result in a situation you will probably meet. P2 = rare, small or cosmetic.

**Proof:** *Reproduced* = a test in `test/audit/` shows it. *Read* = seen in the code only, not reproduced.

Patches are in `drafts/jan2027/fixes/`. Patches 01-06 and 08 were applied together to a throwaway copy: it type-checks and builds, and the bugs are gone (`fixes.test.mjs`). `Logger.gs` and `SheetFormulas.gs` line numbers refer to the exports in `test/audit/fixtures/`.

---

## P1

### P1-1. A blank or broken B10 re-prices locked days (reproduced)

`B10` ("New hours apply from") tells the lock which days are already done. If the cell is blank, text or an error, `parsePlanConfig_` (`03_sheets.ts:95-113`) quietly uses the default 30 Nov. The next lock then rewrites every day since 30 Nov at **today's** rates.

In the test, one blank `B10` changed 13 locked days. It only matters if your rates have changed since. The old values are kept in the hidden "Lock backup" tab, which is why this is not a P0.

```diff
 // src/server/04_locks.ts:78 (doneUntil = the latest "New B10" in the Lock backup tab, never after today)
+    if (iso < run.doneUntil && oldW !== '' && oldX !== '') continue; // locked before: never re-priced
     if (oldW === w && oldX === x) continue;
```

Trade-off: to re-price an old day on purpose, clear its W and X cells first. If the "Lock backup" tab is deleted, the lock works as it did in v13.4.4.

### P1-2. RECALC FROM NOW after 1 AM (reproduced)

- 12:00 to 12:59 AM works: 12:30 AM counts as minute 1470 of the same night.
- At 1:00 AM the minutes restart at 60. If the screen still shows yesterday, the tap saves "minute 61" under **yesterday**. Lectures left for 1:01 AM land 24 hours before the evening ones.

The page reloads when you come back to the app, but not at 1 AM while it stays open.

```diff
 // gas/AppScript.html:3466
       if (!appState) return;
+      if (appState.todayISO !== getIstStudyDayISO()) {
+        showToast('New study day — updating first');
+        loadFromSheet(true);
+        return;
+      }
```

### P1-3. The widgets are a day behind until 6:30 AM (reproduced)

`getTodayIstISO()` adds the phone's timezone and then prints in UTC, so 5.5 hours are lost. Between 1:00 and 6:29 AM, fresh data is dimmed as old, and yesterday's data looks fresh. Your 4:20 AM wake target falls inside that window.

```diff
 // widgets/07a…:242 and widgets/07b…:249
-  const shifted = new Date(now.getTime() + (now.getTimezoneOffset() + 330 - 60) * 60000);
+  const shifted = new Date(now.getTime() + (330 - 60) * 60000);
```

### P1-4. Off or Normal after the lock (reproduced)

`Day off = Y` itself is right: `Y`, `y` and `" Y "` all lock as 0 / 0, and Y beats an override. The gap is a change **after** the 1 AM lock:

- Off, locked, then set back to Normal: the target stays 0 / 0.
- Marked Off the next morning: the full target stays.

The lock only looks at days from `B10` on, so it never visits that day again. In the sheet, the target formulas already show 0 for an Off day and the typed hours for a WFH day (seen in the 26 Dec backup). So the visible problem was the first one: Off back to Normal stayed at 0.

Patch 08 locks that day again when its Off mark or WFH hours really change. It covers Day Mode, the rain button and Undo:

```diff
 // src/server/21_modes.ts:185
+    relockDay_(ss, g, hit, w); // new in 04_locks.ts: backup row first, then new W/X
     writeDayModeCells(g, hit.r + 1, w);
```

- **Rate (decided 26 Dec 2026):** a day set back to Normal gets **today's** rate, because its old rate isn't stored.
- A normal save, or tapping the same mode again, never changes a locked target.
- Off typed straight into the sheet is not covered.

### P1-5. The formula script can bring the old direct-commute formula back (reproduced)

- In the sheet (22 Dec backup), Home → Office → Home with no library pings is already `direct_office`. That is correct.
- `SheetFormulas.gs:707` still needs the date typed into a Settings column, `confirmed_direct_office_date`. The backup's Settings tab has no such column, so its answer is always blank.
- `SheetFormulas.gs:966` writes the script's version into new rows and empty cells. `extendLifeDataSheets(true)` overwrites **every** row.

**Until the draft is in, don't run `extendLifeDataSheets(true)`.** The live sheet itself was not opened, so check one direct day there first.

Draft: `drafts/jan2027/direct-commute/`. With its flag on, it matches the sheet's formula in all 11 test cases.

### P1-6. A short Google outage parks a queued save (reproduced)

If Google answers with a 5xx, a 429 or an HTML error page, the app treats it like a refusal. The save moves to "Sync Issues" and waits for you to tap Retry. Nothing is lost, but it no longer syncs by itself.

```diff
 // build_pwa.mjs:226 (inside a template string, hence the double backslashes)
-                  if (err instanceof TypeError || (err && err.name === 'AbortError')) {
+                  if (err instanceof TypeError || (err && err.name === 'AbortError') || /^HTTP (5\\d\\d|429)$|^Invalid JSON response/.test(outErr.message)) {
```

Sending twice is safe, because the server already ignores a repeated save ID.

### P1-7. Missing sleep is reported as "ok" (reproduced)

If a post has steps but no usable sleep, the Logger saves the steps and answers `ok: true`, with no hint that sleep was missing (l. 374, 535, 589). It then remembers the `event_id` for 6 hours. A retry that **does** have the sleep is dropped as a duplicate (l. 187, 219).

Patch 07 adds `warning: "no_overnight_sleep"` to the reply and lets the same `event_id` try again.

---

## Why was a Sunday night blank?

**What the backup shows** (22 Dec copy, read only): three nights are blank since 1 Nov: Sat 14 Nov, Fri 20 Nov and **Sun 29 Nov**. The other Sundays, 6, 13 and 20 December included, are filled. So it is not a weekly pattern.

**What the code shows:** there is no weekday rule. The same night is stored the same way on a Sunday and a Tuesday (tested).

29 Nov has other data in its row but no sleep. That fits P1-7. It can't be proven: the Logger keeps no request history, and it may have been an older version that day.

| Way a night goes blank | Does the reply say so? |
|---|---|
| Watch not synced yet, so the list is empty or only `inBed` | No (P1-7) |
| Retry with the same `event_id` | Only as `duplicate_event` (P1-7) |
| One bad field, such as HRV sent as `0`, refuses the whole post | Yes, `out_of_range` |
| A sleep stage name it doesn't know | Yes, `unknown_sleep_stage` |
| A sleep piece that ends after the wake date | Yes, `wake_date_mismatch` |
| Sunday's sleep sent under Monday's date | Only if nothing else was in the post |
| The Shortcut never ran | Nothing arrives |

**To check on the phone:** is the Shortcut's trigger tied to a weekday alarm? If so, weekends depend on another trigger. The code can't show this.

---

## Bounce guards (Logger v13.1.2)

All three do what they were designed to do. The limits were tested on both sides:

| Guard | Counts | Does not count |
|---|---|---|
| Lunch return | 15 and 120 min away; back at 15:59 | 14 or 121 min; back at 16:00 |
| Library break | 15 and 120 min | 14 or 121 min; after any office or home ping |
| Home turn-back | 45 min away; leaving again at 11:59 | 46 min; 12:00; after any library or office ping |

Repeated pings change nothing. When a guard misses a break, the evening exit still replaces the lunch exit. The leftover edge cases are P2-8 and P2-9.

---

## P2

**P2-1. Moving B10 forward by hand skips days for good** (reproduced). `04_locks.ts:74`. Days between the last lock and the new `B10` are never locked. The rate guard covers rows 4-9 only (l. 162-165).
Proposed: include row 10, so past days lock before the date moves. Not tested.
```diff
-  return c <= 2 && c + range.getNumColumns() - 1 >= 2 && r <= 9 && r + range.getNumRows() - 1 >= 4;
+  return c <= 2 && c + range.getNumColumns() - 1 >= 2 && r <= 10 && r + range.getNumRows() - 1 >= 4;
```
This also needs the old `B10` from `e.oldValue`, because by then the cell holds the new date.

**P2-2. RECALC when you are ahead overlaps blocks** (reproduced). `AppScript.html:3331-3335`. A lecture finished early keeps its later planned time, so the next one sits on top of it. Patch 03 ends the done part at "now"; checked over 5,000+ combinations with no overlap.

**P2-3. Old plan for up to 3 minutes after a lock** (reproduced). `04_locks.ts:28, 123`. The cache is cleared before the write but not after, so a load in between stores the old plan. Patch 02 clears it again. `24_web.ts:149` (auto Done) has the same gap (read).

**P2-4. Cache writes that are too big** (reproduced by refusing the write). Google refuses values over 100 KB.
- `12_lifefeed.ts:393`: the Life tab turns into an error.
- `23_state.ts:221`: the whole load fails.

With synthetic data, the Life copy grows from 48 KB (end of January) to 85 KB (end of April 2027), so it would pass the limit around June. The app copy reaches 90 KB, and over 95,000 characters it is skipped. Your real sizes will differ. Patch 05 makes a refused copy cost speed only.

**P2-5. Pull-to-refresh can show a copy up to 3 minutes old** (read). `AppScript.html:774`. If the full refresh times out, `freshWanted_` is switched off and the retry may take the older quick copy. This is a deliberate trade-off. Proposed: keep `freshWanted_` on for the first retry only.

**P2-6. Two saves close together** (read). `AppScript.html:583-599`. Save replies carry no order, so a slow older reply can briefly show older numbers. The sheet stays right, and the next load corrects it. `shownSeq_` protects loads but not saves. Proposed: number the saves too.

**P2-7. FR rate edits rely on the 1 AM job** (read). FR has no edit trigger. If the nightly job fails and you then change an FR rate, the missed day locks at the new rate. Habit until fixed: check "last auto-close" in Health before changing an FR rate.

**P2-8. Home after midnight** (reproduced). Times are stored without a date.
- Sent under the old date: 00:30 counts as the *start* of that day, so the commute goes blank or the ping is ignored (l. 853).
- Sent under the new date: it switches off that day's lunch guard (l. 712).

Proposed: refuse a `home_arrival` before 04:00 when the row already has a later departure, with a clear error code.

**P2-9. Pings missing or out of order** (reproduced). A break's exit stays blank if no later exit ping comes, and a late lunch exit stays until the evening one. No fix proposed: guessing would be worse.

**P2-10. Widgets: FR and old text** (read). Both always show AFM, because the request sends no `subject` (`:81` in both), although the server supports it (`24_web.ts:66`). The hint "Paste 02_Code_v12.3.gs" (07a:488, 07b:450) is out of date. Add `&subject=FR` when you switch.

**P2-11. Dead code** (search and read). Harmless:
- `AppScript.html:1375` `lifeBodyBaseTxt_`, `:4212` `lifeSigned_`: never called.
- `build_pwa.mjs:143-144, 150-151`: still allows the removed experiment calls. The server refuses them.
- `Styles.html:2668-2672`: the 112px clearance is replaced by l. 3253.
- `Styles.html:7-8` two unused animations. Unused variables at l. 421-425, 911, 1090-1091, 1313-1315, 1317, 1319-1320.

---

## Checked and fine

- **Scroll clearance.** Measured in Chromium on all 7 screens, at 375, 393 and 430 px wide. Scrolled to the end, the last card stops at least 48 px above the full dock, or 68 px with a 34 px home bar. No sideways scroll and no page errors.
- **Liquid Glass.** 90 `backdrop-filter` lines, many replacing earlier ones. This is only a speed risk; real iPhone smoothness was **not** measured.
- **AFM and FR.** Locks, Day Mode and saves stay in their own workbook.
- **Auth.** The Logger takes `key` only. `api_key` alone gives `unauthorized`; next to a valid key it gives `unknown_field`. The app refuses saves without the PIN.
- **Repeats.** The same save or the same event is written once.
- **Rollover.** 12:59 AM is still the old study day; 1:00 AM is the new one, on the server and the phone.
- **Timeouts.** Locks write row by row (`04_locks.ts:18, 91-101`). That is fine for one day a night. A long catch-up from an edit could near Google's 30-second trigger limit (read, not measured).

## By design or already known, so not listed as bugs

- The Discipline Index punishes cramming.
- The PIN stays short. A wrong PIN saved in a widget counts towards the shared lockout.
- Skips and the Personal Experiment stay removed.

## Suggested order

1. P1-1 and P1-3: one-line fixes.
2. P1-7 and P1-5: these protect your Life Data.
3. P1-2 with P2-2 (one patch), then P1-6.
4. P1-4: patch 08.
