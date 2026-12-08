var API = '/api';
var AUTH = null;
var CHILDREN = [];          // from /students/by-parent/:userId
var ACTIVE_CHILD_REGNO = null;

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
  var titles = {home:'Home', children:'My Children', meetings:'Meeting Schedule', complaints:'Submit Complaint', results:'Results', fee:'Fee Status'};
  document.getElementById('topbar-title').textContent = titles[name]||name;
  if (window.innerWidth <= 1024) toggleSidebar(false);
  if (name==='home') loadHomeFeed();
  if (name==='meetings') loadMeetings();
  if (name==='complaints') { backToComplaintForm(); loadComplaints(); }
  if (name==='results') renderChildTabs('results');
  if (name==='fee') renderChildTabs('fee');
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

// MEETINGS (received by parent)
var PARENT_MEETINGS = [];
var MD_MEETING = null;
var MD_DECISION = null;

function loadMeetings() {
  var tbody = document.getElementById('tbl-meetings');
  fetch(API+'/meetings/parent-fetch/'+AUTH.id).then(function(r){ return r.json(); })
  .then(function(rows){
    rows = Array.isArray(rows)?rows:[];
    PARENT_MEETINGS = rows;
    document.getElementById('cnt-meetings').textContent = rows.length;
    if (!rows.length) { tbody.innerHTML='<tr><td colspan="6" class="no-data">No meetings found</td></tr>'; return; }
    tbody.innerHTML = rows.map(function(r,i){
      var actionHtml = (r.status==='Pending' && r.senderRole !== 'Parent')
        ? '<button class="reply-btn" onclick="openMeetingDossier(\''+r._id+'\')">Respond</button>'
        : '<span style="cursor:pointer;color:var(--accent);font-weight:600;" onclick="openMeetingDossier(\''+r._id+'\')">View</span>';
      return '<tr><td>'+(i+1)+'</td><td>'+(r.description||'—')+'</td><td>'+(r.meetingDate||'—')+'</td><td>'+(r.startTime||'—')+'</td><td>'+badge(r.status)+'</td><td>'+actionHtml+'</td></tr>';
    }).join('');
  }).catch(function(){ tbody.innerHTML='<tr><td colspan="6" class="no-data" style="color:var(--red)">Load error</td></tr>'; });
}

