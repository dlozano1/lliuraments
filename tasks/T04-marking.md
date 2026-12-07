# T04 · Marking

Depends on: T01

## Goal

The teacher can mark any cell of the matrix: clicking an unmarked cell opens an inline editor where they pick the submission date (defaulting to today) and save it, which marks the student as **Lliurat** or **Tard** depending on the practice's due date; the editor also offers a way to clear the mark back to **Pendent**. Once a cell is marked, it is locked: the teacher cannot edit it again until it is undone (T05).

## Context

- Delivery endpoint already listed in PLAN.md's API table: `POST /api/deliveries` `{studentId, practiceId, date}` — an **upsert**: the delivery is keyed by the `(studentId, practiceId)` pair, with no separate id; re-marking an existing pair replaces its `date` (the lock is a UI concern only, as decided in PLAN.md).
- Status stays derived, never stored: `date <= dueDate` → done, `date > dueDate` → late (T01's rule, unchanged).
- Every successful write answers 200 with the full updated `{practices, students, deliveries}` snapshot; the page re-renders the whole table from that response, without a page reload.
- A malformed JSON body, or a `date` that is not a real `AAAA-MM-DD` date → 400; an unknown `studentId` or `practiceId` → 404; both with body `{ "error": "…" }` and no data change.
- The cell editor follows the `project-design` skill: everything clickable is a `button` with visible text, every field has its own `label`, and the page works with the keyboard alone (Tab reaches the cell buttons, Escape closes the editor).

## Do not

- No new endpoints beyond `POST /api/deliveries` (`GET /api/data` and the `/api/students` and `/api/practices` routes of T02 and T03 stay as they are).
- No way to undo or edit an already-marked cell from the page: the locked cell stays a plain read-only badge (the undo button and the unlock flow belong to T05).
- No changes to `cellState` or `formatDate` as specified in T01.
- No npm dependencies and no build step.
- Do not modify `data/lliuraments.json` in this task; tests work on temp copies only.

## Acceptance criteria

1. **Server**: `POST /api/deliveries` with body `{ "studentId": …, "practiceId": …, "date": "…" }` adds a delivery for that pair, or replaces the `date` of the existing one (upsert), and answers 200 with the full updated `{practices, students, deliveries}`. A malformed JSON body, or a `date` that is not a real `AAAA-MM-DD` date, answers 400 with `{ "error": "…" }` and no data change; an unknown `studentId` or `practiceId` answers 404 with `{ "error": "…" }` and no data change.
2. **Logic**: `webs/lliuraments.js` exports `markDelivery(data, { studentId, practiceId, date })` returning a new data object whose `deliveries` list has the `{ studentId, practiceId, date }` row appended when the pair is not marked yet and replaced when it already is (the input object and its lists are never mutated), and `unmarkDelivery(data, { studentId, practiceId })` returning a new data object without that pair's row; both return the input data unchanged when the pair is absent (unmark) or when `studentId` or `practiceId` does not exist (mark).
3. **Page**: each unmarked cell shows a text-only button "Marca"; clicking it opens an inline editor in the cell — a date field labelled "Data" (defaulting to today's date) and text-only buttons "Desa" and "Esborra". "Desa" posts the chosen date and re-renders the table from the server's 200 response, so the cell shows the new state with its date; "Esborra" closes the editor without saving and leaves the cell at "Pendent". A marked cell shows only its badge and date: it has no button and clicking it does nothing. On a 400 or 404 response the page shows "S'ha produït un error. Torna-ho a provar." and keeps the previous table.
4. **Tests**: `npm test` passes. `tests/lliuraments.test.mjs` covers `markDelivery` (appends when the pair is absent, replaces when it exists, input not mutated, unknown `studentId` or `practiceId` returns the input unchanged) and `unmarkDelivery` (removes the pair, leaves the input unchanged when the pair is absent). `tests/api.test.mjs` checks against a temp copy of the data file: marking an unmarked pair (200, the snapshot and the file on disk both gain the row), re-marking an already-marked pair (200, the `date` is replaced, the file keeps exactly one row for the pair), a 400 on `date` `"2026-13-45"` with no data change, and a 404 on an unknown `studentId` with no data change.

## Tests

- `tests/lliuraments.test.mjs` — unit tests for `markDelivery` and `unmarkDelivery`.
- `tests/api.test.mjs` — round-trip persistence for `POST /api/deliveries` (mark and re-mark), the 400 and 404 error paths verified on the temp data file, and the no-mutation guarantee for `data/lliuraments.json`.
