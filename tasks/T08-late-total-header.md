# T08 - Add total late deliveries to the page header

Depends on: T01, T06

## Goal

The page header shows the total number of late deliveries across the whole matrix, derived from the current snapshot and updated whenever the table re-renders.

## Context

- A cell is late when it has a delivery whose date is after the practice's due date, exactly as derived by `cellState` in `webs/lliuraments.js`.
- The total is a view concern derived from the `GET /api/data` snapshot: it is never stored and never sent to the API.
- Follow the `project-design` skill: the header stays compact and accessible, and the page never scrolls horizontally from 360px up.

## Do not

- No new API route and no change to `GET /api/data` or to any write route.
- No npm dependencies and no build step.
- Do not modify `data/lliuraments.json` in this task; tests work on temp copies only.

## Acceptance criteria

1. **Logic**: `webs/lliuraments.js` exports `lateDeliveryCount(deliveries, practices)` returning the number of deliveries in the snapshot that are late (date after the corresponding practice's due date). It returns `0` when there are no late deliveries, ignores deliveries whose practice is unknown, and never mutates its arguments.
2. **Page**: `webs/index.html` contains an element with `id="late-total"` in the site header (inside `<header class="app-header">`) that shows the text `Lliuraments tard: N`, where `N` is `lateDeliveryCount(data.deliveries, data.practices)`. The value is rendered on load and updated on every table re-render after any write (student/practice/delivery changes). It shows `Lliuraments tard: 0` when there are no late deliveries.
3. **Tests**: `npm test` passes. `tests/lliuraments.test.mjs` covers `lateDeliveryCount` (counts only deliveries strictly after the due date, treats a delivery on the due date as not late, returns 0 when none are late, ignores an unknown practice, and does not mutate its inputs). The existing API tests keep passing unchanged.
