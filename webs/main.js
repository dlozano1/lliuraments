// Page glue: fetch the snapshot, render the matrix and handle the student and
// practice forms. All domain logic lives in lliuraments.js; this file only
// touches the DOM and the API.

import {
  cellState,
  daysLeft,
  deliveryPercent,
  filterStudentsByName,
  formatDate,
  isLocked,
  STATES,
  studentSummary,
  unmarkDelivery,
} from "./lliuraments.js";

const statusEl = document.getElementById("status");
const tableEl = document.getElementById("matrix");
const headRowEl = document.getElementById("matrix-head");
const bodyEl = document.getElementById("matrix-body");
const studentSearchInput = document.getElementById("student-search");

const studentsStatusEl = document.getElementById("students-status");
const studentForm = document.getElementById("student-form");
const studentNameInput = document.getElementById("student-name");
const studentGroupInput = document.getElementById("student-group");

const practicesStatusEl = document.getElementById("practices-status");
const practiceForm = document.getElementById("practice-form");
const practiceTitleInput = document.getElementById("practice-title");
const practiceDueDateInput = document.getElementById("practice-due-date");

const SAVE_ERROR = "S'ha produït un error. Torna-ho a provar.";
const UNDO_CONFIRM = "Segur que vols desmarcar el lliurament?";

// The last snapshot received from the server, the row or column currently
// being edited, the cell whose delivery editor is open, the cell that should
// regain focus once its editor closes (null when nothing is pending), and the
// current name-search query (a view concern, never sent to the API).
let currentData = null;
let editingId = null;
let editingPracticeId = null;
let editingCell = null;
let returnFocusCell = null;
let searchQuery = "";

// Replace the whole table content with a plain message (no table shown).
function showMessage(message) {
  tableEl.hidden = true;
  headRowEl.replaceChildren();
  bodyEl.replaceChildren();
  statusEl.textContent = message;
}

function buildHeader(data) {
  const practices = data.practices ?? [];
  const today = todayIso();

  headRowEl.replaceChildren();

  // The empty corner cell keeps the name column aligned with the header.
  const corner = document.createElement("th");
  corner.scope = "col";
  headRowEl.appendChild(corner);

  for (const practice of practices) {
    headRowEl.appendChild(buildPracticeHeader(practice, data, today));
  }

  // Two summary columns close the header: the per-student totals and the
  // per-practice statistics (shown in the practice headers).
  const totals = document.createElement("th");
  totals.scope = "col";
  totals.className = "summary-head";
  totals.textContent = "Totals";
  headRowEl.appendChild(totals);

  const stats = document.createElement("th");
  stats.scope = "col";
  stats.className = "summary-head";
  stats.textContent = "Estadístiques";
  headRowEl.appendChild(stats);
}

// A practice column header: a narrow title (up to two lines), then one small
// line with the due date and the edit/delete actions, then the practice stats
// (delivery percentage and days left). While being edited it becomes a compact
// title + date form.
function buildPracticeHeader(practice, data, today) {
  const th = document.createElement("th");
  th.scope = "col";
  th.className = "practice-head";

  if (practice.id === editingPracticeId) {
    const form = document.createElement("form");
    form.className = "form practice-edit-form";

    const titleField = buildField(
      "Títol",
      practice.title,
      `edit-practice-title-${practice.id}`,
    );
    const dateField = buildField(
      "Data de lliurament",
      practice.dueDate,
      `edit-practice-due-${practice.id}`,
      "date",
    );

    const actions = document.createElement("div");
    actions.className = "form-actions";

    const save = document.createElement("button");
    save.type = "submit";
    save.className = "button";
    save.textContent = "Desa";

    const cancel = document.createElement("button");
    cancel.type = "button";
    cancel.className = "button button--secondary";
    cancel.textContent = "Cancel·la";
    cancel.addEventListener("click", () => {
      editingPracticeId = null;
      render(currentData);
    });

    actions.append(save, cancel);
    form.append(titleField.wrapper, dateField.wrapper, actions);

    form.addEventListener("submit", (event) => {
      event.preventDefault();
      savePractice(practice.id, titleField.input.value, dateField.input.value);
    });

    th.appendChild(form);
    return th;
  }

  const title = document.createElement("span");
  title.className = "practice-title";
  title.textContent = practice.title;

  const meta = document.createElement("span");
  meta.className = "practice-meta";

  const date = document.createElement("span");
  date.className = "practice-date";
  date.textContent = formatDate(practice.dueDate);

  const actions = document.createElement("span");
  actions.className = "practice-actions";

  const edit = document.createElement("button");
  edit.type = "button";
  edit.className = "link-button";
  edit.textContent = "Edita";
  edit.addEventListener("click", () => {
    editingPracticeId = practice.id;
    render(currentData);
  });

  const remove = document.createElement("button");
  remove.type = "button";
  remove.className = "link-button link-button--danger";
  remove.textContent = "Esborra";
  remove.addEventListener("click", () => deletePractice(practice));

  actions.append(edit, remove);
  meta.append(date, actions);

  const stats = document.createElement("span");
  stats.className = "practice-stats";
  const percent = deliveryPercent(data.deliveries, data.students, practice.id);
  const days = daysLeft(practice.dueDate, today);
  stats.textContent = `${percent}% · ${days} dies`;

  th.append(title, meta, stats);
  return th;
}

