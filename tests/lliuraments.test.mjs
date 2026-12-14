// Unit tests for the pure domain logic in webs/lliuraments.js.

import { test } from "node:test";
import assert from "node:assert";

import {
  addPractice,
  addStudent,
  cellState,
  daysLeft,
  deliveryPercent,
  filterStudentsByName,
  formatDate,
  isLocked,
  markDelivery,
  nextPracticeId,
  nextStudentId,
  removePractice,
  removeStudent,
  studentSummary,
  unmarkDelivery,
  updatePractice,
  updateStudent,
} from "../webs/lliuraments.js";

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

// --- Summaries -------------------------------------------------------------

test("studentSummary counts one state per practice", () => {
  const deliveries = [
    { studentId: 1, practiceId: 1, date: "2026-10-12" }, // before due date
    { studentId: 1, practiceId: 2, date: "2026-11-08" }, // after due date
    // practice 3 has no delivery for student 1
  ];
  assert.deepEqual(studentSummary(deliveries, practices, 1), {
    done: 1,
    late: 1,
    pending: 1,
  });
});

test("studentSummary counts every practice as pending when the student has no deliveries", () => {
  assert.deepEqual(studentSummary([], practices, 9), {
    done: 0,
    late: 0,
    pending: 3,
  });
});

test("deliveryPercent rounds the share of students with a delivery row", () => {
  const students = [{ id: 1 }, { id: 2 }, { id: 3 }, { id: 4 }];
  const deliveries = [
    { studentId: 1, practiceId: 1, date: "2026-10-12" },
    { studentId: 2, practiceId: 1, date: "2026-10-20" },
    { studentId: 3, practiceId: 1, date: "2026-10-14" },
    { studentId: 4, practiceId: 1, date: "2026-10-18" },
  ];

  // 0 of 4.
  assert.equal(deliveryPercent([], students, 1), 0);
  // 2 of 3 -> 66.66% -> 67%.
  assert.equal(deliveryPercent(deliveries.slice(0, 2), students.slice(0, 3), 1), 67);
  // 4 of 4.
  assert.equal(deliveryPercent(deliveries, students, 1), 100);
  // No students -> 0%.
  assert.equal(deliveryPercent(deliveries, [], 1), 0);
});

test("daysLeft is positive in the future, zero on the day and negative in the past", () => {
  assert.equal(daysLeft("2026-12-12", "2026-12-07"), 5);
  assert.equal(daysLeft("2026-12-07", "2026-12-07"), 0);
  assert.equal(daysLeft("2026-11-30", "2026-12-07"), -7);
});

// --- Name search -------------------------------------------------------------

const searchStudents = [
  { id: 1, name: "Aitana Ruiz", group: "DAM1" },
  { id: 2, name: "Marc Soler", group: "DAM1" },
  { id: 3, name: "Nerea Bosch", group: "DAM2" },
  { id: 4, name: "Pol Vidal", group: "DAM2" },
];

test("filterStudentsByName matches a case-insensitive partial name", () => {
  assert.deepEqual(
    filterStudentsByName(searchStudents, "sol").map((student) => student.id),
    [2],
  );
  assert.deepEqual(
    filterStudentsByName(searchStudents, "RUI").map((student) => student.id),
    [1],
  );
  assert.deepEqual(
    filterStudentsByName(searchStudents, "bosch").map((student) => student.id),
    [3],
  );
});

test("filterStudentsByName keeps the original order of the matches", () => {
  // "n" matches ids 1 and 3 but not 2, so the gap proves the order holds.
  assert.deepEqual(
    filterStudentsByName(searchStudents, "n").map((student) => student.id),
    [1, 3],
  );
});

test("filterStudentsByName returns all students for an empty query", () => {
  assert.deepEqual(filterStudentsByName(searchStudents, ""), searchStudents);
});

test("filterStudentsByName returns all students for a whitespace-only query", () => {
  assert.deepEqual(filterStudentsByName(searchStudents, "   "), searchStudents);
});

test("filterStudentsByName returns an empty array when nothing matches", () => {
  assert.deepEqual(filterStudentsByName(searchStudents, "zzz"), []);
});

test("filterStudentsByName does not mutate its arguments", () => {
  const original = structuredClone(searchStudents);

  const result = filterStudentsByName(searchStudents, "sol");

  assert.notStrictEqual(result, searchStudents);
  assert.deepEqual(searchStudents, original, "the input array must not be mutated");
  assert.deepEqual(result, [searchStudents[1]]);
});

test("filterStudentsByName returns an empty array for a non-array input", () => {
  assert.deepEqual(filterStudentsByName(undefined, "a"), []);
  assert.deepEqual(filterStudentsByName(null, "a"), []);
});

// --- Student mutation helpers ---------------------------------------------

