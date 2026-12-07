// Unit tests for the pure domain logic in webs/lliuraments.js.

import { test } from "node:test";
import assert from "node:assert";

import { cellState, formatDate } from "../webs/lliuraments.js";

const practices = [
  { id: 1, title: "Arrays and strings", dueDate: "2026-10-15" },
  { id: 2, title: "Recursion", dueDate: "2026-11-05" },
  { id: 3, title: "Sorting algorithms", dueDate: "2026-11-25" },
];

test("cellState returns pending when the pair has no delivery", () => {
  const deliveries = [{ studentId: 1, practiceId: 1, date: "2026-10-12" }];
  assert.equal(cellState(deliveries, practices, 1, 2), "pending");
});

test("cellState returns pending when there are no deliveries at all", () => {
  assert.equal(cellState([], practices, 1, 1), "pending");
});

test("cellState returns done when date === dueDate", () => {
  const deliveries = [{ studentId: 1, practiceId: 3, date: "2026-11-25" }];
  assert.equal(cellState(deliveries, practices, 1, 3), "done");
});

test("cellState returns done when date is before dueDate", () => {
  const deliveries = [{ studentId: 1, practiceId: 1, date: "2026-10-12" }];
  assert.equal(cellState(deliveries, practices, 1, 1), "done");
});

test("cellState returns late when date is after dueDate", () => {
  const deliveries = [{ studentId: 1, practiceId: 2, date: "2026-11-08" }];
  assert.equal(cellState(deliveries, practices, 1, 2), "late");
});

test("formatDate turns YYYY-MM-DD into DD/MM/YYYY", () => {
  assert.equal(formatDate("2026-11-25"), "25/11/2026");
});

test("formatDate keeps a non-date value unchanged", () => {
  assert.equal(formatDate(""), "");
});