// Today as a local YYYY-MM-DD string, the format the date input and the API
// use.
function todayIso() {
  const now = new Date();
  const month = String(now.getMonth() + 1).padStart(2, "0");
  const day = String(now.getDate()).padStart(2, "0");
  return `${now.getFullYear()}-${month}-${day}`;
}

function markButtonId(studentId, practiceId) {
  return `mark-${studentId}-${practiceId}`;
}

function cellDateInputId(studentId, practiceId) {
  return `cell-date-${studentId}-${practiceId}`;
}

// Close the inline delivery editor without saving and give focus back to the
// cell's "Marca" button.
function closeCellEditor() {
  if (!editingCell) return;
  returnFocusCell = { ...editingCell };
  editingCell = null;
  render(currentData);
}

// The inline editor shown inside a pending cell: a date field labelled "Data"
// (defaulting to today) and the "Desa" / "Esborra" buttons.
function buildCellEditor(studentId, practiceId) {
  const form = document.createElement("form");
  form.className = "cell-editor";

  const inputId = cellDateInputId(studentId, practiceId);
  const label = document.createElement("label");
  label.htmlFor = inputId;
  label.textContent = "Data";

  const input = document.createElement("input");
  input.id = inputId;
  input.name = inputId;
  input.type = "date";
  input.value = todayIso();
  input.required = true;

  const save = document.createElement("button");
  save.type = "submit";
  save.className = "link-button";
  save.textContent = "Desa";

  const clear = document.createElement("button");
  clear.type = "button";
  clear.className = "link-button";
  clear.textContent = "Esborra";
  clear.addEventListener("click", closeCellEditor);

  form.append(label, input, save, clear);

  form.addEventListener("submit", (event) => {
    event.preventDefault();
    if (!input.value) return;
    saveDelivery(studentId, practiceId, input.value);
  });

  // Escape closes the editor without saving.
  form.addEventListener("keydown", (event) => {
    if (event.key === "Escape") {
      event.preventDefault();
      closeCellEditor();
    }
  });

  return form;
}

