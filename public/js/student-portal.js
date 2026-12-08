var API = '/api';
var AUTH = null;
var STUDENT_ID = null;
var REG_NO = null;
var STD_DATA = null;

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
  var titles = {home:'Home', meetings:'Meeting Schedule', complaints:'Submit Complaint', results:'Result View', attendance:'View Attendance', feestructure:'Fee Structure', fee:'Fee Submission'};
  document.getElementById('topbar-title').textContent = titles[name]||name;
  if (window.innerWidth <= 1024) toggleSidebar(false);
  if (name==='home') loadHomeFeed();
  if (name==='meetings') { backToMeetForm(); loadMeetings(); }
  if (name==='complaints') { backToComplaintForm(); loadComplaints(); }
  if (name==='results') loadResults();
  if (name==='attendance') loadAttendance();
  if (name==='feestructure') loadFeeStructure();
  if (name==='fee') loadFee();
}

function badge(s) {
  if (!s) return '<span class="badge b-blue">—</span>';
  var l = s.toLowerCase();
  var c = 'b-blue';
  if (l==='present'||l==='paid'||l==='approved'||l==='completed'||l==='enrolled') c='b-green';
  else if (l==='pending') c='b-orange';
  else if (l==='absent'||l==='unpaid'||l==='rejected') c='b-red';
  return '<span class="badge '+c+'">'+s+'</span>';
}

// ══════════════════════════════════════
// HOME: OVERVIEW MATRIX + UPDATES & SCHEDULES FEED
// ══════════════════════════════════════
var TEACHERS_MAP = {};   // teacherId -> {username, designation}
var TEACHERS_BY_USER_MAP = {};  // userId -> {username, designation}  (complaints store senderId as User._id)
var FEED_MEETINGS = [];
var FEED_COMPLAINTS = [];
var TEACHERS_LOADED = false;

function fmtDT(iso) {
  if (!iso) return '—';
  var d = new Date(iso);
  if (isNaN(d.getTime())) return '—';
  var dd = d.toLocaleDateString(undefined, { day:'numeric', month:'numeric', year:'2-digit' });
  var tt = d.toLocaleTimeString(undefined, { hour:'numeric', minute:'2-digit' });
  return dd + ' · ' + tt;
}

function ensureTeachersLoaded() {
  if (TEACHERS_LOADED) return Promise.resolve();
  return fetch(API+'/teachers/all').then(function(r){ return r.json(); })
  .then(function(list){
    (Array.isArray(list)?list:[]).forEach(function(t){
      var info = { username: t.username || (t.user && t.user.username) || 'Advisor', designation: t.designation || 'Lecturer' };
      TEACHERS_MAP[t._id] = info;
      if (t.user && t.user._id) TEACHERS_BY_USER_MAP[t.user._id] = info;
    });
    TEACHERS_LOADED = true;
  }).catch(function(){ TEACHERS_LOADED = true; });
}

function loadHomeFeed() {
  var list = document.getElementById('feed-list');
  if (!STUDENT_ID) { list.innerHTML = '<p class="no-data" style="text-align:center;">Student profile not found</p>'; return; }
  list.innerHTML = '<p class="no-data" style="text-align:center;">Loading...</p>';

  Promise.all([
    ensureTeachersLoaded(),
    fetch(API+'/meetings/student-fetch/'+STUDENT_ID).then(function(r){ return r.json(); }).catch(function(){ return []; }),
    fetch(API+'/complaints/student-fetch/'+STUDENT_ID).then(function(r){ return r.json(); }).catch(function(){ return []; })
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
    var unreadCls = !r.isRead ? ' unread' : '';
    var boltHtml = !r.isRead ? '<div class="feed-bolt"><svg viewBox="0 0 24 24"><polygon points="13 2 3 14 12 14 11 22 21 10 12 10 13 2"/></svg></div>' : '';
    var tagIcon = it.type==='meeting'
      ? '<svg viewBox="0 0 24 24" stroke-width="2" fill="none"><rect x="3" y="4" width="18" height="18" rx="2"/><line x1="16" y1="2" x2="16" y2="6"/><line x1="8" y1="2" x2="8" y2="6"/><line x1="3" y1="10" x2="21" y2="10"/></svg>'
      : '<svg viewBox="0 0 24 24" stroke-width="2" fill="none"><path d="M21 15a2 2 0 01-2 2H7l-4 4V5a2 2 0 012-2h14a2 2 0 012 2z"/></svg>';
    var tagCls = it.type==='meeting' ? 'ft-meeting' : 'ft-complaint';
    var tagLabel = it.type==='meeting' ? 'MEETING' : 'COMPLAINT';

    var replyText = it.type==='meeting' ? r.student_reply : null;
    var replyHtml = replyText ? '<div class="feed-reply"><svg viewBox="0 0 24 24" stroke-width="2" fill="none"><polyline points="9 10 4 15 9 20"/><path d="M20 4v7a4 4 0 01-4 4H4"/></svg>' + replyText + '</div>' : '';

    var dateStr = it.type==='meeting' ? (r.meetingDate||'—') : (r.complaintDate||'—');
    var timeStr = it.type==='meeting' ? (r.startTime||'') : '';

    var onclick = it.type==='meeting' ? "openMeetingDossier('"+r._id+"')" : "openComplaintDossier('"+r._id+"')";

    return '<div class="feed-card'+unreadCls+'" onclick="'+onclick+'">' + boltHtml +
      '<div class="feed-tags">' +
        '<span class="feed-tag ' + tagCls + '">' + tagIcon + ' ' + tagLabel + '</span>' +
        (it.type==='meeting' ? '<span class="feed-tag ' + statusTagClass(r.status) + '">' + (r.status||'Pending') + '</span>' : '') +
      '</div>' +
      '<div class="feed-desc">' + (r.description||'—') + '</div>' +
      replyHtml +
      '<div class="feed-meta">' +
        '<span><svg viewBox="0 0 24 24" stroke-width="2"><rect x="3" y="4" width="18" height="18" rx="2"/><line x1="16" y1="2" x2="16" y2="6"/><line x1="8" y1="2" x2="8" y2="6"/><line x1="3" y1="10" x2="21" y2="10"/></svg>' + dateStr + '</span>' +
        (timeStr ? '<span><svg viewBox="0 0 24 24" stroke-width="2"><circle cx="12" cy="12" r="10"/><polyline points="12 6 12 12 16 14"/></svg>' + timeStr + '</span>' : '') +
      '</div>' +
    '</div>';
  }).join('');
}

