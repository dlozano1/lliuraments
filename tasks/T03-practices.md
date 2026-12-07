# T03 · Practices

Depends on: T01

## Goal

The teacher can add a practice (title + due date), edit it and delete it — deletion asks for confirmation first — and the table's columns update immediately, without a page reload.

## Context

- Practice endpoints already listed in PLAN.md's API table: `POST /api/practices` `{title, dueDate}`, `PUT /api/practices/:id` `{title, dueDate}`, `DELETE /api/practices/:id`.
- A practice column shows the title and the due date in DD/MM/AAAA; the state of each cell under it keeps deriving from the practice's `dueDate` (T01's rule), so editing a `dueDate` re-derives the states of its column.
- Every successful write answers 200 with the full updated `{practices, students, deliveries}` snapshot; the page re-renders the whole table from that response.
- A missing or empty `title`, or a `dueDate` that is not a real `AAAA-MM-DD` date, → 400; an unknown `id` → 404; both with body `{ "error": "…" }` and no data change.
- Deleting a practice cascades: its `deliveries` rows are removed from the data file too.
- New practice ids are `max(id) + 1` over the practices list.
- Follow the `project-design` skill: the practice column header stays narrow (max 200px, title on up to two lines, date and actions on one small-text line below) and the whole table must fit a 1280px window without horizontal scroll.

## Do not

- No changes to `GET /api/data` and no new endpoints beyond the three `/api/practices` ones (marking and undo belong to T04 and T05).
- No editing of deliveries: cells stay read-only in this task.
- No npm dependencies and no build step.
- Do not modify `data/lliuraments.json` in this task; tests work on temp copies only.

## Acceptance criteria

1. **Server**: `POST /api/practices` with body `{ "title": "…", "dueDate": "…" }` adds a practice with a fresh id; `PUT /api/practices/:id` with the same body replaces its `title` and `dueDate`; `DELETE /api/practices/:id` removes the practice and cascades its `deliveries` rows. Each successful write answers 200 with the full updated `{practices, students, deliveries}`. A missing or empty `title`, a `dueDate` that is not a real `AAAA-MM-DD` date, or a malformed JSON body answers 400 with `{ "error": "…" }` and no data change; an unknown `:id` answers 404 with `{ "error": "…" }` and no data change.
2. **Logic**: `webs/lliuraments.js` exports `nextPracticeId(practices)` returning `max(id) + 1` (`1` for an empty list), `addPractice(data, { title, dueDate })` returning a new data object with the practice appended under a fresh id, `updatePractice(data, id, { title, dueDate })` returning a new data object with that practice's fields replaced, and `removePractice(data, id)` returning a new data object without that practice and without its `deliveries` rows; each returns the input data unchanged when the id does not exist.
3. **Page**: `webs/index.html` has a section titled "Pràctiques" with a form to add a practice — a text field labelled "Títol", a date field labelled "Data de lliurament" and a button "Afegeix pràctica" — and each practice column header shows its title and due date (DD/MM/AAAA) plus two text-only buttons, "Edita" and "Esborra". "Edita" turns the column header into an editable title and date with buttons "Desa" and "Cancel·la"; "Esborra" asks for confirmation with the exact text "Segur que vols esborrar la pràctica <títol>?" before deleting. After add, edit or delete the table re-renders from the server's 200 response, without a page reload, and the states of the affected column re-derive from the new `dueDate`; on a 400 or 404 response the page shows "S'ha produït un error. Torna-ho a provar." and keeps the previous table.
4. **Tests**: `npm test` passes. `tests/lliuraments.test.mjs` covers `nextPracticeId` (empty list → 1, gaps in ids), `addPractice`, `updatePractice` and `removePractice` (including the cascade that removes the practice's `deliveries` rows, and an unknown id returning the input data unchanged). `tests/api.test.mjs` checks add, edit and delete round-trips against a temp copy of the data file (the response snapshot and the file on disk both change), a 400 on a body with an empty `title` and a 400 on a `dueDate` like `"2026-13-45"`, a 404 on an unknown practice id, and that `data/lliuraments.json` is never modified.

## Tests

- `tests/lliuraments.test.mjs` — unit tests for `nextPracticeId`, `addPractice`, `updatePractice` and `removePractice`.
- `tests/api.test.mjs` — round-trip persistence for the three `/api/practices` routes, the 400 and 404 error paths, and the cascade delete verified on the temp data file.
