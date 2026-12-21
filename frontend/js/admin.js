const user = requireRole(["admin"]);
let infrastructureBeds = [];

async function loadSummary() {
  const el = document.getElementById("summary");
  if (!el) return;
  try {
    const s = await api("/reports/summary");
    const labels = {
      patients_admitted: "Admitted patients",
      beds_occupied: "Beds occupied",
      beds_available: "Beds available",
      alerts_active: "Active alerts",
      alerts_today: "Alerts today",
      low_stock_items: "Low stock items",
      appointments_today: "Appointments today"
    };
    el.innerHTML = Object.keys(labels).map(k =>
      `<div class="card" style="margin:0;text-align:center;min-width:120px">
         <div style="font-size:26px;font-weight:bold">${s[k]}</div>
         <div class="muted">${labels[k]}</div>
       </div>`
    ).join("");
  } catch (e) { handleError(e); }
}

async function loadWardSelects() {
  const userWard = document.getElementById("user-ward");
  const wardBuilding = document.getElementById("ward-building");
  const bedWard = document.getElementById("bed-ward");
  if (!userWard && !wardBuilding && !bedWard) return;

  try {
    if (wardBuilding) {
      const buildings = await api("/buildings");
      wardBuilding.innerHTML = buildings.map(b => option(b.id, b.name)).join("");
    }
    if (userWard || bedWard) {
      const wards = await api("/wards");
      const wardOpts = wards.map(w => option(w.id, w.building_name + " - " + w.name)).join("");
      if (bedWard) bedWard.innerHTML = wardOpts;
      if (userWard) userWard.innerHTML = option("", "-- none --") + wardOpts;
    }
  } catch (e) { handleError(e); }
}

async function loadWards() {
  const wardsEl = document.getElementById("wards");
  if (!wardsEl) return;
  try {
    const wards = await api("/wards");
    const wardBeds = await Promise.all(wards.map(async w => ({
      ward: w,
      beds: await api("/wards/" + w.id + "/beds")
    })));
    infrastructureBeds = wardBeds.flatMap(({ ward, beds }) => beds.map(b => ({
      ...b,
      location: ward.building_name + " - " + ward.name
    })));
    const buttonBed = document.getElementById("button-bed");
    if (buttonBed) {
      buttonBed.innerHTML = infrastructureBeds.map(b => option(b.id, b.location + " - Bed " + b.bed_number)).join("");
      updateButtonKey();
    }

    let html = "";
    for (const { ward: w, beds } of wardBeds) {
      html += `<h3>${esc(w.building_name)} - ${esc(w.name)} <span class="muted">(${w.occupied_count}/${w.bed_count} occupied)</span></h3>
        <table><tr><th>Bed</th><th>Status</th><th>Bedside button key</th><th>Wearable button key</th></tr>` +
        beds.map(b => `<tr><td>${esc(b.bed_number)}</td><td>${esc(b.status)}</td>
          <td><code>${esc(b.device_key || "Not assigned")}</code></td>
          <td><code>${esc(b.device_key || "Not assigned")}</code></td></tr>`).join("") +
        "</table>";
    }
    wardsEl.innerHTML = html || '<p class="muted">No wards yet.</p>';
  } catch (e) { handleError(e); }
}

function updateButtonKey() {
  const bedSelect = document.getElementById("button-bed");
  const keyInput = document.getElementById("button-device-key");
  if (!bedSelect || !keyInput) return;
  const bed = infrastructureBeds.find(item => item.id === Number(bedSelect.value));
  keyInput.value = bed ? bed.device_key || "" : "";
}

const buttonBed = document.getElementById("button-bed");
if (buttonBed) buttonBed.addEventListener("change", updateButtonKey);

const buttonAssignmentForm = document.getElementById("button-assignment-form");
if (buttonAssignmentForm) {
  buttonAssignmentForm.addEventListener("submit", async e => {
    e.preventDefault();
    const data = formData(e.target);
    try {
      await api("/beds/" + Number(data.bed_id) + "/device-key", "PATCH", { device_key: data.device_key });
      toast("Shared key assigned to both bed buttons");
      await loadWards();
    } catch (err) { handleError(err); }
  });
}

async function loadUsers() {
  const usersEl = document.getElementById("users");
  if (!usersEl) return;
  try {
    const users = await api("/users");
    usersEl.innerHTML = "<table><tr><th>Name</th><th>Email</th><th>Role</th><th>Active</th><th></th></tr>" +
      users.map(u => `<tr><td>${esc(u.full_name)}</td><td>${esc(u.email)}</td><td>${esc(u.role)}</td>
        <td>${u.is_active ? "yes" : "no"}</td>
        <td><button class="small ${u.is_active ? "red" : "green"}" onclick="toggleUser(${u.id}, ${!u.is_active})">${u.is_active ? "Disable" : "Enable"}</button></td></tr>`).join("") +
      "</table>";
  } catch (e) { handleError(e); }
}