// ══════════════════════════════════════
// MEETING DOSSIER MODAL
// ══════════════════════════════════════
var MD_MEETING = null;
var MD_DECISION = null;

function openMeetingDossier(id) {
  var m = FEED_MEETINGS.find(function(r){ return r._id === id; });
  if (!m) return;
  MD_MEETING = m;
  MD_DECISION = null;

  // Agar student ne khud ye meeting request bheji hai (senderId === STUDENT_ID),
  // to advisor ka record 'senderId' se nahi, balke 'receiverId' se resolve
  // hoga (jise ye meeting bheji gayi thi) — warna sender hi student ban jata
  // hai aur advisor ka naam kabhi match nahi hota, sirf generic "Advisor"
  // dikhta reh jata hai.
  var isSelfSent = (m.senderId === STUDENT_ID);
  var sectionLabel = document.getElementById('md-section-label');

  var renderMdWithAdvisor = function(adv) {
    var teacher, recipientName, recipientDesignation, roleLabel;
    if (isSelfSent) {
      // 🔥 FIX: Recipient hamesha "Advisor" nahi hota — recipient picker se
      // student kisi bhi Teacher ko meeting request bhej sakta hai. Ab check
      // karte hain ke receiverId asal mein apne assigned advisor ka hai ya
      // kisi general Teacher ka, warna Teacher ko bhi "Advisor" likha jata tha.
      var isActualAdvisor = !!(adv && adv.userId && m.receiverId === adv.userId);
      roleLabel = isActualAdvisor ? 'Advisor' : 'Teacher';
      sectionLabel.textContent = 'Meeting Sent To (' + roleLabel + ')';
      teacher = TEACHERS_BY_USER_MAP[m.receiverId] || TEACHERS_MAP[m.receiverId] || {};
      recipientName = teacher.username || roleLabel;
      recipientDesignation = teacher.designation;
    } else {
      roleLabel = 'Advisor';
      sectionLabel.textContent = 'Meeting Requested By (Advisor)';
      teacher = TEACHERS_MAP[m.senderId] || TEACHERS_BY_USER_MAP[m.senderId] || {};
      recipientName = m.senderName || teacher.username || 'Advisor';
      recipientDesignation = m.senderDesignation || teacher.designation;
    }
    document.getElementById('md-av').textContent = recipientName.charAt(0).toUpperCase();
    document.getElementById('md-advisor-name').textContent = recipientName;
    // 🔥 FIX: Pehle yahan advisor ki asal designation ki jagah STUDENT ka apna
    // 'program' (jaise BSCS) dikha diya jata tha — jo advisor ke record se
    // related hi nahi tha, isliye "Advisor - BSCS" jaisa ghalat/misleading
    // label banta tha. Ab advisor ki apni designation (jaise "Lecturer" ya
    // "Assistant Professor") show hogi.
    document.getElementById('md-advisor-role').textContent = roleLabel + ' - ' + (recipientDesignation || 'Faculty');
    document.getElementById('md-advisor-section').textContent = 'Section: ' + (STD_DATA && STD_DATA.section ? STD_DATA.section : '—');
  };

  if (isSelfSent) {
    resolveMyAdvisor().then(renderMdWithAdvisor).catch(function(){ renderMdWithAdvisor(null); });
  } else {
    renderMdWithAdvisor(null);
  }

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

  // Agar student ne khud ye meeting request bheji hai (senderId === STUDENT_ID),
  // to usko apni bheji hui request par accept/reject ka option nahi milna chahiye —
  // sirf jis ko meeting beji gayi hai (advisor) wahi decide karega.
  if (isSelfSent && (m.status === 'Approved' || m.status === 'Rejected')) {
    decisionArea.style.display = 'none';
    alreadyArea.style.display = 'block';
    var recipientReplyS = m.teacher_reply || m.parent_reply || m.student_reply;
    alreadyArea.innerHTML = '<div class="md-already">Your request was <strong>' + m.status.toLowerCase() + '</strong>' + (recipientReplyS ? (' with remark: “' + recipientReplyS + '”') : '') + '.</div>';
  } else if (isSelfSent) {
    decisionArea.style.display = 'none';
    alreadyArea.style.display = 'block';
    alreadyArea.innerHTML = '<div class="md-already">Waiting for the recipient to respond to this request.</div>';
  } else if (m.status === 'Approved' || m.status === 'Rejected') {
    decisionArea.style.display = 'none';
    alreadyArea.style.display = 'block';
    alreadyArea.innerHTML = '<div class="md-already">You already <strong>' + m.status.toLowerCase() + '</strong> this meeting request' + (m.student_reply ? (' with remark: “' + m.student_reply + '”') : '') + '.</div>';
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
    body: JSON.stringify({ meetingId: MD_MEETING._id, status: MD_DECISION, studentReply: remarks || (MD_DECISION==='Approved' ? 'Accepted' : 'Rejected') })
  }).then(function(){
    toast('Decision submitted!','success');
    closeMd();
    loadHomeFeed();
  }).catch(function(){
    toast('Failed to submit decision','error');
  }).finally(function(){ btn.disabled = false; });
}

