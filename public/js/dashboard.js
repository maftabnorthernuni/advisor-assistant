var API = '/api';

// ═══ AUTH ═══
function getUser() {
  try { return JSON.parse(localStorage.getItem('authUser') || 'null'); } catch(e) { return null; }
}
function doLogout() {
  localStorage.removeItem('authUser');
  window.location.href = 'index.html';
}

// ═══ TOAST ═══
var toastTimer;
function showToast(msg, type) {
  var t = document.getElementById('toast');
  t.textContent = msg;
  t.className = type || 'success';
  t.style.display = 'block';
  clearTimeout(toastTimer);
  toastTimer = setTimeout(function() { t.style.display = 'none'; }, 3500);
}

// ═══ SCREEN NAV ═══
var screenTitles = {
  'dashboard': 'Dashboard', 'advisor': 'Advisors', 'student': 'Students',
  'teacher': 'Teachers', 'parent': 'Parents', 'program': 'Programs',
  'batch': 'Batches', 'session': 'Sessions', 'course': 'Courses',
  'timetable': 'Timetable', 'allocation': 'Course Allocation',
  'enrollment': 'Enrollments', 'attendance': 'Attendance',
  'result': 'Results', 'fee': 'Fee Schedule', 'fee-submission': 'Fee Submissions'
};

function showScreen(name) {
  document.querySelectorAll('.screen').forEach(function(s) { s.classList.remove('active'); });
  document.querySelectorAll('.nav-item').forEach(function(n) { n.classList.remove('active'); });
  var sc = document.getElementById('screen-' + name);
  if (sc) sc.classList.add('active');
  var ni = document.querySelector('[onclick="showScreen(\'' + name + '\')"]');
  if (ni) ni.classList.add('active');
  document.getElementById('topbar-title').textContent = screenTitles[name] || name;
  onScreenLoad(name);
  if (window.innerWidth <= 1024) toggleSidebar(false);
}

function toggleSidebar(force) {
  var sb = document.querySelector('.sidebar');
  var ov = document.getElementById('sidebar-overlay');
  var open = (typeof force === 'boolean') ? force : !sb.classList.contains('open');
  sb.classList.toggle('open', open);
  ov.classList.toggle('active', open);
}

function onScreenLoad(name) {
  if (name === 'dashboard')      loadDashboard();
  if (name === 'student')        loadStudents();
  if (name === 'advisor')        loadTable('advisors/all','tbl-advisor','cnt-advisor',renderAdvisor);
  if (name === 'teacher')        loadTable('teachers/all','tbl-teacher','cnt-teacher',renderTeacher);
  if (name === 'parent')         loadTable('parents/all','tbl-parent','cnt-parent',renderParent);
  if (name === 'program')        loadPrograms();
  if (name === 'batch')          loadBatches();
  if (name === 'session')        loadSessions();
  if (name === 'course')         loadTable('courses','tbl-course','cnt-course',renderCourse);
  if (name === 'timetable')      loadTable('timetable','tbl-timetable','cnt-timetable',renderTimetable);
  if (name === 'allocation')     loadTable('allocation','tbl-allocation','cnt-allocation',renderAllocation);
  if (name === 'enrollment')     loadTable('enrollments','tbl-enrollment','cnt-enrollment',renderEnrollment);
  if (name === 'attendance')     loadTable('attendance','tbl-attendance','cnt-attendance',renderAttendance);
  if (name === 'result')         loadTable('results/all','tbl-result','cnt-result',renderResult);
  if (name === 'fee')            { loadFeeSchedule(); populateFeeDropdowns(); }
  if (name === 'fee-submission') loadTable('feeSubmissions/all','tbl-fee-submission','cnt-fee-submission',renderFeeSubmission);
}