async function toggleUser(id, active) {
  try {
    await api("/users/" + id + "/active", "PATCH", { is_active: active });
    loadUsers();
  } catch (e) { handleError(e); }
}

async function loadAlertReport() {
  const reportEl = document.getElementById("alert-report");
  const statsEl = document.getElementById("alert-stats");
  if (!reportEl && !statsEl) return;
  try {
    const r = await api("/reports/alerts");
    if (statsEl) {
      statsEl.textContent =
        "Total: " + r.stats.total + " | Average response: " + (r.stats.avg_response_seconds ?? "-") + " s | Slowest: " + (r.stats.max_response_seconds ?? "-") + " s";
    }
    if (reportEl) {
      reportEl.innerHTML = "<table><tr><th>Raised</th><th>Location</th><th>Patient</th><th>Source</th><th>Status</th><th>Response (s)</th></tr>" +
        r.alerts.slice(0, 50).map(a => `<tr><td>${fmt(a.created_at)}</td><td>${esc(a.ward_name)} / ${esc(a.bed_number)}</td><td>${esc(a.patient_name || "-")}</td>
          <td>${esc(a.source)}</td><td>${esc(a.status)}</td><td>${a.response_seconds ?? "-"}</td></tr>`).join("") +
        "</table>";
    }
  } catch (e) { handleError(e); }
}

const csvBtn = document.getElementById("csv-btn");
if (csvBtn) {
  csvBtn.addEventListener("click", async () => {
    try {
      const res = await fetch(API + "/reports/alerts.csv", { headers: { Authorization: "Bearer " + getToken() } });
      if (!res.ok) throw new Error("Could not download the report");
      const url = URL.createObjectURL(await res.blob());
      const a = document.createElement("a");
      a.href = url;
      a.download = "alerts_report.csv";
      a.click();
      URL.revokeObjectURL(url);
    } catch (e) { handleError(e); }
  });
}

async function loadAudit() {
  const auditEl = document.getElementById("audit");
  if (!auditEl) return;
  try {
    const rows = await api("/reports/audit");
    auditEl.innerHTML = "<table><tr><th>Time</th><th>User</th><th>Action</th><th>Detail</th></tr>" +
      rows.slice(0, 40).map(r => `<tr><td>${fmt(r.created_at)}</td><td>${r.user_id ?? "-"}</td><td>${esc(r.action)}</td><td>${esc(r.detail || "")}</td></tr>`).join("") +
      "</table>";
  } catch (e) { handleError(e); }
}

function reloadAll() {
  loadSummary();
  loadWardSelects();
  loadWards();
  loadUsers();
  loadAlertReport();
  loadAudit();
}

const userForm = document.getElementById("user-form");
if (userForm) {
  userForm.addEventListener("submit", async (e) => {
    e.preventDefault();
    const d = formData(e.target);
    d.ward_id = d.ward_id ? +d.ward_id : null;
    try {
      await api("/users", "POST", d);
      toast("User created");
      e.target.reset();
      reloadAll();
    } catch (err) { handleError(err); }
  });
}

const buildingForm = document.getElementById("building-form");
if (buildingForm) {
  buildingForm.addEventListener("submit", async (e) => {
    e.preventDefault();
    try {
      await api("/buildings", "POST", formData(e.target));
      toast("Building added");
      e.target.reset();
      reloadAll();
    } catch (err) { handleError(err); }
  });
}

const wardForm = document.getElementById("ward-form");
if (wardForm) {
  wardForm.addEventListener("submit", async (e) => {
    e.preventDefault();
    const d = formData(e.target);
    d.building_id = +d.building_id;
    d.ward_type = d.ward_type || "general";
    try {
      await api("/wards", "POST", d);
      toast("Ward added");
      e.target.reset();
      reloadAll();
    } catch (err) { handleError(err); }
  });
}

const bedForm = document.getElementById("bed-form");
if (bedForm) {
  bedForm.addEventListener("submit", async (e) => {
    e.preventDefault();
    const d = formData(e.target);
    d.ward_id = +d.ward_id;
    try {
      await api("/beds", "POST", d);
      toast("Bed added");
      e.target.reset();
      reloadAll();
    } catch (err) { handleError(err); }
  });
}

if (user) reloadAll();