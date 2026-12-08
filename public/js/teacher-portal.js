var API = '/api';
var AUTH = null;
var TEACHER_ID = null;   // Teacher collection _id (used by teacher-fetch routes)
var TEACHER_DATA = null;

function getUser() { try { return JSON.parse(localStorage.getItem('authUser')||'null'); } catch(e){ return null; } }
function doLogout() { localStorage.removeItem('authUser'); window.location.href = 'index.html'; }

function toast(msg, type) {
  var t = document.getElementById('toast');
  t.textContent = msg; t.className = type||'success'; t.style.display = 'block';
  setTimeout(function(){ t.style.display='none'; }, 3000);
}

function toggleSidebar(force) {
  var sb = document.querySelector('.sidebar');
  var ov = document.getElementById('sidebar-overlay');
  var open = (typeof force === 'boolean') ? force : !sb.classList.contains('open');
  sb.classList.toggle('open', open);
  ov.classList.toggle('active', open);
}

function showScreen(name) {
  document.querySelectorAll('.screen').forEach(function(s){ s.classList.remove('active'); });
  document.querySelectorAll('.nav-item').forEach(function(n){ n.classList.remove('active'); });
  var sc = document.getElementById('screen-'+name);
  if (sc) sc.classList.add('active');
  var ni = document.querySelector('[onclick="showScreen(\''+name+'\')"]');
  if (ni) ni.classList.add('active');
  var titles = {home:'Home', meetings:'Meeting Schedule', complaints:'Submit Complaint', profile:'My Profile'};
  document.getElementById('topbar-title').textContent = titles[name]||name;
  if (window.innerWidth <= 1024) toggleSidebar(false);
  if (name==='home') loadHomeFeed();
  if (name==='meetings') { loadMeetings(); populateCfRecipients(); }
  if (name==='complaints') { loadComplaints(); populateCfRecipients(); }
}

function badge(s) {
  if (!s) return '<span class="badge b-blue">—</span>';
  var l = s.toLowerCase();
  var c = 'b-blue';
  if (l==='present'||l==='paid'||l==='approved'||l==='completed') c='b-green';
  else if (l==='pending') c='b-orange';
  else if (l==='absent'||l==='unpaid'||l==='rejected') c='b-red';
  return '<span class="badge '+c+'">'+s+'</span>';
}

// ══════════════════════════════════════
// DIRECTORY: resolve sender names (Advisor/Teacher, Student, or Parent)
// ══════════════════════════════════════
var TEACHERS_MAP = {};          // Teacher._id -> {username, designation}
var TEACHERS_BY_USER_MAP = {};  // User._id   -> {username, designation}
var STUDENTS_MAP = {};          // Student._id -> {username, program, section, reg_no}
var PARENTS_BY_USER_MAP = {};   // User._id   -> {username, contact_no}
var DIRECTORY_LOADED = false;

function ensureDirectoryLoaded() {
  if (DIRECTORY_LOADED) return Promise.resolve();
  return Promise.all([
    fetch(API+'/teachers/all').then(function(r){ return r.json(); }).catch(function(){ return []; }),
    fetch(API+'/students/all').then(function(r){ return r.json(); }).catch(function(){ return []; }),
    fetch(API+'/parents/all').then(function(r){ return r.json(); }).catch(function(){ return []; })
  ]).then(function(res){
    (Array.isArray(res[0])?res[0]:[]).forEach(function(t){
      var info = { username: t.username || (t.user && t.user.username) || 'Advisor', designation: t.designation || 'Lecturer' };
      TEACHERS_MAP[t._id] = info;
      if (t.user && t.user._id) TEACHERS_BY_USER_MAP[t.user._id] = info;
    });
    (Array.isArray(res[1])?res[1]:[]).forEach(function(s){
      STUDENTS_MAP[s._id] = { username: s.username || 'Student', program: s.program, section: s.section, reg_no: s.reg_no };
    });
    (Array.isArray(res[2])?res[2]:[]).forEach(function(p){
      if (p.user && p.user._id) PARENTS_BY_USER_MAP[p.user._id] = { username: p.username || 'Parent', contact_no: p.contact_no };
    });
    DIRECTORY_LOADED = true;
  }).catch(function(){ DIRECTORY_LOADED = true; });
}