function buildCell(state, delivery, locked, studentId, practiceId) {
  const td = document.createElement("td");

  const wrapper = document.createElement("span");
  wrapper.className = "cell";

  // An unlocked cell holds either the inline editor or a "Marca" button.
  if (!locked) {
    const isEditing =
      editingCell &&
      editingCell.studentId === studentId &&
      editingCell.practiceId === practiceId;

    if (isEditing) {
      wrapper.appendChild(buildCellEditor(studentId, practiceId));
      td.appendChild(wrapper);
      return td;
    }

    const badge = document.createElement("span");
    badge.className = "badge badge--pending";
    badge.textContent = STATES.pending;
    wrapper.appendChild(badge);

    const mark = document.createElement("button");
    mark.type = "button";
    mark.id = markButtonId(studentId, practiceId);
    mark.className = "link-button";
    mark.textContent = "Marca";
    mark.addEventListener("click", () => {
      editingCell = { studentId, practiceId };
      statusEl.textContent = "";
      render(currentData);
    });
    wrapper.appendChild(mark);

    td.appendChild(wrapper);
    return td;
  }

  // A marked cell is locked: it shows its read-only badge and date plus the
  // "Desmarca" button that unlocks it after confirmation.
  const badge = document.createElement("span");
  badge.className = `badge badge--${state}`;
  badge.textContent = STATES[state];
  wrapper.appendChild(badge);

  const date = document.createElement("span");
  date.className = "cell-date";
  date.textContent = formatDate(delivery.date);
  wrapper.appendChild(date);

  const undo = document.createElement("button");
  undo.type = "button";
  undo.className = "link-button link-button--danger cell-undo";
  undo.textContent = "Desmarca";
  undo.addEventListener("click", () => undoDelivery(studentId, practiceId));
  wrapper.appendChild(undo);

  td.appendChild(wrapper);
  return td;
}

function buildActions(student) {
  const actions = document.createElement("span");
  actions.className = "row-actions";

  const edit = document.createElement("button");
  edit.type = "button";
  edit.className = "link-button";
  edit.textContent = "Edita";
  edit.addEventListener("click", () => {
    editingId = student.id;
    studentsStatusEl.textContent = "";
    render(currentData);
  });

  const remove = document.createElement("button");
  remove.type = "button";
  remove.className = "link-button link-button--danger";
  remove.textContent = "Esborra";
  remove.addEventListener("click", () => deleteStudent(student));

  actions.append(edit, remove);
  return actions;
}

function buildRow(student, practices, data) {
  const tr = document.createElement("tr");

  const name = document.createElement("th");
  name.scope = "row";

  const studentCell = document.createElement("span");
  studentCell.className = "student-cell";

  const studentName = document.createElement("span");
  studentName.className = "student-name";
  studentName.textContent = student.name;

  studentCell.append(studentName, buildActions(student));
  name.appendChild(studentCell);
  tr.appendChild(name);

  for (const practice of practices) {
    const state = cellState(data.deliveries, data.practices, student.id, practice.id);
    const delivery = data.deliveries.find(
      (item) => item.studentId === student.id && item.practiceId === practice.id,
    );
    const locked = isLocked(data.deliveries, student.id, practice.id);

    const td = buildCell(state, delivery, locked, student.id, practice.id);
    td.dataset.label = practice.title;
    td.setAttribute("aria-label", `${practice.title}: ${STATES[state]}`);
    tr.appendChild(td);
  }

  const totals = studentSummary(data.deliveries, data.practices, student.id);
  const totalsCell = document.createElement("td");
  totalsCell.className = "summary-totals";
  totalsCell.dataset.label = "Totals";
  totalsCell.textContent = `${totals.done}L · ${totals.late}T · ${totals.pending}P`;
  tr.appendChild(totalsCell);

  // The statistics are per practice and live in the practice headers, so the
  // student-row cells of this column stay empty.
  const statsCell = document.createElement("td");
  statsCell.className = "summary-stats";
  statsCell.dataset.label = "Estadístiques";
  tr.appendChild(statsCell);

  return tr;
}

function buildField(labelText, value, inputId, type = "text") {
  const wrapper = document.createElement("div");
  wrapper.className = "field";

  const label = document.createElement("label");
  label.htmlFor = inputId;
  label.textContent = labelText;

  const input = document.createElement("input");
  input.id = inputId;
  input.name = inputId;
  input.type = type;
  input.value = value;
  input.required = true;

  wrapper.append(label, input);
  return { wrapper, input };
}

