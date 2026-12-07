# T06 · Summaries & polish

Depends on: T01, T02, T03, T04, T05

## Goal

The teacher sees the summaries at a glance: a per-student count of done / late / pending deliveries, and a per-practice delivery percentage and days left until the deadline, all in a clean, mobile-friendly, accessible layout.

## Context

- No new API route is needed: the whole matrix, including the marked deliveries, already arrives in the `GET /api/data` snapshot, and the page re-renders from that snapshot after every write (T02–T05); the summaries are derived from it, never stored.
- The per-student count counts each practice once, by its derived state (T01's rule): a practice with no delivery counts as pending, `date <= dueDate` as done, `date > dueDate` as late.
- The per-practice percentage is the share of students who have a delivery row for that practice, whatever its state.
- The days left are computed against the current date, so the code must take "today" as an argument (a `today` parameter) to stay pure and testable.
- Follow the `project-design` skill: one line per row (rows stay ≤56px tall), the summary columns take part in the mobile card layout, the table fits a 1280px window without horizontal scroll, and the page never scrolls horizontally from 360px up.

## Do not

- No new API route and no change to `GET /api/data` or to any write route from T02–T05.
- No change to the editing flows of the other tasks: students, practices and cells stay editable exactly as T02–T05 define them.
- No npm dependencies and no build step.
- Do not modify `data/lliuraments.json` in this task; tests work on temp copies only.

## Acceptance criteria

1. **Server**: no new route and no change to existing ones: `GET /api/data` keeps answering 200 with the full `{practices, students, deliveries}` snapshot read fresh from the data file on every request, and the write routes from T02–T05 keep their behaviour, including the 400 and 404 paths with body `{ "error": "…" }` and no data change.
2. **Logic**: `webs/lliuraments.js` exports `studentSummary(deliveries, practices, studentId)` returning `{ done, late, pending }` — one count per practice, derived with `cellState` (a practice with no delivery for that student counts as `pending`) —, `deliveryPercent(deliveries, students, practiceId)` returning the integer percentage (0–100, `Math.round`) of students with a delivery row for that practice (`0` when there are no students), and `daysLeft(dueDate, today)` returning the whole number of days from `today` to `dueDate` (negative when `dueDate` is in the past, `0` when they are equal), all three as pure functions that never mutate their arguments.
3. **Page**: `webs/index.html` shows, after the practice columns, two summary columns in every student row and practice column header, each with a `th scope="col"` whose exact text is "Totals" (per-student counts as "3L · 1T · 1P", done first, then late, then pending, `0` shown too) and "Estadístiques" (per practice: the delivery percentage and the days left, as in "67% · 5 dies" — "67% · 0 dies" on the due date and "67% · -3 dies" when overdue — derived from the snapshot and re-rendered after every write). The summary `th` cells are hidden below 700px, where the two summary values appear as one small-text line at the end of the student card instead, and with three practices plus the two summary columns the table still fits a 1280px window without horizontal scroll and without any horizontal page scroll from 360px up.
4. **Tests**: `npm test` passes. `tests/lliuraments.test.mjs` covers `studentSummary` (a student with one done-on-time, one late and one missing delivery → `{ done: 1, late: 1, pending: 1 }`, and a student with no deliveries at all), `deliveryPercent` (0 of 4 → 0, 2 of 3 → 67, 4 of 4 → 100, and the empty-students case → 0) and `daysLeft` (future, equal and past dates), and `tests/api.test.mjs` keeps its existing checks — the `GET /api/data` round-trip against a temp copy of the data file, the 404 on an unknown `/api` route, and the no-mutation guarantee for `data/lliuraments.json` — all still passing.

## Tests

- `tests/lliuraments.test.mjs` — unit tests for `studentSummary`, `deliveryPercent` and `daysLeft`.
- `tests/api.test.mjs` — the existing API suite (round-trip persistence, 404 on unknown routes, no-mutation guarantee) must keep passing unchanged.