function resolveSender(senderId, senderRole, resolvedName, resolvedDesignation, studentId) {
  if (senderRole === 'Teacher' || senderRole === 'Advisor') {
    var t = TEACHERS_MAP[senderId] || TEACHERS_BY_USER_MAP[senderId] || {};
    var label = senderRole === 'Advisor' ? 'Advisor' : 'Teacher';
    var name = resolvedName || t.username || label;
    var designation = resolvedDesignation || t.designation;
    return { name: name, role: label + (designation ? ' — ' + designation : '') };
  }
  if (senderRole === 'Student') {
    var s = STUDENTS_MAP[senderId] || {};
    var bits = [];
    if (s.program) bits.push(s.program);
    if (s.section) bits.push('Sec ' + s.section);
    return { name: s.username || 'Student', role: 'Student' + (bits.length ? ' — ' + bits.join(', ') : '') + (s.reg_no ? ' · ' + s.reg_no : '') };
  }
  if (senderRole === 'Parent') {
    // 🔥 FIX: Pehle sirf phone number dikhta tha ("Parent — 0300..."), student
    // ka naam/section kahin nahi tha. Ab Advisor portal ki tarah ye pura
    // "Parent of [Student], Section: X" dikhata hai — studentId se resolve
    // karke, jo Meeting/Complaint document mein hamesha attached hoti hai.
    var p = PARENTS_BY_USER_MAP[senderId] || {};
    var stuKey = (studentId && typeof studentId === 'object') ? studentId._id : studentId;
    var stu = STUDENTS_MAP[stuKey] || {};
    var childBits = [];
    if (stu.username) childBits.push('Parent of ' + stu.username);
    if (stu.section) childBits.push('Section: ' + stu.section);
    var roleLine = childBits.length ? childBits.join(' · ') : ('Parent' + (p.contact_no ? ' — ' + p.contact_no : ''));
    return { name: p.username || 'Parent', role: roleLine };
  }
  return { name: senderRole || 'Unknown', role: senderRole || '—' };
}

// ══════════════════════════════════════
// HOME: OVERVIEW MATRIX + UPDATES FEED
// ══════════════════════════════════════
var FEED_MEETINGS = [];
var FEED_COMPLAINTS = [];

function loadHomeFeed() {
  var list = document.getElementById('feed-list');
  if (!TEACHER_ID) { list.innerHTML = '<p class="no-data" style="text-align:center;">Faculty profile not found</p>'; return; }
  list.innerHTML = '<p class="no-data" style="text-align:center;">Loading...</p>';

  Promise.all([
    ensureDirectoryLoaded(),
    fetch(API+'/meetings/teacher-fetch/'+TEACHER_ID).then(function(r){ return r.json(); }).catch(function(){ return []; }),
    fetch(API+'/complaints/teacher-fetch/'+TEACHER_ID).then(function(r){ return r.json(); }).catch(function(){ return []; })
  ]).then(function(res){
    FEED_MEETINGS = Array.isArray(res[1]) ? res[1] : [];
    FEED_COMPLAINTS = Array.isArray(res[2]) ? res[2] : [];
    renderMatrix();
    renderFeed();
  });
}

function renderMatrix() {
  var all = FEED_MEETINGS.concat(FEED_COMPLAINTS);
  var unread = all.filter(function(r){ return !r.isRead; }).length;
  var pending = all.filter(function(r){ return (r.status||'Pending') === 'Pending'; }).length;
  var approved = all.filter(function(r){ return r.status === 'Approved' || r.status === 'Resolved'; }).length;
  document.getElementById('mx-unread').textContent = unread;
  document.getElementById('mx-pending').textContent = pending;
  document.getElementById('mx-approved').textContent = approved;
}

function statusTagClass(s) {
  var l = (s||'Pending').toLowerCase();
  if (l==='approved') return 'ft-approved';
  if (l==='rejected') return 'ft-rejected';
  if (l==='resolved') return 'ft-resolved';
  return 'ft-pending';
}