// ══════════════════════════════════════
// COMPLAINT DOSSIER MODAL
// ══════════════════════════════════════
function openComplaintDossier(id) {
  var c = FEED_COMPLAINTS.find(function(r){ return r._id === id; }) || SC_COMPLAINTS.find(function(r){ return r._id === id; });
  if (!c) return;

  // 🔥 FIX: Pehle ye function hamesha maan leta tha ke complaint kisi aur ne
  // (Advisor/Teacher/Parent) bheji hai — agar Student ne khud advisor ko
  // complaint bheji ho to naam/label ghalat aata tha. Ab Meeting Dossier
  // jaisa hi direction dekha jata hai.
  var isSelfSent = (c.senderId === STUDENT_ID);
  var sectionLabel = document.getElementById('cd-section-label');

  var renderWithAdvisor = function(adv) {
    var senderName, roleLabel, senderDesignation;
    if (isSelfSent) {
      // 🔥 FIX: Recipient hamesha "Advisor" nahi hota — ab student kisi bhi
      // Teacher ko complaint bhej sakta hai (recipient picker se). Ab check
      // karte hain ke receiverId asal mein apne assigned advisor ka hai ya
      // kisi general Teacher ka, warna Teacher ko bhi "Advisor" likha jata tha.
      var isActualAdvisor = !!(adv && adv.userId && c.receiverId === adv.userId);
      var teacher = TEACHERS_BY_USER_MAP[c.receiverId] || TEACHERS_MAP[c.receiverId] || {};
      roleLabel = isActualAdvisor ? 'Advisor' : 'Teacher';
      sectionLabel.textContent = 'Complaint Sent To (' + roleLabel + ')';
      senderName = teacher.username || roleLabel;
      senderDesignation = teacher.designation;
    } else {
      // Complaints store senderId as a User._id (unlike meetings, which use Teacher._id),
      // so lookup goes through the user-keyed map. Prefer the backend-resolved name
      // (c.senderName) since it's always correct regardless of ID format used.
      var senderInfo = TEACHERS_BY_USER_MAP[c.senderId] || TEACHERS_MAP[c.senderId] || {};
      roleLabel = (c.senderRole === 'Teacher' || c.senderRole === 'Advisor') ? 'Advisor' : (c.senderRole || '—');
      senderName = c.senderName || senderInfo.username || roleLabel;
      senderDesignation = c.senderDesignation || senderInfo.designation;
      sectionLabel.textContent = 'Complaint Filed By (' + roleLabel + ')';
    }

    document.getElementById('cd-av').textContent = senderName.charAt(0).toUpperCase();
    document.getElementById('cd-sender-name').textContent = senderName;
    document.getElementById('cd-sender-role').textContent = roleLabel + (senderDesignation ? ' — ' + senderDesignation : '');
  };

  if (isSelfSent) {
    resolveMyAdvisor().then(renderWithAdvisor).catch(function(){ renderWithAdvisor(null); });
  } else {
    renderWithAdvisor(null);
  }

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
// RESOLVE STUDENT'S OWN ADVISOR (for sending meeting requests / complaints TO them)
// ══════════════════════════════════════
var MY_ADVISOR = null;

function resolveMyAdvisor() {
  if (MY_ADVISOR) return Promise.resolve(MY_ADVISOR);
  return Promise.all([
    fetch(API+'/advisors/all').then(function(r){ return r.json(); }).catch(function(){ return []; }),
    fetch(API+'/teachers/all').then(function(r){ return r.json(); }).catch(function(){ return []; })
  ]).then(function(res){
    var advisors = Array.isArray(res[0]) ? res[0] : [];
    var teachers = Array.isArray(res[1]) ? res[1] : [];
    var tMap = {};
    teachers.forEach(function(t){ tMap[t._id] = t; });
    var match = STD_DATA ? advisors.filter(function(a){
      return a.assigned_program === STD_DATA.program && a.assigned_batch === STD_DATA.batch && a.section === STD_DATA.section;
    })[0] : null;
    if (match) {
      var t = tMap[match.teacher] || {};
      MY_ADVISOR = {
        teacherId: match.teacher,
        userId: (t.user && t.user._id) ? t.user._id : t.user,
        name: t.username || 'Advisor'
      };
    }
    return MY_ADVISOR;
  });
}

// ══════════════════════════════════════
// RESOLVE *ALL* ADVISORS (student ke meeting/complaint recipient picker ke liye)
// Sirf apna assigned advisor nahi — poori advisor list dikhani hai, apna
// assigned advisor list mein "Your assigned Advisor" label ke sath top par rahega.
// ══════════════════════════════════════
var ALL_ADVISORS = null;

function resolveAllAdvisors() {
  if (ALL_ADVISORS) return Promise.resolve(ALL_ADVISORS);
  return Promise.all([
    fetch(API+'/advisors/all').then(function(r){ return r.json(); }).catch(function(){ return []; }),
    fetch(API+'/teachers/all').then(function(r){ return r.json(); }).catch(function(){ return []; })
  ]).then(function(res){
    var advisors = Array.isArray(res[0]) ? res[0] : [];
    var teachers = Array.isArray(res[1]) ? res[1] : [];
    var tMap = {};
    teachers.forEach(function(t){ tMap[t._id] = t; });

    // Apna assigned advisor pehchanne ke liye (program+batch+section match)
    var myMatch = STD_DATA ? advisors.filter(function(a){
      return a.assigned_program === STD_DATA.program && a.assigned_batch === STD_DATA.batch && a.section === STD_DATA.section;
    })[0] : null;
    var myTeacherId = myMatch ? myMatch.teacher : null;

    var seen = {};
    var list = [];
    advisors.forEach(function(a){
      var t = tMap[a.teacher] || {};
      var userId = (t.user && t.user._id) ? t.user._id : t.user;
      if (!userId || seen[a.teacher]) return; // duplicate teacher (multiple batches) ya user account na ho to skip
      seen[a.teacher] = true;

      var isMine = !!(myTeacherId && a.teacher === myTeacherId);
      list.push({
        id: userId,
        name: t.username || a.name || 'Advisor',
        line1: isMine ? 'Your assigned Advisor' : 'Advisor',
        line2: [a.assigned_program, a.assigned_batch, a.section].filter(Boolean).join(' • '),
        receiverId: userId,
        type: 'Advisor',
        isMine: isMine
      });
    });

    // Apna assigned advisor list mein sabse upar dikhayein
    list.sort(function(x, y){ return (y.isMine ? 1 : 0) - (x.isMine ? 1 : 0); });

    ALL_ADVISORS = list;
    return ALL_ADVISORS;
  });
}

// ── MEETING SCHEDULE FORM ──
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

// ── MEETING RECIPIENT PICKER (Advisor / Teacher) ──
var _mRecType = 'Advisor';
var _mRecSelected = {};
var _mRecLists = { Advisor: [], Teacher: [] };

function goToMeetRecipients() {
  var agenda = document.getElementById('ms-agenda').value.trim();
  var date = document.getElementById('ms-date-input').value;
  var time = document.getElementById('ms-time-input').value;
  if (!agenda) { toast('Please write the meeting agenda!', 'error'); return; }
  if (!date)   { toast('Please select a meeting date!', 'error'); return; }
  if (!time)   { toast('Please select a start time!', 'error'); return; }
  if (!STUDENT_ID) { toast('Student profile could not be loaded', 'error'); return; }

  document.getElementById('meet-step1').style.display = 'none';
  document.getElementById('meet-step2').style.display = 'block';

  _mRecSelected = {};
  _mRecType = 'Advisor';
  updateMRecCount();
  document.querySelectorAll('#meet-step2 .rec-tab').forEach(function(b){ b.classList.remove('active'); });
  var at = document.getElementById('mrectab-Advisor');
  if (at) at.classList.add('active');

  loadMeetRecipients();
}

function backToMeetForm() {
  document.getElementById('meet-step1').style.display = 'block';
  document.getElementById('meet-step2').style.display = 'none';
}

function loadMeetRecipients() {
  resolveAllAdvisors().then(function(list){
    _mRecLists.Advisor = list || [];
    renderMRecList();
  }).catch(function(){});
}

function switchMRecTab(type) {
  _mRecType = type;
  _mRecSelected = {};
  updateMRecCount();
  document.querySelectorAll('#meet-step2 .rec-tab').forEach(function(b){ b.classList.remove('active'); });
  var el = document.getElementById('mrectab-' + type);
  if (el) el.classList.add('active');
  renderMRecList();
}

function renderMRecList() {
  var container = document.getElementById('mrec-list-container');
  if (!container) return;
  var items = _mRecLists[_mRecType] || [];
  if (!items.length) {
    container.innerHTML = '<p style="padding:20px;color:#b0b8cc;text-align:center;">' +
      (_mRecType === 'Advisor' ? 'Your advisor could not be found.' : 'No teachers found.') + '</p>';
    return;
  }
  container.innerHTML = items.map(function(item){
    var isChecked = !!_mRecSelected[item.id];
    return '<div class="rec-item" onclick="toggleMRecItem(\''+item.id+'\')">' +
      '<div class="rec-item-info">' +
        '<h4>' + (item.name||'—') + '</h4>' +
        (item.line1 ? '<p>'+item.line1+'</p>' : '') +
        (item.line2 ? '<p>'+item.line2+'</p>' : '') +
      '</div>' +
      '<div class="rec-checkbox'+(isChecked?' checked':'')+'" id="mrec-chk-'+item.id+'"></div>' +
    '</div>';
  }).join('');
}

function toggleMRecItem(id) {
  var items = _mRecLists[_mRecType] || [];
  var item = null;
  for (var i=0; i<items.length; i++) { if (items[i].id === id) { item = items[i]; break; } }
  if (!item) return;

  if (_mRecSelected[id]) { delete _mRecSelected[id]; }
  else { _mRecSelected[id] = item; }

  var chk = document.getElementById('mrec-chk-'+id);
  if (chk) {
    if (_mRecSelected[id]) chk.classList.add('checked');
    else chk.classList.remove('checked');
  }
  updateMRecCount();
}

function updateMRecCount() {
  var el = document.getElementById('mrec-selected-count');
  if (el) el.textContent = Object.keys(_mRecSelected).length;
}

function submitMeetingFromRecipients() {
  var selected = Object.values(_mRecSelected);
  if (!selected.length) { toast('Please select at least one recipient', 'error'); return; }

  var agenda = document.getElementById('ms-agenda').value.trim();
  var date = document.getElementById('ms-date-input').value;
  var timeDisp = document.getElementById('ms-time-display').textContent;
  var btn = document.querySelector('#meet-step2 .rec-schedule-btn');
  if (btn) { btn.disabled = true; }

  var promises = selected.map(function(rec){
    return fetch(API + '/meetings', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        senderId: STUDENT_ID, senderRole: 'Student',
        receiverId: rec.receiverId, receiverRole: 'Advisor',
        description: agenda, meetingDate: date, startTime: timeDisp,
        slotTime: '15 Mins', studentId: STUDENT_ID
      })
    }).then(function(r){ return r.json(); });
  });

  Promise.all(promises).then(function(){
    toast('Meeting request sent!', 'success');
    backToMeetForm();
    document.getElementById('ms-agenda').value = '';
    document.getElementById('ms-date-input').value = ''; updateMsDate();
    document.getElementById('ms-time-input').value = ''; updateMsTime();
    _mRecSelected = {};
    updateMRecCount();
    loadMeetings();
  }).catch(function(){
    toast('Failed to send request', 'error');
  }).finally(function(){
    if (btn) { btn.disabled = false; }
  });
}

