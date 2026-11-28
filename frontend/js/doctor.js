const user = requireRole(["doctor", "admin"]);
let medicines = [];

async function loadAppointments() {
  const el = document.getElementById("appointments");
  if (!el) return;
  try {
    const list = await api("/appointments");
    el.innerHTML = list.length
      ? "<table><tr><th>When</th><th>Patient</th><th>Reason</th><th>Status</th><th></th></tr>" +
        list.map(a => `<tr><td>${fmt(a.scheduled_at, false)}</td><td>${esc(a.patient_name)}</td><td>${esc(a.reason || "")}</td>
          <td><span class="tag ${a.status === "scheduled" ? "blue" : a.status === "completed" ? "green" : "grey"}">${esc(a.status)}</span></td>
          <td>${a.status === "scheduled" ? `<button class="small green" onclick="setStatus(${a.id},'completed')">Complete</button>
          <button class="small red" onclick="setStatus(${a.id},'cancelled')">Cancel</button>` : ""}</td></tr>`).join("") + "</table>"
      : '<p class="muted">No appointments.</p>';
  } catch (e) { handleError(e); }
}

async function setStatus(id, status) {
  try {
    await api("/appointments/" + id + "/status", "PATCH", { status });
    loadAppointments();
  } catch (e) { handleError(e); }
}

async function loadPatients() {
  const patientsEl = document.getElementById("patients");
  const rxPatientEl = document.getElementById("rx-patient");
  if (!patientsEl && !rxPatientEl) return;

  try {
    const searchInput = document.getElementById("search");
    const q = searchInput ? encodeURIComponent(searchInput.value) : "";
    const patients = await api("/patients?q=" + q);

    if (patientsEl) {
      patientsEl.innerHTML = patients.length
        ? "<table>" + patients.map(p =>
            `<tr><td>${esc(p.full_name)}<br><span class="muted">${esc(p.patient_no)}</span></td>
             <td><button class="small" onclick="showPatient(${p.id})">View</button></td></tr>`).join("") + "</table>"
        : '<p class="muted">No patients found.</p>';
    }

    if (rxPatientEl) {
      rxPatientEl.innerHTML = '<option value="">-- Select patient --</option>' +
        patients.map(p => option(p.id, p.full_name + " (" + p.patient_no + ")")).join("");
    }
  } catch (e) { handleError(e); }
}

async function showPatient(id) {
  const detailEl = document.getElementById("detail");
  if (!detailEl) return;
  try {
    const p = await api("/patients/" + id);
    const adm = p.current_admission;
    detailEl.innerHTML = `
      <b>${esc(p.full_name)}</b> <span class="muted">${esc(p.patient_no)}</span><br>
      DOB: ${esc(p.date_of_birth || "-")} | Gender: ${esc(p.gender || "-")} | Phone: ${esc(p.phone || "-")}<br>
      Allergies: <b>${esc(p.allergies || "none recorded")}</b><br>
      Condition: ${esc(p.medical_condition || "-")}<br>
      ${p.isolation_status ? '<span class="tag red">ISOLATION</span><br>' : ""}
      Special needs: ${esc(p.special_needs || "-")}<br>
      Admission: ${adm ? esc(adm.building_name + " / " + adm.ward_name + " / Bed " + adm.bed_number) : "not admitted"}<br>
      Guardians: ${p.guardians.length ? p.guardians.map(g => esc(g.full_name + " (" + (g.relationship_type || "") + ") " + (g.phone || ""))).join("; ") : "-"}`;
  } catch (e) { handleError(e); }
}

async function loadMedicines() {
  const rxItemEl = document.getElementById("rx-item");
  if (!rxItemEl) return;
  try {
    medicines = await api("/inventory?category=medicine");
    rxItemEl.innerHTML = option("", "-- not linked --") + medicines.map(m => option(m.id, m.name + " (" + m.quantity + " in stock)")).join("");
  } catch (e) { handleError(e); }
}

const rxItemSelect = document.getElementById("rx-item");
if (rxItemSelect) {
  rxItemSelect.addEventListener("change", (e) => {
    const item = medicines.find(m => String(m.id) === e.target.value);
    if (item) document.getElementById("rx-name").value = item.name;
  });
}

const rxForm = document.getElementById("rx-form");
if (rxForm) {
  rxForm.addEventListener("submit", async (e) => {
    e.preventDefault();
    const d = formData(e.target);
    d.patient_id = +d.patient_id;
    d.item_id = d.item_id ? +d.item_id : null;
    try {
      await api("/prescriptions", "POST", d);
      toast("Prescription issued");
      e.target.reset();
      loadPrescriptions();
    } catch (err) { handleError(err); }
  });
}

async function loadPrescriptions() {
  const rxListEl = document.getElementById("rx-list");
  if (!rxListEl) return;
  try {
    const list = await api("/prescriptions");
    rxListEl.innerHTML = list.length
      ? "<table><tr><th>Patient</th><th>Medication</th><th>Status</th></tr>" +
        list.map(r => `<tr><td>${esc(r.patient_name)}</td><td>${esc(r.medicine_name)} ${esc(r.dosage || "")}</td>
          <td><span class="tag ${r.status === "dispensed" ? "green" : "orange"}">${esc(r.status)}</span></td></tr>`).join("") + "</table>"
      : '<p class="muted">None yet.</p>';
  } catch (e) { handleError(e); }
}

const searchInput = document.getElementById("search");
if (searchInput) {
  searchInput.addEventListener("input", loadPatients);
}

if (user) {
  loadAppointments();
  loadPatients();
  loadMedicines();
  loadPrescriptions();
}