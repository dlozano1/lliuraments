// Page glue: fetch the snapshot and render the matrix. All domain logic lives
// in lliuraments.js; this file only touches the DOM.

import { cellState, formatDate, STATES } from "./lliuraments.js";

const statusEl = document.getElementById("status");
const tableEl = document.getElementById("matrix");
const headRowEl = document.getElementById("matrix-head");
const bodyEl = document.getElementById("matrix-body");

// Replace the whole table content with a plain message (no table shown).
function showMessage(message) {
  tableEl.hidden = true;
  headRowEl.replaceChildren();
  bodyEl.replaceChildren();
  statusEl.textContent = message;
}

function buildHeader(practices) {
  headRowEl.replaceChildren();

  // The empty corner cell keeps the name column aligned with the header.
  const corner = document.createElement("th");
  corner.scope = "col";
  headRowEl.appendChild(corner);

  for (const practice of practices) {
    const th = document.createElement("th");
    th.scope = "col";

    const title = document.createElement("span");
    title.className = "practice-title";
    title.textContent = practice.title;

    const date = document.createElement("span");
    date.className = "practice-date";
    date.textContent = formatDate(practice.dueDate);

    th.appendChild(title);
    th.appendChild(date);
    headRowEl.appendChild(th);
  }
}

function buildCell(state, delivery) {
  const td = document.createElement("td");

  const wrapper = document.createElement("span");
  wrapper.className = "cell";

  const badge = document.createElement("span");
  badge.className = `badge badge--${state}`;
  badge.textContent = STATES[state];
  wrapper.appendChild(badge);

  // Marked cells (done or late) show the submission date next to the state.
  if (delivery) {
    const date = document.createElement("span");
    date.className = "cell-date";
    date.textContent = formatDate(delivery.date);
    wrapper.appendChild(date);
  }

  td.appendChild(wrapper);
  return td;
}

function buildRow(student, practices, data) {
  const tr = document.createElement("tr");

  const name = document.createElement("th");
  name.scope = "row";
  name.textContent = student.name;
  tr.appendChild(name);

  for (const practice of practices) {
    const state = cellState(data.deliveries, data.practices, student.id, practice.id);
    const delivery = data.deliveries.find(
      (item) => item.studentId === student.id && item.practiceId === practice.id,
    );

    const td = buildCell(state, delivery);
    td.dataset.label = practice.title;
    td.setAttribute("aria-label", `${practice.title}: ${STATES[state]}`);
    tr.appendChild(td);
  }

  return tr;
}

function render(data) {
  const practices = data.practices ?? [];
  const students = data.students ?? [];

  if (practices.length === 0 || students.length === 0) {
    showMessage("No hi ha dades.");
    return;
  }

  buildHeader(practices);

  bodyEl.replaceChildren();
  for (const student of students) {
    bodyEl.appendChild(buildRow(student, practices, data));
  }

  tableEl.hidden = false;
  statusEl.textContent = "";
}

async function load() {
  statusEl.textContent = "Carregant…";

  try {
    const response = await fetch("/api/data", { cache: "no-store" });
    if (!response.ok) {
      showMessage("No s'han pogut carregar les dades.");
      return;
    }
    const data = await response.json();
    render(data);
  } catch {
    showMessage("No s'han pogut carregar les dades.");
  }
}

load();