function renderFeed() {
  var list = document.getElementById('feed-list');
  var items = [];
  FEED_MEETINGS.forEach(function(r){ items.push({ type:'meeting', data:r, at: r.createdAt || 0 }); });
  FEED_COMPLAINTS.forEach(function(r){ items.push({ type:'complaint', data:r, at: r.createdAt || 0 }); });
  items.sort(function(a,b){ return new Date(b.at) - new Date(a.at); });

  document.getElementById('feed-count').textContent = items.length + ' Total';

  if (!items.length) { list.innerHTML = '<p class="no-data" style="text-align:center;">No updates yet</p>'; return; }

  list.innerHTML = items.map(function(it){
    var r = it.data;
    var sender = resolveSender(r.senderId, r.senderRole, r.senderName, r.senderDesignation, r.studentId);
    var unreadCls = !r.isRead ? ' unread' : '';
    var boltHtml = !r.isRead ? '<div class="feed-bolt"><svg viewBox="0 0 24 24"><polygon points="13 2 3 14 12 14 11 22 21 10 12 10 13 2"/></svg></div>' : '';
    var tagIcon = it.type==='meeting'
      ? '<svg viewBox="0 0 24 24" stroke-width="2" fill="none"><rect x="3" y="4" width="18" height="18" rx="2"/><line x1="16" y1="2" x2="16" y2="6"/><line x1="8" y1="2" x2="8" y2="6"/><line x1="3" y1="10" x2="21" y2="10"/></svg>'
      : '<svg viewBox="0 0 24 24" stroke-width="2" fill="none"><path d="M21 15a2 2 0 01-2 2H7l-4 4V5a2 2 0 012-2h14a2 2 0 012 2z"/></svg>';
    var tagCls = it.type==='meeting' ? 'ft-meeting' : 'ft-complaint';
    var tagLabel = (it.type==='meeting' ? 'MEETING · ' : 'COMPLAINT · ') + (r.senderRole || '').toUpperCase();

    var replyText = it.type==='meeting' ? r.teacher_reply : null;
    var replyHtml = replyText ? '<div class="feed-reply"><svg viewBox="0 0 24 24" stroke-width="2" fill="none"><polyline points="9 10 4 15 9 20"/><path d="M20 4v7a4 4 0 01-4 4H4"/></svg>' + replyText + '</div>' : '';

    var dateStr = it.type==='meeting' ? (r.meetingDate||'—') : (r.complaintDate||'—');
    var timeStr = it.type==='meeting' ? (r.startTime||'') : '';

    var onclick = it.type==='meeting' ? "openMeetingDossier('"+r._id+"')" : "openComplaintDossier('"+r._id+"')";

    return '<div class="feed-card'+unreadCls+'" onclick="'+onclick+'">' + boltHtml +
      '<div class="feed-tags">' +
        '<span class="feed-tag ' + tagCls + '">' + tagIcon + ' ' + tagLabel + '</span>' +
        (it.type==='meeting' ? '<span class="feed-tag ' + statusTagClass(r.status) + '">' + (r.status||'Pending') + '</span>' : '') +
      '</div>' +
      '<div class="feed-desc">' + sender.name + ': ' + (r.description||'—') + '</div>' +
      replyHtml +
      '<div class="feed-meta">' +
        '<span><svg viewBox="0 0 24 24" stroke-width="2"><rect x="3" y="4" width="18" height="18" rx="2"/><line x1="16" y1="2" x2="16" y2="6"/><line x1="8" y1="2" x2="8" y2="6"/><line x1="3" y1="10" x2="21" y2="10"/></svg>' + dateStr + '</span>' +
        (timeStr ? '<span><svg viewBox="0 0 24 24" stroke-width="2"><circle cx="12" cy="12" r="10"/><polyline points="12 6 12 12 16 14"/></svg>' + timeStr + '</span>' : '') +
      '</div>' +
    '</div>';
  }).join('');
}

// ══════════════════════════════════════
// MEETING DOSSIER MODAL — Accept / Reject
// ══════════════════════════════════════
var MD_MEETING = null;
var MD_DECISION = null;

