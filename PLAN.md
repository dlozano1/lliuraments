# Lliuraments — Implementation Plan

## Goal

**Lliuraments** is a single-user, no-login web app for one teacher to track project submissions across a class. It shows a matrix — one row per student, one column per practice — where each cell shows *done*, *late*, or *pending*. The teacher marks a delivery by entering its submission date; marked cells lock and can only be undone through a confirm-prompted button. The teacher can also add/edit/delete students and practices, and the table carries per-student counts (done/late/pending) and per-practice stats (delivery %, days to deadline). Runs locally: `npm start` → `http://localhost:3000`, zero dependencies, no build step.

## Folder structure

```
/
├── server.js                 # Node server: node:http + node:fs only, port 3000
├── package.json              # scripts: "start": "node server.js", "test": "node --test test/"
├── data/
│   └── lliuraments.json      # the whole database
├── webs/
│   ├── index.html            # single page
│   ├── styles.css            # clean, mobile-first, accessible styling
│   ├── core.js               # pure domain logic (ESM, shared by browser and tests)
│   └── app.js                # page glue: fetch + DOM rendering only
└── test/
    ├── core.test.js          # unit tests for core.js
    └── server.test.js        # API tests against a temp data file
```

Key separation: `core.js` holds all domain logic as pure functions (status derivation, counters, percentages, id allocation, mutation helpers on plain objects). `server.js` imports it for API handling; `test/core.test.js` imports it directly. `app.js` only fetches and renders.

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
| `GET /api/state` | full snapshot `{practices, students, deliveries}` — the page renders everything from this |
| `POST /api/students` `{name, group}` | add student |
| `PUT /api/students/:id` `{name, group}` | edit student |
| `DELETE /api/students/:id` | delete student + cascade its deliveries |
| `POST /api/practices` `{title, dueDate}` | add practice |
| `PUT /api/practices/:id` `{title, dueDate}` | edit practice |
| `DELETE /api/practices/:id` | delete practice + cascade its deliveries |
| `POST /api/deliveries` `{studentId, practiceId, date}` | mark (or re-mark before lock is irrelevant — see F4) a delivery |
| `DELETE /api/deliveries/:studentId/:practiceId` | unmark (unlock) a delivery |

Unknown ids → 404; malformed body/date → 400. Writes are read-modify-write on the JSON file (single user, no concurrency needed).

## Testing strategy

**Automated (`node --test`, nothing installed):**
- *core.js units*: status derivation (pending/done/late boundary cases, e.g. `date === dueDate` → done), per-student done/late/pending counters, per-practice delivery % and days-remaining math, integer id allocation, cascade delete, lock-state logic.
- *server tests*: boot the server on an ephemeral port with a temp `data/` file and hit the API with `fetch` — round-trip persistence (mutate, restart-read, verify file on disk), 404/400 paths, cascade deletes, lock semantics if enforced server-side.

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

## Design decisions to confirm

1. **Lock = client-side**: the server accepts re-marking a delivery (upsert); the "lock" is a UI concern (a marked cell is not editable; it must be undone with confirmation first). Acceptable because this is a single-user tool with no real security needs, and it simplifies tests and logic.
2. **`data/lliuraments.json` is versioned in git** (not gitignored), because it is the project's data, not a build artifact.
