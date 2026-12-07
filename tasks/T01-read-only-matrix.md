# T01 · Read-only matrix

Depends on: —

## Goal

The teacher starts the app with `npm start` and sees a students × practices table rendered from `data/lliuraments.json`: one row per student, one column per practice, and each cell shows the derived state (Lliurat / Tard / Pendent). Nothing is editable yet.

## Context

- `server.js` (repo root) exports `createServer(dataFile)` returning an `node:http` server without listening; it listens on `process.env.PORT` or 3000, with `data/lliuraments.json`, only when run directly (`node server.js` / `npm start`). Tests boot it on port 0 with a temp data file.
- `GET /api/data` answers 200 with the full snapshot `{ "practices": [...], "students": [...], "deliveries": [...] }`, read fresh from the data file on every request (no in-memory copy).
- `webs/main.js` fetches `/api/data` with `cache: "no-store"` and renders everything from that response; no student, practice or delivery data is hardcoded in HTML or JS.
- Status is derived, never stored: no delivery row for the `(studentId, practiceId)` pair → Pendent; `date <= dueDate` → Lliurat; `date > dueDate` → Tard.
- The page shows dates as DD/MM/AAAA (the JSON stores AAAA-MM-DD) and inserts data text with `textContent`, never `innerHTML`.
- Follow the `project-design` skill for the table markup and layout (semantic HTML, `th scope`, `data-label` on data cells, compact desktop table, card layout below 700px).

## Do not

- No write endpoints: no POST, PUT or DELETE under `/api` (they belong to T02, T03 and later tasks).
- No editing UI: no buttons, forms or dialogs on the page yet (T02 introduces them).
- No npm dependencies and no build step; Node built-ins and browser APIs only.
- Do not modify `data/lliuraments.json` in this task.

## Acceptance criteria

1. **Server**: `createServer(dataFile)` is exported from `server.js` and listens only when run directly, on `PORT` or 3000. `GET /api/data` answers 200 with `{ "practices": [...], "students": [...], "deliveries": [...] }`, read fresh from the data file on every request. Any other `/api/*` route answers 404 with body `{ "error": "…" }` and no data change; a request body over 100 kB is rejected with 400 and no data change; no file outside `webs/` is ever served (a path containing `..` cannot escape `webs/`).
2. **Logic**: `webs/lliuraments.js` exports `cellState(deliveries, studentId, practiceId)` returning `"done"`, `"late"` or `"pending"` (`"done"` when `date === dueDate`, `"late"` when `date > dueDate`, `"pending"` when the pair has no delivery) and `formatDate(isoDate)` returning `DD/MM/AAAA` for a `AAAA-MM-DD` input.
3. **Page**: `webs/index.html` shows one table with one header row (one empty corner `th` plus one `th scope="col"` per practice, containing its title and its due date in DD/MM/AAAA) and one row per student, whose first cell is a `th scope="row"` with the full name and whose data cells each carry a `data-label` with the practice title and show only the state text — `Lliurat`, `Tard` or `Pendent` — as a badge, with the submission date in DD/MM/AAAA next to it for marked cells. With no data the page shows the message "No hi ha dades." and when `/api/data` fails or answers an error, the message "No s'han pogut carregar les dades."; nothing on the page is clickable or editable.
4. **Tests**: `npm test` passes. `tests/lliuraments.test.mjs` covers `cellState` (pending, done on `date === dueDate`, late, and a pair with no delivery) and `formatDate` (at least `"2026-11-25"` → `"25/11/2026"`). `tests/api.test.mjs` boots `createServer` on port 0 with a temp copy of the data file and checks: `GET /api/data` returns the full snapshot of the temp file, an unknown `/api` route answers 404 with an `{ "error": … }` body, and no request ever modifies `data/lliuraments.json`.

## Tests

- `tests/lliuraments.test.mjs` — unit tests for `cellState` and `formatDate`.
- `tests/api.test.mjs` — `GET /api/data` round-trip against a temp data file, 404 on unknown routes, and the no-mutation guarantee for `data/lliuraments.json`.