function openMeetingDossier(id) {
  var m = FEED_MEETINGS.find(function(r){ return r._id === id; });
  if (!m) return;
  MD_MEETING = m;
  MD_DECISION = null;

  var sender = resolveSender(m.senderId, m.senderRole, m.senderName, m.senderDesignation, m.studentId);
  document.getElementById('md-av').textContent = sender.name.charAt(0).toUpperCase();
  document.getElementById('md-advisor-name').textContent = sender.name;
  document.getElementById('md-advisor-role').textContent = sender.role;
  document.getElementById('md-section-label').textContent = 'Requested By (' + (m.senderRole || '—') + ')';

  document.getElementById('md-subtitle').textContent = m.description || '—';
  document.getElementById('md-desc').textContent = m.description || '—';
  document.getElementById('md-date').textContent = m.meetingDate || '—';
  document.getElementById('md-time').textContent = m.startTime || '—';
  document.getElementById('md-slot').textContent = m.slotTime || '15 Mins';

  var chip = document.getElementById('md-status-chip');
  chip.textContent = '● ' + (m.status || 'Pending').toUpperCase();

  var decisionArea = document.getElementById('md-decision-area');
  var alreadyArea = document.getElementById('md-already-area');
  document.getElementById('md-btn-accept').classList.remove('selected');
  document.getElementById('md-btn-reject').classList.remove('selected');
  document.getElementById('md-remarks').value = '';

  // Jo teacher ne khud ye meeting kisi ko bheji hai (senderId === TEACHER_ID),
  // usko apni bheji hui request par accept/reject ka option nahi milna chahiye —
  // sirf jis ko meeting beji gayi hai wahi decide karega.
  var isSelfSent = (m.senderId === TEACHER_ID);

  if (isSelfSent && (m.status === 'Approved' || m.status === 'Rejected')) {
    // 🔥 FIX: Pehle isSelfSent hote hi hamesha "Waiting for recipient" dikhta
    // tha, chahe recipient ne already Approve/Reject kar diya ho. Ab status
    // check karke recipient ka actual jawab (remark ke saath) dikhata hai.
    decisionArea.style.display = 'none';
    alreadyArea.style.display = 'block';
    var recipientReply = m.teacher_reply || m.parent_reply || m.student_reply;
    alreadyArea.innerHTML = '<div class="md-already">Your request was <strong>' + m.status.toLowerCase() + '</strong>' + (recipientReply ? (' with remark: “' + recipientReply + '”') : '') + '.</div>';
  } else if (isSelfSent) {
    decisionArea.style.display = 'none';
    alreadyArea.style.display = 'block';
    alreadyArea.innerHTML = '<div class="md-already">Waiting for the recipient to respond to this request.</div>';
  } else if (m.status === 'Approved' || m.status === 'Rejected') {
    decisionArea.style.display = 'none';
    alreadyArea.style.display = 'block';
    alreadyArea.innerHTML = '<div class="md-already">You already <strong>' + m.status.toLowerCase() + '</strong> this meeting request' + (m.teacher_reply ? (' with remark: “' + m.teacher_reply + '”') : '') + '.</div>';
  } else {
    decisionArea.style.display = 'block';
    alreadyArea.style.display = 'none';
  }

  document.getElementById('md-overlay').classList.add('active');

  if (!m.isRead) {
    fetch(API+'/meetings/'+m._id+'/read', { method:'PUT' }).then(function(){
      m.isRead = true;
      renderMatrix();
      renderFeed();
    }).catch(function(){});
  }
}

function closeMd() {
  document.getElementById('md-overlay').classList.remove('active');
  MD_MEETING = null;
  MD_DECISION = null;
}

function mdSelect(decision) {
  MD_DECISION = decision;
  document.getElementById('md-btn-accept').classList.toggle('selected', decision==='Approved');
  document.getElementById('md-btn-reject').classList.toggle('selected', decision==='Rejected');
}