function buildEditRow(student, columnCount) {
  const tr = document.createElement("tr");
  const td = document.createElement("td");
  td.colSpan = columnCount;
  td.className = "edit-cell";

  const form = document.createElement("form");
  form.className = "form";

  const nameField = buildField("Nom", student.name, `edit-name-${student.id}`);
  const groupField = buildField("Grup", student.group ?? "", `edit-group-${student.id}`);

  const actions = document.createElement("div");
  actions.className = "form-actions";

  const save = document.createElement("button");
  save.type = "submit";
  save.className = "button";
  save.textContent = "Desa";

  const cancel = document.createElement("button");
  cancel.type = "button";
  cancel.className = "button button--secondary";
  cancel.textContent = "Cancel·la";
  cancel.addEventListener("click", () => {
    editingId = null;
    render(currentData);
  });

  actions.append(save, cancel);
  form.append(nameField.wrapper, groupField.wrapper, actions);

  form.addEventListener("submit", (event) => {
    event.preventDefault();
    saveStudent(student.id, nameField.input.value, groupField.input.value);
  });

  td.appendChild(form);
  tr.appendChild(td);
  return tr;
}

function render(data) {
  currentData = data;
  const practices = data.practices ?? [];
  const students = data.students ?? [];

  if (practices.length === 0 || students.length === 0) {
    showMessage("No hi ha dades.");
    return;
  }

  // The name search is a view concern: it only decides which rows are shown,
  // the practice columns and the per-row data of the matching students stay.
  const visibleStudents = filterStudentsByName(students, searchQuery);
  if (visibleStudents.length === 0) {
    showMessage("Cap alumne coincideix.");
    return;
  }

  buildHeader(data);

  bodyEl.replaceChildren();
  for (const student of visibleStudents) {
    if (student.id === editingId) {
      bodyEl.appendChild(buildEditRow(student, practices.length + 3));
    } else {
      bodyEl.appendChild(buildRow(student, practices, data));
    }
  }

  tableEl.hidden = false;
  statusEl.textContent = "";

  // Move focus into the edit form when a row enters edit mode.
  if (editingId !== null) {
    document.getElementById(`edit-name-${editingId}`)?.focus();
  }

  // Move focus into the practice header when a column enters edit mode.
  if (editingPracticeId !== null) {
    document.getElementById(`edit-practice-title-${editingPracticeId}`)?.focus();
  }

  // Move focus into the cell editor, or back to the "Marca" button when the
  // editor has just closed.
  if (editingCell !== null) {
    document
      .getElementById(cellDateInputId(editingCell.studentId, editingCell.practiceId))
      ?.focus();
  } else if (returnFocusCell !== null) {
    document
      .getElementById(markButtonId(returnFocusCell.studentId, returnFocusCell.practiceId))
      ?.focus();
    returnFocusCell = null;
  }
}

// Mark a delivery with the chosen date. On success the whole table is
// re-rendered from the returned snapshot; on failure the previous table stays
// and a visible error is shown.
async function saveDelivery(studentId, practiceId, date) {
  statusEl.textContent = "";

  try {
    const response = await fetch("/api/deliveries", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ studentId, practiceId, date }),
      cache: "no-store",
    });

    if (!response.ok) {
      statusEl.textContent = SAVE_ERROR;
      return;
    }

    const data = await response.json();
    editingCell = null;
    render(data);
  } catch {
    statusEl.textContent = SAVE_ERROR;
  }
}

// Undo a marked delivery: confirm first, then send DELETE and re-render the
// whole table from the 200 response. Cancelling sends nothing; on any failure
// the previous table stays and a visible error is shown.
async function undoDelivery(studentId, practiceId) {
  if (!currentData) return;

  // `unmarkDelivery` returns its input unchanged when the pair has no row, so
  // it tells us whether there is really something to undo right now.
  if (unmarkDelivery(currentData, { studentId, practiceId }) === currentData) return;

  const confirmed = window.confirm(UNDO_CONFIRM);
  if (!confirmed) return;

  statusEl.textContent = "";
  returnFocusCell = { studentId, practiceId };

  try {
    const response = await fetch(`/api/deliveries/${studentId}/${practiceId}`, {
      method: "DELETE",
      cache: "no-store",
    });

    if (!response.ok) {
      returnFocusCell = null;
      statusEl.textContent = SAVE_ERROR;
      return;
    }

    const data = await response.json();
    editingCell = null;
    render(data);
  } catch {
    returnFocusCell = null;
    statusEl.textContent = SAVE_ERROR;
  }
}

