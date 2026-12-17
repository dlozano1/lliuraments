# Lliuraments — Implementation Plan

## Goal

**Lliuraments** is a single-user, no-login web app for one teacher to track project submissions across a class. It shows a matrix — one row per student, one column per practice — where each cell shows *done*, *late*, or *pending*. The teacher marks a delivery by entering its submission date; marked cells lock and can only be undone through a confirm-prompted button. The teacher can also add/edit/delete students and practices, and the table carries per-student counts (done/late/pending) and per-practice stats (delivery %, days to deadline). Runs locally: `npm start` → `http://localhost:3000`, zero dependencies, no build step.

## Folder structure

```
/
├── server.js                 # Node server: Node built-ins only (node:http, node:fs, node:path…), port 3000
├── package.json              # scripts: "start": "node server.js", "test": "node --test"
├── data/
│   └── lliuraments.json      # the whole database
├── webs/
│   ├── index.html            # single page
│   ├── styles.css            # clean, mobile-first, accessible styling
│   ├── lliuraments.js        # pure domain logic (ESM, shared by browser and tests)
│   └── main.js               # page glue: fetch + DOM rendering only
└── tests/
    ├── lliuraments.test.mjs  # unit tests for lliuraments.js
    └── api.test.mjs          # API tests against a temp copy of the data file
```

Key separation: `webs/lliuraments.js` holds all domain logic as pure functions (status derivation, counters, percentages, id allocation, mutation helpers on plain objects) and is an ES module shared by the browser and the tests. `server.js` imports it for API handling; `tests/lliuraments.test.mjs` imports it directly. `webs/main.js` only fetches and renders. `server.js` exports `createServer(dataFile)`, which returns the server without listening; it listens — on the `PORT` env var or 3000, with `data/lliuraments.json` — only when run directly, so tests can boot it on an ephemeral port with a temp data file. No web file lives at the repository root.

## Data model

`data/lliuraments.json`, one JSON object with three lists:

```json
{
  "practices": [{ "id": 1, "title": "Arrays", "dueDate": "2026-11-20" }],
  "students":  [{ "id": 1, "name": "Aitana R.", "group": "DAM1" }],
  "deliveries": [{ "studentId": 1, "practiceId": 1, "date": "2026-11-25" }]
}
```

- `deliveries` is keyed by the `(studentId, practiceId)` pair — no separate id; absence of a row = **pending**, `date <= dueDate` = **done**, `date > dueDate` = **late**. Status is always derived, never stored, so the JSON can't contradict itself.
- Ids are plain integers; the store allocates `max(id)+1` per list.
- Deleting a student or practice cascades: its `deliveries` rows are removed too.

## API (all JSON, under `/api`)

| Method + path | Effect |
|---|---|
| `GET /api/data` | full snapshot `{practices, students, deliveries}` — the page fetches everything from this, with `cache: "no-store"` |
| `POST /api/students` `{name, group}` | add student |
| `PUT /api/students/:id` `{name, group}` | edit student |
| `DELETE /api/students/:id` | delete student + cascade its deliveries |
| `POST /api/practices` `{title, dueDate}` | add practice |
| `PUT /api/practices/:id` `{title, dueDate}` | edit practice |
| `DELETE /api/practices/:id` | delete practice + cascade its deliveries |
| `POST /api/deliveries` `{studentId, practiceId, date}` | mark (or re-mark before lock is irrelevant — see F4) a delivery |
| `DELETE /api/deliveries/:studentId/:practiceId` | unmark (unlock) a delivery |

Unknown ids → 404; malformed body or date → 400, always with body `{ "error": "…" }` and no change to the data. Every successful write answers 200 with the full updated data. The server reads `data/lliuraments.json` on every request and writes it back on every change — first to a temp file, then renamed — keeping no copy in memory. Request bodies over 100 kB are rejected, and no file outside `webs/` is ever served.

## Testing strategy

**Automated (`node --test`, nothing installed):**
- *core.js units*: status derivation (pending/done/late boundary cases, e.g. `date === dueDate` → done), per-student done/late/pending counters, per-practice delivery % and days-remaining math, integer id allocation, cascade delete, lock-state logic.
- *API tests (`tests/api.test.mjs`)*: boot `createServer` on port 0 with a temp copy of the data file and hit the API with `fetch` — round-trip persistence (mutate, restart-read, verify the file on disk), 404/400 paths, cascade deletes, lock semantics if enforced server-side. No test may modify `data/lliuraments.json`.

**Checked by hand:**
- Visual design and mobile layout (phone widths, table scroll/overflow).
- Accessibility: keyboard-only editing flow, focus states, screen-reader labels on cells and buttons.
- The undo-confirm dialog UX and the locked-cell feel (clicking a locked cell does nothing).
- Date input convenience (default to today, reject impossible dates).

## The six features, in build order

1. **Read-only matrix**: The teacher starts the app with `npm start` and sees the students × practices table rendered from `data/lliuraments.json`, each cell showing done / late / pending, with no way to edit anything yet.
2. **Students**: The teacher can add, rename and delete students (delete asks for confirmation), and the table's rows update immediately.
3. **Practices**: The teacher can add, edit and delete practices (title + due date), and the table's columns update immediately.
4. **Marking**: The teacher can click any cell to mark it done or late by picking the submission date (or clear it back to pending), and once marked a cell is locked against casual edits.
5. **Undo**: The teacher can undo a marked delivery with a per-cell button that asks for confirmation before unlocking the cell, after which the date can be changed or cleared.
6. **Summaries & polish**: The teacher sees, per student, counts of done/late/pending, and per practice, the delivery percentage and days left until the deadline, all in a clean, mobile-friendly, accessible layout.

## Tasks

1. T01 [done] · Read-only matrix — `tasks/T01-read-only-matrix.md`
2. T02 [done] · Students — `tasks/T02-students.md` (Depends on: T01)
3. T03 [done] · Practices — `tasks/T03-practices.md` (Depends on: T01)
4. T04 [done] · Marking — `tasks/T04-marking.md` (Depends on: T01)
5. T05 [done] · Undo — `tasks/T05-undo.md` (Depends on: T04)
6. T06 [done] · Summaries & polish — `tasks/T06-summaries-polish.md` (Depends on: T01, T02, T03, T04, T05)
7. T07 [done] · Filter students by name — `tasks/T07-filter-students-by-name.md` (Depends on: T01, T02)
8. T08 [ready] — Add total late deliveries to the page header — `tasks/T08-late-total-header.md` (Depends on: T01, T06)

## Design decisions to confirm

1. **Lock = client-side**: the server accepts re-marking a delivery (upsert); the "lock" is a UI concern (a marked cell is not editable; it must be undone with confirmation first). Acceptable because this is a single-user tool with no real security needs, and it simplifies tests and logic.
2. **`data/lliuraments.json` is versioned in git** (not gitignored), because it is the project's data, not a build artifact.