// ── MEETING DOSSIER MODAL (Accept/Reject) ──
function openMeetingDossier(id) {
  var m = PARENT_MEETINGS.find(function(r){ return r._id === id; });
  if (!m) return;
  MD_MEETING = m;
  MD_DECISION = null;

  var isSentByMe = m.senderRole === 'Parent';

  // Advisor ka naam meeting ke related child (CHILDREN list) se resolve karte hain.
  var studentIdKey = (m.studentId && typeof m.studentId === 'object') ? m.studentId._id : m.studentId;
  var child = CHILDREN.find(function(c){ return c.studentId === studentIdKey; });
  var advisorName = (child && child.advisorName) || 'Advisor';

  document.getElementById('md-section-label').textContent = isSentByMe ? 'Meeting Sent To (Advisor)' : 'Meeting Requested By (Advisor)';
  document.getElementById('md-av').textContent = advisorName.charAt(0).toUpperCase();
  document.getElementById('md-advisor-name').textContent = advisorName;
  document.getElementById('md-advisor-role').textContent = 'Advisor of ' + ((child && child.studentName) || 'your child');
  document.getElementById('md-advisor-section').textContent = 'Reg No: ' + ((child && child.regNo) || '—');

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

  if (isSentByMe) {
    // Parent ne khud bheja hai - sirf status dikhayein, Accept/Reject sirf advisor ka kaam hai
    decisionArea.style.display = 'none';
    alreadyArea.style.display = 'block';
    if (m.status === 'Pending') {
      alreadyArea.innerHTML = '<div class="md-already">Waiting for advisor\'s response.</div>';
    } else {
      alreadyArea.innerHTML = '<div class="md-already">Advisor has <strong>' + (m.status||'').toLowerCase() + '</strong> this meeting request.</div>';
    }
  } else if (m.status === 'Approved' || m.status === 'Rejected') {
    decisionArea.style.display = 'none';
    alreadyArea.style.display = 'block';
    alreadyArea.innerHTML = '<div class="md-already">You already <strong>' + m.status.toLowerCase() + '</strong> this meeting request' + (m.parent_reply ? (' with remark: “' + m.parent_reply + '”') : '') + '.</div>';
  } else {
    decisionArea.style.display = 'block';
    alreadyArea.style.display = 'none';
  }

  document.getElementById('md-overlay').classList.add('active');

  if (!m.isRead) {
    fetch(API+'/meetings/'+m._id+'/read', { method:'PUT' }).then(function(){
      m.isRead = true;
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
    body: JSON.stringify({ meetingId: MD_MEETING._id, status: MD_DECISION, parentReply: remarks || (MD_DECISION==='Approved' ? 'Accepted' : 'Rejected') })
  }).then(function(){
    toast('Decision submitted!','success');
    closeMd();
    loadMeetings();
  }).catch(function(){
    toast('Failed to submit decision','error');
  }).finally(function(){ btn.disabled = false; });
}

// COMPLAINTS
var PARENT_COMPLAINTS = [];

function loadComplaints() {
  var tbody = document.getElementById('tbl-complaints');
  fetch(API+'/complaints/parent-fetch/'+AUTH.id).then(function(r){ return r.json(); })
  .then(function(rows){
    rows = Array.isArray(rows)?rows:[];
    PARENT_COMPLAINTS = rows;
    document.getElementById('cnt-complaints').textContent = rows.length;
    if (!rows.length) { tbody.innerHTML='<tr><td colspan="5" class="no-data">No complaints found</td></tr>'; return; }
    tbody.innerHTML = rows.map(function(r,i){
      // Sirf View — complaint par Accept/Reject nahi hota, wo sirf Meeting ke liye hai.
      var actionHtml = '<span style="cursor:pointer;color:var(--accent);font-weight:600;" onclick="openComplaintDossier(\''+r._id+'\')">View</span>';
      return '<tr><td>'+(i+1)+'</td><td>'+(r.category||'—')+'</td><td>'+(r.description||'—')+'</td><td>'+(r.complaintDate||'—')+'</td><td>'+actionHtml+'</td></tr>';
    }).join('');
  }).catch(function(){ tbody.innerHTML='<tr><td colspan="5" class="no-data" style="color:var(--red)">Load error</td></tr>'; });
}

// ══════════════════════════════════════
// HOME: OVERVIEW MATRIX + UPDATES FEED
// ══════════════════════════════════════
function loadHomeFeed() {
  var list = document.getElementById('feed-list');
  if (!list) return;
  list.innerHTML = '<p class="no-data" style="text-align:center;">Loading...</p>';

  Promise.all([
    fetch(API+'/meetings/parent-fetch/'+AUTH.id).then(function(r){ return r.json(); }).catch(function(){ return []; }),
    fetch(API+'/complaints/parent-fetch/'+AUTH.id).then(function(r){ return r.json(); }).catch(function(){ return []; })
  ]).then(function(res){
    var meetings = Array.isArray(res[0]) ? res[0] : [];
    var complaints = Array.isArray(res[1]) ? res[1] : [];
    PARENT_MEETINGS = meetings;
    PARENT_COMPLAINTS = complaints;

    var all = meetings.concat(complaints);
    var unread = all.filter(function(r){ return !r.isRead; }).length;
    var pending = all.filter(function(r){ return (r.status||'Pending') === 'Pending'; }).length;
    var approved = all.filter(function(r){ return r.status === 'Approved' || r.status === 'Resolved'; }).length;
    document.getElementById('mx-unread').textContent = unread;
    document.getElementById('mx-pending').textContent = pending;
    document.getElementById('mx-approved').textContent = approved;

    var items = [];
    meetings.forEach(function(r){ items.push({ type:'meeting', data:r, at: r.createdAt || 0 }); });
    complaints.forEach(function(r){ items.push({ type:'complaint', data:r, at: r.createdAt || 0 }); });
    items.sort(function(a,b){ return new Date(b.at) - new Date(a.at); });

    document.getElementById('feed-count').textContent = items.length + ' Total';

    if (!items.length) { list.innerHTML = '<p class="no-data" style="text-align:center;">No updates yet</p>'; return; }

    list.innerHTML = items.map(function(it){
      var r = it.data;
      var studentIdKey = (r.studentId && typeof r.studentId === 'object') ? r.studentId._id : r.studentId;
      var child = CHILDREN.find(function(c){ return c.studentId === studentIdKey; });
      var advisorName = (child && child.advisorName) || 'Advisor';
      var unreadCls = !r.isRead ? ' unread' : '';
      var boltHtml = !r.isRead ? '<div class="feed-bolt"><svg viewBox="0 0 24 24"><polygon points="13 2 3 14 12 14 11 22 21 10 12 10 13 2"/></svg></div>' : '';
      var tagIcon = it.type==='meeting'
        ? '<svg viewBox="0 0 24 24" stroke-width="2" fill="none"><rect x="3" y="4" width="18" height="18" rx="2"/><line x1="16" y1="2" x2="16" y2="6"/><line x1="8" y1="2" x2="8" y2="6"/><line x1="3" y1="10" x2="21" y2="10"/></svg>'
        : '<svg viewBox="0 0 24 24" stroke-width="2" fill="none"><path d="M21 15a2 2 0 01-2 2H7l-4 4V5a2 2 0 012-2h14a2 2 0 012 2z"/></svg>';
      var tagCls = it.type==='meeting' ? 'ft-meeting' : 'ft-complaint';
      var tagLabel = (it.type==='meeting' ? 'MEETING · ' : 'COMPLAINT · ') + 'ADVISOR';

      var dateStr = it.type==='meeting' ? (r.meetingDate||'—') : (r.complaintDate||'—');
      var timeStr = it.type==='meeting' ? (r.startTime||'') : '';

      var onclick = it.type==='meeting' ? "openMeetingDossier('"+r._id+"')" : "openComplaintDossier('"+r._id+"')";

      return '<div class="feed-card'+unreadCls+'" onclick="'+onclick+'">' + boltHtml +
        '<div class="feed-tags">' +
          '<span class="feed-tag ' + tagCls + '">' + tagIcon + ' ' + tagLabel + '</span>' +
          (it.type==='meeting' ? '<span class="feed-tag ' + statusTagClass(r.status) + '">' + (r.status||'Pending') + '</span>' : '') +
        '</div>' +
        '<div class="feed-desc">' + advisorName + ': ' + (r.description||'—') + '</div>' +
        '<div class="feed-meta">' +
          '<span><svg viewBox="0 0 24 24" stroke-width="2"><rect x="3" y="4" width="18" height="18" rx="2"/><line x1="16" y1="2" x2="16" y2="6"/><line x1="8" y1="2" x2="8" y2="6"/><line x1="3" y1="10" x2="21" y2="10"/></svg>' + dateStr + '</span>' +
          (timeStr ? '<span><svg viewBox="0 0 24 24" stroke-width="2"><circle cx="12" cy="12" r="10"/><polyline points="12 6 12 12 16 14"/></svg>' + timeStr + '</span>' : '') +
        '</div>' +
      '</div>';
    }).join('');
  });
}

function statusTagClass(s) {
  var l = (s||'Pending').toLowerCase();
  if (l==='approved') return 'ft-approved';
  if (l==='rejected') return 'ft-rejected';
  if (l==='resolved') return 'ft-resolved';
  return 'ft-pending';
}

// ── COMPLAINT DOSSIER MODAL (view-only — koi Accept/Reject nahi) ──
function openComplaintDossier(id) {
  var c = PARENT_COMPLAINTS.find(function(r){ return r._id === id; });
  if (!c) return;

  var isSentByMe = c.senderRole === 'Parent';

  // Advisor ka naam meeting dossier ki tarah related child (CHILDREN list) se resolve karte hain.
  var studentIdKey = (c.studentId && typeof c.studentId === 'object') ? c.studentId._id : c.studentId;
  var child = CHILDREN.find(function(ch){ return ch.studentId === studentIdKey; });
  var advisorName = (child && child.advisorName) || 'Advisor';

  var lbl = document.getElementById('cd-section-label');
  if (lbl) lbl.textContent = isSentByMe ? 'Sent To (Advisor)' : 'Filed By (Advisor)';

  document.getElementById('cd-av').textContent = advisorName.charAt(0).toUpperCase();
  document.getElementById('cd-advisor-name').textContent = advisorName;
  document.getElementById('cd-advisor-role').textContent = 'Advisor of ' + ((child && child.studentName) || 'your child');
  document.getElementById('cd-advisor-section').textContent = 'Reg No: ' + ((child && child.regNo) || '—');

  document.getElementById('cd-subtitle').textContent = c.description || '—';
  document.getElementById('cd-category').textContent = c.category || '—';
  document.getElementById('cd-desc').textContent = c.description || '—';
  document.getElementById('cd-date').textContent = c.complaintDate || '—';

  document.getElementById('cd-overlay').classList.add('active');

  if (!c.isRead) {
    fetch(API+'/complaints/'+c._id+'/parent-read', { method:'PUT' }).then(function(){
      c.isRead = true;
    }).catch(function(){});
  }
}

function closeCd() {
  document.getElementById('cd-overlay').classList.remove('active');
}

// ── MEETING SCHEDULE FORM (Parent -> Advisor) ──
function updateMsChild() {
  var sel = document.getElementById('ms-child-input');
  var el = document.getElementById('ms-child-display');
  var child = CHILDREN.find(function(c){ return c.studentId === sel.value; });
  if (child) {
    el.textContent = child.studentName || child.regNo;
    el.classList.remove('placeholder');
  } else {
    el.textContent = CHILDREN.length ? 'Select Child' : 'No child linked';
    el.classList.add('placeholder');
  }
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

// ── MEETING RECIPIENT PICKER (Advisor / Teacher) — Complaint jaisa hi pattern ──
var _mRecType = 'Advisor';
var _mRecSelected = {};
var _mRecLists = { Advisor: [], Teacher: [] };

// ══════════════════════════════════════
// RESOLVE *ALL* ADVISORS (parent ke meeting/complaint recipient picker ke liye)
// Sirf child ka assigned advisor nahi — poori advisor list dikhani hai. Child
// ka apna advisor "Advisor of your child" label ke sath top par rahega.
// Parent hamesha sirf Advisor role ko hi message kar sakta hai — koi Teacher
// tab ya kisi aur role ka option UI mein exist nahi karta (rec-tabs single column hai).
// ══════════════════════════════════════
var ALL_ADVISORS_PARENT = null;

function resolveAllAdvisorsParent() {
  if (ALL_ADVISORS_PARENT) return Promise.resolve(ALL_ADVISORS_PARENT);
  return Promise.all([
    fetch(API+'/advisors/all').then(function(r){ return r.json(); }).catch(function(){ return []; }),
    fetch(API+'/teachers/all').then(function(r){ return r.json(); }).catch(function(){ return []; })
  ]).then(function(res){
    var advisors = Array.isArray(res[0]) ? res[0] : [];
    var teachers = Array.isArray(res[1]) ? res[1] : [];
    var tMap = {};
    teachers.forEach(function(t){ tMap[t._id] = t; });

    // Parent ke apne bachon ke assigned advisors pehchanne ke liye
    var myAdvisorIds = {};
    CHILDREN.forEach(function(c){ if (c.advisorUserId) myAdvisorIds[c.advisorUserId] = true; });

    var seen = {};
    var list = [];
    advisors.forEach(function(a){
      var t = tMap[a.teacher] || {};
      var userId = (t.user && t.user._id) ? t.user._id : t.user;
      if (!userId || seen[a.teacher]) return; // duplicate teacher (multiple batches) ya user account na ho to skip
      seen[a.teacher] = true;

      var isMine = !!myAdvisorIds[userId];
      list.push({
        id: userId,
        name: t.username || a.name || 'Advisor',
        line1: isMine ? 'Advisor of your child' : 'Advisor',
        line2: [a.assigned_program, a.assigned_batch, a.section].filter(Boolean).join(' • '),
        receiverId: userId,
        type: 'Advisor',
        isMine: isMine
      });
    });

    // Bachon ke apne advisors list mein sabse upar dikhayein
    list.sort(function(x, y){ return (y.isMine ? 1 : 0) - (x.isMine ? 1 : 0); });

    ALL_ADVISORS_PARENT = list;
    return ALL_ADVISORS_PARENT;
  });
}

function goToMeetingRecipients() {
  var childSel = document.getElementById('ms-child-input');
  var agenda = document.getElementById('ms-agenda').value.trim();
  var date = document.getElementById('ms-date-input').value;
  var time = document.getElementById('ms-time-input').value;

  if (!childSel.value) { toast('Please select a child first!', 'error'); return; }
  if (!agenda) { toast('Please write the meeting agenda!', 'error'); return; }
  if (!date)   { toast('Please select a meeting date!', 'error'); return; }
  if (!time)   { toast('Please select a start time!', 'error'); return; }

  document.getElementById('meet-step1').style.display = 'none';
  document.getElementById('meet-step2').style.display = 'block';

  _mRecSelected = {};
  _mRecType = 'Advisor';
  updateMRecCount();
  document.querySelectorAll('#meet-step2 .rec-tab').forEach(function(b){ b.classList.remove('active'); });
  var at = document.getElementById('mrectab-Advisor');
  if (at) at.classList.add('active');

  loadMeetingRecipients();
}

function backToMeetingForm() {
  document.getElementById('meet-step1').style.display = 'block';
  document.getElementById('meet-step2').style.display = 'none';
}

function loadMeetingRecipients() {
  var childSel = document.getElementById('ms-child-input');
  var child = CHILDREN.find(function(c){ return c.studentId === childSel.value; });

  resolveAllAdvisorsParent().then(function(list){
    _mRecLists.Advisor = (list || []).map(function(item){
      return {
        id: item.id, name: item.name, line1: item.line1, line2: item.line2,
        receiverId: item.receiverId, studentId: child ? child.studentId : null,
        type: 'Advisor'
      };
    });
    renderMRecList();
  }).catch(function(){});
}

function switchMRecTab(type) {
  _mRecType = type;
  _mRecSelected = {};
  updateMRecCount();
  document.querySelectorAll('#meet-step2 .rec-tab').forEach(function(b){ b.classList.remove('active'); });
  var el = document.getElementById('mrectab-'+type);
  if (el) el.classList.add('active');
  renderMRecList();
}

function renderMRecList() {
  var container = document.getElementById('mrec-list-container');
  if (!container) return;
  var items = _mRecLists[_mRecType] || [];
  if (!items.length) {
    container.innerHTML = '<p style="padding:20px;color:#b0b8cc;text-align:center;">No ' + _mRecType.toLowerCase() + 's found.</p>';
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
        senderId: AUTH.id, senderRole: 'Parent',
        receiverId: rec.receiverId, receiverRole: 'Advisor',
        description: agenda, meetingDate: date, startTime: timeDisp,
        slotTime: '15 Mins', studentId: rec.studentId || null
      })
    }).then(function(r) { return r.json(); });
  });

  Promise.all(promises).then(function(){
    toast('Meeting request sent!', 'success');
    backToMeetingForm();
    document.getElementById('ms-agenda').value = '';
    document.getElementById('ms-date-input').value = ''; updateMsDate();
    document.getElementById('ms-time-input').value = ''; updateMsTime();
    _mRecSelected = {};
    updateMRecCount();
    loadMeetings();
  }).catch(function(){
    toast('Failed to send meeting request', 'error');
  }).finally(function(){
    if (btn) { btn.disabled = false; }
  });
}

