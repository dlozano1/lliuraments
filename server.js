// Lliuraments HTTP server. Node built-ins only (node:http, node:fs, node:path,
// node:url). No dependencies, no build step.
//
// `createServer(dataFile)` builds the server WITHOUT calling `.listen()`, so the
// tests can boot it on an ephemeral port (port 0) with a temporary data file.
// It only starts listening when this file is run directly (`node server.js`).

import { createServer as createHttpServer } from "node:http";
import { readFile, rename, writeFile } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join, resolve, sep } from "node:path";

import {
  addPractice,
  addStudent,
  markDelivery,
  removePractice,
  removeStudent,
  unmarkDelivery,
  updatePractice,
  updateStudent,
} from "./webs/lliuraments.js";

const MAX_BODY_BYTES = 100 * 1024; // 100 kB request-body limit.

// Read the whole snapshot from disk on every request (no in-memory cache).
function readSnapshot(dataFile, callback) {
  readFile(dataFile, "utf8", (error, text) => {
    if (error) {
      callback(error, null);
      return;
    }
    try {
      callback(null, JSON.parse(text));
    } catch {
      callback(new Error("Invalid data file"), null);
    }
  });
}

function sendJson(response, status, payload) {
  const body = JSON.stringify(payload);
  response.writeHead(status, {
    "Content-Type": "application/json; charset=utf-8",
    "Content-Length": Buffer.byteLength(body),
  });
  response.end(body);
}

// Read the whole request body while enforcing the size cap. `callback` gets
// `(error, body)`, where `error` is null, "tooLarge" or "error".
function readRequestBody(request, callback) {
  const chunks = [];
  let size = 0;
  let finished = false;

  const finish = (error, body) => {
    if (finished) return;
    finished = true;
    callback(error, body);
  };

  request.on("data", (chunk) => {
    if (finished) return;
    size += chunk.length;
    if (size > MAX_BODY_BYTES) {
      finish("tooLarge");
      request.resume(); // Drain the rest so the connection can close cleanly.
      return;
    }
    chunks.push(chunk);
  });

  request.on("end", () => finish(null, Buffer.concat(chunks).toString("utf8")));
  request.on("error", () => finish("error"));
}

let tempFileCounter = 0;

// Persist a snapshot atomically: write a temp file in the same directory, then
// rename it over the data file.
function writeSnapshot(dataFile, snapshot, callback) {
  const tempFile = `${dataFile}.${process.pid}.${++tempFileCounter}.tmp`;
  const text = `${JSON.stringify(snapshot, null, 2)}\n`;
  writeFile(tempFile, text, "utf8", (writeError) => {
    if (writeError) {
      callback(writeError);
      return;
    }
    rename(tempFile, dataFile, callback);
  });
}

// Shared handler for POST /api/students, PUT /api/students/:id and
// DELETE /api/students/:id.
function handleStudentWrite(request, response, dataFile, action, id) {
  readRequestBody(request, (bodyError, body) => {
    if (bodyError === "tooLarge") {
      sendJson(response, 400, { error: "Payload too large" });
      return;
    }
    if (bodyError) {
      sendJson(response, 400, { error: "Bad request" });
      return;
    }

    let fields = null;
    if (action !== "remove") {
      let payload;
      try {
        payload = JSON.parse(body);
      } catch {
        sendJson(response, 400, { error: "Invalid JSON body" });
        return;
      }
      const isNonEmpty = (value) => typeof value === "string" && value.trim() !== "";
      if (
        !payload ||
        typeof payload !== "object" ||
        Array.isArray(payload) ||
        !isNonEmpty(payload.name) ||
        !isNonEmpty(payload.group)
      ) {
        sendJson(response, 400, { error: "Name and group are required" });
        return;
      }
      fields = { name: payload.name.trim(), group: payload.group.trim() };
    }

    readSnapshot(dataFile, (readError, snapshot) => {
      if (readError) {
        sendJson(response, 500, { error: "No s'han pogut carregar les dades." });
        return;
      }

      let updated;
      if (action === "add") updated = addStudent(snapshot, fields);
      else if (action === "update") updated = updateStudent(snapshot, id, fields);
      else updated = removeStudent(snapshot, id);

      // The mutators return their input unchanged when the id does not exist.
      if (updated === snapshot) {
        sendJson(response, 404, { error: "Student not found" });
        return;
      }

      writeSnapshot(dataFile, updated, (writeError) => {
        if (writeError) {
          sendJson(response, 500, { error: "No s'han pogut desar les dades." });
          return;
        }
        sendJson(response, 200, updated);
      });
    });
  });
}

