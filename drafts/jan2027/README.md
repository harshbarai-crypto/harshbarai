# Drafts for January 2027

Nothing here is deployed, and the app build does not use this folder.

| Folder | What it is | Off switch |
|---|---|---|
| `append-log/` | Logger route that adds one row to `Daily Log`. `Logger.gs` is live v13.1.4 with the 5-line hook (`Logger.append_log.patch`), ready to paste with `AppendLog.gs` | Script Property `FEATURE_APPEND_LOG`: only `on` turns it on. Unset means off |
| `direct-commute/` | Direct Home → Office → Home days in `SheetFormulas.gs` | `DIRECT_ROUTE_FROM_PINGS: false` |
| `forensic-snapshot/` | Separate web app that overwrites `latest_forensic_7d.txt` in Drive | Nothing runs until you deploy it |
| `fixes/` | Patches for the bugs in `docs/POST_FREEZE_AUDIT.md` | Not applied |

Run every test: `npm ci`, then `npm run audit`.

## Requests

`append_log` goes to the Logger's normal URL:

```json
{ "key": "…", "action": "append_log", "date": "2027-01-05", "category": "recovery", "summary": "…", "entry": "…", "event_id": "optional" }
```

The server sets the timestamp. The answer is `appended`, `duplicate_event`, `duplicate_entry` or an error code.

The snapshot goes to its own URL with its own `API_KEY`. `captured_at` is optional, but it stops an old retry from replacing a newer file:

```json
{ "key": "…", "content": "…", "captured_at": "2027-01-05T07:30:00+05:30" }
```

## Before going live

The tests use stand-ins for Google's services, so check these for real, on a **copy** of the sheet:

1. `append_log`: send an entry that starts with `=`. It must show as plain text.
2. Snapshot: post twice. Drive must hold one file with the second text. `manifest.example.json` asks for full Drive access; whether the narrower `drive.file` scope is enough is untested.
3. Direct commute: compare one direct day with the live formula. Only then set the flag to `true`.

`test/audit/fixtures/` holds exports of your Logger and formula script, with no keys or sheet IDs. This repo is public, and you agreed to publish them with this branch (26 Dec 2026).