// ── SUBMIT COMPLAINT FORM ──
function updateScCat() {
  var sel = document.getElementById('sc-category-input');
  document.getElementById('sc-cat-display').textContent = sel.value;
}

function updateScDate() {
  var val = document.getElementById('sc-date-input').value;
  var el = document.getElementById('sc-date-display');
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

function submitStudentComplaint() {
  var cat  = document.getElementById('sc-category-input').value;
  var desc = document.getElementById('sc-desc').value.trim();
  var date = document.getElementById('sc-date-input').value;
  var btn  = document.getElementById('sc-submit-btn');

  if (!desc) { toast('Please write a description', 'error'); return; }
  if (!date) { toast('Please select a date', 'error'); return; }
  if (!STUDENT_ID) { toast('Student profile could not be loaded', 'error'); return; }

  btn.disabled = true;
  resolveMyAdvisor().then(function(adv) {
    if (!adv || !adv.userId) { toast('Your advisor could not be found. Please contact admin.', 'error'); btn.disabled = false; return; }
    return fetch(API + '/complaints', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        senderId: STUDENT_ID, senderRole: 'Student',
        receiverId: adv.userId, receiverRole: 'Advisor',
        category: cat, description: desc, complaintDate: date,
        studentId: STUDENT_ID
      })
    }).then(function(r) { return r.json().then(function(d) { return { ok: r.ok, d: d }; }); })
    .then(function(res) {
      btn.disabled = false;
      if (res.ok) {
        toast('Complaint submitted!', 'success');
        document.getElementById('sc-desc').value = '';
        document.getElementById('sc-date-input').value = ''; updateScDate();
        loadComplaints();
      } else {
        toast(res.d.message || 'Failed to submit complaint', 'error');
      }
    });
  }).catch(function() { toast('Server error', 'error'); btn.disabled = false; });
}