// True only for a real calendar date in strict YYYY-MM-DD form. The day is
// checked against the actual month length (leap years included), so values
// like "2026-13-45" or "2026-02-30" are rejected.
function isValidDueDate(value) {
  if (typeof value !== "string") return false;
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  if (!match) return false;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  if (month < 1 || month > 12 || day < 1) return false;
  const isLeap = (year % 4 === 0 && year % 100 !== 0) || year % 400 === 0;
  const daysInMonth = [31, isLeap ? 29 : 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];
  return day <= daysInMonth[month - 1];
}

// Shared handler for POST /api/practices, PUT /api/practices/:id and
// DELETE /api/practices/:id.
function handlePracticeWrite(request, response, dataFile, action, id) {
  readRequestBody(request, (bodyError, body) => {
    if (bodyError === "tooLarge") {
      sendJson(response, 400, { error: "Payload too large" });
      return;
    }
    if (bodyError) {
      sendJson(response, 400, { error: "Bad request" });
      return;
    }

    let fields = null;
    if (action !== "remove") {
      let payload;
      try {
        payload = JSON.parse(body);
      } catch {
        sendJson(response, 400, { error: "Invalid JSON body" });
        return;
      }
      const isNonEmpty = (value) => typeof value === "string" && value.trim() !== "";
      if (
        !payload ||
        typeof payload !== "object" ||
        Array.isArray(payload) ||
        !isNonEmpty(payload.title) ||
        !isValidDueDate(payload.dueDate)
      ) {
        sendJson(response, 400, { error: "Title and a valid due date are required" });
        return;
      }
      fields = { title: payload.title.trim(), dueDate: payload.dueDate };
    }

    readSnapshot(dataFile, (readError, snapshot) => {
      if (readError) {
        sendJson(response, 500, { error: "No s'han pogut carregar les dades." });
        return;
      }

      let updated;
      if (action === "add") updated = addPractice(snapshot, fields);
      else if (action === "update") updated = updatePractice(snapshot, id, fields);
      else updated = removePractice(snapshot, id);

      // The mutators return their input unchanged when the id does not exist.
      if (updated === snapshot) {
        sendJson(response, 404, { error: "Practice not found" });
        return;
      }

      writeSnapshot(dataFile, updated, (writeError) => {
        if (writeError) {
          sendJson(response, 500, { error: "No s'han pogut desar les dades." });
          return;
        }
        sendJson(response, 200, updated);
      });
    });
  });
}

// Handler for POST /api/deliveries: an upsert keyed by the
// (studentId, practiceId) pair.
function handleDeliveryWrite(request, response, dataFile) {
  readRequestBody(request, (bodyError, body) => {
    if (bodyError === "tooLarge") {
      sendJson(response, 400, { error: "Payload too large" });
      return;
    }
    if (bodyError) {
      sendJson(response, 400, { error: "Bad request" });
      return;
    }

    let payload;
    try {
      payload = JSON.parse(body);
    } catch {
      sendJson(response, 400, { error: "Invalid JSON body" });
      return;
    }
    if (!payload || typeof payload !== "object" || Array.isArray(payload)) {
      sendJson(response, 400, { error: "Invalid delivery body" });
      return;
    }
    if (!isValidDueDate(payload.date)) {
      sendJson(response, 400, { error: "A valid date is required" });
      return;
    }

    readSnapshot(dataFile, (readError, snapshot) => {
      if (readError) {
        sendJson(response, 500, { error: "No s'han pogut carregar les dades." });
        return;
      }

      const updated = markDelivery(snapshot, {
        studentId: payload.studentId,
        practiceId: payload.practiceId,
        date: payload.date,
      });

      // The helper returns its input unchanged when an id does not exist.
      if (updated === snapshot) {
        sendJson(response, 404, { error: "Student or practice not found" });
        return;
      }

      writeSnapshot(dataFile, updated, (writeError) => {
        if (writeError) {
          sendJson(response, 500, { error: "No s'han pogut desar les dades." });
          return;
        }
        sendJson(response, 200, updated);
      });
    });
  });
}

