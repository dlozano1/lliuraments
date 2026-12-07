// Lliuraments HTTP server. Node built-ins only (node:http, node:fs, node:path,
// node:url). No dependencies, no build step.
//
// `createServer(dataFile)` builds the server WITHOUT calling `.listen()`, so the
// tests can boot it on an ephemeral port (port 0) with a temporary data file.
// It only starts listening when this file is run directly (`node server.js`).

import { createServer as createHttpServer } from "node:http";
import { readFile } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join, resolve, sep } from "node:path";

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

    if (pathname.startsWith("/api/")) {
      // No write endpoints exist yet (they belong to later tasks).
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