function updateCfChildDisplay() {
  var sel = document.getElementById('cf-child');
  var el = document.getElementById('cf-child-display');
  var child = CHILDREN.find(function(c){ return c.studentId === sel.value; });
  if (child) {
    el.textContent = child.studentName || child.regNo;
    el.classList.remove('placeholder');
  } else {
    el.textContent = CHILDREN.length ? 'Select Child' : 'No child linked';
    el.classList.add('placeholder');
  }
}

function updateCatDisplay() {
  var sel = document.getElementById('comp-category');
  var el  = document.getElementById('cp-cat-display');
  if (sel && el) el.textContent = sel.value || 'Academic';
}

function updateCpDate() {
  var val = document.getElementById('comp-date').value;
  var el  = document.getElementById('cp-date-display');
  if (!el) return;
  if (val) {
    var d = new Date(val + 'T00:00:00');
    var months = ['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'];
    el.textContent = d.getDate() + ' ' + months[d.getMonth()] + ' ' + d.getFullYear();
    el.classList.add('filled');
  } else {
    el.textContent = 'Choose Timeline Frame';
    el.classList.remove('filled');
  }
}

// ── COMPLAINT RECIPIENT PICKER (Advisor / Teacher) — same pattern as meeting scheduling ──
var _cRecType = 'Advisor';
var _cRecSelected = {};
var _cRecLists = { Advisor: [], Teacher: [] };