// ═══ API HELPERS ═══
function apiGet(ep) {
  return fetch(API + '/' + ep).then(function(r) {
    if (!r.ok) throw new Error('HTTP ' + r.status);
    return r.json();
  });
}
function apiPost(ep, body) {
  return fetch(API + '/' + ep, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body)
  }).then(function(r) { return r.json().then(function(d) { return { ok: r.ok, d: d }; }); });
}
function apiDel(ep) {
  return fetch(API + '/' + ep, { method: 'DELETE' }).then(function(r) { return r.json(); });
}
function apiPut(ep, body) {
  return fetch(API + '/' + ep, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body)
  }).then(function(r) { return r.json().then(function(d) { return { ok: r.ok, d: d }; }); });
}

// ═══ UPLOAD FILE ═══
function uploadFile(key, endpoint) {
  var inp = document.getElementById('file-' + key);
  var prog = document.getElementById('prog-' + key);
  var res = document.getElementById('res-' + key);

  if (!inp || !inp.files.length) {
    showToast('Please select a file first!', 'error');
    return;
  }

  var fd = new FormData();
  fd.append('file', inp.files[0]);

  // Save file copy to uploads
  if (prog) { prog.style.display = 'flex'; }
  if (res) { res.style.display = 'none'; }

  fetch(API + '/' + endpoint, { method: 'POST', body: fd })
  .then(function(r) { return r.json().then(function(d) { return { ok: r.ok, d: d }; }); })
  .then(function(result) {
    if (prog) prog.style.display = 'none';
    if (res) {
      res.style.display = 'block';
      if (result.ok || result.d.success) {
        res.className = 'upload-result success';
        res.textContent = '✅ ' + (result.d.message || 'Upload successful!') +
          (result.d.inserted !== undefined ? ' | Inserted: ' + result.d.inserted + ' | Skipped: ' + result.d.skipped : '');
        showToast('Upload successful!', 'success');
        onScreenLoad(key === 'fee-submission' ? 'fee-submission' : key);
      } else {
        res.className = 'upload-result error';
        res.textContent = '❌ ' + (result.d.message || 'Upload fail hua.');
        showToast(result.d.message || 'Error', 'error');
      }
    }
    inp.value = '';
  })
  .catch(function(err) {
    if (prog) prog.style.display = 'none';
    if (res) {
      res.style.display = 'block';
      res.className = 'upload-result error';
      res.textContent = '❌ No connection to server. Please start the backend.';
    }
    showToast('Connection error', 'error');
  });
}

// ═══ LOAD TABLE ═══
function loadTable(endpoint, tbodyId, cntId, renderFn) {
  var tbody = document.getElementById(tbodyId);
  var cntEl = document.getElementById(cntId);
  if (!tbody) return;
  tbody.innerHTML = '<tr><td colspan="10" class="no-data" style="color:var(--green)">⏳ Loading...</td></tr>';

  apiGet(endpoint)
  .then(function(list) {
    if (!Array.isArray(list)) list = [];
    RECORD_CACHE[endpoint.split('/')[0]] = list;
    if (cntEl) cntEl.textContent = list.length + ' records';
    if (!list.length) {
      tbody.innerHTML = '<tr><td colspan="10" class="no-data">No record found</td></tr>';
      return;
    }
    tbody.innerHTML = list.map(function(r, i) { return renderFn(r, i); }).join('');
  })
  .catch(function(err) {
    tbody.innerHTML = '<tr><td colspan="10" class="no-data" style="color:var(--red)">❌ Data failed to load (' + (err && err.message ? err.message : 'connection error') + ') — check that the backend server is running.</td></tr>';
  });
}

// ═══ FILTER TABLE ═══
function filterTable(tbodyId, searchId) {
  var q = document.getElementById(searchId).value.toLowerCase();
  var rows = document.querySelectorAll('#' + tbodyId + ' tr');
  rows.forEach(function(row) {
    row.style.display = row.textContent.toLowerCase().includes(q) ? '' : 'none';
  });
}

// ═══ DASHBOARD STATS ═══
function loadDashboard() {}

// ═══ STUDENTS ═══
function loadStudents() {
  loadTable('students/all','tbl-student','cnt-student',renderStudent);
}

