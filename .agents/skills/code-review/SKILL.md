---
name: code-review
description: Checklist for reviewing changes in this app (plain HTML/CSS/JS front-end plus a zero-dependency Node server). Use it whenever reviewing or validating code changes in this repository, before a task is marked done.
---

# Code review checklist

Work through the checks below **in this exact order**. A change fails the review as soon as one check fails. Prefer small, targeted fixes over large refactors: do not propose or perform sweeping rewrites of working code.

## 1. Acceptance criteria

- Re-read the current task's file under `tasks/` and verify every acceptance criterion against the actual code, one by one.

## 2. No regressions

- Confirm the features that already worked still work: re-test the behaviour around the change, not only the new code.

## 3. Data flows only through the API

- The page fetches and saves all data through the server API (`/api/...`) only, with `fetch` and `cache: "no-store"` for the snapshot.
- No data (students, practices, deliveries) is hardcoded in the front-end code or the HTML, and the page never reads the JSON file directly.

## 4. Server hardening

- The server validates everything it receives and answers with the correct HTTP status code: unknown route or id → 404, invalid data or malformed JSON → 400, always with body `{ "error": "…" }` and no change to the data.
- Every successful write answers 200 with the full updated data.
- The data file is read on every request and written back on every change — first to a temp file, then renamed — with no copy kept in memory.
- Request bodies over 100 kB are rejected, and no file outside `webs/` is ever served.

## 5. Safe DOM writes

- Any text that comes from data is inserted with `textContent`, never with `innerHTML`.

## 6. Design rules

- The page follows the rules of the `project-design` skill (structure, styles, tables, states, density, controls, accessibility, mobile layout).

## 7. Simplicity

- The code is simple and readable: no dead code, no leftover `console.log`.
