// API tests: boot createServer on port 0 with a temporary copy of the data
// file, talk to it with fetch and close the server when done. No test touches
// the real data/lliuraments.json.

import { test } from "node:test";
import assert from "node:assert";
import { copyFile, mkdtemp, readFile, rm } from "node:fs/promises";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { tmpdir } from "node:os";

import { createServer } from "../server.js";

const here = dirname(fileURLToPath(import.meta.url));
const realDataFile = join(here, "..", "data", "lliuraments.json");

// Boot a server on an ephemeral port against a temporary copy of the data file.
async function withServer(dataFile, run) {
  const server = createServer(dataFile);
  await new Promise((resolve) => server.listen(0, resolve));
  const { port } = server.address();
  try {
    await run(`http://127.0.0.1:${port}`);
  } finally {
    await new Promise((resolve) => server.close(resolve));
  }
}

// Make a request that carries a body (used to probe the size limit).
async function send(method, url, body) {
  const response = await fetch(url, { method, body });
  return response;
}

// Make a JSON request (used by the student write endpoints).
async function sendJsonBody(method, url, payload) {
  return fetch(url, {
    method,
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
}

test("GET /api/data returns the full snapshot of the temp file", async () => {
  const dir = await mkdtemp(join(tmpdir(), "lliuraments-"));
  const dataFile = join(dir, "lliuraments.json");
  await copyFile(join(here, "..", "data", "lliuraments.json"), dataFile);

  try {
    await withServer(dataFile, async (base) => {
      const response = await fetch(`${base}/api/data`, { cache: "no-store" });
      assert.equal(response.status, 200);
      assert.match(response.headers.get("content-type"), /application\/json/);

      const snapshot = await response.json();
      const onDisk = JSON.parse(await readFile(dataFile, "utf8"));
      assert.deepEqual(snapshot, onDisk);
      assert.equal(snapshot.practices.length, 3);
      assert.equal(snapshot.students.length, 5);
      assert.equal(snapshot.deliveries.length, 12);
    });
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});

test("an unknown /api route answers 404 with an { error } body", async () => {
  const dir = await mkdtemp(join(tmpdir(), "lliuraments-"));
  const dataFile = join(dir, "lliuraments.json");
  await copyFile(join(here, "..", "data", "lliuraments.json"), dataFile);

  try {
    await withServer(dataFile, async (base) => {
      const response = await fetch(`${base}/api/unknown`);
      assert.equal(response.status, 404);
      const body = await response.json();
      assert.equal(typeof body.error, "string");
    });
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});

test("a request body over 100 kB is rejected with 400 and no data change", async () => {
  const dir = await mkdtemp(join(tmpdir(), "lliuraments-"));
  const dataFile = join(dir, "lliuraments.json");
  await copyFile(join(here, "..", "data", "lliuraments.json"), dataFile);
  const before = await readFile(dataFile, "utf8");

  try {
    await withServer(dataFile, async (base) => {
      const big = "x".repeat(101 * 1024);
      const response = await send("POST", `${base}/api/data`, big);
      assert.equal(response.status, 400);

      const after = await readFile(dataFile, "utf8");
      assert.equal(after, before, "the data file must not change");
    });
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});

test("a path with .. cannot escape webs/ (data file is never served)", async () => {
  const dir = await mkdtemp(join(tmpdir(), "lliuraments-"));
  const dataFile = join(dir, "lliuraments.json");
  await copyFile(join(here, "..", "data", "lliuraments.json"), dataFile);

  try {
    await withServer(dataFile, async (base) => {
      // Normalised by the client to /data/... (outside webs/): must be 404.
      const normalised = await fetch(`${base}/../data/lliuraments.json`);
      assert.equal(normalised.status, 404);

      // A literal ".." kept percent-encoded so it survives to the server.
      // Decoded it becomes "../data/lliuraments.json", which resolves outside
      // webs/ and must be refused rather than served.
      const encoded = await fetch(`${base}/%2e%2e%2fdata%2flliuraments.json`);
      assert.equal(encoded.status, 404);
      const body = await encoded.text();
      assert.ok(!body.includes("Aitana Ruiz"), "the data file must never be served");
    });
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});

test("a malformed percent-encoded path answers 400 and the server stays up", async () => {
  const dir = await mkdtemp(join(tmpdir(), "lliuraments-"));
  const dataFile = join(dir, "lliuraments.json");
  await copyFile(join(here, "..", "data", "lliuraments.json"), dataFile);
  const before = await readFile(dataFile, "utf8");

  try {
    await withServer(dataFile, async (base) => {
      // Decoding this path throws; it must become a 400, not a crash.
      const response = await fetch(`${base}/%E0%A4%A`);
      assert.equal(response.status, 400);
      const body = await response.json();
      assert.equal(typeof body.error, "string");

      // The same server still answers the API afterwards.
      const alive = await fetch(`${base}/api/data`, { cache: "no-store" });
      assert.equal(alive.status, 200);

      const after = await readFile(dataFile, "utf8");
      assert.equal(after, before, "the data file must not change");
    });
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});

test("POST /api/students adds a student and persists it to the temp file", async () => {
  const dir = await mkdtemp(join(tmpdir(), "lliuraments-"));
  const dataFile = join(dir, "lliuraments.json");
  await copyFile(join(here, "..", "data", "lliuraments.json"), dataFile);
  const before = JSON.parse(await readFile(dataFile, "utf8"));
  const expectedId = Math.max(...before.students.map((student) => student.id)) + 1;

  try {
    await withServer(dataFile, async (base) => {
      const response = await sendJsonBody("POST", `${base}/api/students`, {
        name: "Nova Alumna",
        group: "DAM3",
      });
      assert.equal(response.status, 200);
      assert.match(response.headers.get("content-type"), /application\/json/);

      const snapshot = await response.json();
      assert.equal(snapshot.students.length, before.students.length + 1);
      const added = snapshot.students.find((student) => student.id === expectedId);
      assert.deepEqual(added, { id: expectedId, name: "Nova Alumna", group: "DAM3" });

      // The same snapshot is on disk, not only in the response.
      const onDisk = JSON.parse(await readFile(dataFile, "utf8"));
      assert.deepEqual(onDisk, snapshot);
    });
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});

test("PUT /api/students/:id renames a student and persists it to the temp file", async () => {
  const dir = await mkdtemp(join(tmpdir(), "lliuraments-"));
  const dataFile = join(dir, "lliuraments.json");
  await copyFile(join(here, "..", "data", "lliuraments.json"), dataFile);

  try {
    await withServer(dataFile, async (base) => {
      const response = await sendJsonBody("PUT", `${base}/api/students/2`, {
        name: "Marc Renom",
        group: "DAM9",
      });
      assert.equal(response.status, 200);

      const snapshot = await response.json();
      const renamed = snapshot.students.find((student) => student.id === 2);
      assert.deepEqual(renamed, { id: 2, name: "Marc Renom", group: "DAM9" });
      assert.equal(snapshot.students.length, 5);

      const onDisk = JSON.parse(await readFile(dataFile, "utf8"));
      assert.deepEqual(onDisk, snapshot);
    });
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});

test("DELETE /api/students/:id deletes the student and cascades its deliveries", async () => {
  const dir = await mkdtemp(join(tmpdir(), "lliuraments-"));
  const dataFile = join(dir, "lliuraments.json");
  await copyFile(join(here, "..", "data", "lliuraments.json"), dataFile);
  const before = JSON.parse(await readFile(dataFile, "utf8"));
  const expectedDeliveries =
    before.deliveries.length - before.deliveries.filter((row) => row.studentId === 1).length;

  try {
    await withServer(dataFile, async (base) => {
      const response = await fetch(`${base}/api/students/1`, { method: "DELETE" });
      assert.equal(response.status, 200);

      const snapshot = await response.json();
      assert.equal(snapshot.students.length, before.students.length - 1);
      assert.ok(snapshot.students.every((student) => student.id !== 1));
      assert.ok(snapshot.deliveries.every((delivery) => delivery.studentId !== 1));
      assert.equal(snapshot.deliveries.length, expectedDeliveries);

      const onDisk = JSON.parse(await readFile(dataFile, "utf8"));
      assert.deepEqual(onDisk, snapshot);
      assert.ok(onDisk.deliveries.every((delivery) => delivery.studentId !== 1));
    });
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});

test("a body with an empty name answers 400 and changes nothing", async () => {
  const dir = await mkdtemp(join(tmpdir(), "lliuraments-"));
  const dataFile = join(dir, "lliuraments.json");
  await copyFile(join(here, "..", "data", "lliuraments.json"), dataFile);
  const before = await readFile(dataFile, "utf8");

  try {
    await withServer(dataFile, async (base) => {
      const response = await sendJsonBody("POST", `${base}/api/students`, {
        name: "",
        group: "DAM1",
      });
      assert.equal(response.status, 400);
      const body = await response.json();
      assert.equal(typeof body.error, "string");

      // A malformed JSON body is also a 400.
      const malformed = await fetch(`${base}/api/students`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: "{not json",
      });
      assert.equal(malformed.status, 400);

      const after = await readFile(dataFile, "utf8");
      assert.equal(after, before, "the data file must not change");
    });
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});

test("an unknown student id answers 404 and changes nothing", async () => {
  const dir = await mkdtemp(join(tmpdir(), "lliuraments-"));
  const dataFile = join(dir, "lliuraments.json");
  await copyFile(join(here, "..", "data", "lliuraments.json"), dataFile);
  const before = await readFile(dataFile, "utf8");

  try {
    await withServer(dataFile, async (base) => {
      const put = await sendJsonBody("PUT", `${base}/api/students/999`, {
        name: "Fantasma",
        group: "DAM0",
      });
      assert.equal(put.status, 404);
      assert.equal(typeof (await put.json()).error, "string");

      const del = await fetch(`${base}/api/students/999`, { method: "DELETE" });
      assert.equal(del.status, 404);
      assert.equal(typeof (await del.json()).error, "string");

      const after = await readFile(dataFile, "utf8");
      assert.equal(after, before, "the data file must not change");
    });
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});

test("POST /api/practices adds a practice and persists it to the temp file", async () => {
  const dir = await mkdtemp(join(tmpdir(), "lliuraments-"));
  const dataFile = join(dir, "lliuraments.json");
  await copyFile(join(here, "..", "data", "lliuraments.json"), dataFile);
  const before = JSON.parse(await readFile(dataFile, "utf8"));
  const expectedId = Math.max(...before.practices.map((practice) => practice.id)) + 1;

  try {
    await withServer(dataFile, async (base) => {
      const response = await sendJsonBody("POST", `${base}/api/practices`, {
        title: "Testing",
        dueDate: "2026-12-15",
      });
      assert.equal(response.status, 200);
      assert.match(response.headers.get("content-type"), /application\/json/);

      const snapshot = await response.json();
      assert.equal(snapshot.practices.length, before.practices.length + 1);
      const added = snapshot.practices.find((practice) => practice.id === expectedId);
      assert.deepEqual(added, {
        id: expectedId,
        title: "Testing",
        dueDate: "2026-12-15",
      });

      // The same snapshot is on disk, not only in the response.
      const onDisk = JSON.parse(await readFile(dataFile, "utf8"));
      assert.deepEqual(onDisk, snapshot);
    });
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});

test("PUT /api/practices/:id edits a practice and persists it to the temp file", async () => {
  const dir = await mkdtemp(join(tmpdir(), "lliuraments-"));
  const dataFile = join(dir, "lliuraments.json");
  await copyFile(join(here, "..", "data", "lliuraments.json"), dataFile);

  try {
    await withServer(dataFile, async (base) => {
      const response = await sendJsonBody("PUT", `${base}/api/practices/2`, {
        title: "Recursion avançada",
        dueDate: "2026-12-01",
      });
      assert.equal(response.status, 200);

      const snapshot = await response.json();
      const edited = snapshot.practices.find((practice) => practice.id === 2);
      assert.deepEqual(edited, {
        id: 2,
        title: "Recursion avançada",
        dueDate: "2026-12-01",
      });
      assert.equal(snapshot.practices.length, 3);

      const onDisk = JSON.parse(await readFile(dataFile, "utf8"));
      assert.deepEqual(onDisk, snapshot);
    });
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});

test("DELETE /api/practices/:id deletes the practice and cascades its deliveries", async () => {
  const dir = await mkdtemp(join(tmpdir(), "lliuraments-"));
  const dataFile = join(dir, "lliuraments.json");
  await copyFile(join(here, "..", "data", "lliuraments.json"), dataFile);
  const before = JSON.parse(await readFile(dataFile, "utf8"));
  const expectedDeliveries =
    before.deliveries.length - before.deliveries.filter((row) => row.practiceId === 1).length;

  try {
    await withServer(dataFile, async (base) => {
      const response = await fetch(`${base}/api/practices/1`, { method: "DELETE" });
      assert.equal(response.status, 200);

      const snapshot = await response.json();
      assert.equal(snapshot.practices.length, before.practices.length - 1);
      assert.ok(snapshot.practices.every((practice) => practice.id !== 1));
      assert.ok(snapshot.deliveries.every((delivery) => delivery.practiceId !== 1));
      assert.equal(snapshot.deliveries.length, expectedDeliveries);

      const onDisk = JSON.parse(await readFile(dataFile, "utf8"));
      assert.deepEqual(onDisk, snapshot);
      assert.ok(onDisk.deliveries.every((delivery) => delivery.practiceId !== 1));
    });
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});

test("invalid practice bodies answer 400 and change nothing", async () => {
  const dir = await mkdtemp(join(tmpdir(), "lliuraments-"));
  const dataFile = join(dir, "lliuraments.json");
  await copyFile(join(here, "..", "data", "lliuraments.json"), dataFile);
  const before = await readFile(dataFile, "utf8");

  try {
    await withServer(dataFile, async (base) => {
      const emptyTitle = await sendJsonBody("POST", `${base}/api/practices`, {
        title: "   ",
        dueDate: "2026-12-15",
      });
      assert.equal(emptyTitle.status, 400);
      assert.equal(typeof (await emptyTitle.json()).error, "string");

      // "2026-13-45" has the right shape but is not a real calendar date.
      const badDate = await sendJsonBody("POST", `${base}/api/practices`, {
        title: "Testing",
        dueDate: "2026-13-45",
      });
      assert.equal(badDate.status, 400);
      assert.equal(typeof (await badDate.json()).error, "string");

      const malformed = await fetch(`${base}/api/practices`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: "{not json",
      });
      assert.equal(malformed.status, 400);

      const after = await readFile(dataFile, "utf8");
      assert.equal(after, before, "the data file must not change");
    });
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});

test("an unknown practice id answers 404 and changes nothing", async () => {
  const dir = await mkdtemp(join(tmpdir(), "lliuraments-"));
  const dataFile = join(dir, "lliuraments.json");
  await copyFile(join(here, "..", "data", "lliuraments.json"), dataFile);
  const before = await readFile(dataFile, "utf8");

  try {
    await withServer(dataFile, async (base) => {
      const put = await sendJsonBody("PUT", `${base}/api/practices/999`, {
        title: "Fantasma",
        dueDate: "2026-01-01",
      });
      assert.equal(put.status, 404);
      assert.equal(typeof (await put.json()).error, "string");

      const del = await fetch(`${base}/api/practices/999`, { method: "DELETE" });
      assert.equal(del.status, 404);
      assert.equal(typeof (await del.json()).error, "string");

      const after = await readFile(dataFile, "utf8");
      assert.equal(after, before, "the data file must not change");
    });
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});

test("POST /api/deliveries marks an unmarked pair and persists it", async () => {
  const dir = await mkdtemp(join(tmpdir(), "lliuraments-"));
  const dataFile = join(dir, "lliuraments.json");
  await copyFile(join(here, "..", "data", "lliuraments.json"), dataFile);
  const before = JSON.parse(await readFile(dataFile, "utf8"));

  try {
    await withServer(dataFile, async (base) => {
      // Student 5 has no delivery for practice 2 in the fixture data.
      const response = await sendJsonBody("POST", `${base}/api/deliveries`, {
        studentId: 5,
        practiceId: 2,
        date: "2026-11-01",
      });
      assert.equal(response.status, 200);
      assert.match(response.headers.get("content-type"), /application\/json/);

      const snapshot = await response.json();
      assert.equal(snapshot.deliveries.length, before.deliveries.length + 1);
      const marked = snapshot.deliveries.find(
        (delivery) => delivery.studentId === 5 && delivery.practiceId === 2,
      );
      assert.deepEqual(marked, { studentId: 5, practiceId: 2, date: "2026-11-01" });

      // The same snapshot is on disk, not only in the response.
      const onDisk = JSON.parse(await readFile(dataFile, "utf8"));
      assert.deepEqual(onDisk, snapshot);
      assert.ok(
        onDisk.deliveries.some(
          (delivery) => delivery.studentId === 5 && delivery.practiceId === 2,
        ),
      );
    });
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});

test("POST /api/deliveries re-marks a pair, replacing its date only", async () => {
  const dir = await mkdtemp(join(tmpdir(), "lliuraments-"));
  const dataFile = join(dir, "lliuraments.json");
  await copyFile(join(here, "..", "data", "lliuraments.json"), dataFile);
  const before = JSON.parse(await readFile(dataFile, "utf8"));

  try {
    await withServer(dataFile, async (base) => {
      // Student 1 / practice 2 is already marked in the fixture data.
      const response = await sendJsonBody("POST", `${base}/api/deliveries`, {
        studentId: 1,
        practiceId: 2,
        date: "2026-11-01",
      });
      assert.equal(response.status, 200);

      const snapshot = await response.json();
      assert.equal(snapshot.deliveries.length, before.deliveries.length);
      const rows = snapshot.deliveries.filter(
        (delivery) => delivery.studentId === 1 && delivery.practiceId === 2,
      );
      assert.equal(rows.length, 1);
      assert.deepEqual(rows[0], { studentId: 1, practiceId: 2, date: "2026-11-01" });

      // Exactly one row for the pair survives on disk too.
      const onDisk = JSON.parse(await readFile(dataFile, "utf8"));
      assert.deepEqual(onDisk, snapshot);
      assert.equal(
        onDisk.deliveries.filter(
          (delivery) => delivery.studentId === 1 && delivery.practiceId === 2,
        ).length,
        1,
      );
    });
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});

test("invalid delivery bodies answer 400 and change nothing", async () => {
  const dir = await mkdtemp(join(tmpdir(), "lliuraments-"));
  const dataFile = join(dir, "lliuraments.json");
  await copyFile(join(here, "..", "data", "lliuraments.json"), dataFile);
  const before = await readFile(dataFile, "utf8");

  try {
    await withServer(dataFile, async (base) => {
      // "2026-13-45" has the right shape but is not a real calendar date.
      const badDate = await sendJsonBody("POST", `${base}/api/deliveries`, {
        studentId: 5,
        practiceId: 2,
        date: "2026-13-45",
      });
      assert.equal(badDate.status, 400);
      assert.equal(typeof (await badDate.json()).error, "string");

      const malformed = await fetch(`${base}/api/deliveries`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: "{not json",
      });
      assert.equal(malformed.status, 400);
      assert.equal(typeof (await malformed.json()).error, "string");

      const after = await readFile(dataFile, "utf8");
      assert.equal(after, before, "the data file must not change");
    });
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});

test("an unknown delivery id answers 404 and changes nothing", async () => {
  const dir = await mkdtemp(join(tmpdir(), "lliuraments-"));
  const dataFile = join(dir, "lliuraments.json");
  await copyFile(join(here, "..", "data", "lliuraments.json"), dataFile);
  const before = await readFile(dataFile, "utf8");

  try {
    await withServer(dataFile, async (base) => {
      const unknownStudent = await sendJsonBody("POST", `${base}/api/deliveries`, {
        studentId: 999,
        practiceId: 2,
        date: "2026-11-01",
      });
      assert.equal(unknownStudent.status, 404);
      assert.equal(typeof (await unknownStudent.json()).error, "string");

      const unknownPractice = await sendJsonBody("POST", `${base}/api/deliveries`, {
        studentId: 5,
        practiceId: 999,
        date: "2026-11-01",
      });
      assert.equal(unknownPractice.status, 404);
      assert.equal(typeof (await unknownPractice.json()).error, "string");

      const after = await readFile(dataFile, "utf8");
      assert.equal(after, before, "the data file must not change");
    });
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});

test("DELETE /api/deliveries/:studentId/:practiceId removes exactly that pair", async () => {
  const dir = await mkdtemp(join(tmpdir(), "lliuraments-"));
  const dataFile = join(dir, "lliuraments.json");
  await copyFile(join(here, "..", "data", "lliuraments.json"), dataFile);
  const before = JSON.parse(await readFile(dataFile, "utf8"));
  const remaining = before.deliveries.filter(
    (delivery) => !(delivery.studentId === 1 && delivery.practiceId === 1),
  );

  try {
    await withServer(dataFile, async (base) => {
      // Student 1 / practice 1 is marked in the fixture data.
      const response = await fetch(`${base}/api/deliveries/1/1`, { method: "DELETE" });
      assert.equal(response.status, 200);
      assert.match(response.headers.get("content-type"), /application\/json/);

      const snapshot = await response.json();
      assert.equal(snapshot.deliveries.length, before.deliveries.length - 1);
      assert.deepEqual(snapshot.deliveries, remaining);
      assert.deepEqual(snapshot.students, before.students);
      assert.deepEqual(snapshot.practices, before.practices);

      // The same snapshot is on disk, not only in the response.
      const onDisk = JSON.parse(await readFile(dataFile, "utf8"));
      assert.deepEqual(onDisk, snapshot);
      assert.ok(
        onDisk.deliveries.every(
          (delivery) => !(delivery.studentId === 1 && delivery.practiceId === 1),
        ),
      );
    });
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});

test("DELETE /api/deliveries 404s for an unmarked pair and changes nothing", async () => {
  const dir = await mkdtemp(join(tmpdir(), "lliuraments-"));
  const dataFile = join(dir, "lliuraments.json");
  await copyFile(join(here, "..", "data", "lliuraments.json"), dataFile);
  const before = await readFile(dataFile, "utf8");

  try {
    await withServer(dataFile, async (base) => {
      // Student 5 has no delivery for practice 2 in the fixture data.
      const response = await fetch(`${base}/api/deliveries/5/2`, { method: "DELETE" });
      assert.equal(response.status, 404);
      const body = await response.json();
      assert.equal(typeof body.error, "string");

      const after = await readFile(dataFile, "utf8");
      assert.equal(after, before, "the data file must not change");
    });
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});

test("DELETE /api/deliveries 404s for an unknown id and changes nothing", async () => {
  const dir = await mkdtemp(join(tmpdir(), "lliuraments-"));
  const dataFile = join(dir, "lliuraments.json");
  await copyFile(join(here, "..", "data", "lliuraments.json"), dataFile);
  const before = await readFile(dataFile, "utf8");

  try {
    await withServer(dataFile, async (base) => {
      // Student 1 / practice 1 is marked, but student 999 does not exist.
      const unknownStudent = await fetch(`${base}/api/deliveries/999/1`, {
        method: "DELETE",
      });
      assert.equal(unknownStudent.status, 404);
      assert.equal(typeof (await unknownStudent.json()).error, "string");

      const unknownPractice = await fetch(`${base}/api/deliveries/1/999`, {
        method: "DELETE",
      });
      assert.equal(unknownPractice.status, 404);
      assert.equal(typeof (await unknownPractice.json()).error, "string");

      const after = await readFile(dataFile, "utf8");
      assert.equal(after, before, "the data file must not change");
    });
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});

test("no request modifies the real data/lliuraments.json", async () => {
  const before = await readFile(realDataFile, "utf8");

  const dir = await mkdtemp(join(tmpdir(), "lliuraments-"));
  const dataFile = join(dir, "lliuraments.json");
  await copyFile(realDataFile, dataFile);

  try {
    await withServer(dataFile, async (base) => {
      await fetch(`${base}/api/data`, { cache: "no-store" });
      await fetch(`${base}/api/unknown`);
      await send("POST", `${base}/api/data`, "{}");
      await sendJsonBody("POST", `${base}/api/students`, { name: "Temp", group: "TMP" });
      await sendJsonBody("PUT", `${base}/api/students/1`, { name: "Temp", group: "TMP" });
      await fetch(`${base}/api/deliveries/1/1`, { method: "DELETE" });
      await fetch(`${base}/api/students/1`, { method: "DELETE" });
      await sendJsonBody("POST", `${base}/api/practices`, {
        title: "Temp",
        dueDate: "2026-12-15",
      });
      await sendJsonBody("PUT", `${base}/api/practices/1`, {
        title: "Temp",
        dueDate: "2026-12-15",
      });
      await fetch(`${base}/api/practices/1`, { method: "DELETE" });
      await sendJsonBody("POST", `${base}/api/deliveries`, {
        studentId: 5,
        practiceId: 2,
        date: "2026-11-01",
      });
    });
  } finally {
    await rm(dir, { recursive: true, force: true });
  }

  const after = await readFile(realDataFile, "utf8");
  assert.equal(after, before, "data/lliuraments.json must be untouched");
});
