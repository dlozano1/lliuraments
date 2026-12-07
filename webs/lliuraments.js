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