function syncParents() {
  showToast('Syncing parents...', 'info');
  fetch(API + '/students/sync-parents-mapping', { method: 'POST' })
  .then(function(r) { return r.json(); })
  .then(function(d) {
    showToast((d.message || 'Sync complete!') + (d.linked ? ' | Linked: ' + d.linked : ''), 'success');
    loadStudents();
  })
  .catch(function() { showToast('Sync error', 'error'); });
}

function backfillParentIds() {
  showToast('Fixing old meetings/complaints/results...', 'info');
  Promise.all([
    fetch(API + '/meetings/backfill-parent-ids', { method: 'POST' }).then(function(r){ return r.json(); }),
    fetch(API + '/complaints/backfill-parent-ids', { method: 'POST' }).then(function(r){ return r.json(); }),
    fetch(API + '/results/backfill-session', { method: 'POST' }).then(function(r){ return r.json(); })
  ]).then(function(results) {
    var m = results[0] || {}, c = results[1] || {}, res = results[2] || {};
    showToast('Meetings: ' + (m.fixed||0) + ' | Complaints: ' + (c.fixed||0) + ' | Results: ' + (res.fixed||0), 'success');
  }).catch(function() { showToast('Backfill error', 'error'); });
}

// ═══ EDIT MODAL ═══
var RECORD_CACHE = {};
var EDIT_STATE = { key: null, id: null, screen: null };

var EDIT_FIELDS = {
  advisors: [
    { key: 'advisor_id', label: 'Advisor ID' },
    { key: 'name', label: 'Name' },
    { key: 'assigned_batch', label: 'Batch' },
    { key: 'assigned_program', label: 'Program' },
    { key: 'section', label: 'Section' }
  ],
  students: [
    { key: 'reg_no', label: 'Reg No' },
    { key: 'username', label: 'Name' },
    { key: 'batch', label: 'Batch' },
    { key: 'program', label: 'Program' },
    { key: 'section', label: 'Section' },
    { key: 'contact_no', label: 'Contact No' }
  ],
  teachers: [
    { key: 'f_id', label: 'Faculty ID' },
    { key: 'username', label: 'Name' },
    { key: 'designation', label: 'Designation' },
    { key: 'department', label: 'Department' }
  ],
  parents: [
    { key: 'cnic', label: 'CNIC' },
    { key: 'username', label: 'Name' },
    { key: 'contact_no', label: 'Contact No' },
    { key: 'address', label: 'Address' }
  ],
  programs: [
    { key: 'program_name', label: 'Program Name' },
    { key: 'department_name', label: 'Department' }
  ],
  batches: [
    { key: 'batch_id', label: 'Batch ID' },
    { key: 'start_year', label: 'Start Year', type: 'number' },
    { key: 'end_year', label: 'End Year', type: 'number' }
  ],
  sessions: [
    { key: 'session_name', label: 'Session Name' },
    { key: 'start_date', label: 'Start Date', type: 'date' },
    { key: 'end_date', label: 'End Date', type: 'date' }
  ],
  courses: [
    { key: 'course_code', label: 'Course Code' },
    { key: 'course_title', label: 'Course Title' },
    { key: 'credit_hrs', label: 'Credit Hours', type: 'number' }
  ],
  timetable: [
    { key: 'semester', label: 'Semester' },
    { key: 'section', label: 'Section' },
    { key: 'day_of_week', label: 'Day' },
    { key: 'subject', label: 'Subject' },
    { key: 'teacher', label: 'Teacher' },
    { key: 'room', label: 'Room' },
    { key: 'start_time', label: 'Start Time' },
    { key: 'end_time', label: 'End Time' }
  ],
  allocation: [
    { key: 'batch', label: 'Batch' },
    { key: 'section', label: 'Section' },
    { key: 'teacher_name', label: 'Teacher Name' },
    { key: 'subject', label: 'Subject' },
    { key: 'program', label: 'Program' },
    { key: 'session', label: 'Session' }
  ],
  enrollments: [
    { key: 'reg_no', label: 'Reg No' },
    { key: 'name', label: 'Name' },
    { key: 'courses', label: 'Courses' },
    { key: 'section', label: 'Section' },
    { key: 'batch', label: 'Batch' },
    { key: 'status', label: 'Status', type: 'select', options: ['Enrolled', 'Not Enrolled'] }
  ],
  attendance: [
    { key: 'date', label: 'Date', type: 'date' },
    { key: 'status', label: 'Status', type: 'select', options: ['Present', 'Absent'] }
  ],
  results: [
    { key: 'reg_no', label: 'Reg No' },
    { key: 'name', label: 'Name' },
    { key: 'section', label: 'Section' },
    { key: 'program', label: 'Program' },
    { key: 'course_name', label: 'Subject' },
    { key: 'grade', label: 'Grade' },
    { key: 'gpa', label: 'GPA', type: 'number' },
    { key: 'cgpa', label: 'CGPA', type: 'number' }
  ],
  feeSchedules: [
    { key: 'amount', label: 'Amount', type: 'number' },
    { key: 'installment_no', label: 'Installment No' },
    { key: 'semester', label: 'Semester' },
    { key: 'last_date', label: 'Last Date', type: 'date' }
  ],
  feeSubmissions: [
    { key: 'reg_no', label: 'Reg No' },
    { key: 'username', label: 'Name' },
    { key: 'amount', label: 'Amount', type: 'number' },
    { key: 'submission_date', label: 'Submission Date' },
    { key: 'status', label: 'Status', type: 'select', options: ['Paid', 'Unpaid'] },
    { key: 'batch', label: 'Batch' },
    { key: 'section', label: 'Section' }
  ]
};