function goToComplaintRecipients() {
  var childSel = document.getElementById('cf-child');
  var desc = document.getElementById('comp-desc').value.trim();
  if (!childSel.value) { toast('Please select a child first','error'); return; }
  if (!desc) { toast('Please write a description','error'); return; }

  document.getElementById('comp-step1').style.display = 'none';
  document.getElementById('comp-step2').style.display = 'block';

  _cRecSelected = {};
  _cRecType = 'Advisor';
  updateCRecCount();
  document.querySelectorAll('#comp-step2 .rec-tab').forEach(function(b){ b.classList.remove('active'); });
  var at = document.getElementById('crectab-Advisor');
  if (at) at.classList.add('active');

  loadComplaintRecipients();
}

function backToComplaintForm() {
  document.getElementById('comp-step1').style.display = 'block';
  document.getElementById('comp-step2').style.display = 'none';
}

function loadComplaintRecipients() {
  var childSel = document.getElementById('cf-child');
  var child = CHILDREN.find(function(c){ return c.studentId === childSel.value; });

  resolveAllAdvisorsParent().then(function(list){
    _cRecLists.Advisor = (list || []).map(function(item){
      return {
        id: item.id, name: item.name, line1: item.line1, line2: item.line2,
        receiverId: item.receiverId, studentId: child ? child.studentId : null,
        type: 'Advisor'
      };
    });
    renderCRecList();
  }).catch(function(){});
}