function submitMdDecision() {
  if (!MD_MEETING) return;
  if (!MD_DECISION) { toast('Please select Accept or Reject!','error'); return; }
  var remarks = document.getElementById('md-remarks').value.trim();
  var btn = document.getElementById('md-submit-btn');
  btn.disabled = true;

  fetch(API+'/meetings/reply', {
    method:'POST', headers:{'Content-Type':'application/json'},
    body: JSON.stringify({ meetingId: MD_MEETING._id, status: MD_DECISION, teacherReply: remarks || (MD_DECISION==='Approved' ? 'Accepted' : 'Rejected') })
  }).then(function(){
    toast('Decision submitted!','success');
    closeMd();
    loadHomeFeed();
  }).catch(function(){
    toast('Failed to submit decision','error');
  }).finally(function(){ btn.disabled = false; });
}

// ══════════════════════════════════════
// COMPLAINT DOSSIER MODAL (view-only)
// ══════════════════════════════════════
function openComplaintDossier(id) {
  var c = FEED_COMPLAINTS.find(function(r){ return r._id === id; });
  if (!c) return;

  // Teacher-fetch merges both received complaints AND complaints the teacher
  // sent to an advisor. Without checking direction, resolveSender(senderId)
  // would resolve to the teacher's own profile for a self-sent complaint —
  // same bug pattern already fixed in the student/advisor dossiers.
  var isSelfSent = (c.senderId === TEACHER_ID);
  var sectionLabel = document.getElementById('cd-section-label');
  var sender;

  if (isSelfSent) {
    sectionLabel.textContent = 'Complaint Sent To (Advisor)';
    var t = TEACHERS_BY_USER_MAP[c.receiverId] || TEACHERS_MAP[c.receiverId] || {};
    var designation = t.designation;
    sender = { name: t.username || 'Advisor', role: 'Advisor' + (designation ? ' — ' + designation : '') };
  } else {
    sender = resolveSender(c.senderId, c.senderRole, c.senderName, c.senderDesignation, c.studentId);
    var roleLabel = (c.senderRole === 'Teacher' || c.senderRole === 'Advisor') ? (c.senderRole === 'Advisor' ? 'Advisor' : 'Teacher') : (c.senderRole || '—');
    sectionLabel.textContent = 'Complaint Filed By (' + roleLabel + ')';
  }

  document.getElementById('cd-av').textContent = sender.name.charAt(0).toUpperCase();
  document.getElementById('cd-sender-name').textContent = sender.name;
  document.getElementById('cd-sender-role').textContent = sender.role;

  document.getElementById('cd-subtitle').textContent = c.description || '—';
  document.getElementById('cd-category').textContent = c.category || '—';
  document.getElementById('cd-desc').textContent = c.description || '—';
  document.getElementById('cd-date').textContent = c.complaintDate || '—';

  document.getElementById('cd-overlay').classList.add('active');

  if (!c.isRead) {
    fetch(API+'/complaints/'+c._id+'/read', { method:'PUT' }).then(function(){
      c.isRead = true;
      renderMatrix();
      renderFeed();
    }).catch(function(){});
  }
}

function closeCd() {
  document.getElementById('cd-overlay').classList.remove('active');
}

// ══════════════════════════════════════
// SCHEDULE MEETING FORM (Teacher -> another Teacher/Advisor)
// ══════════════════════════════════════
function updateMsRecipientDisplay() {
  var sel = document.getElementById('ms-recipient');
  var el = document.getElementById('ms-recipient-display');
  if (sel.value !== '') { el.textContent = sel.options[sel.selectedIndex].text; el.classList.remove('placeholder'); }
  else { el.textContent = 'Select Advisor'; el.classList.add('placeholder'); }
}

function updateMsDate() {
  var val = document.getElementById('ms-date-input').value;
  var el = document.getElementById('ms-date-display');
  if (val) {
    var d = new Date(val + 'T00:00:00');
    var months = ['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'];
    el.textContent = d.getDate() + ' ' + months[d.getMonth()] + ' ' + d.getFullYear();
    el.classList.remove('placeholder');
  } else {
    el.textContent = 'Select Target Date Window';
    el.classList.add('placeholder');
  }
}