// ── COMPLAINT RECIPIENT PICKER (Advisor / Teacher) ──
var _cRecType = 'Advisor';
var _cRecSelected = {};
var _cRecLists = { Advisor: [], Teacher: [] };

function goToComplaintRecipients() {
  var desc = document.getElementById('sc-desc').value.trim();
  var date = document.getElementById('sc-date-input').value;
  if (!desc) { toast('Please write a description', 'error'); return; }
  if (!date) { toast('Please select a date', 'error'); return; }
  if (!STUDENT_ID) { toast('Student profile could not be loaded', 'error'); return; }

  document.getElementById('complaint-step1').style.display = 'none';
  document.getElementById('complaint-step2').style.display = 'block';

  _cRecSelected = {};
  _cRecType = 'Advisor';
  updateCRecCount();
  document.querySelectorAll('#complaint-step2 .rec-tab').forEach(function(b){ b.classList.remove('active'); });
  var at = document.getElementById('crectab-Advisor');
  if (at) at.classList.add('active');

  loadComplaintRecipients();
}

function backToComplaintForm() {
  document.getElementById('complaint-step1').style.display = 'block';
  document.getElementById('complaint-step2').style.display = 'none';
}

function loadComplaintRecipients() {
  resolveAllAdvisors().then(function(list){
    _cRecLists.Advisor = list || [];
    renderCRecList();
  }).catch(function(){});
}