function escAttr(v) {
  return String(v === undefined || v === null ? '' : v).replace(/&/g, '&amp;').replace(/"/g, '&quot;');
}

function openEditModal(key, id, screenName) {
  var list = RECORD_CACHE[key] || [];
  var record = list.filter(function(x) { return x._id === id; })[0];
  if (!record) { showToast('Record not found, please refresh and try again.', 'error'); return; }
  var fields = EDIT_FIELDS[key] || [];
  EDIT_STATE = { key: key, id: id, screen: screenName };

  var html = fields.map(function(f) {
    var val = record[f.key];
    if (f.type === 'date' && val) { val = String(val).split('T')[0]; }
    if (f.type === 'select') {
      var opts = f.options.map(function(o) {
        return '<option value="' + o + '"' + (o === val ? ' selected' : '') + '>' + o + '</option>';
      }).join('');
      return '<div class="form-group"><label>' + f.label + '</label><select class="form-control" id="edit-fld-' + f.key + '">' + opts + '</select></div>';
    }
    return '<div class="form-group"><label>' + f.label + '</label><input class="form-control" type="' + (f.type || 'text') + '" id="edit-fld-' + f.key + '" value="' + escAttr(val) + '"></div>';
  }).join('');

  document.getElementById('edit-modal-fields').innerHTML = html || '<p style="font-size:13px;color:var(--muted)">No editable fields for this record.</p>';
  document.getElementById('edit-modal-overlay').classList.add('open');
}

function closeEditModal() {
  document.getElementById('edit-modal-overlay').classList.remove('open');
}

function saveEditModal() {
  var fields = EDIT_FIELDS[EDIT_STATE.key] || [];
  var body = {};
  fields.forEach(function(f) {
    var el = document.getElementById('edit-fld-' + f.key);
    if (!el) return;
    body[f.key] = (f.type === 'number') ? parseFloat(el.value) : el.value;
  });
  apiPut(EDIT_STATE.key + '/' + EDIT_STATE.id, body)
  .then(function(r) {
    if (r.ok) { showToast('Record updated!'); closeEditModal(); onScreenLoad(EDIT_STATE.screen); }
    else showToast(r.d.message || 'Update failed', 'error');
  })
  .catch(function() { showToast('Connection error', 'error'); });
}

function deleteRecord(endpoint, id, screenName) {
  if (!confirm('This record will be permanently deleted. Are you sure?')) return;
  apiDel(endpoint + '/' + id)
  .then(function() { showToast('Record deleted!', 'success'); onScreenLoad(screenName); })
  .catch(function() { showToast('Delete error', 'error'); });
}

// ═══ PROGRAMS ═══
function loadPrograms() {
  loadTable('programs','tbl-program','cnt-program',renderProgram);
}
function addProgram() {
  var name = document.getElementById('prog-name').value.trim();
  var dept = document.getElementById('prog-dept').value.trim();
  if (!name || !dept) { showToast('Please fill all fields!', 'error'); return; }
  apiPost('programs', { program_name: name, department_name: dept })
  .then(function(r) {
    if (r.ok) { showToast('Program added!'); loadPrograms(); document.getElementById('prog-name').value=''; document.getElementById('prog-dept').value=''; }
    else showToast(r.d.message || 'Error', 'error');
  });
}

// ═══ BATCHES ═══
function loadBatches() {
  loadTable('batches','tbl-batch','cnt-batch',renderBatch);
}
function addBatch() {
  var raw = document.getElementById('batch-input').value.trim();
  if (!raw) { showToast('Please enter a batch (e.g. 2022-2026)!', 'error'); return; }
  var parts = raw.split('-');
  if (parts.length !== 2 || !parseInt(parts[0]) || !parseInt(parts[1])) {
    showToast('Please use the format YYYY-YYYY, e.g. 2022-2026', 'error');
    return;
  }
  var s = parseInt(parts[0]), e = parseInt(parts[1]);
  apiPost('batches', { batch_id: raw, start_year: s, end_year: e })
  .then(function(r) {
    if (r.ok) { showToast('Batch added!'); loadBatches(); document.getElementById('batch-input').value=''; }
    else showToast(r.d.message || 'Error', 'error');
  });
}

// ═══ SESSIONS ═══
function loadSessions() {
  loadTable('sessions','tbl-session','cnt-session',renderSession);
}
function addSession() {
  var name = document.getElementById('sess-name').value.trim();
  var s = document.getElementById('sess-start').value;
  var e = document.getElementById('sess-end').value;
  if (!name) { showToast('Session name is required!', 'error'); return; }
  apiPost('sessions', { session_name: name, start_date: s, end_date: e })
  .then(function(r) {
    if (r.ok) { showToast('Session added!'); loadSessions(); }
    else showToast(r.d.message || 'Error', 'error');
  });
}

// ═══ FEE SCHEDULE ═══
function populateFeeDropdowns() {
  apiGet('programs').then(function(list) {
    var sel = document.getElementById('fee-program');
    sel.innerHTML = '<option value="">-- Select Program --</option>';
    (list || []).forEach(function(p) {
      sel.innerHTML += '<option value="' + p._id + '">' + p.program_name + '</option>';
    });
  });
  apiGet('sessions').then(function(list) {
    var sel = document.getElementById('fee-session');
    sel.innerHTML = '<option value="">-- Select Session --</option>';
    (list || []).forEach(function(s) {
      sel.innerHTML += '<option value="' + s._id + '">' + s.session_name + '</option>';
    });
  });
}

function loadFeeSchedule() {
  loadTable('feeSchedules','tbl-fee','cnt-fee',renderFee);
}

function addFeeSchedule() {
  var amount = document.getElementById('fee-amount').value;
  var inst   = document.getElementById('fee-inst').value.trim();
  var sem    = document.getElementById('fee-sem').value.trim();
  var date   = document.getElementById('fee-date').value;
  var prog   = document.getElementById('fee-program').value;
  var sess   = document.getElementById('fee-session').value;
  if (!amount || !inst || !sem || !prog || !sess) { showToast('Please fill all fields!', 'error'); return; }
  apiPost('feeSchedules', { amount: parseFloat(amount), installment_no: inst, semester: sem, last_date: date, program: prog, session: sess })
  .then(function(r) {
    if (r.ok) { showToast('Fee schedule added!'); loadFeeSchedule(); }
    else showToast(r.d.message || 'Error', 'error');
  });
}

// ═══════════════════════
// RENDER FUNCTIONS
// ═══════════════════════
function badge(s) {
  if (!s) return '<span class="badge b-gray">—</span>';
  var v = s.toLowerCase();
  var cls = 'b-gray';
  if (v==='present'||v==='enrolled'||v==='paid'||v==='completed'||v==='approved') cls='b-green';
  else if (v==='absent'||v==='not enrolled'||v==='unpaid'||v==='rejected') cls='b-red';
  else if (v==='pending') cls='b-orange';
  else if (v==='student') cls='b-blue';
  else if (v==='teacher') cls='b-green';
  else if (v==='parent')  cls='b-red';
  return '<span class="badge ' + cls + '">' + s + '</span>';
}

function renderAdvisor(r, i) {
  return '<tr><td>' + (i+1) + '</td><td><code>' + (r.advisor_id||'—') + '</code></td><td>' + (r.name||'—') + '</td><td>' + (r.assigned_batch||'—') + '</td><td>' + (r.assigned_program||'—') + '</td><td>' + (r.section||'—') + '</td><td><button class="btn btn-outline btn-sm" onclick="openEditModal(\'advisors\',\'' + r._id + '\',\'advisor\')">Edit</button> <button class="btn btn-danger btn-sm" onclick="deleteRecord(\'advisors\',\'' + r._id + '\',\'advisor\')">Del</button></td></tr>';
}

function renderStudent(r, i) {
  return '<tr><td>' + (i+1) + '</td><td><strong>' + (r.reg_no||'—') + '</strong></td><td>' + (r.username||'—') + '</td><td>' + (r.batch||'—') + '</td><td>' + (r.program||'—') + '</td><td>' + (r.section||'—') + '</td><td>' + (r.contact_no||'—') + '</td><td><button class="btn btn-outline btn-sm" onclick="openEditModal(\'students\',\'' + r._id + '\',\'student\')">Edit</button> <button class="btn btn-danger btn-sm" onclick="deleteRecord(\'students\',\'' + r._id + '\',\'student\')">Del</button></td></tr>';
}

function renderTeacher(r, i) {
  return '<tr><td>' + (i+1) + '</td><td><code>' + (r.f_id||'—') + '</code></td><td>' + (r.username||'—') + '</td><td>' + (r.designation||'—') + '</td><td>' + (r.department||'—') + '</td><td><button class="btn btn-outline btn-sm" onclick="openEditModal(\'teachers\',\'' + r._id + '\',\'teacher\')">Edit</button> <button class="btn btn-danger btn-sm" onclick="deleteRecord(\'teachers\',\'' + r._id + '\',\'teacher\')">Del</button></td></tr>';
}

function renderParent(r, i) {
  return '<tr><td>' + (i+1) + '</td><td>' + (r.cnic||'—') + '</td><td>' + (r.username||'—') + '</td><td>' + (r.contact_no||'—') + '</td><td>' + (r.address||'—') + '</td><td><button class="btn btn-outline btn-sm" onclick="openEditModal(\'parents\',\'' + r._id + '\',\'parent\')">Edit</button> <button class="btn btn-danger btn-sm" onclick="deleteRecord(\'parents\',\'' + r._id + '\',\'parent\')">Del</button></td></tr>';
}

function renderProgram(r, i) {
  return '<tr><td>' + (i+1) + '</td><td><strong>' + (r.program_name||'—') + '</strong></td><td>' + (r.department_name||'—') + '</td><td><button class="btn btn-outline btn-sm" onclick="openEditModal(\'programs\',\'' + r._id + '\',\'program\')">Edit</button> <button class="btn btn-danger btn-sm" onclick="deleteRecord(\'programs\',\'' + r._id + '\',\'program\')">Del</button></td></tr>';
}

function renderBatch(r, i) {
  return '<tr><td>' + (i+1) + '</td><td><strong>' + (r.start_year||'—') + '</strong></td><td>' + (r.end_year||'—') + '</td><td><button class="btn btn-outline btn-sm" onclick="openEditModal(\'batches\',\'' + r._id + '\',\'batch\')">Edit</button> <button class="btn btn-danger btn-sm" onclick="deleteRecord(\'batches\',\'' + r._id + '\',\'batch\')">Del</button></td></tr>';
}

function renderSession(r, i) {
  return '<tr><td>' + (i+1) + '</td><td><strong>' + (r.session_name||'—') + '</strong></td><td>' + (r.start_date ? r.start_date.split('T')[0] : '—') + '</td><td>' + (r.end_date ? r.end_date.split('T')[0] : '—') + '</td><td><button class="btn btn-outline btn-sm" onclick="openEditModal(\'sessions\',\'' + r._id + '\',\'session\')">Edit</button> <button class="btn btn-danger btn-sm" onclick="deleteRecord(\'sessions\',\'' + r._id + '\',\'session\')">Del</button></td></tr>';
}

function renderCourse(r, i) {
  return '<tr><td>' + (i+1) + '</td><td><code>' + (r.course_code||'—') + '</code></td><td>' + (r.course_title||'—') + '</td><td>' + (r.credit_hrs||'—') + '</td><td>' + (r.program ? (r.program.program_name||r.program) : '—') + '</td><td><button class="btn btn-outline btn-sm" onclick="openEditModal(\'courses\',\'' + r._id + '\',\'course\')">Edit</button> <button class="btn btn-danger btn-sm" onclick="deleteRecord(\'courses\',\'' + r._id + '\',\'course\')">Del</button></td></tr>';
}

function renderTimetable(r, i) {
  var time = (r.start_time||'—') + ' – ' + (r.end_time||'—');
  return '<tr><td>' + (i+1) + '</td><td>' + (r.semester||'—') + '</td><td>' + (r.section||'—') + '</td><td>' + (r.day_of_week||'—') + '</td><td>' + (r.subject||'—') + '</td><td>' + (r.teacher||'—') + '</td><td>' + (r.room||'—') + '</td><td>' + time + '</td><td><button class="btn btn-outline btn-sm" onclick="openEditModal(\'timetable\',\'' + r._id + '\',\'timetable\')">Edit</button> <button class="btn btn-danger btn-sm" onclick="deleteRecord(\'timetable\',\'' + r._id + '\',\'timetable\')">Del</button></td></tr>';
}

function renderAllocation(r, i) {
  return '<tr><td>' + (i+1) + '</td><td>' + (r.batch||'—') + '</td><td>' + (r.section||'—') + '</td><td>' + (r.teacher_name||'—') + '</td><td>' + (r.subject||'—') + '</td><td>' + (r.program||'—') + '</td><td>' + (r.session||'—') + '</td><td><button class="btn btn-outline btn-sm" onclick="openEditModal(\'allocation\',\'' + r._id + '\',\'allocation\')">Edit</button> <button class="btn btn-danger btn-sm" onclick="deleteRecord(\'allocation\',\'' + r._id + '\',\'allocation\')">Del</button></td></tr>';
}

function renderEnrollment(r, i) {
  return '<tr><td>' + (i+1) + '</td><td>' + (r.reg_no||'—') + '</td><td>' + (r.name||'—') + '</td><td>' + (r.courses||'—') + '</td><td>' + (r.section||'—') + '</td><td>' + (r.batch||'—') + '</td><td>' + badge(r.status) + '</td><td><button class="btn btn-outline btn-sm" onclick="openEditModal(\'enrollments\',\'' + r._id + '\',\'enrollment\')">Edit</button> <button class="btn btn-danger btn-sm" onclick="deleteRecord(\'enrollments\',\'' + r._id + '\',\'enrollment\')">Del</button></td></tr>';
}

function renderAttendance(r, i) {
  var reg     = r.reg_no || (r.student ? (r.student.reg_no||'—') : '—');
  var student = r.student_name || (r.student ? (r.student.username||'—') : '—');
  var teacher = r.teacher_name || '—';
  var course  = r.subject_name || (r.course ? (r.course.course_title||'—') : '—');
  var date    = r.date ? new Date(r.date).toLocaleDateString() : '—';
  return '<tr><td>' + (i+1) + '</td><td>' + reg + '</td><td>' + student + '</td><td>' + teacher + '</td><td>' + course + '</td><td>' + date + '</td><td>' + badge(r.status) + '</td><td><button class="btn btn-outline btn-sm" onclick="openEditModal(\'attendance\',\'' + r._id + '\',\'attendance\')">Edit</button> <button class="btn btn-danger btn-sm" onclick="deleteRecord(\'attendance\',\'' + r._id + '\',\'attendance\')">Del</button></td></tr>';
}

function renderResult(r, i) {
  return '<tr><td>' + (i+1) + '</td><td>' + (r.reg_no||'—') + '</td><td>' + (r.name||'—') + '</td><td>' + (r.section||'—') + '</td><td>' + (r.program||'—') + '</td><td>' + (r.course_name||'—') + '</td><td><span class="badge b-blue">' + (r.grade||'—') + '</span></td><td>' + (r.gpa!==undefined && r.gpa!==null ? r.gpa : '—') + '</td><td>' + (r.cgpa!==undefined && r.cgpa!==null ? r.cgpa : '—') + '</td><td><button class="btn btn-outline btn-sm" onclick="openEditModal(\'results\',\'' + r._id + '\',\'result\')">Edit</button> <button class="btn btn-danger btn-sm" onclick="deleteRecord(\'results\',\'' + r._id + '\',\'result\')">Del</button></td></tr>';
}

function renderFee(r, i) {
  var prog = r.program ? (r.program.program_name||'—') : '—';
  var date = r.last_date ? new Date(r.last_date).toLocaleDateString() : '—';
  return '<tr><td>' + (i+1) + '</td><td>' + (r.semester||'—') + '</td><td>' + (r.installment_no||'—') + '</td><td><strong>Rs. ' + (r.amount||0).toLocaleString() + '</strong></td><td>' + date + '</td><td>' + prog + '</td><td><button class="btn btn-outline btn-sm" onclick="openEditModal(\'feeSchedules\',\'' + r._id + '\',\'fee\')">Edit</button> <button class="btn btn-danger btn-sm" onclick="deleteRecord(\'feeSchedules\',\'' + r._id + '\',\'fee\')">Del</button></td></tr>';
}

function renderFeeSubmission(r, i) {
  return '<tr><td>' + (i+1) + '</td><td>' + (r.reg_no||'—') + '</td><td>' + (r.username||'—') + '</td><td><strong>Rs. ' + (r.amount||0).toLocaleString() + '</strong></td><td>' + (r.submission_date||'—') + '</td><td>' + (r.batch||'—') + '</td><td>' + (r.section||'—') + '</td><td>' + badge(r.status) + '</td><td><button class="btn btn-outline btn-sm" onclick="openEditModal(\'feeSubmissions\',\'' + r._id + '\',\'fee-submission\')">Edit</button> <button class="btn btn-danger btn-sm" onclick="deleteRecord(\'feeSubmissions\',\'' + r._id + '\',\'fee-submission\')">Del</button></td></tr>';
}

// Template download helper
function dlTemplate(type) {
  var templates = {
    advisor: 'Columns: F_id | reg_no | session\nExample:\nNU-CS1 | 222-NUN-0040 | 2026'
  };
  showToast('Template format: ' + (templates[type] || 'Download the Excel template from the website'), 'info');
}

// ═══ PAGE LOAD ═══
document.addEventListener('DOMContentLoaded', function() {
  var user = getUser();
  if (!user) { window.location.href = 'index.html'; return; }
  if (user.role !== 'admin') {
    // Redirect based on role
    if (user.is_advisor) window.location.href = 'advisor-portal.html';
    else if (user.role === 'teacher') window.location.href = 'teacher-portal.html';
    else if (user.role === 'student') window.location.href = 'student-portal.html';
    else if (user.role === 'parent')  window.location.href = 'parent-portal.html';
    return;
  }

  var name = user.username || user.email || 'Admin';
  var init = name.charAt(0).toUpperCase();
  document.getElementById('sb-av').textContent    = init;
  document.getElementById('sb-name').textContent  = name.toUpperCase();
  document.getElementById('t-av').textContent     = init;
  document.getElementById('t-uname').textContent  = name;

  loadDashboard();
});