function updateMsTime() {
  var val = document.getElementById('ms-time-input').value;
  var el = document.getElementById('ms-time-display');
  if (!val) { el.textContent = 'Select'; el.classList.add('placeholder'); return; }
  var h = parseInt(val.split(':')[0]);
  var m = val.split(':')[1];
  var ampm = h >= 12 ? 'PM' : 'AM';
  var h12 = h % 12 || 12;
  el.textContent = h12 + ':' + m + ' ' + ampm;
  el.classList.remove('placeholder');
}

function submitTeacherMeeting() {
  var recSel = document.getElementById('ms-recipient');
  var agenda = document.getElementById('ms-agenda').value.trim();
  var date = document.getElementById('ms-date-input').value;
  var time = document.getElementById('ms-time-input').value;
  var timeDisp = document.getElementById('ms-time-display').textContent;
  var btn = document.getElementById('ms-submit-btn');

  if (recSel.value === '') { toast('Please select an advisor first', 'error'); return; }
  if (!agenda) { toast('Please write the meeting agenda!', 'error'); return; }
  if (!date)   { toast('Please select a meeting date!', 'error'); return; }
  if (!time)   { toast('Please select a start time!', 'error'); return; }
  if (!TEACHER_ID) { toast('Faculty profile could not be found', 'error'); return; }

  var recipient = CF_RECIPIENTS[recSel.value];
  if (!recipient) { toast('Recipient data not found', 'error'); return; }

  btn.disabled = true;
  fetch(API + '/meetings', {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      senderId: TEACHER_ID, senderRole: 'Teacher',
      receiverId: recipient.userId, receiverRole: 'Teacher',
      description: agenda, meetingDate: date, startTime: timeDisp,
      slotTime: '15 Mins'
    })
  }).then(function(r) { return r.json().then(function(d) { return { ok: r.ok, d: d }; }); })
  .then(function(res) {
    btn.disabled = false;
    if (res.ok) {
      toast('Meeting request sent!', 'success');
      document.getElementById('ms-agenda').value = '';
      document.getElementById('ms-date-input').value = ''; updateMsDate();
      document.getElementById('ms-time-input').value = ''; updateMsTime();
      loadMeetings();
    } else {
      toast(res.d.message || 'Failed to send request', 'error');
    }
  }).catch(function() { toast('Server error', 'error'); btn.disabled = false; });
}

// ══════════════════════════════════════
// SUBMIT COMPLAINT FORM (Teacher -> another Teacher/Advisor)
// ══════════════════════════════════════
var CF_RECIPIENTS = [];
var ADVISOR_TEACHER_IDS = null; // Set of Teacher._id values that are actual Advisors

function ensureAdvisorIds() {
  if (ADVISOR_TEACHER_IDS) return Promise.resolve(ADVISOR_TEACHER_IDS);
  return fetch(API+'/advisors/all').then(function(r){ return r.json(); }).then(function(list){
    ADVISOR_TEACHER_IDS = {};
    (Array.isArray(list) ? list : []).forEach(function(a){
      var tid = (a.teacher && typeof a.teacher === 'object') ? a.teacher._id : a.teacher;
      if (tid) ADVISOR_TEACHER_IDS[tid] = true;
    });
    return ADVISOR_TEACHER_IDS;
  }).catch(function(){ ADVISOR_TEACHER_IDS = {}; return ADVISOR_TEACHER_IDS; });
}

function populateCfRecipients() {
  return Promise.all([ensureDirectoryLoaded(), ensureAdvisorIds()]).then(function(){
    // Teacher can ONLY message an Advisor — not a plain Teacher, Student, or Parent.
    CF_RECIPIENTS = Object.keys(TEACHERS_MAP).filter(function(tid){
      return ADVISOR_TEACHER_IDS[tid];
    }).map(function(tid){
      var t = TEACHERS_MAP[tid];
      var userId = null;
      for (var uid in TEACHERS_BY_USER_MAP) { if (TEACHERS_BY_USER_MAP[uid] === t) { userId = uid; break; } }
      return { teacherId: tid, userId: userId, username: t.username, designation: t.designation };
    }).filter(function(t){ return t.userId; });

    var optionsHtml = CF_RECIPIENTS.length
      ? '<option value="">— Select Advisor —</option>' + CF_RECIPIENTS.map(function(t, i){
          return '<option value="'+i+'">'+t.username+' (Advisor)</option>';
        }).join('')
      : '<option value="">No advisors found</option>';

    var sel = document.getElementById('cf-recipient');
    if (sel) sel.innerHTML = optionsHtml;
    var msSel = document.getElementById('ms-recipient');
    if (msSel) msSel.innerHTML = optionsHtml;
  });
}

