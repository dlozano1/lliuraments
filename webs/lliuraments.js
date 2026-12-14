// Pure domain logic for Lliuraments (ES module, shared by the browser and the
// tests). No DOM, no I/O, no framework — every function is a pure function of
// its arguments so it can be unit-tested directly.

// The three delivery states, shown in the UI as "Lliurat" / "Tard" / "Pendent".
export const STATES = {
  done: "Lliurat",
  late: "Tard",
  pending: "Pendent",
};

// Find the delivery for a (studentId, practiceId) pair, or undefined.
export function findDelivery(deliveries, studentId, practiceId) {
  if (!Array.isArray(deliveries)) return undefined;
  return deliveries.find(
    (delivery) => delivery.studentId === studentId && delivery.practiceId === practiceId,
  );
}

// A pair is locked while it has a delivery row: its date cannot be edited and
// it must be undone first. An unmarked pair is unlocked.
export function isLocked(deliveries, studentId, practiceId) {
  return findDelivery(deliveries, studentId, practiceId) !== undefined;
}

// Derive the state of a single matrix cell.
//
// The state is derived, never stored:
//   - no delivery for the (studentId, practiceId) pair -> "pending"
//   - a delivery submitted on or before the practice's due date -> "done"
//   - a delivery submitted after the due date -> "late"
//
// `practices` is needed to look up the practice's dueDate, so it is passed in
// alongside `deliveries`. ISO date strings (YYYY-MM-DD) compare correctly with
// the relational operators because they are zero-padded and big-endian.
export function cellState(deliveries, practices, studentId, practiceId) {
  const delivery = findDelivery(deliveries, studentId, practiceId);
  if (!delivery) return "pending";

  const practice = Array.isArray(practices)
    ? practices.find((item) => item.id === practiceId)
    : undefined;

  // Without a due date there is nothing to compare against: treat it as done.
  if (!practice || !practice.dueDate) return "done";

  return delivery.date <= practice.dueDate ? "done" : "late";
}

// Turn an ISO date (YYYY-MM-DD) into the DD/MM/AAAA format shown in the UI.
export function formatDate(isoDate) {
  if (typeof isoDate !== "string") return "";
  const [year, month, day] = isoDate.split("-");
  if (!year || !month || !day) return isoDate;
  return `${day}/${month}/${year}`;
}

// Return a new array with the students whose name contains `query` as a
// case-insensitive substring, in their original order. An empty or
// whitespace-only query matches every student. The arguments are never mutated.
export function filterStudentsByName(students, query) {
  const list = Array.isArray(students) ? students : [];
  const needle = typeof query === "string" ? query.trim().toLowerCase() : "";
  if (!needle) return [...list];
  return list.filter((student) =>
    typeof student.name === "string" &&
    student.name.toLowerCase().includes(needle),
  );
}

// Count how many practices a student has done on time, late or still pending.
// One count per practice, derived with `cellState`, so a practice with no
// delivery row for the student counts as pending. The arguments are never
// mutated.
export function studentSummary(deliveries, practices, studentId) {
  const list = Array.isArray(practices) ? practices : [];
  const summary = { done: 0, late: 0, pending: 0 };
  for (const practice of list) {
    const state = cellState(deliveries, practices, studentId, practice.id);
    summary[state] += 1;
  }
  return summary;
}

// Percentage (0-100, rounded) of students who have a delivery row for the
// practice, whatever its state. No students means 0%. The arguments are never
// mutated.
export function deliveryPercent(deliveries, students, practiceId) {
  const studentList = Array.isArray(students) ? students : [];
  if (studentList.length === 0) return 0;

  const deliveryList = Array.isArray(deliveries) ? deliveries : [];
  const marked = studentList.filter((student) =>
    deliveryList.some(
      (delivery) =>
        delivery.studentId === student.id && delivery.practiceId === practiceId,
    ),
  ).length;

  return Math.round((marked / studentList.length) * 100);
}

// Whole number of days from `today` to `dueDate` (both YYYY-MM-DD): negative
// when the due date is in the past and 0 when the two dates are equal.
export function daysLeft(dueDate, today) {
  const due = Date.parse(`${dueDate}T00:00:00Z`);
  const now = Date.parse(`${today}T00:00:00Z`);
  if (!Number.isFinite(due) || !Number.isFinite(now)) return 0;
  return Math.round((due - now) / (24 * 60 * 60 * 1000));
}

// Allocate the next student id: max(id) + 1, or 1 for an empty list.
export function nextStudentId(students) {
  if (!Array.isArray(students) || students.length === 0) return 1;
  let max = 0;
  for (const student of students) {
    if (Number.isInteger(student.id) && student.id > max) max = student.id;
  }
  return max + 1;
}

