# T07 · Filter students by name

Depends on: T01, T02

## Goal

The teacher can type text into a search field and the students table shows only the rows whose student name contains that text, as they type, without a page reload and without changing any data.

## Context

- GitHub issue #1 ("Filtrar la taula d'alumnes pel nom") describes this feature: a name filter on the students × practices matrix.
- The whole matrix already arrives in the `GET /api/data` snapshot (T01); the filter is a view concern derived from that snapshot, never stored and never sent to the API.
- The filtering rule: a student matches when their `name` contains the query as a case-insensitive substring; an empty or whitespace-only query matches every student.
- The filter must not mutate the data: no write request is made and `data/lliuraments.json` never changes.
- Follow the `project-design` skill: the search field has a visible label, the table keeps its compact layout, and the page never scrolls horizontally from 360px up.

## Do not

- No new API route and no change to `GET /api/data` or to any write route from T02–T06.
- No filtering by group or by any field other than the student name.
- No npm dependencies and no build step.
- Do not modify `data/lliuraments.json` in this task; tests work on temp copies only.

## Acceptance criteria

1. **Server**: no new route and no change to existing ones: `GET /api/data` keeps answering 200 with the full `{practices, students, deliveries}` snapshot, and the write routes from T02–T06 keep their behaviour, including the 400 and 404 paths with body `{ "error": "…" }` and no data change.
2. **Logic**: `webs/lliuraments.js` exports `filterStudentsByName(students, query)` returning a new array with the students whose `name` contains `query` as a case-insensitive substring, in their original order; an empty or whitespace-only `query` returns all students, and a query with no match returns an empty array. The function never mutates its arguments.
3. **Page**: `webs/index.html` has a text input labelled "Cerca per nom" next to the table; typing filters the visible student rows with `filterStudentsByName` on every keystroke, without a page reload and without any API write request; clearing the input shows all students again; when no student matches, the table area shows the message "Cap alumne coincideix."; the practice columns and the per-row data of the matching students stay visible.
4. **Tests**: `npm test` passes. `tests/lliuraments.test.mjs` covers `filterStudentsByName` (case-insensitive partial match, empty query returns all students, whitespace-only query returns all students, no match returns an empty array, and the input array is not mutated). `tests/api.test.mjs` keeps its existing checks — the `GET /api/data` round-trip against a temp copy of the data file, the 404 on an unknown `/api` route, and the no-mutation guarantee for `data/lliuraments.json` — all still passing.

## Tests

- `tests/lliuraments.test.mjs` — unit tests for `filterStudentsByName`.
- `tests/api.test.mjs` — the existing API suite (round-trip persistence, 404 on unknown routes, no-mutation guarantee) must keep passing unchanged.