function updateCfRecipientDisplay() {
  var sel = document.getElementById('cf-recipient');
  var el = document.getElementById('cf-recipient-display');
  if (sel.value !== '') { el.textContent = sel.options[sel.selectedIndex].text; el.classList.remove('placeholder'); }
  else { el.textContent = 'Select Advisor'; el.classList.add('placeholder'); }
}

function updateCfCatDisplay() {
  var sel = document.getElementById('cf-category');
  document.getElementById('cf-cat-display').textContent = sel.value;
}

function updateCfDate() {
  var val = document.getElementById('cf-date-input').value;
  var el = document.getElementById('cf-date-display');
  if (val) {
    var d = new Date(val + 'T00:00:00');
    var months = ['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'];
    el.textContent = d.getDate() + ' ' + months[d.getMonth()] + ' ' + d.getFullYear();
    el.classList.remove('placeholder');
  } else {
    el.textContent = 'Choose Timeline Frame';
    el.classList.add('placeholder');
  }
}

function submitTeacherComplaint() {
  var recSel = document.getElementById('cf-recipient');
  var category = document.getElementById('cf-category').value;
  var desc = document.getElementById('cf-desc').value.trim();
  var date = document.getElementById('cf-date-input').value;
  var btn = document.getElementById('cf-submit-btn');

  if (recSel.value === '') { toast('Please select an advisor first', 'error'); return; }
  if (!desc) { toast('Please write a description', 'error'); return; }
  if (!date) { toast('Please select a timeline', 'error'); return; }
  if (!TEACHER_ID) { toast('Faculty profile could not be found', 'error'); return; }

  var recipient = CF_RECIPIENTS[recSel.value];
  if (!recipient) { toast('Recipient data not found', 'error'); return; }

  btn.disabled = true;
  fetch(API+'/complaints', {
    method:'POST', headers:{'Content-Type':'application/json'},
    body: JSON.stringify({
      senderId: TEACHER_ID, senderRole: 'Teacher',
      receiverId: recipient.userId, receiverRole: 'Teacher',
      category: category, description: desc, complaintDate: date
    })
  }).then(function(r){ return r.json().then(function(d){ return { ok: r.ok, d: d }; }); })
  .then(function(res){
    btn.disabled = false;
    if (res.ok) {
      toast('Complaint submitted!', 'success');
      document.getElementById('cf-desc').value = '';
      document.getElementById('cf-date-input').value = ''; updateCfDate();
      loadComplaints();
    } else {
      toast(res.d.message || 'Failed to submit complaint', 'error');
    }
  }).catch(function(){ toast('Failed to submit complaint', 'error'); btn.disabled = false; });
}

// ══════════════════════════════════════
// TABLE SCREENS ("My Meetings" / "Complaints" nav pages)
// ══════════════════════════════════════
function loadMeetings() {
  var tbody = document.getElementById('tbl-meetings');
  if (!TEACHER_ID) { tbody.innerHTML='<tr><td colspan="7" class="no-data">Faculty profile not found</td></tr>'; return; }
  tbody.innerHTML='<tr><td colspan="7" class="no-data" style="color:var(--accent)">⏳ Loading...</td></tr>';
  Promise.all([
    ensureDirectoryLoaded(),
    fetch(API+'/meetings/teacher-fetch/'+TEACHER_ID).then(function(r){ return r.json(); })
  ]).then(function(res){
    var rows = Array.isArray(res[1]) ? res[1] : [];
    FEED_MEETINGS = rows;
    document.getElementById('cnt-meetings').textContent = rows.length;
    if (!rows.length) { tbody.innerHTML='<tr><td colspan="7" class="no-data">No meetings found</td></tr>'; return; }
    tbody.innerHTML = rows.map(function(r,i){
      var sender = resolveSender(r.senderId, r.senderRole, r.senderName, r.senderDesignation, r.studentId);
      return '<tr><td>'+(i+1)+'</td><td>'+sender.name+' ('+(r.senderRole||'—')+')</td><td>'+(r.description||'—')+'</td><td>'+(r.meetingDate||'—')+'</td><td>'+(r.startTime||'—')+'</td><td>'+badge(r.status)+'</td><td><button class="mini-btn" onclick="openMeetingDossier(\''+r._id+'\')">View</button></td></tr>';
    }).join('');
  }).catch(function(){ tbody.innerHTML='<tr><td colspan="7" class="no-data" style="color:var(--red)">Load error</td></tr>'; });
}

