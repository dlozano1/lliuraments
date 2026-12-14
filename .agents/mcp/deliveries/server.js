// deliveries MCP server.
//
// Exposes three tools — list_pending, add_delivery and remove_delivery — so an
// agent can consult, add and remove student deliveries in data/lliuraments.json
// without editing the file by hand.
//
// The pure logic (pending computation and validation) lives in exported
// functions that receive the data as a parameter, so it can be unit-tested
// without touching the real data file. The MCP wiring at the bottom reads and
// writes the file and delegates to those functions.

import { readFile, writeFile } from "node:fs/promises";
import { fileURLToPath, pathToFileURL } from "node:url";
import path from "node:path";
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { z } from "zod";

// Resolve the data file relative to this module, not the current working
// directory: OpenCode spawns the MCP server from another folder.
const SERVER_DIR = path.dirname(fileURLToPath(import.meta.url));
const DATA_FILE = path.resolve(SERVER_DIR, "..", "..", "..", "data", "lliuraments.json");

// A real calendar date in YYYY-MM-DD form. Rejects impossible dates such as
// 2026-02-30 or 2026-13-01, and anything that is not exactly YYYY-MM-DD.
const DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/;

function isValidDate(value) {
  if (typeof value !== "string" || !DATE_PATTERN.test(value)) {
    return false;
  }
  const [year, month, day] = value.split("-").map(Number);
  const parsed = new Date(value + "T00:00:00Z");
  // Guard against Date rolling an out-of-range value over into another month.
  return (
    !Number.isNaN(parsed.getTime()) &&
    parsed.getUTCFullYear() === year &&
    parsed.getUTCMonth() === month - 1 &&
    parsed.getUTCDate() === day
  );
}

function findStudent(data, studentId) {
  return data.students.find((student) => student.id === studentId);
}

function findPractice(data, practiceId) {
  return data.practices.find((practice) => practice.id === practiceId);
}

function hasDelivery(data, studentId, practiceId) {
  return data.deliveries.some(
    (delivery) => delivery.studentId === studentId && delivery.practiceId === practiceId
  );
}

// Returns, for each student (or only those in `group` when given), the list of
// practices they have not delivered yet. Pure: it never mutates `data`.
export function listPending(data, group) {
  const students =
    typeof group === "string" && group.length > 0
      ? data.students.filter((student) => student.group === group)
      : data.students;

  return students.map((student) => {
    const deliveredPracticeIds = new Set(
      data.deliveries
        .filter((delivery) => delivery.studentId === student.id)
        .map((delivery) => delivery.practiceId)
    );
    const pending = data.practices
      .filter((practice) => !deliveredPracticeIds.has(practice.id))
      .map((practice) => ({ id: practice.id, title: practice.title, dueDate: practice.dueDate }));
    return {
      studentId: student.id,
      name: student.name,
      group: student.group,
      pending,
    };
  });
}

// Validates and appends a delivery. Returns { ok: true, data } with the updated
// data on success, or { ok: false, error } with a clear message on failure.
// Never mutates the input `data`; on success it returns a new object.
export function addDelivery(data, { studentId, practiceId, date }) {
  if (!findStudent(data, studentId)) {
    return { ok: false, error: `Student ${studentId} does not exist.` };
  }
  if (!findPractice(data, practiceId)) {
    return { ok: false, error: `Practice ${practiceId} does not exist.` };
  }
  if (!isValidDate(date)) {
    return { ok: false, error: `Invalid date "${date}": expected a real date in YYYY-MM-DD format.` };
  }
  if (hasDelivery(data, studentId, practiceId)) {
    return {
      ok: false,
      error: `Student ${studentId} has already delivered practice ${practiceId}.`,
    };
  }
  return {
    ok: true,
    data: {
      ...data,
      deliveries: [...data.deliveries, { studentId, practiceId, date }],
    },
  };
}

// Validates and removes a delivery. Returns { ok: true, data } with the updated
// data on success, or { ok: false, error } with a clear message on failure.
// Never mutates the input `data`; on success it returns a new object.
export function removeDelivery(data, { studentId, practiceId }) {
  if (!hasDelivery(data, studentId, practiceId)) {
    return {
      ok: false,
      error: `Delivery not found: student ${studentId} has not delivered practice ${practiceId}.`,
    };
  }
  return {
    ok: true,
    data: {
      ...data,
      deliveries: data.deliveries.filter(
        (delivery) => !(delivery.studentId === studentId && delivery.practiceId === practiceId)
      ),
    },
  };
}

async function readData() {
  const raw = await readFile(DATA_FILE, "utf8");
  return JSON.parse(raw);
}

// Writes the data back as JSON with 2-space indentation.
async function writeData(data) {
  await writeFile(DATA_FILE, JSON.stringify(data, null, 2) + "\n", "utf8");
}

function textResult(text) {
  return { content: [{ type: "text", text }] };
}

function errorResult(message) {
  return { content: [{ type: "text", text: message }], isError: true };
}

const server = new McpServer({ name: "deliveries", version: "1.0.0" });

server.registerTool(
  "list_pending",
  {
    title: "List pending deliveries",
    description:
      "List, per student, the practices they have not delivered yet. Optionally filter by group.",
    inputSchema: {
      group: z.string().optional().describe("Only include students in this group."),
    },
  },
  async ({ group }) => {
    const data = await readData();
    const result = listPending(data, group);
    return textResult(JSON.stringify(result, null, 2));
  }
);

server.registerTool(
  "add_delivery",
  {
    title: "Add a delivery",
    description:
      "Record that a student delivered a practice on a given date (YYYY-MM-DD) and save the file.",
    inputSchema: {
      studentId: z.number().int().describe("Id of the student."),
      practiceId: z.number().int().describe("Id of the practice."),
      date: z.string().describe("Submission date in YYYY-MM-DD format."),
    },
  },
  async ({ studentId, practiceId, date }) => {
    const data = await readData();
    const result = addDelivery(data, { studentId, practiceId, date });
    if (!result.ok) {
      return errorResult(result.error);
    }
    await writeData(result.data);
    return textResult(
      `Delivery recorded: student ${studentId} delivered practice ${practiceId} on ${date}.`
    );
  }
);

server.registerTool(
  "remove_delivery",
  {
    title: "Remove a delivery",
    description: "Remove a student's delivery of a practice and save the file.",
    inputSchema: {
      studentId: z.number().int().describe("Id of the student."),
      practiceId: z.number().int().describe("Id of the practice."),
    },
  },
  async ({ studentId, practiceId }) => {
    const data = await readData();
    const result = removeDelivery(data, { studentId, practiceId });
    if (!result.ok) {
      return errorResult(result.error);
    }
    await writeData(result.data);
    return textResult(
      `Delivery removed: student ${studentId} no longer has practice ${practiceId} recorded.`
    );
  }
);

// Only start the stdio server when this file is run directly. When it is
// imported (for example by server.test.js) we must not open the transport, or
// the process would never exit.
const isMainModule =
  process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href;

if (isMainModule) {
  const transport = new StdioServerTransport();
  await server.connect(transport);
}