function switchCRecTab(type) {
  _cRecType = type;
  _cRecSelected = {};
  updateCRecCount();
  document.querySelectorAll('#complaint-step2 .rec-tab').forEach(function(b){ b.classList.remove('active'); });
  var el = document.getElementById('crectab-' + type);
  if (el) el.classList.add('active');
  renderCRecList();
}

function renderCRecList() {
  var container = document.getElementById('crec-list-container');
  if (!container) return;
  var items = _cRecLists[_cRecType] || [];
  if (!items.length) {
    container.innerHTML = '<p style="padding:20px;color:#b0b8cc;text-align:center;">' +
      (_cRecType === 'Advisor' ? 'Your advisor could not be found.' : 'No teachers found.') + '</p>';
    return;
  }
  container.innerHTML = items.map(function(item){
    var isChecked = !!_cRecSelected[item.id];
    return '<div class="rec-item" onclick="toggleCRecItem(\''+item.id+'\')">' +
      '<div class="rec-item-info">' +
        '<h4>' + (item.name||'—') + '</h4>' +
        (item.line1 ? '<p>'+item.line1+'</p>' : '') +
        (item.line2 ? '<p>'+item.line2+'</p>' : '') +
      '</div>' +
      '<div class="rec-checkbox'+(isChecked?' checked':'')+'" id="crec-chk-'+item.id+'"></div>' +
    '</div>';
  }).join('');
}

function toggleCRecItem(id) {
  var items = _cRecLists[_cRecType] || [];
  var item = null;
  for (var i=0; i<items.length; i++) { if (items[i].id === id) { item = items[i]; break; } }
  if (!item) return;

  if (_cRecSelected[id]) { delete _cRecSelected[id]; }
  else { _cRecSelected[id] = item; }

  var chk = document.getElementById('crec-chk-'+id);
  if (chk) {
    if (_cRecSelected[id]) chk.classList.add('checked');
    else chk.classList.remove('checked');
  }
  updateCRecCount();
}

function updateCRecCount() {
  var el = document.getElementById('crec-selected-count');
  if (el) el.textContent = Object.keys(_cRecSelected).length;
}

function submitComplaintFromRecipients() {
  var selected = Object.values(_cRecSelected);
  if (!selected.length) { toast('Please select at least one recipient', 'error'); return; }

  var cat  = document.getElementById('sc-category-input').value;
  var desc = document.getElementById('sc-desc').value.trim();
  var date = document.getElementById('sc-date-input').value;
  var btn = document.querySelector('#complaint-step2 .rec-schedule-btn');
  if (btn) { btn.disabled = true; }

  var promises = selected.map(function(rec){
    return fetch(API + '/complaints', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        senderId: STUDENT_ID, senderRole: 'Student',
        receiverId: rec.receiverId, receiverRole: 'Advisor',
        category: cat, description: desc, complaintDate: date,
        studentId: STUDENT_ID
      })
    }).then(function(r){ return r.json(); });
  });

  Promise.all(promises).then(function(){
    toast('Complaint submitted!', 'success');
    backToComplaintForm();
    document.getElementById('sc-desc').value = '';
    document.getElementById('sc-date-input').value = ''; updateScDate();
    _cRecSelected = {};
    updateCRecCount();
    loadComplaints();
  }).catch(function(){
    toast('Failed to submit complaint', 'error');
  }).finally(function(){
    if (btn) { btn.disabled = false; }
  });
}

