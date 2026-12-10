import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = dirname(fileURLToPath(import.meta.url));
const DATA_PATH = join(__dirname, "..", "..", "data", "lliuraments.json");

/**
 * Read the whole database from disk. The file is read on every call and is
 * never written. Resolving the path from this module keeps it independent
 * from the current working directory.
 */
function loadData() {
  const content = readFileSync(DATA_PATH, "utf8");
  return JSON.parse(content);
}

/**
 * Lowercase text and strip accents so that comparisons ignore case and
 * diacritics ("julia" matches "Júlia").
 */
function normalizeText(value) {
  return value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .trim();
}

/**
 * True when a delivery date is later than the practice due date. The data
 * stores dates as ISO strings (YYYY-MM-DD), so parsing them is reliable.
 */
function isAfter(date, dueDate) {
  return Date.parse(date) > Date.parse(dueDate);
}

/**
 * Find a student by id and return the student object, or null if the id is
 * not a valid existing student id.
 */
function findStudent(data, studentId) {
  if (!Number.isInteger(studentId)) {
    return null;
  }
  return data.students.find((student) => student.id === studentId) ?? null;
}

/**
 * Group the deliveries of one student by practice, keeping the first one
 * when a practice appears more than once.
 */
function deliveriesByPractice(data, studentId) {
  const byPractice = new Map();
  for (const delivery of data.deliveries) {
    if (delivery.studentId === studentId && !byPractice.has(delivery.practiceId)) {
      byPractice.set(delivery.practiceId, delivery);
    }
  }
  return byPractice;
}

/**
 * Look up a student by name, ignoring case and accents and accepting just
 * the first name. Returns the student or { error: "student not found" }.
 */
export function get_student_by_name(args) {
  try {
    const { name } = args ?? {};
    if (typeof name !== "string" || name.trim() === "") {
      return { error: "name must be a non-empty string" };
    }

    const data = loadData();
    const query = normalizeText(name);
    const student = data.students.find((candidate) => {
      const fullName = normalizeText(candidate.name);
      const firstName = fullName.split(/\s+/)[0];
      return fullName === query || firstName === query;
    });

    if (!student) {
      return { error: "student not found" };
    }
    return student;
  } catch (error) {
    return { error: `could not read data: ${error.message}` };
  }
}

/**
 * Count the practices a student delivered on time, delivered late and did
 * not deliver at all.
 */
export function get_student_summary(args) {
  try {
    const { studentId } = args ?? {};
    const data = loadData();
    const student = findStudent(data, studentId);
    if (!student) {
      return { error: "studentId must be the id of an existing student" };
    }

    const byPractice = deliveriesByPractice(data, studentId);
    let delivered = 0;
    let late = 0;
    let pending = 0;

    for (const practice of data.practices) {
      const delivery = byPractice.get(practice.id);
      if (!delivery) {
        pending += 1;
      } else if (isAfter(delivery.date, practice.dueDate)) {
        late += 1;
      } else {
        delivered += 1;
      }
    }

    return { studentId, delivered, late, pending };
  } catch (error) {
    return { error: `could not read data: ${error.message}` };
  }
}

/**
 * List the practices a student has not delivered yet.
 */
export function get_pending_practices(args) {
  try {
    const { studentId } = args ?? {};
    const data = loadData();
    const student = findStudent(data, studentId);
    if (!student) {
      return { error: "studentId must be the id of an existing student" };
    }

    const byPractice = deliveriesByPractice(data, studentId);
    const practices = data.practices
      .filter((practice) => !byPractice.has(practice.id))
      .map((practice) => ({
        id: practice.id,
        title: practice.title,
        dueDate: practice.dueDate,
      }));

    return { studentId, practices };
  } catch (error) {
    return { error: `could not read data: ${error.message}` };
  }
}

export const TOOLS = {
  get_student_by_name,
  get_student_summary,
  get_pending_practices,
};

export const TOOL_DEFINITIONS = [
  {
    type: "function",
    function: {
      name: "get_student_by_name",
      description:
        "Look up a student by name. Use it whenever the user mentions a student by name, " +
        "because the other tools need the numeric studentId it returns. It ignores case " +
        "and accents and accepts the full name or just the first name.",
      parameters: {
        type: "object",
        additionalProperties: false,
        properties: {
          name: {
            type: "string",
            description:
              "Name of the student, either the full name or just the first name.",
          },
        },
        required: ["name"],
      },
    },
  },
  {
    type: "function",
    function: {
      name: "get_student_summary",
      description:
        "Count the practices a student has delivered on time, delivered late and still " +
        "has pending. Use it when the user asks how a student is doing. The studentId " +
        "must come from get_student_by_name.",
      parameters: {
        type: "object",
        additionalProperties: false,
        properties: {
          studentId: {
            type: "integer",
            description:
              "Numeric id of the student, obtained with get_student_by_name.",
          },
        },
        required: ["studentId"],
      },
    },
  },
  {
    type: "function",
    function: {
      name: "get_pending_practices",
      description:
        "List the practices a student has not delivered yet. Use it when the user asks " +
        "which practices are missing for a student. The studentId must come from " +
        "get_student_by_name.",
      parameters: {
        type: "object",
        additionalProperties: false,
        properties: {
          studentId: {
            type: "integer",
            description:
              "Numeric id of the student, obtained with get_student_by_name.",
          },
        },
        required: ["studentId"],
      },
    },
  },
];
