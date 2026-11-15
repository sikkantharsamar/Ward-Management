const user = requireRole(["patient"]);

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

    const card = document.getElementById("call-card");
    if (adm) {
      card.style.display = "block";
      document.getElementById("call-info").textContent = "You are currently in " + adm.ward_name + ", bed " + adm.bed_number + ". Clicking alert notifies the nursing station instantly.";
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
  loadProfile(); 
  loadDoctors(); 
  loadAppointments(); 
  loadPrescriptions(); 
}