// MEETINGS
function loadMeetings() {
  var tbody = document.getElementById('tbl-meetings');
  if (!STUDENT_ID) { tbody.innerHTML='<tr><td colspan="5" class="no-data">Student profile not found</td></tr>'; return; }
  tbody.innerHTML='<tr><td colspan="5" class="no-data" style="color:var(--accent)">⏳ Loading...</td></tr>';
  fetch(API+'/meetings/student-fetch/'+STUDENT_ID).then(function(r){ return r.json(); })
  .then(function(rows){
    rows = Array.isArray(rows)?rows:[];
    document.getElementById('cnt-meetings').textContent = rows.length;
    if (!rows.length) { tbody.innerHTML='<tr><td colspan="5" class="no-data">No meetings found</td></tr>'; return; }
    tbody.innerHTML = rows.map(function(r,i){
      return '<tr><td>'+(i+1)+'</td><td>'+(r.description||'—')+'</td><td>'+(r.meetingDate||'—')+'</td><td>'+(r.startTime||'—')+'</td><td>'+badge(r.status)+'</td></tr>';
    }).join('');
  }).catch(function(){ tbody.innerHTML='<tr><td colspan="5" class="no-data" style="color:var(--red)">Load error</td></tr>'; });
}

// COMPLAINTS
var SC_COMPLAINTS = [];
function loadComplaints() {
  var tbody = document.getElementById('tbl-complaints');
  if (!STUDENT_ID) { tbody.innerHTML='<tr><td colspan="5" class="no-data">Profile not found</td></tr>'; return; }
  fetch(API+'/complaints/student-fetch/'+STUDENT_ID).then(function(r){ return r.json(); })
  .then(function(rows){
    rows = Array.isArray(rows)?rows:[];
    SC_COMPLAINTS = rows;
    document.getElementById('cnt-complaints').textContent = rows.length;
    if (!rows.length) { tbody.innerHTML='<tr><td colspan="5" class="no-data">No complaints found</td></tr>'; return; }
    tbody.innerHTML = rows.map(function(r,i){
      // 🔥 FIX: Pehle is table mein View/Action ka koi button hi nahi tha —
      // complaint par click karke details dekhne ka koi tareeqa nahi tha.
      var actionHtml = '<span style="cursor:pointer;color:var(--accent);font-weight:600;" onclick="openComplaintDossier(\''+r._id+'\')">View</span>';
      return '<tr><td>'+(i+1)+'</td><td>'+(r.category||'—')+'</td><td>'+(r.description||'—')+'</td><td>'+(r.complaintDate||'—')+'</td><td>'+actionHtml+'</td></tr>';
    }).join('');
  }).catch(function(){ tbody.innerHTML='<tr><td colspan="5" class="no-data" style="color:var(--red)">Load error</td></tr>'; });
}

// RESULTS
function loadResults() {
  var tbody = document.getElementById('tbl-results');
  if (!REG_NO) { tbody.innerHTML='<tr><td colspan="4" class="no-data">Loading profile...</td></tr>'; return; }
  fetch(API+'/results/all').then(function(r){ return r.json(); })
  .then(function(rows){
    rows = Array.isArray(rows)?rows.filter(function(r){ return r.reg_no===REG_NO; }):[];
    document.getElementById('cnt-results').textContent = rows.length;
    if (!rows.length) { tbody.innerHTML='<tr><td colspan="4" class="no-data">No results found</td></tr>'; return; }
    tbody.innerHTML = rows.map(function(r){
      return '<tr><td>'+(r.course_name||'—')+'</td><td>'+(r.section||'—')+'</td><td>'+(r.program||'—')+'</td><td><span class="badge b-blue">'+(r.grade||'—')+'</span></td></tr>';
    }).join('');
  }).catch(function(){ tbody.innerHTML='<tr><td colspan="4" class="no-data" style="color:var(--red)">Load error</td></tr>'; });
}

// ATTENDANCE
function loadAttendance() {
  var tbody = document.getElementById('tbl-attendance');
  if (!REG_NO) { tbody.innerHTML='<tr><td colspan="4" class="no-data">Loading profile...</td></tr>'; return; }
  fetch(API+'/attendance').then(function(r){ return r.json(); })
  .then(function(rows){
    rows = Array.isArray(rows)?rows.filter(function(r){ return r.reg_no===REG_NO; }):[];
    rows.sort(function(a,b){ return new Date(b.date||0) - new Date(a.date||0); });
    document.getElementById('cnt-attendance').textContent = rows.length;
    var present = rows.filter(function(r){ return (r.status||'').toLowerCase()==='present'; }).length;
    var absent = rows.length - present;
    var pct = rows.length ? Math.round((present/rows.length)*100) : 0;
    document.getElementById('att-present').textContent = present;
    document.getElementById('att-absent').textContent = absent;
    document.getElementById('att-percent').textContent = pct + '%';
    if (!rows.length) { tbody.innerHTML='<tr><td colspan="4" class="no-data">No attendance records found</td></tr>'; return; }
    tbody.innerHTML = rows.map(function(r){
      var d = r.date ? new Date(r.date).toLocaleDateString() : '—';
      return '<tr><td>'+d+'</td><td>'+(r.subject_name||'—')+'</td><td>'+(r.teacher_name||'—')+'</td><td>'+badge(r.status)+'</td></tr>';
    }).join('');
  }).catch(function(){ tbody.innerHTML='<tr><td colspan="4" class="no-data" style="color:var(--red)">Load error</td></tr>'; });
}