function studentData() {
  return {
    practices: [{ id: 1, title: "Arrays", dueDate: "2026-10-15" }],
    students: [
      { id: 1, name: "Aitana Ruiz", group: "DAM1" },
      { id: 2, name: "Marc Soler", group: "DAM1" },
      { id: 3, name: "Laia Ferrer", group: "DAM1" },
    ],
    deliveries: [
      { studentId: 1, practiceId: 1, date: "2026-10-12" },
      { studentId: 2, practiceId: 1, date: "2026-10-20" },
      { studentId: 3, practiceId: 1, date: "2026-10-14" },
    ],
  };
}

test("nextStudentId returns 1 for an empty list", () => {
  assert.equal(nextStudentId([]), 1);
});

test("nextStudentId returns max(id) + 1 and tolerates gaps", () => {
  assert.equal(nextStudentId([{ id: 1 }, { id: 3 }, { id: 7 }]), 8);
});

test("addStudent appends a student with a fresh id and does not mutate the input", () => {
  const data = studentData();
  const original = structuredClone(data);

  const next = addStudent(data, { name: "Nova Alumna", group: "DAM2" });

  assert.notStrictEqual(next, data);
  assert.deepEqual(data, original, "the input data must not be mutated");
  assert.equal(next.students.length, 4);
  assert.deepEqual(next.students[3], { id: 4, name: "Nova Alumna", group: "DAM2" });
  assert.equal(next.deliveries.length, 3);
});

test("addStudent allocates id 1 for a data object with no students", () => {
  const data = { practices: [], students: [], deliveries: [] };
  const next = addStudent(data, { name: "Primera", group: "DAM1" });
  assert.deepEqual(next.students, [{ id: 1, name: "Primera", group: "DAM1" }]);
});

test("updateStudent replaces name and group without mutating the input", () => {
  const data = studentData();
  const original = structuredClone(data);

  const next = updateStudent(data, 2, { name: "Marc Renom", group: "DAM9" });

  assert.notStrictEqual(next, data);
  assert.deepEqual(data, original, "the input data must not be mutated");
  assert.deepEqual(next.students[1], { id: 2, name: "Marc Renom", group: "DAM9" });
  assert.deepEqual(next.students[0], { id: 1, name: "Aitana Ruiz", group: "DAM1" });
});

test("updateStudent returns the input unchanged for an unknown id", () => {
  const data = studentData();
  const next = updateStudent(data, 999, { name: "Fantasma", group: "DAM0" });
  assert.strictEqual(next, data);
});

test("removeStudent removes the student and cascades its deliveries", () => {
  const data = studentData();
  const original = structuredClone(data);

  const next = removeStudent(data, 2);

  assert.notStrictEqual(next, data);
  assert.deepEqual(data, original, "the input data must not be mutated");
  assert.deepEqual(
    next.students.map((student) => student.id),
    [1, 3],
  );
  assert.deepEqual(
    next.deliveries.map((delivery) => delivery.studentId),
    [1, 3],
  );
});

test("removeStudent returns the input unchanged for an unknown id", () => {
  const data = studentData();
  const next = removeStudent(data, 999);
  assert.strictEqual(next, data);
});

// --- Practice mutation helpers --------------------------------------------

function practiceData() {
  return {
    practices: [
      { id: 1, title: "Arrays", dueDate: "2026-10-15" },
      { id: 3, title: "Recursion", dueDate: "2026-11-05" },
    ],
    students: [
      { id: 1, name: "Aitana Ruiz", group: "DAM1" },
      { id: 2, name: "Marc Soler", group: "DAM1" },
    ],
    deliveries: [
      { studentId: 1, practiceId: 1, date: "2026-10-12" },
      { studentId: 2, practiceId: 1, date: "2026-10-20" },
      { studentId: 1, practiceId: 3, date: "2026-11-08" },
    ],
  };
}

test("nextPracticeId returns 1 for an empty list", () => {
  assert.equal(nextPracticeId([]), 1);
});

test("nextPracticeId returns max(id) + 1 and tolerates gaps", () => {
  assert.equal(nextPracticeId([{ id: 1 }, { id: 3 }, { id: 7 }]), 8);
});

test("addPractice appends a practice with a fresh id and does not mutate the input", () => {
  const data = practiceData();
  const original = structuredClone(data);

  const next = addPractice(data, { title: "Sorting", dueDate: "2026-11-25" });

  assert.notStrictEqual(next, data);
  assert.deepEqual(data, original, "the input data must not be mutated");
  assert.equal(next.practices.length, 3);
  assert.deepEqual(next.practices[2], {
    id: 4,
    title: "Sorting",
    dueDate: "2026-11-25",
  });
  assert.equal(next.deliveries.length, 3);
});

test("addPractice allocates id 1 for a data object with no practices", () => {
  const data = { practices: [], students: [], deliveries: [] };
  const next = addPractice(data, { title: "Primera", dueDate: "2026-01-10" });
  assert.deepEqual(next.practices, [{ id: 1, title: "Primera", dueDate: "2026-01-10" }]);
});

