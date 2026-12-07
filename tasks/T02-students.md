# T02 · Students

Depends on: T01

## Goal

The teacher can add a student, rename a student and delete a student — deletion asks for confirmation first — and the table's rows update immediately, without a page reload.

## Context

- Student endpoints already listed in PLAN.md's API table: `POST /api/students` `{name, group}`, `PUT /api/students/:id` `{name, group}`, `DELETE /api/students/:id`.
- Every successful write answers 200 with the full updated `{practices, students, deliveries}` snapshot; the page re-renders the whole table from that response, without reloading.
- A missing or empty `name` or `group` in the body → 400; an unknown `id` → 404; both with body `{ "error": "…" }` and no data change.
- Deleting a student cascades: its `deliveries` rows are removed from the data file too.
- New student ids are `max(id) + 1` over the students list.
- Follow the `project-design` skill: everything clickable is a `button` with visible text, delete buttons look different from the rest, and every action gives visible feedback (the table updates, or an error message appears).

## Do not

- No changes to `GET /api/data` and no new endpoints beyond the three `/api/students` ones (practices belong to T03, marking and undo to T04 and T05).
- No editing of deliveries: cells stay read-only in this task.
- No npm dependencies and no build step.
- Do not modify `data/lliuraments.json` in this task; tests work on temp copies only.

## Acceptance criteria

1. **Server**: `POST /api/students` with body `{ "name": "…", "group": "…" }` adds a student with a fresh id; `PUT /api/students/:id` with the same body replaces its `name` and `group`; `DELETE /api/students/:id` removes the student and cascades its `deliveries` rows. Each successful write answers 200 with the full updated `{practices, students, deliveries}`. A missing or empty `name` or `group`, or a malformed JSON body, answers 400 with `{ "error": "…" }` and no data change; an unknown `:id` answers 404 with `{ "error": "…" }` and no data change.
2. **Logic**: `webs/lliuraments.js` exports `nextStudentId(students)` returning `max(id) + 1` (`1` for an empty list), `addStudent(data, { name, group })` returning a new data object with the student appended under a fresh id, `updateStudent(data, id, { name, group })` returning a new data object with that student's fields replaced, and `removeStudent(data, id)` returning a new data object without that student and without its `deliveries` rows; each returns the input data unchanged when the id does not exist.
3. **Page**: `webs/index.html` has a section titled "Alumnes" with a form to add a student — a text field labelled "Nom", a text field labelled "Grup" and a button "Afegeix alumne" — and each student row has two text-only buttons, "Edita" and "Esborra". "Edita" turns the row into an editable name and group with buttons "Desa" and "Cancel·la"; "Esborra" asks for confirmation with the exact text "Segur que vols esborra l'alumne <nom>?" before deleting. After add, rename or delete the table re-renders from the server's 200 response, without a page reload; on a 400 or 404 response the page shows "S'ha produït un error. Torna-ho a provar." and keeps the previous table.
4. **Tests**: `npm test` passes. `tests/lliuraments.test.mjs` covers `nextStudentId` (empty list → 1, gaps in ids), `addStudent`, `updateStudent` and `removeStudent` (including the cascade that removes the student's `deliveries` rows, and an unknown id returning the input data unchanged). `tests/api.test.mjs` checks add, rename and delete round-trips against a temp copy of the data file (the response snapshot and the file on disk both change), a 400 on a body with an empty `name`, a 404 on an unknown student id, and that `data/lliuraments.json` is never modified.

## Tests

- `tests/lliuraments.test.mjs` — unit tests for `nextStudentId`, `addStudent`, `updateStudent` and `removeStudent`.
- `tests/api.test.mjs` — round-trip persistence for the three `/api/students` routes, the 400 and 404 error paths, and the cascade delete verified on the temp data file.
