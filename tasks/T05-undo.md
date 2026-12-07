# T05 · Undo

Depends on: T04

## Goal

The teacher can undo a marked delivery: every marked cell carries a small button that asks for confirmation before unlocking; after the undo (or while the cell is unlocked), the date can be changed or cleared back to pending.

## Context

- Delivery endpoint already listed in PLAN.md's API table: `DELETE /api/deliveries/:studentId/:practiceId` — unmarks (unlocks) the pair, removing its row from `deliveries`.
- The lock is a UI concern (PLAN.md design decision 1): the server has always accepted re-marking a pair (T04's upsert); what T05 adds is the unlock path — the undo button, its confirm prompt, and the fact that an unlocked cell can be edited again (its date changed or cleared) until it is marked again, at which point it locks again.
- Every successful write answers 200 with the full updated `{practices, students, deliveries}` snapshot; the page re-renders the whole table from that response, without a page reload.
- An unknown `:studentId` or `:practiceId` → 404 with body `{ "error": "…" }` and no data change.
- The undo button follows the `project-design` skill: it is a `button` with visible text, visually distinct (delete-style), reachable by keyboard, and the undo action gives visible feedback (the cell re-renders unlocked, or the error message appears).

## Do not

- No new endpoints beyond `DELETE /api/deliveries/:studentId/:practiceId` (`POST /api/deliveries` from T04 and everything from T02 and T03 stay as they are).
- No changes to `cellState`, `formatDate`, `markDelivery` or `unmarkDelivery` as specified in T01 and T04.
- No npm dependencies and no build step.
- Do not modify `data/lliuraments.json` in this task; tests work on temp copies only.

## Acceptance criteria

1. **Server**: `DELETE /api/deliveries/:studentId/:practiceId` removes the delivery row for that pair and answers 200 with the full updated `{practices, students, deliveries}`; when no row exists for the pair, or either id is unknown, it answers 404 with `{ "error": "…" }` and no data change. No other route or method changes data: `POST /api/deliveries` keeps the T04 behaviour (200 with the full snapshot, 400 on a malformed body or date, 404 on an unknown id) and `GET /api/data` still answers 200 with the snapshot read fresh from the file on every request.
2. **Logic**: `webs/lliuraments.js` exports `isLocked(deliveries, studentId, practiceId)` returning `true` when the pair has a delivery row and `false` when it has none, and `unmarkDelivery(data, { studentId, practiceId })` (already exported from T04) is used from the page for the undo; no other export is added or changed.
3. **Page**: each marked cell shows, next to its badge and date, a text-only button "Desmarca"; clicking it asks for confirmation with the exact text "Segur que vols desmarcar el lliurament?" before anything is sent. Confirming sends `DELETE /api/deliveries/:studentId/:practiceId` and re-renders from the 200 response, so the cell goes back to "Pendent" and can be marked again; cancelling sends nothing and leaves the cell marked. An unlocked cell shows the T04 cell editor again, so its date can be changed or cleared, and saving re-locks the cell. On a 404 response (or any failed request) the page shows "S'ha produït un error. Torna-ho a provar." and keeps the previous table.
4. **Tests**: `npm test` passes. `tests/lliuraments.test.mjs` covers `isLocked` (true for a marked pair, false for an unmarked pair and for a pair with no delivery) and `unmarkDelivery` (removes the pair, input not mutated, input returned unchanged when the pair is absent). `tests/api.test.mjs` checks against a temp copy of the data file: `DELETE /api/deliveries/1/1` removes exactly that pair (the snapshot and the file on disk both lose exactly that row), a 404 with an `{ "error": … }` body on a pair that does not exist and on an unknown `studentId`, with no data change in either case, and that `data/lliuraments.json` is never modified.

## Tests

- `tests/lliuraments.test.mjs` — unit tests for `isLocked` and `unmarkDelivery`.
- `tests/api.test.mjs` — round-trip persistence for `DELETE /api/deliveries/:studentId/:practiceId`, the 404 error paths verified on the temp data file, and the no-mutation guarantee for `data/lliuraments.json`.