test("updatePractice replaces title and dueDate without mutating the input", () => {
  const data = practiceData();
  const original = structuredClone(data);

  const next = updatePractice(data, 3, {
    title: "Recursion avançada",
    dueDate: "2026-12-01",
  });

  assert.notStrictEqual(next, data);
  assert.deepEqual(data, original, "the input data must not be mutated");
  assert.deepEqual(next.practices[1], {
    id: 3,
    title: "Recursion avançada",
    dueDate: "2026-12-01",
  });
  assert.deepEqual(next.practices[0], data.practices[0]);
});

test("updatePractice returns the input unchanged for an unknown id", () => {
  const data = practiceData();
  const next = updatePractice(data, 999, { title: "Fantasma", dueDate: "2026-01-01" });
  assert.strictEqual(next, data);
});

test("removePractice removes the practice and cascades its deliveries", () => {
  const data = practiceData();
  const original = structuredClone(data);

  const next = removePractice(data, 1);

  assert.notStrictEqual(next, data);
  assert.deepEqual(data, original, "the input data must not be mutated");
  assert.deepEqual(
    next.practices.map((practice) => practice.id),
    [3],
  );
  assert.deepEqual(
    next.deliveries.map((delivery) => delivery.practiceId),
    [3],
  );
});

test("removePractice returns the input unchanged for an unknown id", () => {
  const data = practiceData();
  const next = removePractice(data, 999);
  assert.strictEqual(next, data);
});

// --- Delivery mutation helpers --------------------------------------------

test("isLocked returns true when the pair has a delivery row", () => {
  const deliveries = [{ studentId: 1, practiceId: 1, date: "2026-10-12" }];
  assert.equal(isLocked(deliveries, 1, 1), true);
});

test("isLocked returns false for an unmarked pair", () => {
  const deliveries = [
    { studentId: 1, practiceId: 1, date: "2026-10-12" },
    { studentId: 1, practiceId: 3, date: "2026-11-08" },
  ];
  assert.equal(isLocked(deliveries, 2, 1), false);
  assert.equal(isLocked(deliveries, 1, 2), false);
});

test("isLocked returns false when there are no deliveries", () => {
  assert.equal(isLocked([], 1, 1), false);
});

test("markDelivery appends a row for an unmarked pair without mutating the input", () => {
  const data = practiceData();
  const original = structuredClone(data);

  // Student 2 has no delivery for practice 3 yet.
  const next = markDelivery(data, {
    studentId: 2,
    practiceId: 3,
    date: "2026-11-20",
  });

  assert.notStrictEqual(next, data);
  assert.deepEqual(data, original, "the input data must not be mutated");
  assert.equal(next.deliveries.length, data.deliveries.length + 1);
  assert.deepEqual(next.deliveries.at(-1), {
    studentId: 2,
    practiceId: 3,
    date: "2026-11-20",
  });
});

test("markDelivery replaces the date of an existing pair and keeps one row", () => {
  const data = practiceData();
  const original = structuredClone(data);

  const next = markDelivery(data, {
    studentId: 1,
    practiceId: 1,
    date: "2026-10-18",
  });

  assert.notStrictEqual(next, data);
  assert.deepEqual(data, original, "the input data must not be mutated");
  assert.equal(next.deliveries.length, data.deliveries.length);
  const rows = next.deliveries.filter(
    (delivery) => delivery.studentId === 1 && delivery.practiceId === 1,
  );
  assert.equal(rows.length, 1);
  assert.deepEqual(rows[0], { studentId: 1, practiceId: 1, date: "2026-10-18" });
});

test("markDelivery returns the input unchanged for an unknown student", () => {
  const data = practiceData();
  const next = markDelivery(data, {
    studentId: 999,
    practiceId: 1,
    date: "2026-10-18",
  });
  assert.strictEqual(next, data);
});

test("markDelivery returns the input unchanged for an unknown practice", () => {
  const data = practiceData();
  const next = markDelivery(data, {
    studentId: 1,
    practiceId: 999,
    date: "2026-10-18",
  });
  assert.strictEqual(next, data);
});

test("unmarkDelivery removes the pair's row without mutating the input", () => {
  const data = practiceData();
  const original = structuredClone(data);

  const next = unmarkDelivery(data, { studentId: 1, practiceId: 3 });

  assert.notStrictEqual(next, data);
  assert.deepEqual(data, original, "the input data must not be mutated");
  assert.equal(next.deliveries.length, data.deliveries.length - 1);
  assert.ok(
    next.deliveries.every(
      (delivery) => !(delivery.studentId === 1 && delivery.practiceId === 3),
    ),
  );
});

test("unmarkDelivery returns the input unchanged when the pair is absent", () => {
  const data = practiceData();
  const next = unmarkDelivery(data, { studentId: 2, practiceId: 3 });
  assert.strictEqual(next, data);
});
