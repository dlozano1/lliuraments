// Unit tests for the pure logic in server.js.
//
// These tests use their own sample data and never read or modify the real
// data/lliuraments.json file. They exercise listPending, addDelivery and
// removeDelivery, including every validation error path.

import { test } from "node:test";
import assert from "node:assert/strict";

import { listPending, addDelivery, removeDelivery } from "./server.js";

// A small, self-contained dataset used across the tests.
function sampleData() {
  return {
    practices: [
      { id: 1, title: "Arrays and strings", dueDate: "2026-10-15" },
      { id: 2, title: "Recursion", dueDate: "2026-11-05" },
      { id: 3, title: "Sorting algorithms", dueDate: "2026-11-25" },
    ],
    students: [
      { id: 1, name: "Aitana Ruiz", group: "DAM1" },
      { id: 2, name: "Marc Soler", group: "DAM1" },
      { id: 3, name: "Nerea Bosch", group: "DAM2" },
    ],
    deliveries: [
      { studentId: 1, practiceId: 1, date: "2026-10-12" },
      { studentId: 1, practiceId: 2, date: "2026-11-08" },
      { studentId: 2, practiceId: 1, date: "2026-10-20" },
    ],
  };
}

test("listPending returns every student when no group is given", () => {
  const data = sampleData();
  const result = listPending(data);

  assert.equal(result.length, 3);
  assert.deepEqual(
    result.map((entry) => entry.studentId),
    [1, 2, 3]
  );
});

test("listPending computes the practices a student has not delivered", () => {
  const data = sampleData();
  const result = listPending(data);

  // Student 1 delivered practices 1 and 2, so only practice 3 is pending.
  assert.deepEqual(result[0].pending, [
    { id: 3, title: "Sorting algorithms", dueDate: "2026-11-25" },
  ]);
  // Student 2 delivered practice 1, so practices 2 and 3 are pending.
  assert.deepEqual(
    result[1].pending.map((practice) => practice.id),
    [2, 3]
  );
  // Student 3 delivered nothing, so all three practices are pending.
  assert.deepEqual(
    result[2].pending.map((practice) => practice.id),
    [1, 2, 3]
  );
});

test("listPending filters students by group", () => {
  const data = sampleData();
  const result = listPending(data, "DAM2");

  assert.equal(result.length, 1);
  assert.equal(result[0].studentId, 3);
  assert.equal(result[0].group, "DAM2");
});

test("listPending returns an empty list for an unknown group", () => {
  const data = sampleData();
  const result = listPending(data, "DAM9");

  assert.deepEqual(result, []);
});

test("listPending does not mutate the input data", () => {
  const data = sampleData();
  const snapshot = JSON.parse(JSON.stringify(data));
  listPending(data, "DAM1");

  assert.deepEqual(data, snapshot);
});

test("addDelivery appends a valid delivery and returns updated data", () => {
  const data = sampleData();
  const result = addDelivery(data, { studentId: 3, practiceId: 2, date: "2026-11-06" });

  assert.equal(result.ok, true);
  assert.equal(result.data.deliveries.length, data.deliveries.length + 1);
  assert.deepEqual(result.data.deliveries.at(-1), {
    studentId: 3,
    practiceId: 2,
    date: "2026-11-06",
  });
});

test("addDelivery does not mutate the input data", () => {
  const data = sampleData();
  const snapshot = JSON.parse(JSON.stringify(data));
  addDelivery(data, { studentId: 3, practiceId: 2, date: "2026-11-06" });

  assert.deepEqual(data, snapshot);
});

test("addDelivery errors when the student does not exist", () => {
  const data = sampleData();
  const result = addDelivery(data, { studentId: 99, practiceId: 1, date: "2026-11-06" });

  assert.equal(result.ok, false);
  assert.match(result.error, /Student 99 does not exist/);
});

test("addDelivery errors when the practice does not exist", () => {
  const data = sampleData();
  const result = addDelivery(data, { studentId: 1, practiceId: 99, date: "2026-11-06" });

  assert.equal(result.ok, false);
  assert.match(result.error, /Practice 99 does not exist/);
});

test("addDelivery errors when the date is not in YYYY-MM-DD format", () => {
  const data = sampleData();
  const result = addDelivery(data, { studentId: 3, practiceId: 2, date: "06-11-2026" });

  assert.equal(result.ok, false);
  assert.match(result.error, /Invalid date/);
});

test("addDelivery errors when the date is not a real calendar date", () => {
  const data = sampleData();
  const result = addDelivery(data, { studentId: 3, practiceId: 2, date: "2026-02-30" });

  assert.equal(result.ok, false);
  assert.match(result.error, /Invalid date/);
});

test("addDelivery errors when the student already delivered the practice", () => {
  const data = sampleData();
  const result = addDelivery(data, { studentId: 1, practiceId: 1, date: "2026-11-06" });

  assert.equal(result.ok, false);
  assert.match(result.error, /already delivered practice 1/);
});

test("removeDelivery removes an existing delivery and returns updated data", () => {
  const data = sampleData();
  const result = removeDelivery(data, { studentId: 1, practiceId: 1 });

  assert.equal(result.ok, true);
  assert.equal(result.data.deliveries.length, data.deliveries.length - 1);
  assert.equal(
    result.data.deliveries.some((d) => d.studentId === 1 && d.practiceId === 1),
    false
  );
});

test("removeDelivery does not mutate the input data", () => {
  const data = sampleData();
  const snapshot = JSON.parse(JSON.stringify(data));
  removeDelivery(data, { studentId: 1, practiceId: 1 });

  assert.deepEqual(data, snapshot);
});

test("removeDelivery errors when the delivery does not exist", () => {
  const data = sampleData();
  const result = removeDelivery(data, { studentId: 3, practiceId: 1 });

  assert.equal(result.ok, false);
  assert.match(result.error, /Delivery not found/);
});