// Handler for DELETE /api/deliveries/:studentId/:practiceId: removes the row
// for that pair. Answers 404, with no data change, when the pair is not marked
// or when either id does not exist.
function handleDeliveryRemove(response, dataFile, studentId, practiceId) {
  readSnapshot(dataFile, (readError, snapshot) => {
    if (readError) {
      sendJson(response, 500, { error: "No s'han pogut carregar les dades." });
      return;
    }

    const students = Array.isArray(snapshot.students) ? snapshot.students : [];
    const practices = Array.isArray(snapshot.practices) ? snapshot.practices : [];
    const deliveries = Array.isArray(snapshot.deliveries) ? snapshot.deliveries : [];
    const studentExists = students.some((student) => student.id === studentId);
    const practiceExists = practices.some((practice) => practice.id === practiceId);
    const marked = deliveries.some(
      (delivery) => delivery.studentId === studentId && delivery.practiceId === practiceId,
    );

    if (!studentExists || !practiceExists || !marked) {
      sendJson(response, 404, { error: "Delivery not found" });
      return;
    }

    const updated = unmarkDelivery(snapshot, { studentId, practiceId });

    writeSnapshot(dataFile, updated, (writeError) => {
      if (writeError) {
        sendJson(response, 500, { error: "No s'han pogut desar les dades." });
        return;
      }
      sendJson(response, 200, updated);
    });
  });
}