// COMPLAINTS (received)
function loadComplaints() {
  var tbody = document.getElementById('tbl-complaints');
  if (!TEACHER_ID) { tbody.innerHTML='<tr><td colspan="5" class="no-data">Faculty profile not found</td></tr>'; return; }
  Promise.all([
    ensureDirectoryLoaded(),
    fetch(API+'/complaints/teacher-fetch/'+TEACHER_ID).then(function(r){ return r.json(); })
  ]).then(function(res){
    var rows = Array.isArray(res[1]) ? res[1] : [];
    FEED_COMPLAINTS = rows;
    document.getElementById('cnt-complaints').textContent = rows.length;
    if (!rows.length) { tbody.innerHTML='<tr><td colspan="5" class="no-data">No complaints found</td></tr>'; return; }
    tbody.innerHTML = rows.map(function(r,i){
      return '<tr><td>'+(i+1)+'</td><td>'+(r.category||'—')+'</td><td>'+(r.description||'—')+'</td><td>'+(r.complaintDate||'—')+'</td><td><button class="mini-btn" onclick="openComplaintDossier(\''+r._id+'\')">View</button></td></tr>';
    }).join('');
  }).catch(function(){ tbody.innerHTML='<tr><td colspan="5" class="no-data" style="color:var(--red)">Load error</td></tr>'; });
}


// PAGE LOAD
document.addEventListener('DOMContentLoaded', function(){
  AUTH = getUser();
  if (!AUTH) { window.location.href='index.html'; return; }
  var name = AUTH.username||AUTH.email||'Teacher';
  var init = name.charAt(0).toUpperCase();
  document.getElementById('sb-av').textContent    = init;
  document.getElementById('sb-name').textContent  = name.toUpperCase();
  document.getElementById('t-av').textContent     = init;
  document.getElementById('t-uname').textContent  = name;
  document.getElementById('profile-av').textContent  = init;
  document.getElementById('profile-av2').textContent = init;
  document.getElementById('p-name').textContent    = name;
  document.getElementById('pp-name').textContent   = name;
  document.getElementById('pp-email').textContent  = 'Email: '+(AUTH.email||'—');

  // Resolve Teacher profile (find by matching user id, since no direct by-user route exists)
  fetch(API+'/teachers/all').then(function(r){ return r.json(); })
  .then(function(list){
    list = Array.isArray(list)?list:[];
    var me = list.find(function(t){ return t.user && (t.user._id===AUTH.id); });
    if (me) {
      TEACHER_DATA = me;
      TEACHER_ID = me._id;
      document.getElementById('p-fid').textContent          = 'F_id: '+(me.f_id||'—');
      document.getElementById('p-designation').textContent  = 'Designation: '+(me.designation||'—');
      document.getElementById('p-department').textContent   = 'Department: '+(me.department||'—');
      document.getElementById('pp-fid').textContent          = 'F_id: '+(me.f_id||'—');
      document.getElementById('pp-designation').textContent  = 'Designation: '+(me.designation||'—');
      document.getElementById('pp-department').textContent   = 'Department: '+(me.department||'—');
      document.getElementById('pp-contact').textContent      = 'Contact: '+(me.user&&me.user.contact_no?me.user.contact_no:'—');
    }
    loadHomeFeed();
  })
  .catch(function(){ loadHomeFeed(); });
});