// FEE STRUCTURE
function loadFeeStructure() {
  var tbody = document.getElementById('tbl-feestructure');
  var myProgram = (STD_DATA && STD_DATA.program) ? STD_DATA.program.trim().toLowerCase() : '';
  if (!myProgram) { tbody.innerHTML='<tr><td colspan="5" class="no-data">Loading profile...</td></tr>'; return; }
  fetch(API+'/feeSchedules').then(function(r){ return r.json(); })
  .then(function(rows){
    rows = Array.isArray(rows)?rows:[];
    // Program name case-insensitive / substring-tolerant match — STD_DATA.program
    // ek plain string hai, FeeSchedule.program ek populated Program object hai.
    rows = rows.filter(function(r){
      var pn = (r.program && r.program.program_name) ? r.program.program_name.trim().toLowerCase() : '';
      if (!pn) return false;
      return pn === myProgram || pn.indexOf(myProgram) !== -1 || myProgram.indexOf(pn) !== -1;
    });
    rows.sort(function(a,b){ return String(a.installment_no||'').localeCompare(String(b.installment_no||'')); });
    document.getElementById('cnt-feestructure').textContent = rows.length;
    if (!rows.length) { tbody.innerHTML='<tr><td colspan="5" class="no-data">No fee structure found for your program</td></tr>'; return; }
    tbody.innerHTML = rows.map(function(r){
      var lastDate = r.last_date ? new Date(r.last_date).toLocaleDateString() : '—';
      var sessionName = (r.session && r.session.session_name) ? r.session.session_name : '—';
      return '<tr><td>'+(r.installment_no||'—')+'</td><td>'+(r.semester||'—')+'</td><td><strong>Rs. '+(r.amount?Number(r.amount).toLocaleString():'—')+'</strong></td><td>'+lastDate+'</td><td>'+sessionName+'</td></tr>';
    }).join('');
  }).catch(function(){ tbody.innerHTML='<tr><td colspan="5" class="no-data" style="color:var(--red)">Load error</td></tr>'; });
}

// FEE SUBMISSION
function loadFee() {
  var tbody = document.getElementById('tbl-fee');
  if (!REG_NO) { tbody.innerHTML='<tr><td colspan="5" class="no-data">Loading profile...</td></tr>'; return; }
  fetch(API+'/feeSubmissions/all').then(function(r){ return r.json(); })
  .then(function(rows){
    rows = Array.isArray(rows)?rows.filter(function(r){ return r.reg_no===REG_NO; }):[];
    document.getElementById('cnt-fee').textContent = rows.length;
    var paid = rows.filter(function(r){ return (r.status||'').toLowerCase()==='paid'; }).length;
    var unpaid = rows.length - paid;
    document.getElementById('fee-total').textContent = paid;
    document.getElementById('fee-unpaid').textContent = unpaid;
    if (!rows.length) { tbody.innerHTML='<tr><td colspan="5" class="no-data">No records found</td></tr>'; return; }
    tbody.innerHTML = rows.map(function(r,i){
      return '<tr><td>'+(i+1)+'</td><td><strong>Rs. '+(r.amount||0).toLocaleString()+'</strong></td><td>'+(r.submission_date||'—')+'</td><td>'+(r.section||'—')+'</td><td>'+badge(r.status)+'</td></tr>';
    }).join('');
  }).catch(function(){ tbody.innerHTML='<tr><td colspan="5" class="no-data" style="color:var(--red)">Load error</td></tr>'; });
}

// PAGE LOAD
document.addEventListener('DOMContentLoaded', function(){
  AUTH = getUser();
  if (!AUTH) { window.location.href='index.html'; return; }
  var name = AUTH.username||AUTH.email||'Student';
  var init = name.charAt(0).toUpperCase();
  document.getElementById('sb-av').textContent    = init;
  document.getElementById('sb-name').textContent  = name.toUpperCase();
  document.getElementById('t-av').textContent     = init;
  document.getElementById('t-uname').textContent  = name;
  document.getElementById('profile-av').textContent = init;
  document.getElementById('p-name').textContent   = name;

  // Load student profile
  fetch(API+'/students/by-user/'+AUTH.id).then(function(r){ return r.json(); })
  .then(function(d){
    STUDENT_ID = d.studentId||d._id||null;
    return fetch(API+'/students/all').then(function(r){ return r.json(); });
  })
  .then(function(list){
    var me = Array.isArray(list)?list.find(function(s){ return s._id===STUDENT_ID; }):null;
    if (me) {
      STD_DATA = me;
      REG_NO = me.reg_no||null;
      document.getElementById('p-reg').textContent     = 'Reg No: '+(me.reg_no||'—');
      document.getElementById('p-batch').textContent   = 'Batch: '+(me.batch||'—');
      document.getElementById('p-program').textContent = 'Program: '+(me.program||'—');
      document.getElementById('p-section').textContent = 'Section: '+(me.section||'—');
    }
    loadHomeFeed();
  })
  .catch(function(){ loadHomeFeed(); });
});