function switchCRecTab(type) {
  _cRecType = type;
  _cRecSelected = {};
  updateCRecCount();
  document.querySelectorAll('#comp-step2 .rec-tab').forEach(function(b){ b.classList.remove('active'); });
  var el = document.getElementById('crectab-'+type);
  if (el) el.classList.add('active');
  renderCRecList();
}

function renderCRecList() {
  var container = document.getElementById('crec-list-container');
  if (!container) return;
  var items = _cRecLists[_cRecType] || [];
  if (!items.length) {
    container.innerHTML = '<p style="padding:20px;color:#b0b8cc;text-align:center;">No ' + _cRecType.toLowerCase() + 's found.</p>';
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

  var childSel = document.getElementById('cf-child');
  var category = document.getElementById('comp-category').value;
  var desc = document.getElementById('comp-desc').value.trim();
  var date = document.getElementById('comp-date').value || new Date().toISOString().slice(0,10);
  var btn = document.querySelector('#comp-step2 .rec-schedule-btn');
  if (btn) { btn.disabled = true; }

  var promises = selected.map(function(rec){
    return fetch(API+'/complaints', {
      method:'POST', headers:{'Content-Type':'application/json'},
      body: JSON.stringify({
        senderId: AUTH.id,
        senderRole: 'Parent',
        receiverId: rec.receiverId,
        receiverRole: 'Advisor',
        category: category,
        description: desc,
        complaintDate: date,
        studentId: rec.studentId || childSel.value || null
      })
    }).then(function(r){ return r.json(); });
  });

  Promise.all(promises).then(function(){
    toast('Complaint sent!', 'success');
    backToComplaintForm();
    document.getElementById('comp-desc').value = '';
    document.getElementById('comp-date').value = '';
    updateCpDate();
    _cRecSelected = {};
    updateCRecCount();
    loadComplaints();
  }).catch(function(){
    toast('Failed to submit complaint', 'error');
  }).finally(function(){
    if (btn) { btn.disabled = false; }
  });
}

// CHILDREN
function renderChildrenTable() {
  var tbody = document.getElementById('tbl-children');
  document.getElementById('cnt-children').textContent = CHILDREN.length;
  if (!CHILDREN.length) {
    tbody.innerHTML='<tr><td colspan="4" class="no-data">No child linked</td></tr>';
    var emptySel = document.getElementById('cf-child');
    emptySel.innerHTML = '<option value="">No child linked — please contact admin</option>';
    updateCfChildDisplay();
    var emptyMsSel = document.getElementById('ms-child-input');
    if (emptyMsSel) emptyMsSel.innerHTML = '<option value="">No child linked — please contact admin</option>';
    return;
  }
  tbody.innerHTML = CHILDREN.map(function(c,i){
    return '<tr><td>'+(i+1)+'</td><td>'+(c.studentName||'—')+'</td><td>'+(c.regNo||'—')+'</td><td>'+(c.advisorName||'Not Assigned')+'</td></tr>';
  }).join('');

  var sel = document.getElementById('cf-child');
  sel.innerHTML = '<option value="">— Select Child —</option>' + CHILDREN.map(function(c){
    return '<option value="'+c.studentId+'">'+(c.studentName||c.regNo)+'</option>';
  }).join('');
  updateCfChildDisplay();

  var msSel = document.getElementById('ms-child-input');
  if (msSel) {
    msSel.innerHTML = '<option value="">— Select Child —</option>' + CHILDREN.map(function(c){
      return '<option value="'+c.studentId+'">'+(c.studentName||c.regNo)+'</option>';
    }).join('');
  }

  document.getElementById('p-children-badges').innerHTML = CHILDREN.map(function(c){
    return '<span class="p-badge">'+(c.studentName||c.regNo)+'</span>';
  }).join('');
}

function renderChildTabs(context) {
  var wrap = document.getElementById(context+'-child-tabs');
  if (!CHILDREN.length) { wrap.innerHTML = '<p style="color:var(--muted);font-size:13px;">No child linked</p>'; return; }
  if (!ACTIVE_CHILD_REGNO) ACTIVE_CHILD_REGNO = CHILDREN[0].regNo;
  wrap.innerHTML = CHILDREN.map(function(c){
    var active = c.regNo===ACTIVE_CHILD_REGNO ? 'active' : '';
    return '<div class="child-tab '+active+'" onclick="selectChild(\''+c.regNo+'\',\''+context+'\')">'+(c.studentName||c.regNo)+'</div>';
  }).join('');
  if (context==='results') loadResults();
  if (context==='fee') loadFee();
}

function selectChild(regNo, context) {
  ACTIVE_CHILD_REGNO = regNo;
  renderChildTabs(context);
}

// RESULTS
function loadResults() {
  var tbody = document.getElementById('tbl-results');
  if (!ACTIVE_CHILD_REGNO) { tbody.innerHTML='<tr><td colspan="4" class="no-data">Select a child</td></tr>'; return; }
  fetch(API+'/results/all').then(function(r){ return r.json(); })
  .then(function(rows){
    rows = Array.isArray(rows)?rows.filter(function(r){ return r.reg_no===ACTIVE_CHILD_REGNO; }):[];
    document.getElementById('cnt-results').textContent = rows.length;
    if (!rows.length) { tbody.innerHTML='<tr><td colspan="4" class="no-data">No results found</td></tr>'; return; }
    tbody.innerHTML = rows.map(function(r){
      return '<tr><td>'+(r.course_name||'—')+'</td><td>'+(r.section||'—')+'</td><td>'+(r.program||'—')+'</td><td><span class="badge b-blue">'+(r.grade||'—')+'</span></td></tr>';
    }).join('');
  }).catch(function(){ tbody.innerHTML='<tr><td colspan="4" class="no-data" style="color:var(--red)">Load error</td></tr>'; });
}

// FEE
function loadFee() {
  var tbody = document.getElementById('tbl-fee');
  if (!ACTIVE_CHILD_REGNO) { tbody.innerHTML='<tr><td colspan="5" class="no-data">Select a child</td></tr>'; return; }
  fetch(API+'/feeSubmissions/all').then(function(r){ return r.json(); })
  .then(function(rows){
    rows = Array.isArray(rows)?rows.filter(function(r){ return r.reg_no===ACTIVE_CHILD_REGNO; }):[];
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
  var name = AUTH.username||AUTH.email||'Parent';
  var init = name.charAt(0).toUpperCase();
  document.getElementById('sb-av').textContent    = init;
  document.getElementById('sb-name').textContent  = name.toUpperCase();
  document.getElementById('t-av').textContent     = init;
  document.getElementById('t-uname').textContent  = name;
  document.getElementById('profile-av').textContent = init;
  document.getElementById('p-name').textContent   = name;

  fetch(API+'/students/by-parent/'+AUTH.id).then(function(r){ return r.json(); })
  .then(function(d){
    CHILDREN = (d && Array.isArray(d.children)) ? d.children : [];
    if (d && d.parent && d.parent.cnic) {
      document.getElementById('p-cnic').textContent = 'CNIC: ' + d.parent.cnic;
    }
    renderChildrenTable();
    loadHomeFeed();
  })
  .catch(function(){ loadHomeFeed(); });
});
