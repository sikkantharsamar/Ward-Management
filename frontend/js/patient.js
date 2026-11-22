const user = requireRole(["patient"]);

const TAB_META = {
  portal: {
    title: "Welcome to your health dashboard.",
    subtitle: "Manage your profile, hospital ward admission, and medical care."
  },
  appointments: {
    title: "Appointments & Consultations",
    subtitle: "Book a specialist doctor consultation and manage your appointments."
  },
  medications: {
    title: "My Prescriptions",
    subtitle: "View your active and dispensed medication records."
  },
  emergency: {
    title: "Emergency Assistance",
    subtitle: "Alert the nursing station immediately if you need urgent help."
  }
};

function switchTab(tabName, event) {
  if (event) event.preventDefault();

  const validTab = TAB_META[tabName] ? tabName : "portal";

  // Hide all views
  document.querySelectorAll(".patient-view").forEach(view => {
    view.style.display = "none";
  });

  // Remove active class from all sidebar links
  document.querySelectorAll(".clinical-sidebar a").forEach(link => {
    link.classList.remove("active");
  });

  // Show selected view & highlight active sidebar link
  const activeView = document.getElementById("view-" + validTab);
  const activeLink = document.getElementById("nav-" + validTab);
  if (activeView) activeView.style.display = "block";
  if (activeLink) activeLink.classList.add("active");

  // Update header title/subtitle
  const titleEl = document.getElementById("page-title");
  const subtitleEl = document.getElementById("page-subtitle");
  if (titleEl) titleEl.textContent = TAB_META[validTab].title;
  if (subtitleEl) subtitleEl.textContent = TAB_META[validTab].subtitle;

  // Keep hash synced without page jump
  if (window.location.hash !== "#" + validTab) {
    history.replaceState(null, "", "#" + validTab);
  }
}

window.addEventListener("hashchange", () => {
  const hashTab = window.location.hash.replace("#", "") || "portal";
  switchTab(hashTab);
});

async function loadProfile() {
  try {
    const p = await api("/patients/me");
    const adm = p.current_admission;

    document.getElementById("profile").innerHTML = `
      <div style="display: flex; flex-direction: column; gap: 10px; font-size: 14px;">
        <div><strong>${esc(p.full_name)}</strong> <span class="tag blue" style="margin-left: 6px;">${esc(p.patient_no)}</span></div>
        <div class="muted">DOB: ${esc(p.date_of_birth || "-")} &nbsp;|&nbsp; Phone: ${esc(p.phone || "-")}</div>
        <div><strong>Allergies:</strong> <span style="color: var(--red); font-weight: 600;">${esc(p.allergies || "none recorded")}</span></div>
        <div><strong>Admission Status:</strong> ${adm ? `<span class="tag orange">${esc(adm.building_name + " / " + adm.ward_name + " / Bed " + adm.bed_number)}</span>` : '<span class="tag green">Not admitted (Outpatient)</span>'}</div>
      </div>
    `;

    const infoEl = document.getElementById("call-info");
    const btnEl = document.getElementById("call-btn");
    if (adm) {
      infoEl.textContent = "You are currently in " + adm.ward_name + ", bed " + adm.bed_number + ". Clicking alert notifies the nursing station instantly.";
      btnEl.disabled = false;
    } else {
      infoEl.textContent = "You are currently marked as Outpatient (not admitted to a ward bed). For urgent help, please contact hospital emergency staff directly.";
      btnEl.disabled = true;
    }
  } catch (e) { handleError(e); }
}

document.getElementById("call-btn").addEventListener("click", async () => {
  try {
    await api("/alerts/patient", "POST");
    toast("Nurses have been alerted. Help is coming.");
  } catch (e) {
    handleError(e);
  }
});

async function loadDoctors() {
  try {
    const doctors = await api("/doctors");
    document.getElementById("appt-doctor").innerHTML =
      '<option value="">-- Select doctor --</option>' +
      doctors.map(d => option(d.id, d.full_name + (d.specialization ? " (" + d.specialization + ")" : ""))).join("");
  } catch (e) { handleError(e); }
}

document.getElementById("appt-form").addEventListener("submit", async (e) => {
  e.preventDefault();
  const d = formData(e.target);
  d.doctor_id = +d.doctor_id;
  try {
    await api("/appointments", "POST", d);
    toast("Appointment booked successfully");
    e.target.reset();
    loadAppointments();
  } catch (err) {
    handleError(err);
  }
});

async function loadAppointments() {
  try {
    const list = await api("/appointments");
    document.getElementById("appointments-list").innerHTML = list.length
      ? `<table>
           <thead>
             <tr>
               <th>Date & Time</th>
               <th>Doctor</th>
               <th>Status</th>
               <th>Action</th>
             </tr>
           </thead>
           <tbody>
             ${list.map(a => `
               <tr>
                 <td>${fmt(a.scheduled_at, false)}</td>
                 <td><strong>${esc(a.doctor_name)}</strong></td>
                 <td><span class="tag ${a.status === "scheduled" ? "blue" : a.status === "completed" ? "green" : "grey"}">${esc(a.status)}</span></td>
                 <td>${a.status === "scheduled" ? `<button class="small red" onclick="cancelAppt(${a.id})">Cancel</button>` : ""}</td>
               </tr>
             `).join("")}
           </tbody>
         </table>`
      : '<div class="empty-state">No appointments found.</div>';
  } catch (e) { handleError(e); }
}

async function cancelAppt(id) {
  if (!confirm("Are you sure you want to cancel this appointment?")) return;
  try {
    await api("/appointments/" + id + "/status", "PATCH", { status: "cancelled" });
    toast("Appointment cancelled");
    loadAppointments();
  } catch (e) {
    handleError(e);
  }
}

async function loadPrescriptions() {
  try {
    const list = await api("/prescriptions");
    document.getElementById("prescriptions-list").innerHTML = list.length
      ? `<table>
           <thead>
             <tr>
               <th>Medicine & Instructions</th>
               <th>Status</th>
             </tr>
           </thead>
           <tbody>
             ${list.map(r => `
               <tr>
                 <td>
                   <strong>${esc(r.medicine_name)}</strong><br>
                   <span class="muted">${esc([r.dosage, r.frequency, r.duration].filter(Boolean).join(" • "))}</span>
                 </td>
                 <td><span class="tag ${r.status === "dispensed" ? "green" : "orange"}">${esc(r.status)}</span></td>
               </tr>
             `).join("")}
           </tbody>
         </table>`
      : '<div class="empty-state">No prescriptions available.</div>';
  } catch (e) { handleError(e); }
}

if (user) {
  const initialTab = window.location.hash.replace("#", "") || "portal";
  switchTab(initialTab);
  loadProfile();
  loadDoctors();
  loadAppointments();
  loadPrescriptions();
}