// Build the server. `dataFile` is the absolute path of the JSON database and
// `websDir` is the directory static files may be served from.
export function createServer(dataFile, websDir = fileURLToPath(new URL("./webs", import.meta.url))) {
  const root = resolve(websDir);

  return createHttpServer((request, response) => {
    // A malformed request target or percent-encoding must not crash the
    // server: answer 400 instead.
    let pathname;
    try {
      pathname = decodeURIComponent(new URL(request.url, "http://localhost").pathname);
    } catch {
      sendJson(response, 400, { error: "Bad request" });
      return;
    }

    // A NUL byte cannot be part of a served path; refuse it instead of letting
    // `fs` throw synchronously.
    if (pathname.includes("\0")) {
      sendJson(response, 400, { error: "Bad request" });
      return;
    }

    // Reject oversized bodies before anything else, with no data change.
    const lengthHeader = Number(request.headers["content-length"]);
    if (Number.isFinite(lengthHeader) && lengthHeader > MAX_BODY_BYTES) {
      sendJson(response, 400, { error: "Payload too large" });
      return;
    }

    // --- API -------------------------------------------------------------
    if (pathname === "/api/data") {
      // Only GET is meaningful here; any other method is rejected unchanged.
      if (request.method !== "GET") {
        sendJson(response, 405, { error: "Method not allowed" });
        return;
      }
      readSnapshot(dataFile, (error, snapshot) => {
        if (error) {
          sendJson(response, 500, { error: "No s'han pogut carregar les dades." });
          return;
        }
        sendJson(response, 200, snapshot);
      });
      return;
    }

    if (pathname === "/api/students") {
      if (request.method !== "POST") {
        sendJson(response, 405, { error: "Method not allowed" });
        return;
      }
      handleStudentWrite(request, response, dataFile, "add");
      return;
    }

    const studentMatch = /^\/api\/students\/(\d+)$/.exec(pathname);
    if (studentMatch) {
      if (request.method !== "PUT" && request.method !== "DELETE") {
        sendJson(response, 405, { error: "Method not allowed" });
        return;
      }
      // A non-numeric id can never exist: answer 404, not 400.
      const id = Number(studentMatch[1]);
      if (!Number.isInteger(id)) {
        sendJson(response, 404, { error: "Student not found" });
        return;
      }
      handleStudentWrite(
        request,
        response,
        dataFile,
        request.method === "PUT" ? "update" : "remove",
        id,
      );
      return;
    }

    if (pathname === "/api/practices") {
      if (request.method !== "POST") {
        sendJson(response, 405, { error: "Method not allowed" });
        return;
      }
      handlePracticeWrite(request, response, dataFile, "add");
      return;
    }

    const practiceMatch = /^\/api\/practices\/(\d+)$/.exec(pathname);
    if (practiceMatch) {
      if (request.method !== "PUT" && request.method !== "DELETE") {
        sendJson(response, 405, { error: "Method not allowed" });
        return;
      }
      const id = Number(practiceMatch[1]);
      if (!Number.isInteger(id)) {
        sendJson(response, 404, { error: "Practice not found" });
        return;
      }
      handlePracticeWrite(
        request,
        response,
        dataFile,
        request.method === "PUT" ? "update" : "remove",
        id,
      );
      return;
    }

    if (pathname === "/api/deliveries") {
      if (request.method !== "POST") {
        sendJson(response, 405, { error: "Method not allowed" });
        return;
      }
      handleDeliveryWrite(request, response, dataFile);
      return;
    }

    const deliveryMatch = /^\/api\/deliveries\/(\d+)\/(\d+)$/.exec(pathname);
    if (deliveryMatch) {
      if (request.method !== "DELETE") {
        sendJson(response, 405, { error: "Method not allowed" });
        return;
      }
      handleDeliveryRemove(
        response,
        dataFile,
        Number(deliveryMatch[1]),
        Number(deliveryMatch[2]),
      );
      return;
    }

    if (pathname.startsWith("/api/")) {
      sendJson(response, 404, { error: "Not found" });
      return;
    }

    // --- Static files (only from `webs/`) --------------------------------
    if (request.method !== "GET" && request.method !== "HEAD") {
      sendJson(response, 405, { error: "Method not allowed" });
      return;
    }

    let relative = pathname === "/" ? "index.html" : pathname.replace(/^\/+/, "");
    // Normalise and make sure the resolved path stays inside `webs/`: a path
    // containing ".." can never escape the served directory.
    const filePath = resolve(join(root, relative));
    if (filePath !== root && !filePath.startsWith(root + sep)) {
      sendJson(response, 404, { error: "Not found" });
      return;
    }

    readFile(filePath, (error, buffer) => {
      if (error) {
        sendJson(response, 404, { error: "Not found" });
        return;
      }
      response.writeHead(200, { "Content-Type": contentType(filePath) });
      response.end(buffer);
    });
  });
}

function contentType(filePath) {
  if (filePath.endsWith(".html")) return "text/html; charset=utf-8";
  if (filePath.endsWith(".css")) return "text/css; charset=utf-8";
  if (filePath.endsWith(".js")) return "text/javascript; charset=utf-8";
  if (filePath.endsWith(".json")) return "application/json; charset=utf-8";
  return "application/octet-stream";
}

// Listen only when run directly, never when imported by the tests.
const isMainModule =
  process.argv[1] && resolve(process.argv[1]) === resolve(fileURLToPath(import.meta.url));

if (isMainModule) {
  const dataFile = resolve(dirname(fileURLToPath(import.meta.url)), "data", "lliuraments.json");
  const port = Number(process.env.PORT) || 3000;
  createServer(dataFile).listen(port, () => {
    console.log(`Lliuraments running at http://localhost:${port}`);
  });
}