// Return a new data object with a student appended under a fresh id. The
// argument is never mutated.
export function addStudent(data, { name, group }) {
  const students = Array.isArray(data.students) ? data.students : [];
  const student = { id: nextStudentId(students), name, group };
  return { ...data, students: [...students, student] };
}

// Return a new data object with the student's name and group replaced, or the
// input unchanged when the id does not exist.
export function updateStudent(data, id, { name, group }) {
  const students = Array.isArray(data.students) ? data.students : [];
  if (!students.some((student) => student.id === id)) return data;
  return {
    ...data,
    students: students.map((student) =>
      student.id === id ? { ...student, name, group } : student,
    ),
  };
}

// Return a new data object without the student and without its deliveries
// rows (cascade), or the input unchanged when the id does not exist.
export function removeStudent(data, id) {
  const students = Array.isArray(data.students) ? data.students : [];
  if (!students.some((student) => student.id === id)) return data;
  const deliveries = Array.isArray(data.deliveries) ? data.deliveries : [];
  return {
    ...data,
    students: students.filter((student) => student.id !== id),
    deliveries: deliveries.filter((delivery) => delivery.studentId !== id),
  };
}

// --- Delivery mutation helpers --------------------------------------------

// Return a new data object where the (studentId, practiceId) pair is marked
// with `date`: the row is appended when the pair has no delivery yet and its
// date is replaced when it already has one. Returns the input unchanged when
// the student or the practice does not exist. The argument is never mutated.
export function markDelivery(data, { studentId, practiceId, date }) {
  const students = Array.isArray(data.students) ? data.students : [];
  const practices = Array.isArray(data.practices) ? data.practices : [];
  if (!students.some((student) => student.id === studentId)) return data;
  if (!practices.some((practice) => practice.id === practiceId)) return data;

  const deliveries = Array.isArray(data.deliveries) ? data.deliveries : [];
  const index = deliveries.findIndex(
    (delivery) => delivery.studentId === studentId && delivery.practiceId === practiceId,
  );

  if (index === -1) {
    return {
      ...data,
      deliveries: [...deliveries, { studentId, practiceId, date }],
    };
  }

  return {
    ...data,
    deliveries: deliveries.map((delivery, position) =>
      position === index ? { ...delivery, date } : delivery,
    ),
  };
}

// Return a new data object without the (studentId, practiceId) delivery row,
// or the input unchanged when the pair has no delivery. The argument is never
// mutated.
export function unmarkDelivery(data, { studentId, practiceId }) {
  const deliveries = Array.isArray(data.deliveries) ? data.deliveries : [];
  const exists = deliveries.some(
    (delivery) => delivery.studentId === studentId && delivery.practiceId === practiceId,
  );
  if (!exists) return data;

  return {
    ...data,
    deliveries: deliveries.filter(
      (delivery) => !(delivery.studentId === studentId && delivery.practiceId === practiceId),
    ),
  };
}

// --- Practice mutation helpers --------------------------------------------

// Allocate the next practice id: max(id) + 1, or 1 for an empty list.
export function nextPracticeId(practices) {
  if (!Array.isArray(practices) || practices.length === 0) return 1;
  let max = 0;
  for (const practice of practices) {
    if (Number.isInteger(practice.id) && practice.id > max) max = practice.id;
  }
  return max + 1;
}

// Return a new data object with a practice appended under a fresh id. The
// argument is never mutated.
export function addPractice(data, { title, dueDate }) {
  const practices = Array.isArray(data.practices) ? data.practices : [];
  const practice = { id: nextPracticeId(practices), title, dueDate };
  return { ...data, practices: [...practices, practice] };
}

// Return a new data object with the practice's title and dueDate replaced, or
// the input unchanged when the id does not exist.
export function updatePractice(data, id, { title, dueDate }) {
  const practices = Array.isArray(data.practices) ? data.practices : [];
  if (!practices.some((practice) => practice.id === id)) return data;
  return {
    ...data,
    practices: practices.map((practice) =>
      practice.id === id ? { ...practice, title, dueDate } : practice,
    ),
  };
}

// Return a new data object without the practice and without its deliveries
// rows (cascade), or the input unchanged when the id does not exist.
export function removePractice(data, id) {
  const practices = Array.isArray(data.practices) ? data.practices : [];
  if (!practices.some((practice) => practice.id === id)) return data;
  const deliveries = Array.isArray(data.deliveries) ? data.deliveries : [];
  return {
    ...data,
    practices: practices.filter((practice) => practice.id !== id),
    deliveries: deliveries.filter((delivery) => delivery.practiceId !== id),
  };
}