// Send a write request and re-render from the returned snapshot. On any
// failure the previous table is kept and a visible error is shown.
async function sendStudentRequest(method, url, body) {
  studentsStatusEl.textContent = "";

  try {
    const response = await fetch(url, {
      method,
      headers: body ? { "Content-Type": "application/json" } : undefined,
      body: body ? JSON.stringify(body) : undefined,
      cache: "no-store",
    });

    if (!response.ok) {
      studentsStatusEl.textContent = SAVE_ERROR;
      return false;
    }

    const data = await response.json();
    editingId = null;
    render(data);
    return true;
  } catch {
    studentsStatusEl.textContent = SAVE_ERROR;
    return false;
  }
}

async function deleteStudent(student) {
  const confirmed = window.confirm(`Segur que vols esborra l'alumne ${student.name}?`);
  if (!confirmed) return;
  await sendStudentRequest("DELETE", `/api/students/${student.id}`);
}

async function saveStudent(id, name, group) {
  const trimmedName = name.trim();
  const trimmedGroup = group.trim();
  if (!trimmedName || !trimmedGroup) {
    studentsStatusEl.textContent = SAVE_ERROR;
    return;
  }
  await sendStudentRequest("PUT", `/api/students/${id}`, {
    name: trimmedName,
    group: trimmedGroup,
  });
}

studentForm.addEventListener("submit", async (event) => {
  event.preventDefault();

  const name = studentNameInput.value.trim();
  const group = studentGroupInput.value.trim();
  if (!name || !group) {
    studentsStatusEl.textContent = SAVE_ERROR;
    return;
  }

  const saved = await sendStudentRequest("POST", "/api/students", { name, group });
  if (saved) {
    studentForm.reset();
    studentNameInput.focus();
  }
});

// --- Practices -------------------------------------------------------------

// Send a practice write request and re-render from the returned snapshot. On
// any failure the previous table is kept and a visible error is shown.
async function sendPracticeRequest(method, url, body) {
  practicesStatusEl.textContent = "";

  try {
    const response = await fetch(url, {
      method,
      headers: body ? { "Content-Type": "application/json" } : undefined,
      body: body ? JSON.stringify(body) : undefined,
      cache: "no-store",
    });

    if (!response.ok) {
      practicesStatusEl.textContent = SAVE_ERROR;
      return false;
    }

    const data = await response.json();
    editingPracticeId = null;
    render(data);
    return true;
  } catch {
    practicesStatusEl.textContent = SAVE_ERROR;
    return false;
  }
}

async function deletePractice(practice) {
  const confirmed = window.confirm(
    `Segur que vols esborrar la pràctica ${practice.title}?`,
  );
  if (!confirmed) return;
  await sendPracticeRequest("DELETE", `/api/practices/${practice.id}`);
}

async function savePractice(id, title, dueDate) {
  const trimmedTitle = title.trim();
  if (!trimmedTitle || !dueDate) {
    practicesStatusEl.textContent = SAVE_ERROR;
    return;
  }
  await sendPracticeRequest("PUT", `/api/practices/${id}`, {
    title: trimmedTitle,
    dueDate,
  });
}

practiceForm.addEventListener("submit", async (event) => {
  event.preventDefault();

  const title = practiceTitleInput.value.trim();
  const dueDate = practiceDueDateInput.value;
  if (!title || !dueDate) {
    practicesStatusEl.textContent = SAVE_ERROR;
    return;
  }

  const saved = await sendPracticeRequest("POST", "/api/practices", { title, dueDate });
  if (saved) {
    practiceForm.reset();
    practiceTitleInput.focus();
  }
});

// --- Name search -------------------------------------------------------------

// Filtering is a pure view concern: every keystroke re-renders the rows from
// the last snapshot with `filterStudentsByName`, with no request to the API.
studentSearchInput.addEventListener("input", () => {
  searchQuery = studentSearchInput.value;
  if (currentData) render(currentData);
});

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
