var ADV_API = '/api'

// ── AUTH (RAR backend: no JWT, plain user object from /api/users/login) ──
function getAuthUser() {
    try { return JSON.parse(localStorage.getItem('authUser') || 'null') } catch (e) { return null }
}

// ── TOAST ──
function showToast(msg, type) {
    var t = document.getElementById('adv-toast')
    if (!t) return
    t.textContent = msg
    t.className = type || 'success'
    t.style.display = 'block'
    setTimeout(function() { t.style.display = 'none' }, 3000)
}

// ── STATE ──
// RAR login response: { user: { id, username, email, role }, is_advisor, teacher_id, advisor_id }
var AUTH = null      // logged-in user
var TEACHER_ID = null // Teacher._id (used as senderId on Teacher actions)
var ADVISOR_ID = null // Advisor._id (used to fetch advisor's roster/fees/meetings/complaints)
var ADVISOR_INFO = null // { batch, program, section } once roster is fetched

// ── PAGE LOAD ──
document.addEventListener('DOMContentLoaded', function() {
    AUTH = getAuthUser()
    if (!AUTH) { window.location.href = 'index.html'; return }

    var role = (AUTH.role || '').toLowerCase()
    TEACHER_ID = AUTH.teacher_id || null
    ADVISOR_ID = AUTH.advisor_id || null

    // Only teachers who are also advisors should land here
    if (role !== 'teacher' && role !== 'advisor') { window.location.href = 'dashboard.html'; return }
    if (!AUTH.is_advisor && !ADVISOR_ID) {
        // Plain teacher (not an advisor) - send to teacher portal instead
        window.location.href = 'teacher-portal.html'; return
    }

    var name = AUTH.username || AUTH.email || 'Advisor'
    var init = name.charAt(0).toUpperCase()
    var el = document.getElementById('sidebar-name')
    var av = document.getElementById('sidebar-avatar')
    var ta = document.getElementById('topbar-avatar')
    var tu = document.getElementById('topbar-username')
    if (el) el.textContent = name.toUpperCase()
    if (av) av.textContent = init
    if (ta) ta.textContent = init
    if (tu) tu.textContent = name

    loadHomeData()
})

// ── SECTION TOGGLE ──
function toggleSection(sec) {
    var hdr = document.getElementById('sec-' + sec)
    var grp = document.getElementById('grp-' + sec)
    if (!hdr || !grp) return
    var isOpen = grp.classList.contains('open')
    grp.classList.toggle('open', !isOpen)
    hdr.classList.toggle('open', !isOpen)
}

// ── NAVIGATION ──
var screenMap = {
    'home':             'Home',
    'teacherMeeting':   'Meeting Schedule',
    'teacherComplaint': 'Submit Complaint',
    'meeting':          'Meeting Schedule',
    'complaint':        'Submit Complaint',
    'students':         'View Student',
    'fee-structure':    'Fee Structure',
    'fee-submission':   'Fee Submission',
    'results':          'Result View',
    'attendance':       'View Attendance',
}

function toggleSidebar(force) {
    var sb = document.querySelector('.sidebar')
    var ov = document.getElementById('sidebar-overlay')
    var open = (typeof force === 'boolean') ? force : !sb.classList.contains('open')
    sb.classList.toggle('open', open)
    ov.classList.toggle('active', open)
}

function showAdv(name) {
    document.querySelectorAll('.screen').forEach(function(s) { s.classList.remove('active') })
    document.querySelectorAll('.nav-item, .nav-item-home').forEach(function(n) { n.classList.remove('active') })
    var target = document.getElementById('screen-' + name)
    if (target) target.classList.add('active')
    var t = document.getElementById('topbar-title')
    if (t) t.textContent = screenMap[name] || name
    var navHome = document.getElementById('nav-home')
    if (name === 'home' && navHome) navHome.classList.add('active')
    else {
        var clicked = document.querySelector('[onclick="showAdv(\'' + name + '\')"]')
        if (clicked) clicked.classList.add('active')
    }
    if (window.innerWidth <= 1024) toggleSidebar(false)

    if (name === 'home')           loadHomeData()
    if (name === 'teacherMeeting')   { loadAdvisorOptions(); loadAsTeacherMeetings() }
    if (name === 'teacherComplaint') { loadAdvisorOptions(); loadAsTeacherComplaints() }
    if (name === 'meeting')        { showMeetStep1(); loadMeetings() }
    if (name === 'complaint')      { showComplaintStep1(); loadComplaints() }
    if (name === 'students')       loadStudents()
    if (name === 'fee-structure')  loadFeeStructure()
    if (name === 'fee-submission') loadFeeSubmission()
    if (name === 'results')        loadResults()
    if (name === 'attendance')     loadAttendance()
}

// ── TABS ──
function switchTab(tabName) {
    document.querySelectorAll('.tab-btn').forEach(function(b) { b.classList.remove('active') })
    document.querySelectorAll('.tab-content').forEach(function(c) { c.classList.remove('active') })
    var btn = document.getElementById('tab-' + tabName)
    var cnt = document.getElementById('tabcontent-' + tabName)
    if (btn) btn.classList.add('active')
    if (cnt) cnt.classList.add('active')
}

// ── HELPERS ──
function advGet(endpoint) {
    return fetch(ADV_API + endpoint).then(function(r) {
        if (!r.ok) throw new Error('HTTP ' + r.status)
        return r.json()
    })
}

function advPost(endpoint, payload, onSuccess, btn) {
    if (btn) { btn.disabled = true; btn.textContent = 'Saving...' }
    fetch(ADV_API + endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload)
    })
    .then(function(r) { return r.json().then(function(d) { return { ok: r.ok, d: d } }) })
    .then(function(res) {
        if (res.ok) { showToast(res.d.message || 'Saved!', 'success'); if (onSuccess) onSuccess(res.d) }
        else showToast(res.d.message || 'Error', 'error')
    })
    .catch(function() { showToast('Server not connected. Run: node server.js', 'error') })
    .finally(function() { if (btn) { btn.disabled = false; btn.textContent = btn.dataset.orig || 'Submit' } })
}

function advPut(endpoint, payload, onSuccess) {
    fetch(ADV_API + endpoint, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload)
    }).then(function(r) { return r.json() }).then(function(d) {
        if (onSuccess) onSuccess(d)
    }).catch(function() { showToast('Update failed', 'error') })
}

function statusBadge(s) {
    if (!s) return '<span style="color:#b0b8cc;">—</span>'
    var cls = 'badge-pending'
    if (s === 'Approved' || s === 'Resolved' || s === 'Scheduled' || s === 'Completed' || s === 'paid' || s === 'Paid') cls = 'badge-approved'
    if (s === 'Cancelled' || s === 'Rejected' || s === 'unpaid' || s === 'Unpaid') cls = 'badge-rejected'
    return '<span class="' + cls + '">' + s + '</span>'
}

function setRows(tbodyId, countId, rows, cols, noMsg, renderFn) {
    var tbody = document.getElementById(tbodyId)
    var cEl   = document.getElementById(countId)
    if (!tbody) return
    if (cEl) cEl.textContent = rows.length + ' record' + (rows.length !== 1 ? 's' : '')
    if (!rows.length) {
        tbody.innerHTML = '<tr><td colspan="' + cols + '" class="no-data">' + (noMsg || 'No records found') + '</td></tr>'
        return
    }
    tbody.innerHTML = rows.map(renderFn).join('')
}

// ══════════════════════════════════════
// ADVISOR ROSTER  (GET /students/my-advised-roster/:teacherId)
// Caches advisor_info { batch, program, section } for use by fee/results screens
// ══════════════════════════════════════
function fetchAdvisorRoster() {
    if (!TEACHER_ID) return Promise.resolve({ advisor_info: null, students: [] })
    return advGet('/students/my-advised-roster/' + TEACHER_ID).then(function(d) {
        ADVISOR_INFO = d.advisor_info || null
        return d
    })
}

// ── HOME ──
var ADV_MEETINGS = []
var ADV_COMPLAINTS = []
var ADV_ROSTER_MAP = {} // reg_no -> { std_name, section, program, contact_no }

function renderMeetingCard(r) {
    var statusCls = 'badge-pending'
    var statusTxt = r.status || 'Pending'
    if (statusTxt === 'Approved') statusCls = 'badge-approved'
    if (statusTxt === 'Cancelled' || statusTxt === 'Rejected') statusCls = 'badge-rejected'

    var replyHtml = ''
    if (r.student_reply) {
        replyHtml = '<div class="meeting-reply">&#128072; ' + r.student_reply + '</div>'
    }

    var dt = r.meetingDate || '—'
    var time = r.startTime || ''
    if (time && time.length === 5) {
        var h = parseInt(time.split(':')[0])
        var m = time.split(':')[1]
        var ampm = h >= 12 ? 'PM' : 'AM'
        h = h % 12 || 12
        time = h + ':' + m + ' ' + ampm
    }

    var rid = r._id
    var meetWith = (r.senderRole === 'Student' || r.senderRole === 'Parent' || r.senderRole === 'Teacher')
        ? (r.senderRole.toUpperCase() + ' REQUEST')
        : (r.receiverRole || 'Student').toUpperCase()
    var unreadCls = !r.advisorRead ? ' unread' : ''
    var boltHtml = !r.advisorRead ? '<div class="mc-bolt"><svg viewBox="0 0 24 24"><polygon points="13 2 3 14 12 14 11 22 21 10 12 10 13 2"/></svg></div>' : ''

    // Action panel: show only if not already approved/rejected, AND only if this
    // advisor is the RECEIVER of the request (not the one who sent it themselves).
    // Jis ne request bheji hai wo khud accept/reject nahi kar sakta — sirf jis ko
    // beji gayi hai wahi decide karega. NOTE: Advisor aur Teacher same insaan ho
    // sakte hain (dual-role), is liye sirf senderId match kaafi nahi — check karo
    // ke usne ye request "Advisor" ke role se khud bheji thi (tab hide karo),
    // "Teacher" ke role se kisi ne advisor ko beji ho (chahe wahi insaan ho) to
    // advisor ko decide karne dena chahiye.
    var isAdvSender = (r.senderId === TEACHER_ID && r.senderRole === 'Advisor')
    var actionPanel = ''
    if (statusTxt === 'Pending' && !isAdvSender) {
        actionPanel = '<div class="meet-action-panel" onclick="event.stopPropagation()">' +
            '<div class="meet-action-btns">' +
                '<button class="btn-approve" onclick="updateMeetingStatus(\'' + rid + '\',\'Approved\')">&#10003; Approve</button>' +
                '<button class="btn-reject"  onclick="updateMeetingStatus(\'' + rid + '\',\'Rejected\')">&#10005; Reject</button>' +
            '</div>' +
        '</div>'
    }

    return '<div class="meeting-card' + unreadCls + '" onclick="openAdvMeetingDossier(\'' + rid + '\')">' + boltHtml +
        '<div class="meeting-card-top">' +
            '<div style="display:flex;gap:8px;align-items:center;">' +
                '<span class="meeting-tag tag-student">&#128100; ' + meetWith + '</span>' +
                '<span class="' + statusCls + '">&#10003; ' + statusTxt + '</span>' +
            '</div>' +
            '<span class="meeting-tag tag-meeting">MEETING</span>' +
        '</div>' +
        '<p class="meeting-topic">' + (r.description || '—') + '</p>' +
        replyHtml +
        '<div class="meeting-meta">' +
            '<span>&#128197; ' + dt + '</span>' +
            '<span>&#128336; ' + time + '</span>' +
        '</div>' +
        actionPanel +
    '</div>'
}

function updateMeetingStatus(id, status) {
    advPut('/meetings/' + id + '/status', { status: status }, function() {
        showToast(status === 'Approved' ? 'Meeting approved!' : 'Meeting rejected!', status === 'Approved' ? 'success' : 'error')
        loadHomeData()
        loadMeetings()
    })
}

// ── ADVISOR MEETING DOSSIER MODAL ──
var AMD_MEETING = null

var TEACHERS_MAP_ADV = {}
var TEACHERS_MAP_ADV_LOADED = false

function ensureTeachersMapAdv() {
    if (TEACHERS_MAP_ADV_LOADED) return Promise.resolve()
    return advGet('/teachers/all').then(function(list) {
        (Array.isArray(list) ? list : []).forEach(function(t) {
            TEACHERS_MAP_ADV[t._id] = { username: t.username || 'Teacher', designation: t.designation || 'Faculty' }
        })
        TEACHERS_MAP_ADV_LOADED = true
    }).catch(function() { TEACHERS_MAP_ADV_LOADED = true })
}

var PARENTS_MAP_ADV = {}
var PARENTS_MAP_ADV_LOADED = false

function ensureParentsMapAdv() {
    if (PARENTS_MAP_ADV_LOADED) return Promise.resolve()
    return advGet('/parents/all').then(function(list) {
        (Array.isArray(list) ? list : []).forEach(function(p) {
            var info = { username: p.username || 'Parent' }
            if (p._id) PARENTS_MAP_ADV[p._id] = info
            if (p.user && p.user._id) PARENTS_MAP_ADV[p.user._id] = info
        })
        PARENTS_MAP_ADV_LOADED = true
    }).catch(function() { PARENTS_MAP_ADV_LOADED = true })
}

// 🔥 FIX: ADV_ROSTER_MAP mein sirf is Advisor ki apni advised roster ke students
// hote hain. Lekin "Advisor Meetings" tab un students ki bhi requests dikhati hai
// jo is advisor ki roster mein nahi (jo sirf Teacher ke taur par unhe message
// karte hain) — is liye unka naam/section/reg-no dossier mein "—" aa raha tha.
// Fallback ke taur par saare students ki poori list bhi cache kar lete hain.
var ALL_STUDENTS_MAP_ADV = {}
var ALL_STUDENTS_MAP_ADV_LOADED = false

function ensureAllStudentsMapAdv() {
    if (ALL_STUDENTS_MAP_ADV_LOADED) return Promise.resolve()
    return advGet('/students/all').then(function(list) {
        (Array.isArray(list) ? list : []).forEach(function(s) {
            var info = {
                std_name: s.username || 'Student',
                std_id: s.reg_no || '—',
                section: s.section || '—',
                program: s.program || '—'
            }
            if (s._id) ALL_STUDENTS_MAP_ADV[s._id] = info
            if (s.reg_no) ALL_STUDENTS_MAP_ADV[s.reg_no] = info
        })
        ALL_STUDENTS_MAP_ADV_LOADED = true
    }).catch(function() { ALL_STUDENTS_MAP_ADV_LOADED = true })
}

function openAdvMeetingDossier(id) {
    var m = ADV_MEETINGS.filter(function(r) { return r._id === id })[0]
    if (!m) return
    AMD_MEETING = m

    Promise.all([ensureTeachersMapAdv(), ensureAllStudentsMapAdv(), ensureParentsMapAdv()]).then(function() { renderAmdContent(m) })
}

function renderAmdContent(m) {
    var sectionLabel = document.getElementById('amd-section-label')

    // 🔥 FIX: Label pehle hardcoded "Meeting Sent To (Student)" tha, chahe
    // meeting Advisor ne bheji ho ya Student/Parent/Teacher ne khud Advisor ko
    // request ki ho. Ab direction ke hisaab se sahi label + sahi card content
    // dikhta hai.
    var isAdvisorSender = (m.senderId === TEACHER_ID) && (m.senderRole === 'Advisor' || m.senderRole === 'Teacher')

    if (isAdvisorSender) {
        // Advisor (ya unki Teacher persona) ne ye meeting khud bheji hai —
        // card mein advisor ka apna record dikhta hai ("Sent by you").
        sectionLabel.textContent = 'Meeting Sent To (' + (m.receiverRole || 'Student') + ')'
        var sender = TEACHERS_MAP_ADV[m.senderId] || {}
        var senderName = sender.username || (m.senderRole === 'Advisor' ? 'Advisor' : 'Teacher')
        document.getElementById('amd-av').textContent = senderName.charAt(0).toUpperCase()
        document.getElementById('amd-student-name').textContent = senderName
        document.getElementById('amd-student-role').textContent = 'Designation: ' + (sender.designation || '—')
        document.getElementById('amd-student-section').textContent = m.senderRole === 'Advisor' ? 'Sent by you (Advisor)' : 'Sent by a Faculty Member'
    } else if (m.senderRole === 'Teacher') {
        // Koi doosra Teacher/colleague ne ye advisor ko meeting bheji hai
        sectionLabel.textContent = 'Meeting Requested By (Teacher)'
        var t = TEACHERS_MAP_ADV[m.senderId] || {}
        var tName = m.senderName || t.username || 'Teacher'
        document.getElementById('amd-av').textContent = tName.charAt(0).toUpperCase()
        document.getElementById('amd-student-name').textContent = tName
        document.getElementById('amd-student-role').textContent = 'Designation: ' + (m.senderDesignation || t.designation || '—')
        document.getElementById('amd-student-section').textContent = 'Faculty Member'
    } else if (m.senderRole === 'Parent') {
        // Parent ne advisor ko meeting bheji hai — pehle ye case handle hi
        // nahi hota tha, Student wale branch mein galat data dikh sakta tha.
        sectionLabel.textContent = 'Meeting Requested By (Parent)'
        var p = PARENTS_MAP_ADV[m.senderId] || {}
        var pName = p.username || 'Parent'
        document.getElementById('amd-av').textContent = pName.charAt(0).toUpperCase()
        document.getElementById('amd-student-name').textContent = pName
        var studentIdKeyP = (m.studentId && typeof m.studentId === 'object') ? m.studentId._id : m.studentId
        var childForParent = ADV_ROSTER_MAP[studentIdKeyP] || ALL_STUDENTS_MAP_ADV[studentIdKeyP] || null
        document.getElementById('amd-student-role').textContent = 'Parent of ' + ((childForParent && childForParent.std_name) || 'Student')
        document.getElementById('amd-student-section').textContent = 'Program: ' + ((childForParent && childForParent.program) || '—') + '  ·  Section: ' + ((childForParent && childForParent.section) || '—') + '  ·  Reg No: ' + ((childForParent && childForParent.std_id) || '—')
    } else {
        // Student ne khud ye meeting request bheji hai
        sectionLabel.textContent = 'Meeting Requested By (Student)'
        var studentIdKey = (m.studentId && typeof m.studentId === 'object') ? m.studentId._id : m.studentId
        var student = ADV_ROSTER_MAP[m.receiverId] || ADV_ROSTER_MAP[m.senderId] || ADV_ROSTER_MAP[studentIdKey]
            || ALL_STUDENTS_MAP_ADV[m.senderId] || ALL_STUDENTS_MAP_ADV[studentIdKey] || ALL_STUDENTS_MAP_ADV[m.receiverId] || null
        var studentName = (student && student.std_name) || 'Student'
        document.getElementById('amd-av').textContent = studentName.charAt(0).toUpperCase()
        document.getElementById('amd-student-name').textContent = studentName
        document.getElementById('amd-student-role').textContent = 'Program: ' + ((student && student.program) || (ADVISOR_INFO && ADVISOR_INFO.program) || '—')
        document.getElementById('amd-student-section').textContent = 'Section: ' + ((student && student.section) || '—') + '  ·  Reg No: ' + ((student && student.std_id) || '—')
    }

    document.getElementById('amd-subtitle').textContent = m.description || '—'
    document.getElementById('amd-desc').textContent = m.description || '—'
    document.getElementById('amd-date').textContent = m.meetingDate || '—'
    document.getElementById('amd-time').textContent = m.startTime || '—'
    document.getElementById('amd-slot').textContent = m.slotTime || '15 Mins'

    var chip = document.getElementById('amd-status-chip')
    chip.textContent = '● ' + (m.status || 'Pending').toUpperCase()

    // 🔥 FIX: Reply label pehle hamesha "Student's Reply" hardcoded tha, chahe
    // meeting Teacher ya Parent ne bheji ho. Ab sender ke hisaab se sahi
    // label (Teacher's Reply / Parent's Reply / Student's Reply) dikhta hai.
    var replyLabelEl = document.getElementById('amd-reply-label')
    var replyTextEl = document.getElementById('amd-reply-text')
    if (m.senderRole === 'Teacher' || isAdvisorSender) {
        replyLabelEl.textContent = "Teacher's Reply"
        replyTextEl.textContent = m.teacher_reply || 'No reply yet.'
    } else if (m.senderRole === 'Parent') {
        replyLabelEl.textContent = "Parent's Reply"
        replyTextEl.textContent = m.parent_reply || 'No reply yet.'
    } else {
        replyLabelEl.textContent = "Student's Reply"
        replyTextEl.textContent = m.student_reply || 'No reply yet.'
    }

    // Sirf tab decision area dikhao jab is advisor ko meeting BEJI GAYI ho —
    // agar advisor ne khud "Advisor" role se ye meeting bheji hai (student ko)
    // to unko apni request accept/reject karne ka option nahi milna chahiye.
    // Lekin agar "Teacher" role se (chahe wahi insaan ho) advisor ko beji gayi
    // hai, to advisor ki taraf se decide karna sahi hai.
    var isAdvSenderAmd = (m.senderId === TEACHER_ID && m.senderRole === 'Advisor')
    var decisionArea = document.getElementById('amd-decision-area')
    decisionArea.style.display = (m.status === 'Pending' && !isAdvSenderAmd) ? 'block' : 'none'

    document.getElementById('amd-overlay').classList.add('active')

    if (!m.advisorRead) {
        advPut('/meetings/' + m._id + '/advisor-read', {}, function() {
            m.advisorRead = true
            var e3 = document.getElementById('home-alerts')
            if (e3) e3.textContent = ADV_MEETINGS.filter(function(r) { return !r.advisorRead }).length
            var container = document.getElementById('home-meetings-list')
            if (container) container.innerHTML = ADV_MEETINGS.map(renderMeetingCard).join('')
        })
    }
}

function closeAmd() {
    document.getElementById('amd-overlay').classList.remove('active')
    AMD_MEETING = null
}

function amdUpdateStatus(status) {
    if (!AMD_MEETING) return
    var remark = (document.getElementById('amd-remark-input').value || '').trim()
    var body = { status: status }
    // Reply field ka naam usi party ke role se tay hota hai jisne meeting
    // bheji thi (jaisa reply-label ke liye upar decide kiya gaya tha) —
    // taake dossier baad mein sahi jagah se reply dikhaye.
    if (remark) {
        if (AMD_MEETING.senderRole === 'Teacher') body.teacherReply = remark
        else if (AMD_MEETING.senderRole === 'Parent') body.parentReply = remark
        else body.studentReply = remark
    }
    advPut('/meetings/' + AMD_MEETING._id + '/status', body, function() {
        showToast(status === 'Approved' ? 'Meeting approved!' : 'Meeting rejected!', status === 'Approved' ? 'success' : 'error')
        document.getElementById('amd-remark-input').value = ''
        closeAmd()
        loadHomeData()
        loadMeetings()
    })
}

// ── ADVISOR COMPLAINT DOSSIER MODAL (view-only) ──
var ACD_COMPLAINT = null

function openAcdComplaintDossier(id) {
    var c = ADV_COMPLAINTS.filter(function(r) { return r._id === id })[0]
    if (!c) return
    ACD_COMPLAINT = c

    Promise.all([ensureTeachersMapAdv(), ensureAllStudentsMapAdv(), ensureParentsMapAdv()]).then(function() { renderAcdContent(c) })
}

function renderAcdContent(c) {
    var senderName = 'Someone'
    var senderRoleLabel = c.senderRole || '—'
    var senderSectionLabel = ''
    var sectionLabel = document.getElementById('acd-section-label')

    // 🔥 FIX: Pehle label hamesha "Filed By" hota tha, chahe advisor ne khud
    // complaint bheji ho. Ab Meeting Dossier ki tarah direction dekh kar
    // sahi label + sahi card (recipient ka, sender ka nahi) dikhta hai.
    var isAdvisorSender = (c.senderId === TEACHER_ID) && (c.senderRole === 'Advisor' || c.senderRole === 'Teacher')

    if (isAdvisorSender) {
        sectionLabel.textContent = 'Complaint Sent To (' + (c.receiverRole || 'Student') + ')'
        if (c.receiverRole === 'Parent') {
            var p = PARENTS_MAP_ADV[c.receiverId] || {}
            senderName = p.username || 'Parent'
            var studentIdKeyP = (c.studentId && typeof c.studentId === 'object') ? c.studentId._id : c.studentId
            var childForParent = ADV_ROSTER_MAP[studentIdKeyP] || ALL_STUDENTS_MAP_ADV[studentIdKeyP] || null
            senderRoleLabel = 'Parent of ' + ((childForParent && childForParent.std_name) || 'Student')
            senderSectionLabel = 'Program: ' + ((childForParent && childForParent.program) || '—') + '  ·  Section: ' + ((childForParent && childForParent.section) || '—') + '  ·  Reg No: ' + ((childForParent && childForParent.std_id) || '—')
        } else if (c.receiverRole === 'Teacher') {
            var t = TEACHERS_MAP_ADV[c.receiverId] || {}
            senderName = t.username || 'Teacher'
            senderRoleLabel = 'Teacher' + (t.designation ? ' — ' + t.designation : '')
        } else {
            var studentIdKey = (c.studentId && typeof c.studentId === 'object') ? c.studentId._id : c.studentId
            var s = ADV_ROSTER_MAP[c.receiverId] || ADV_ROSTER_MAP[studentIdKey] || ALL_STUDENTS_MAP_ADV[c.receiverId] || ALL_STUDENTS_MAP_ADV[studentIdKey] || {}
            senderName = s.std_name || 'Student'
            senderRoleLabel = 'Student' + (s.section ? ' — Section ' + s.section : '')
            senderSectionLabel = 'Program: ' + (s.program || '—') + '  ·  Reg No: ' + (s.std_id || '—')
        }
    } else if (c.senderRole === 'Teacher' || c.senderRole === 'Advisor') {
        var t = TEACHERS_MAP_ADV[c.senderId] || {}
        senderName = c.senderName || t.username || (c.senderRole === 'Advisor' ? 'Advisor' : 'Teacher')
        senderRoleLabel = c.senderRole + (t.designation ? ' — ' + t.designation : (c.senderDesignation ? ' — ' + c.senderDesignation : ''))
        sectionLabel.textContent = 'Complaint Filed By (' + c.senderRole + ')'
    } else if (c.senderRole === 'Parent') {
        var p = PARENTS_MAP_ADV[c.senderId] || {}
        senderName = p.username || 'Parent'
        // 🔥 FIX: Pehle sirf "Parent" dikhta tha — ab jis child ke baray mein
        // complaint hai uska naam, section aur Reg No bhi dikhta hai.
        var studentIdKeyParSender = (c.studentId && typeof c.studentId === 'object') ? c.studentId._id : c.studentId
        var childForSenderParent = ADV_ROSTER_MAP[studentIdKeyParSender] || ALL_STUDENTS_MAP_ADV[studentIdKeyParSender] || null
        senderRoleLabel = 'Parent of ' + ((childForSenderParent && childForSenderParent.std_name) || 'Student')
        senderSectionLabel = 'Program: ' + ((childForSenderParent && childForSenderParent.program) || '—') + '  ·  Section: ' + ((childForSenderParent && childForSenderParent.section) || '—') + '  ·  Reg No: ' + ((childForSenderParent && childForSenderParent.std_id) || '—')
        sectionLabel.textContent = 'Complaint Filed By (Parent)'
    } else if (c.senderRole === 'Student') {
        var studentIdKey = (c.studentId && typeof c.studentId === 'object') ? c.studentId._id : c.studentId
        var s = ADV_ROSTER_MAP[c.senderId] || ADV_ROSTER_MAP[studentIdKey] || ALL_STUDENTS_MAP_ADV[c.senderId] || ALL_STUDENTS_MAP_ADV[studentIdKey] || {}
        senderName = s.std_name || 'Student'
        senderRoleLabel = 'Student' + (s.section ? ' — Section ' + s.section : '')
        senderSectionLabel = 'Program: ' + (s.program || '—') + '  ·  Reg No: ' + (s.std_id || '—')
        sectionLabel.textContent = 'Complaint Filed By (Student)'
    }

    document.getElementById('acd-av').textContent = senderName.charAt(0).toUpperCase()
    document.getElementById('acd-sender-name').textContent = senderName
    document.getElementById('acd-sender-role').textContent = senderRoleLabel
    document.getElementById('acd-sender-section').textContent = senderSectionLabel

    document.getElementById('acd-subtitle').textContent = c.description || '—'
    document.getElementById('acd-category').textContent = c.category || '—'
    document.getElementById('acd-desc').textContent = c.description || '—'
    document.getElementById('acd-date').textContent = c.complaintDate || '—'

    document.getElementById('acd-overlay').classList.add('active')

    if (!c.isRead) {
        advPut('/complaints/' + c._id + '/advisor-read', {}, function() {
            c.isRead = true
            var container = document.getElementById('home-complaints-list')
            if (container) container.innerHTML = ADV_COMPLAINTS.map(function(r) {
                var unreadCls = !r.isRead ? ' unread' : ''
                var boltHtml = !r.isRead ? '<div class="mc-bolt"><svg viewBox="0 0 24 24"><polygon points="13 2 3 14 12 14 11 22 21 10 12 10 13 2"/></svg></div>' : ''
                return '<div class="meeting-card' + unreadCls + '" onclick="openAcdComplaintDossier(\'' + r._id + '\')">' + boltHtml +
                    '<div class="meeting-card-top">' +
                        '<div style="display:flex;gap:8px;align-items:center;">' +
                            '<span class="meeting-tag tag-student">&#128100; ' + (r.senderRole || 'PARENT').toUpperCase() + '</span>' +
                        '</div>' +
                        '<span class="meeting-tag tag-meeting">COMPLAINT</span>' +
                    '</div>' +
                    '<p class="meeting-topic">' + (r.description || '—').substring(0, 100) + '</p>' +
                    '<div class="meeting-meta"><span>' + (r.complaintDate || '—') + '</span></div>' +
                '</div>'
            }).join('')
        })
    }
}

function closeAcd() {
    document.getElementById('acd-overlay').classList.remove('active')
    ACD_COMPLAINT = null
}

function loadHomeData() {
    if (!ADVISOR_ID) {
        var c1 = document.getElementById('home-meetings-list')
        if (c1) c1.innerHTML = '<p style="color:#b0b8cc;font-size:14px;">No advisor profile linked to this account.</p>'
        return
    }
    fetchAdvisorRoster().then(function(d) {
        var students = (d && d.students) || []
        ADV_ROSTER_MAP = {}
        students.forEach(function(s) {
            ADV_ROSTER_MAP[s.student_mongo_id] = s   // keyed by Mongo _id (matches meeting.receiverId for Student)
            ADV_ROSTER_MAP[s.std_id] = s             // also keyed by reg_no (for student-initiated requests)
        })
        return advGet('/meetings/advisor-fetch/' + TEACHER_ID)
    }).then(function(rows) {
        rows = Array.isArray(rows) ? rows : []
        ADV_MEETINGS = rows
        var unread   = rows.filter(function(r) { return !r.advisorRead }).length
        var pending  = rows.filter(function(r) { return r.status === 'Pending' }).length
        var approved = rows.filter(function(r) { return r.status === 'Approved' || r.status === 'Scheduled' }).length
        var el = document.getElementById('home-pending');  if (el) el.textContent = pending
        var e2 = document.getElementById('home-approved'); if (e2) e2.textContent = approved
        var e3 = document.getElementById('home-alerts');   if (e3) e3.textContent = unread
        var container = document.getElementById('home-meetings-list')
        if (!container) return
        if (!rows.length) { container.innerHTML = '<p style="color:#b0b8cc;font-size:14px;padding:8px 0;">No meetings yet.</p>'; return }
        container.innerHTML = rows.map(renderMeetingCard).join('')
    }).catch(function() {
        var c = document.getElementById('home-meetings-list')
        if (c) c.innerHTML = '<p style="color:#e53e3e;font-size:13px;">Could not load. Make sure server is running.</p>'
    })
    // Merge two complaint sources: complaints THIS advisor authored (sender-side) and
    // complaints SENT TO this advisor by others e.g. a Parent (receiver-side, via teacher-fetch).
    Promise.all([
        advGet('/complaints/advisor-teacher-fetch/' + ((AUTH && AUTH.id) || '')).catch(function() { return [] }),
        TEACHER_ID ? advGet('/complaints/teacher-fetch/' + TEACHER_ID).catch(function() { return [] }) : Promise.resolve([])
    ]).then(function(results) {
        var rows = [].concat(results[0] || [], results[1] || [])
        // de-duplicate by _id in case the same complaint appears in both lists
        var seen = {}
        rows = rows.filter(function(r) { if (seen[r._id]) return false; seen[r._id] = true; return true })
        rows.sort(function(a, b) { return new Date(b.createdAt) - new Date(a.createdAt) })

        var container = document.getElementById('home-complaints-list')
        if (!container) return
        ADV_COMPLAINTS = rows
        if (!rows.length) { container.innerHTML = '<p style="color:#b0b8cc;font-size:14px;padding:8px 0;">No complaints yet.</p>'; return }
        container.innerHTML = rows.map(function(r) {
            var unreadCls = !r.isRead ? ' unread' : ''
            var boltHtml = !r.isRead ? '<div class="mc-bolt"><svg viewBox="0 0 24 24"><polygon points="13 2 3 14 12 14 11 22 21 10 12 10 13 2"/></svg></div>' : ''
            return '<div class="meeting-card' + unreadCls + '" onclick="openAcdComplaintDossier(\'' + r._id + '\')">' + boltHtml +
                '<div class="meeting-card-top">' +
                    '<div style="display:flex;gap:8px;align-items:center;">' +
                        '<span class="meeting-tag tag-student">&#128100; ' + (r.senderRole || 'PARENT').toUpperCase() + '</span>' +
                    '</div>' +
                    '<span class="meeting-tag tag-meeting">COMPLAINT</span>' +
                '</div>' +
                '<p class="meeting-topic">' + (r.description || '—').substring(0, 100) + '</p>' +
                '<div class="meeting-meta"><span>' + (r.complaintDate || '—') + '</span></div>' +
            '</div>'
        }).join('')
    }).catch(function() {})
}

// ══════════════════════════════════════
// MEETING SCHEDULE — RAR /api/meetings
// senderId = Teacher._id (acting as Advisor), senderRole = 'Advisor'
// receiverId/receiverRole + optional studentId/parentId for proper linking
// ══════════════════════════════════════

function updateDateDisplay() {
    var val = document.getElementById('ms-date-input').value
    var el  = document.getElementById('ms-date-display')
    if (!el) return
    if (val) {
        var d = new Date(val + 'T00:00:00')
        var months = ['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec']
        el.textContent = d.getDate() + ' ' + months[d.getMonth()] + ' ' + d.getFullYear()
        el.classList.remove('placeholder')
    } else {
        el.textContent = 'Select Target Date Window'
        el.classList.add('placeholder')
    }
}

function updateTimeDisplay() {
    var val = document.getElementById('ms-time-input').value
    var el  = document.getElementById('ms-time-display')
    if (!el || !val) return
    var h = parseInt(val.split(':')[0])
    var m = val.split(':')[1]
    var ampm = h >= 12 ? 'PM' : 'AM'
    h = h % 12 || 12
    el.textContent = h + ':' + m + ' ' + ampm
}

function showMeetStep1() {
    var s1 = document.getElementById('meet-step1')
    var s2 = document.getElementById('meet-step2')
    if (s1) s1.style.display = 'block'
    if (s2) s2.style.display = 'none'
}

function showComplaintStep1() {
    var s1 = document.getElementById('comp-step1')
    var s2 = document.getElementById('comp-step2')
    if (s1) s1.style.display = 'block'
    if (s2) s2.style.display = 'none'
}

// ── Recipients state — now backed by real roster data (students) fetched from RAR ──
var _recType = 'Student'
var _recSelected = {}
var _recLists = { Student: [], Parent: [], Teacher: [] }
var _rosterLoaded = false

function goToRecipients() {
    var agenda = document.getElementById('ms-agenda').value.trim()
    var date   = document.getElementById('ms-date-input').value
    var time   = document.getElementById('ms-time-input').value
    if (!agenda) { showToast('Enter meeting agenda', 'error'); return }
    if (!date)   { showToast('Select meeting date', 'error'); return }

    document.getElementById('meet-step1').style.display = 'none'
    document.getElementById('meet-step2').style.display = 'block'

    _recSelected = {}
    _recType = 'Student'
    updateRecCount()

    document.querySelectorAll('.rec-tab').forEach(function(b) { b.classList.remove('active') })
    var st = document.getElementById('rectab-Student')
    if (st) st.classList.add('active')

    updateRecInputPlaceholder()
    loadRosterForRecipients()
}

function loadRosterForRecipients() {
    fetchAdvisorRoster().then(function(d) {
        var students = d.students || []
        _recLists.Student = students.map(function(s) {
            return {
                id: s.student_mongo_id, name: s.std_name, regNo: s.std_id,
                extra: s.father_name, contact: s.contact_no,
                studentId: s.student_mongo_id, parentId: s.parent_mongo_id,
                line1: 'Reg No: ' + (s.std_id || '—'),
                line2: 'Father: ' + (s.father_name || '—'),
                type: 'Student'
            }
        })
        // Parents derived from same roster (each student's linked parent)
        _recLists.Parent = students.filter(function(s) { return s.parent_mongo_id }).map(function(s) {
            return {
                id: s.parent_mongo_id, name: s.father_name || ('Parent of ' + s.std_name),
                regNo: s.std_id, extra: s.std_name, contact: s.contact_no,
                studentId: s.student_mongo_id, parentId: s.parent_mongo_id,
                line1: 'Student: ' + (s.std_name || '—'),
                line2: 'Reg No: ' + (s.std_id || '—'),
                type: 'Parent'
            }
        })
        renderRecList()
    }).catch(function() {
        showToast('Could not load roster for recipients', 'error')
    })

    // Teachers list — RAR: GET /teachers/all-except/:loggedUserId
    var excludeId = (AUTH && AUTH.id) || ''
    advGet('/teachers/all-except/' + excludeId).then(function(list) {
        list = Array.isArray(list) ? list : []
        _recLists.Teacher = list.map(function(t) {
            return {
                id: t.teacher_id, name: t.name, regNo: t.f_id, extra: t.designation,
                teacherUserId: t.teacher_id,
                line1: 'Faculty ID: ' + (t.f_id || '—'),
                line2: t.designation || '—',
                type: 'Teacher'
            }
        })
        if (_recType === 'Teacher') renderRecList()
    }).catch(function() {})
}

function backToMeetForm() {
    document.getElementById('meet-step1').style.display = 'block'
    document.getElementById('meet-step2').style.display = 'none'
}

function switchRecTab(type) {
    _recType = type
    _recSelected = {}
    updateRecCount()
    document.querySelectorAll('.rec-tab').forEach(function(b) { b.classList.remove('active') })
    var el = document.getElementById('rectab-' + type)
    if (el) el.classList.add('active')
    updateRecInputPlaceholder()
    renderRecList()
}

function updateRecInputPlaceholder() {
    // Manual-entry form is hidden — recipients now come from real DB roster (RAR pattern)
    var form = document.getElementById('rec-add-form')
    if (form) form.style.display = 'none'
}

// Manual add disabled: RAR backend identifies recipients by real Mongo IDs
// (studentId / parentId / teacher user id), which a free-text form cannot produce safely.
function addRecipientManually() {
    showToast('Recipients are loaded from your advised roster. Manual entries are not supported on this backend.', 'error')
}

function deleteRecipient(id) {
    // Roster-backed list — nothing to delete, only de-select
    if (_recSelected[id]) {
        delete _recSelected[id]
        updateRecCount()
        renderRecList()
    }
}

function renderRecList() {
    var container = document.getElementById('rec-list-container')
    if (!container) return
    var items = _recLists[_recType] || []
    if (!items.length) {
        container.innerHTML = '<p style="padding:20px;color:#b0b8cc;text-align:center;">No ' + _recType.toLowerCase() + 's found in your advised roster.</p>'
        return
    }
    container.innerHTML = items.map(function(item) {
        var isChecked = !!_recSelected[item.id]
        return '<div class="rec-item" onclick="toggleRecItem(\'' + item.id + '\')">' +
            '<div class="rec-item-info">' +
                '<h4>' + (item.name || '—') + '</h4>' +
                (item.line1 ? '<p>' + item.line1 + '</p>' : '') +
                (item.line2 ? '<p>' + item.line2 + '</p>' : '') +
            '</div>' +
            '<div style="display:flex;align-items:center;gap:8px;">' +
                '<div class="rec-checkbox' + (isChecked ? ' checked' : '') + '" id="chk-' + item.id + '"></div>' +
            '</div>' +
        '</div>'
    }).join('')
}

function toggleRecItem(id) {
    var items = _recLists[_recType] || []
    var item  = null
    for (var i = 0; i < items.length; i++) { if (items[i].id === id) { item = items[i]; break } }
    if (!item) return

    if (_recSelected[id]) {
        delete _recSelected[id]
    } else {
        _recSelected[id] = item
    }
    var chk = document.getElementById('chk-' + id)
    if (chk) {
        if (_recSelected[id]) chk.classList.add('checked')
        else chk.classList.remove('checked')
    }
    updateRecCount()
}

function updateRecCount() {
    var cnt = Object.keys(_recSelected).length
    var el = document.getElementById('rec-selected-count')
    if (el) el.textContent = cnt
}

function submitMeetingFromRecipients() {
    var agenda = document.getElementById('ms-agenda').value.trim()
    var date   = document.getElementById('ms-date-input').value
    var time   = document.getElementById('ms-time-input').value
    var selected = Object.values(_recSelected)

    if (!selected.length) { showToast('Select at least one recipient', 'error'); return }

    var btn = document.querySelector('.rec-schedule-btn')
    if (btn) { btn.disabled = true }

    var meetingPromises = selected.map(function(rec) {
        var receiverId, receiverRole
        if (rec.type === 'Student') { receiverId = rec.studentId; receiverRole = 'Student' }
        else if (rec.type === 'Parent') { receiverId = rec.parentId; receiverRole = 'Parent' }
        else { receiverId = rec.teacherUserId; receiverRole = 'Teacher' }

        return fetch(ADV_API + '/meetings', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
                senderId: TEACHER_ID,
                senderRole: 'Advisor',
                receiverId: receiverId,
                receiverRole: receiverRole,
                description: agenda,
                meetingDate: date,
                startTime: time,
                slotTime: '15 Mins',
                studentId: rec.studentId || null,
                parentId: rec.parentId || null
            })
        }).then(function(r) { return r.json() })
    })

    Promise.all(meetingPromises).then(function() {
        showToast('Meeting scheduled!', 'success')
        backToMeetForm()
        loadMeetings()
        document.getElementById('ms-agenda').value = ''
        document.getElementById('ms-date-input').value = ''
        var dd = document.getElementById('ms-date-display')
        if (dd) { dd.textContent = 'Select Target Date Window'; dd.classList.add('placeholder') }
        document.getElementById('ms-time-input').value = '10:00'
        updateTimeDisplay()
        _recSelected = {}
        updateRecCount()
    }).catch(function() {
        showToast('Error scheduling meeting', 'error')
    }).finally(function() {
        if (btn) { btn.disabled = false }
    })
}

function loadMeetings() {
    var tbody = document.getElementById('meet-table-body')
    if (!tbody) return
    tbody.innerHTML = '<tr><td colspan="8" class="no-data">Loading...</td></tr>'
    advGet('/meetings/advisor-fetch/' + TEACHER_ID).then(function(rows) {
        rows = Array.isArray(rows) ? rows : []
        ADV_MEETINGS = rows
        setRows('meet-table-body', 'meet-count', rows, 8, 'No meetings yet', function(r, i) {
            var withWho = (r.senderRole === 'Student' || r.senderRole === 'Parent' || r.senderRole === 'Teacher') ? (r.senderRole + ' Request') : (r.receiverRole || 'Student')
            return '<tr><td>' + (i+1) + '</td><td>' + withWho + '</td><td>' + (r.description ? r.description.substring(0,20) : '—') + '</td><td>' + (r.description||'—') + '</td><td>' + (r.meetingDate||'—') + '</td><td>' + (r.startTime||'—') + '</td><td>' + statusBadge(r.status) + '</td><td><button class="mini-btn" onclick="openAdvMeetingDossier(\'' + r._id + '\')">View</button></td></tr>'
        })
    }).catch(function() {
        tbody.innerHTML = '<tr><td colspan="8" class="no-data">Could not load.</td></tr>'
    })
}

// ══════════════════════════════════════
// COMPLAINT — RAR /api/complaints
// ══════════════════════════════════════
function updateCatDisplay() {
    var sel = document.getElementById('comp-category')
    var el  = document.getElementById('cp-cat-display')
    if (sel && el) el.textContent = sel.value || 'Academic'
}

function updateCpDate() {
    var val = document.getElementById('comp-date').value
    var el  = document.getElementById('cp-date-display')
    if (!el) return
    if (val) {
        var d = new Date(val + 'T00:00:00')
        var months = ['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec']
        el.textContent = d.getDate() + ' ' + months[d.getMonth()] + ' ' + d.getFullYear()
        el.classList.add('filled')
    } else {
        el.textContent = 'Choose Timeline Frame'
        el.classList.remove('filled')
    }
}

// ── COMPLAINT RECIPIENT PICKER (Student / Parent / Teacher) — same pattern as meeting scheduling ──
var _cRecType = 'Student'
var _cRecSelected = {}
var _cRecLists = { Student: [], Parent: [], Teacher: [] }

function goToComplaintRecipients() {
    var desc = document.getElementById('comp-desc').value.trim()
    if (!desc) { showToast('Enter description', 'error'); return }

    document.getElementById('comp-step1').style.display = 'none'
    document.getElementById('comp-step2').style.display = 'block'

    _cRecSelected = {}
    _cRecType = 'Student'
    updateCRecCount()

    document.querySelectorAll('#comp-step2 .rec-tab').forEach(function(b) { b.classList.remove('active') })
    var st = document.getElementById('crectab-Student')
    if (st) st.classList.add('active')

    loadComplaintRecipients()
}

function backToComplaintForm() {
    document.getElementById('comp-step1').style.display = 'block'
    document.getElementById('comp-step2').style.display = 'none'
}

function loadComplaintRecipients() {
    fetchAdvisorRoster().then(function(d) {
        var students = d.students || []
        _cRecLists.Student = students.map(function(s) {
            return {
                id: s.student_mongo_id, name: s.std_name,
                studentId: s.student_mongo_id, parentId: null,
                line1: 'Reg No: ' + (s.std_id || '—'),
                line2: 'Father: ' + (s.father_name || '—'),
                receiverId: s.student_mongo_id,
                type: 'Student'
            }
        })
        // Parents derived from same roster (each student's linked parent)
        _cRecLists.Parent = students.filter(function(s) { return s.parent_mongo_id }).map(function(s) {
            return {
                id: s.parent_mongo_id, name: s.father_name || ('Parent of ' + s.std_name),
                studentId: s.student_mongo_id, parentId: s.parent_mongo_id,
                line1: 'Student: ' + (s.std_name || '—'),
                line2: 'Reg No: ' + (s.std_id || '—'),
                receiverId: s.parent_mongo_id,
                type: 'Parent'
            }
        })
        renderCRecList()
    }).catch(function() {
        showToast('Could not load roster for recipients', 'error')
    })

    var excludeId = (AUTH && AUTH.id) || ''
    advGet('/teachers/all-except/' + excludeId).then(function(list) {
        list = Array.isArray(list) ? list : []
        _cRecLists.Teacher = list.map(function(t) {
            return {
                id: t.teacher_id, name: t.name,
                line1: 'Faculty ID: ' + (t.f_id || '—'),
                line2: t.designation || '—',
                receiverId: t.teacher_id, studentId: null, parentId: null,
                type: 'Teacher'
            }
        })
        if (_cRecType === 'Teacher') renderCRecList()
    }).catch(function() {})
}

function switchCRecTab(type) {
    _cRecType = type
    _cRecSelected = {}
    updateCRecCount()
    document.querySelectorAll('#comp-step2 .rec-tab').forEach(function(b) { b.classList.remove('active') })
    var el = document.getElementById('crectab-' + type)
    if (el) el.classList.add('active')
    renderCRecList()
}

function renderCRecList() {
    var container = document.getElementById('crec-list-container')
    if (!container) return
    var items = _cRecLists[_cRecType] || []
    if (!items.length) {
        container.innerHTML = '<p style="padding:20px;color:#b0b8cc;text-align:center;">No ' + _cRecType.toLowerCase() + 's found in your advised roster.</p>'
        return
    }
    container.innerHTML = items.map(function(item) {
        var isChecked = !!_cRecSelected[item.id]
        return '<div class="rec-item" onclick="toggleCRecItem(\'' + item.id + '\')">' +
            '<div class="rec-item-info">' +
                '<h4>' + (item.name || '—') + '</h4>' +
                (item.line1 ? '<p>' + item.line1 + '</p>' : '') +
                (item.line2 ? '<p>' + item.line2 + '</p>' : '') +
            '</div>' +
            '<div class="rec-checkbox' + (isChecked ? ' checked' : '') + '" id="crec-chk-' + item.id + '"></div>' +
        '</div>'
    }).join('')
}

function toggleCRecItem(id) {
    var items = _cRecLists[_cRecType] || []
    var item = null
    for (var i = 0; i < items.length; i++) { if (items[i].id === id) { item = items[i]; break } }
    if (!item) return

    if (_cRecSelected[id]) { delete _cRecSelected[id] }
    else { _cRecSelected[id] = item }

    var chk = document.getElementById('crec-chk-' + id)
    if (chk) {
        if (_cRecSelected[id]) chk.classList.add('checked')
        else chk.classList.remove('checked')
    }
    updateCRecCount()
}

function updateCRecCount() {
    var el = document.getElementById('crec-selected-count')
    if (el) el.textContent = Object.keys(_cRecSelected).length
}

function submitComplaintFromRecipients() {
    var selected = Object.values(_cRecSelected)
    if (!selected.length) { showToast('Select at least one recipient', 'error'); return }

    var category = document.getElementById('comp-category').value
    var desc = document.getElementById('comp-desc').value.trim()
    var date = document.getElementById('comp-date').value || new Date().toISOString().slice(0, 10)
    var btn = document.querySelector('#comp-step2 .rec-schedule-btn')
    if (btn) { btn.disabled = true }

    var promises = selected.map(function(rec) {
        return fetch(ADV_API + '/complaints', {
            method: 'POST', headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
                // 🔥 FIX: Pehle yahan senderId = AUTH.id (User._id) aur senderRole
                // hamesha 'Teacher' bheja jata tha — chahe complaint "AS AN ADVISOR"
                // se hi kiyon na bheji jaye. TEACHERS_MAP_ADV sirf Teacher._id se
                // keyed hai, is liye User._id se lookup hamesha fail hota tha aur
                // dossier mein generic "Teacher / Teacher" dikhta tha, "Filed By"
                // label bhi galat rehta (asal mein ye khud advisor ne bheji thi).
                // Ab Meeting wala hi sahi pattern: TEACHER_ID + senderRole 'Advisor'.
                senderId: TEACHER_ID,
                senderRole: 'Advisor',
                receiverId: rec.receiverId,
                receiverRole: rec.type,
                category: category,
                description: desc,
                complaintDate: date,
                studentId: rec.studentId || null,
                parentId: rec.parentId || null
            })
        }).then(function(r) { return r.json() })
    })

    Promise.all(promises).then(function() {
        showToast('Complaint sent!', 'success')
        backToComplaintForm()
        document.getElementById('comp-desc').value = ''
        document.getElementById('comp-date').value = ''
        var dd = document.getElementById('cp-date-display')
        if (dd) { dd.textContent = 'Choose Timeline Frame'; dd.classList.remove('filled') }
        _cRecSelected = {}
        updateCRecCount()
        loadComplaints()
    }).catch(function() {
        showToast('Error sending complaint', 'error')
    }).finally(function() {
        if (btn) { btn.disabled = false }
    })
}

function loadComplaints() {
    var tbody = document.getElementById('comp-table-body')
    if (!tbody) return
    tbody.innerHTML = '<tr><td colspan="5" class="no-data">Loading...</td></tr>'
    Promise.all([
        advGet('/complaints/advisor-teacher-fetch/' + ((AUTH && AUTH.id) || '')).catch(function() { return [] }),
        TEACHER_ID ? advGet('/complaints/teacher-fetch/' + TEACHER_ID).catch(function() { return [] }) : Promise.resolve([])
    ]).then(function(results) {
        var rows = [].concat(results[0] || [], results[1] || [])
        var seen = {}
        rows = rows.filter(function(r) { if (seen[r._id]) return false; seen[r._id] = true; return true })
        rows.sort(function(a, b) { return new Date(b.createdAt) - new Date(a.createdAt) })
        ADV_COMPLAINTS = rows

        setRows('comp-table-body', 'comp-count', rows, 5, 'No complaints yet', function(r, i) {
            var desc = (r.description||'').substring(0,50) + (r.description && r.description.length > 50 ? '...' : '')
            return '<tr><td>' + (i+1) + '</td><td>' + (r.category||'—') + '</td><td>' + desc + '</td><td>' + (r.complaintDate||'—') + '</td><td><button class="mini-btn" onclick="openAcdComplaintDossier(\'' + r._id + '\')">View</button></td></tr>'
        })
    }).catch(function() {
        tbody.innerHTML = '<tr><td colspan="5" class="no-data">Could not load.</td></tr>'
    })
}

// ── STUDENTS — Card Style (GET /students/my-advised-roster/:teacherId) ──
function loadStudents() {
    var container = document.getElementById('vs-list')
    var badge     = document.getElementById('vs-active-badge')
    if (!container) return
    container.innerHTML = '<p style="color:#b0b8cc;font-size:14px;text-align:center;padding:20px;">Loading...</p>'
    fetchAdvisorRoster().then(function(d) {
        var rows = d.students || []
        if (badge) badge.textContent = rows.length + ' Active'
        if (!rows.length) {
            container.innerHTML = '<p style="color:#b0b8cc;font-size:14px;text-align:center;padding:20px;">No students found.</p>'
            return
        }
        container.innerHTML = rows.map(function(r) {
            var initial = (r.std_name || 'S').charAt(0).toUpperCase()
            return '<div class="vs-card">' +
                '<div class="vs-avatar">' + initial + '</div>' +
                '<div class="vs-info">' +
                    '<div class="vs-name">' + (r.std_name||'—') + '</div>' +
                    '<div class="vs-father">Father Name: ' + (r.father_name||'—') + '</div>' +
                    '<div class="vs-phone">' +
                        '<svg viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" stroke-width="2"><path d="M22 16.92v3a2 2 0 01-2.18 2 19.79 19.79 0 01-8.63-3.07A19.5 19.5 0 013.07 9.81a19.79 19.79 0 01-3.07-8.67A2 2 0 012 0h3a2 2 0 012 1.72c.127.96.361 1.903.7 2.81a2 2 0 01-.45 2.11L6.09 7.91a16 16 0 006 6l1.27-1.27a2 2 0 012.11-.45c.907.339 1.85.573 2.81.7A2 2 0 0122 14.92z"/></svg>' +
                        ' ' + (r.contact_no || '—') +
                    '</div>' +
                '</div>' +
                '<div class="vs-right">' +
                    '<div class="vs-regno">' + (r.std_id||'—') + '</div>' +
                    '<div class="vs-section">Section ' + (r.section||'A') + '</div>' +
                '</div>' +
            '</div>'
        }).join('')
    }).catch(function() {
        container.innerHTML = '<p style="color:#e53e3e;font-size:13px;text-align:center;padding:20px;">Could not load students.</p>'
    })
}

// ── FEE STRUCTURE (3-dropdown filter: Session / Program / Semester → GET /feeSchedules/filter) ──
var FS_SESSIONS = []
var FS_PROGRAMS = []
var _fsPopulated = false

function loadFeeStructure() {
    if (_fsPopulated) { loadFsInstallments(); return }

    Promise.all([ fetchAdvisorRoster(), advGet('/sessions'), advGet('/programs') ]).then(function(res) {
        var sessions = res[1], programs = res[2]
        FS_SESSIONS = Array.isArray(sessions) ? sessions : []
        FS_PROGRAMS = Array.isArray(programs) ? programs : []

        var sSel = document.getElementById('fs-session')
        sSel.innerHTML = '<option value="">-- Select Session --</option>' +
            FS_SESSIONS.map(function(s) { return '<option value="' + s._id + '">' + (s.session_name || '—') + '</option>' }).join('')

        var pSel = document.getElementById('fs-program')
        pSel.innerHTML = '<option value="">-- Select Program --</option>' +
            FS_PROGRAMS.map(function(p) { return '<option value="' + p._id + '">' + (p.program_name || '—') + '</option>' }).join('')

        // Default: advisor's own program, and most recently added session
        if (ADVISOR_INFO && ADVISOR_INFO.program) {
            var match = FS_PROGRAMS.filter(function(p) { return p.program_name === ADVISOR_INFO.program })[0]
            if (match) { pSel.value = match._id; updateFsDisplay('program', match.program_name) }
        }
        if (FS_SESSIONS.length) {
            var latest = FS_SESSIONS[FS_SESSIONS.length - 1]
            sSel.value = latest._id
            updateFsDisplay('session', latest.session_name)
        }

        _fsPopulated = true
        loadFsInstallments()
    }).catch(function() { showToast('Could not load fee structure filters', 'error') })
}

function updateFsDisplay(kind, text) {
    var el = document.getElementById('fs-' + kind + '-display')
    if (!el) return
    var label = kind.charAt(0).toUpperCase() + kind.slice(1)
    if (text) { el.textContent = text; el.classList.remove('placeholder') }
    else { el.textContent = 'Select ' + label; el.classList.add('placeholder') }
}

function ordinalSemester(n) {
    var map = { '1': '1st', '2': '2nd', '3': '3rd', '4': '4th', '5': '5th', '6': '6th', '7': '7th', '8': '8th' }
    return (map[String(n)] || n) + ' Semester'
}

function onFsFilterChange(kind) {
    var sel = document.getElementById('fs-' + kind)
    if (kind === 'semester') {
        updateFsDisplay('semester', sel.value ? ordinalSemester(sel.value) : '')
    } else {
        var text = sel.options[sel.selectedIndex] ? sel.options[sel.selectedIndex].text : ''
        updateFsDisplay(kind, sel.value ? text : '')
    }
    loadFsInstallments()
}

function fsEmptyState(iconPath, text) {
    return '<tr><td colspan="3"><div class="fs-empty"><svg viewBox="0 0 24 24">' + iconPath + '</svg><div class="fs-empty-text">' + text + '</div></div></td></tr>'
}

function loadFsInstallments() {
    var tbody = document.getElementById('fs-table-body')
    var countEl = document.getElementById('fs-count')
    var sessionId = document.getElementById('fs-session').value
    var programId = document.getElementById('fs-program').value
    var semester  = document.getElementById('fs-semester').value

    if (!sessionId || !programId || !semester) {
        tbody.innerHTML = fsEmptyState('<path d="M14 2H6a2 2 0 00-2 2v16a2 2 0 002 2h12a2 2 0 002-2V8z"/><polyline points="14 2 14 8 20 8"/>', 'Select session, program &amp; semester above')
        if (countEl) countEl.textContent = '0 Total'
        document.getElementById('fs-paid-card').style.display = 'none'
        return
    }

    tbody.innerHTML = '<tr><td colspan="3" class="no-data">Loading...</td></tr>'

    var url = '/feeSchedules/filter?session=' + encodeURIComponent(sessionId) + '&program=' + encodeURIComponent(programId) + '&semester=' + encodeURIComponent(semester)

    advGet(url).then(function(rows) {
        rows = Array.isArray(rows) ? rows : []
        rows.sort(function(a, b) { return String(a.installment_no || '').localeCompare(String(b.installment_no || '')) })

        if (countEl) countEl.textContent = rows.length + ' Total'

        if (!rows.length) {
            tbody.innerHTML = fsEmptyState('<circle cx="12" cy="12" r="10"/><line x1="8" y1="15" x2="16" y2="9"/>', 'No fee structure found for this selection')
            document.getElementById('fs-paid-card').style.display = 'none'
            return
        }

        tbody.innerHTML = rows.map(function(r) {
            var lastDate = r.last_date ? new Date(r.last_date).toLocaleDateString() : '—'
            return '<tr><td>' + (r.installment_no || '—') + ' Installment</td><td class="fs-inst-amount">Rs. ' + (r.amount ? Number(r.amount).toLocaleString() : '—') + '</td><td>' + lastDate + '</td></tr>'
        }).join('')

        loadFsPaidStudents()
    }).catch(function() { tbody.innerHTML = '<tr><td colspan="3" class="no-data">Could not load.</td></tr>' })
}

function loadFsPaidStudents() {
    var card = document.getElementById('fs-paid-card')
    var tbody = document.getElementById('fs-paid-table-body')
    if (!TEACHER_ID) { card.style.display = 'none'; return }

    var pSel = document.getElementById('fs-program')
    var programName = pSel.options[pSel.selectedIndex] ? pSel.options[pSel.selectedIndex].text : ''

    card.style.display = 'block'
    tbody.innerHTML = '<tr><td colspan="4" class="no-data">Loading...</td></tr>'

    advGet('/feeSubmissions/advisor-fees/' + TEACHER_ID).then(function(rows) {
        rows = Array.isArray(rows) ? rows : []
        if (programName) {
            var pn = programName.trim().toLowerCase()
            rows = rows.filter(function(r) {
                if (!r.program) return true
                var rp = String(r.program).trim().toLowerCase()
                return rp === pn || rp.indexOf(pn) !== -1 || pn.indexOf(rp) !== -1
            })
        }
        rows = rows.filter(function(r) { return (r.status || '').toLowerCase() === 'paid' })
        setRows('fs-paid-table-body', 'fs-paid-count', rows, 4, 'No students have submitted fee yet for this program', function(r) {
            return '<tr><td>' + (r.reg_no || '—') + '</td><td>' + (r.username || '—') + '</td><td>PKR ' + (r.amount ? Number(r.amount).toLocaleString() : '—') + '</td><td>' + statusBadge(r.status) + '</td></tr>'
        })
    }).catch(function() { tbody.innerHTML = '<tr><td colspan="4" class="no-data">Could not load.</td></tr>' })
}

// ── FEE SUBMISSION (GET /feeSubmissions/advisor-fees/:teacherId?status=Paid|Unpaid|All) ──
var _feeSubFilter = 'All'

function loadFeeSubmission() {
    var tbody = document.getElementById('fsub-table-body')
    if (!tbody) return
    tbody.innerHTML = '<tr><td colspan="5" class="no-data">Loading...</td></tr>'

    var url = '/feeSubmissions/advisor-fees/' + TEACHER_ID
    if (_feeSubFilter && _feeSubFilter !== 'All') url += '?status=' + encodeURIComponent(_feeSubFilter)

    advGet(url).then(function(rows) {
        rows = Array.isArray(rows) ? rows : []
        setRows('fsub-table-body', 'fsub-count', rows, 5, 'No records found', function(r) {
            return '<tr><td>' + (r.reg_no||'—') + '</td><td>' + (r.username||'—') + '</td><td>' + (r.father_name||'—') + '</td><td>PKR ' + (r.amount ? Number(r.amount).toLocaleString() : '—') + '</td><td>' + statusBadge(r.status) + '</td></tr>'
        })
    }).catch(function() { tbody.innerHTML = '<tr><td colspan="5" class="no-data">Could not load.</td></tr>' })
}

function filterFeeSubmissions(status) {
    _feeSubFilter = status
    document.querySelectorAll('.fee-filter-btn').forEach(function(b) { b.classList.remove('active', 'paid', 'unpaid') })
    var btn = document.getElementById('fsub-filter-' + status)
    if (btn) {
        btn.classList.add('active')
        if (status === 'Paid') btn.classList.add('paid')
        if (status === 'Unpaid') btn.classList.add('unpaid')
    }
    loadFeeSubmission()
}

// ── RESULTS (GET /results/all, narrowed to roster's reg numbers) ──
var _advResultsCache = []

function loadResults() {
    var container = document.getElementById('res-list')
    if (!container) return
    container.innerHTML = '<p style="color:#b0b8cc;font-size:14px;text-align:center;padding:20px;">Loading...</p>'

    var rosterMap = {} // reg_no -> program

    fetchAdvisorRoster().then(function(d) {
        var students = d.students || []
        students.forEach(function(s) { rosterMap[s.std_id] = s.program })
        var regNos = students.map(function(s) { return s.std_id })
        return advGet('/results/all').then(function(rows) {
            rows = Array.isArray(rows) ? rows : []
            rows = rows.filter(function(r) { return regNos.indexOf(r.reg_no) !== -1 })
            return rows
        })
    }).then(function(rows) {
        _advResultsCache = rows

        var grouped = {}
        rows.forEach(function(r) {
            if (!grouped[r.reg_no]) {
                grouped[r.reg_no] = { name: r.name, reg_no: r.reg_no, program: r.program, section: r.section, gpa: r.gpa, cgpa: r.cgpa, subjects: [] }
            }
            grouped[r.reg_no].subjects.push(r.course_name)
        })
        var students = Object.values(grouped)

        var badge = document.getElementById('res-count')
        if (badge) badge.textContent = students.length + ' Total'

        if (!students.length) {
            container.innerHTML = '<p style="color:#b0b8cc;font-size:14px;text-align:center;padding:20px;">No results found.</p>'
            return
        }

        container.innerHTML = students.map(function(s) {
            var progSec = (s.program || '—') + (s.section ? ' (' + s.section + ')' : '')
            return '<div class="rs-card" onclick="viewResultModal(\'' + s.reg_no + '\')">' +
                '<div class="rs-top">' +
                    '<div class="rs-avatar"><svg viewBox="0 0 24 24"><path d="M22 10L12 5 2 10l10 5 10-5z"/><path d="M6 12v5c0 1.5 3 3 6 3s6-1.5 6-3v-5"/></svg></div>' +
                    '<div>' +
                        '<div class="rs-name">' + (s.name||'—') + '</div>' +
                        '<div class="rs-meta"><span class="rs-regno">' + (s.reg_no||'—') + '</span> &nbsp;' + progSec + '</div>' +
                    '</div>' +
                '</div>' +
                '<div class="rs-bottom">' +
                    '<div class="rs-stats">' +
                        '<div><div class="rs-stat-label">GPA</div><div class="rs-stat-val">' + (s.gpa != null ? s.gpa : '—') + '</div></div>' +
                        '<div><div class="rs-stat-label">CGPA</div><div class="rs-stat-val cgpa">' + (s.cgpa != null ? s.cgpa : '—') + '</div></div>' +
                    '</div>' +
                    '<div class="rs-view-link">View Details <svg viewBox="0 0 24 24"><polyline points="9 18 15 12 9 6"/></svg></div>' +
                '</div>' +
            '</div>'
        }).join('')
    }).catch(function() {
        container.innerHTML = '<p style="color:#e53e3e;font-size:13px;text-align:center;padding:20px;">Could not load results.</p>'
    })
}

function viewResultModal(regNo) {
    var rows = _advResultsCache.filter(function(r) { return r.reg_no === regNo })
    if (!rows.length) return
    document.getElementById('result-modal-name').textContent = rows[0].name || '—'
    document.getElementById('result-modal-regno').textContent = 'Reg No: ' + regNo
    document.getElementById('result-modal-gpa').textContent = rows[0].gpa || '—'
    document.getElementById('result-modal-cgpa').textContent = rows[0].cgpa || '—'
    document.getElementById('result-modal-table-body').innerHTML = rows.map(function(r) {
        return '<tr><td>' + (r.course_name||'—') + '</td><td>' + (r.section||'—') + '</td><td>' + (r.program||'—') + '</td><td>' + (r.grade||'—') + '</td></tr>'
    }).join('')
    document.getElementById('result-modal-overlay').style.display = 'flex'
}

function closeResultModal() {
    document.getElementById('result-modal-overlay').style.display = 'none'
}

// ── ATTENDANCE (Daily Logs list -> inline "Day Attendance" expand panel, like the mobile app) ──
var _attGroups = []
var _attTeacherMap = {}
var _attExpandedIndex = -1

function loadAttendance() {
    var listEl = document.getElementById('att-log-list')
    if (!listEl) return
    listEl.innerHTML = '<p style="color:#b0b8cc;font-size:14px;text-align:center;padding:20px;">Loading...</p>'
    setText('att-total-students', '0')
    setText('att-total-present', '0')
    setText('att-total-absent', '0')
    setText('att-count', '0 records')
    _attExpandedIndex = -1

    Promise.all([
        fetchAdvisorRoster(),
        advGet('/attendance'),
        advGet('/allocation').catch(function() { return [] })
    ]).then(function(results) {
        var roster = (results[0] && results[0].students) || []
        var allAttendance = Array.isArray(results[1]) ? results[1] : []
        var allocations = Array.isArray(results[2]) ? results[2] : []

        var rosterMap = {}    // student_mongo_id -> roster info
        var rosterRegMap = {} // reg_no -> roster info (fallback for Excel-uploaded records)
        roster.forEach(function(s) {
            if (s.student_mongo_id) rosterMap[s.student_mongo_id] = s
            if (s.std_id) rosterRegMap[s.std_id] = s
        })

        // Match by ObjectId OR reg_no (for Excel-uploaded records without ObjectId)
        var mine = allAttendance.filter(function(r) {
            if (r.student && rosterMap[r.student._id || r.student]) return true
            var rno = r.reg_no || (r.student && r.student.reg_no)
            return rno && rosterRegMap[rno]
        })

        _attTeacherMap = {}
        allocations.forEach(function(a) {
            var key = (a.subject || '').trim().toLowerCase()
            if (key && !_attTeacherMap[key]) _attTeacherMap[key] = a.teacher_name
        })

        var presentCount = mine.filter(function(r) { return (r.status || '').toLowerCase() === 'present' }).length
        var absentCount  = mine.filter(function(r) { return (r.status || '').toLowerCase() === 'absent' }).length

        setText('att-total-students', roster.length)
        setText('att-total-present', presentCount)
        setText('att-total-absent', absentCount)

        // Group records by (reg_no + date)
        var groups = {}
        mine.forEach(function(r) {
            var regNo = r.reg_no || (r.student && r.student.reg_no) || 'unknown'
            var info  = rosterRegMap[regNo] || {}
            var dateKey = r.date ? new Date(r.date).toISOString().slice(0, 10) : 'unknown'
            var key = regNo + '_' + dateKey
            if (!groups[key]) {
                groups[key] = {
                    studentName: info.std_name || r.student_name || (r.student && r.student.username) || '—',
                    regNo: regNo,
                    date: r.date,
                    records: []
                }
            }
            groups[key].records.push(r)
        })

        var groupList = Object.keys(groups).map(function(k) { return groups[k] })
        groupList.sort(function(a, b) { return new Date(b.date) - new Date(a.date) })
        _attGroups = groupList

        setText('att-count', groupList.length + ' record' + (groupList.length !== 1 ? 's' : ''))

        if (!groupList.length) {
            listEl.innerHTML = '<p style="color:#b0b8cc;font-size:14px;text-align:center;padding:20px;">No attendance records found.</p>'
            return
        }

        renderAttList()
    }).catch(function() {
        listEl.innerHTML = '<p style="color:#e53e3e;font-size:13px;text-align:center;padding:20px;">Could not load attendance.</p>'
    })
}

function renderAttList() {
    var listEl = document.getElementById('att-log-list')
    if (!listEl) return
    listEl.innerHTML = _attGroups.map(function(g, idx) {
        if (idx === _attExpandedIndex) return renderAttExpanded(g)
        return renderAttCollapsed(g, idx)
    }).join('')
}

function renderAttCollapsed(g, idx) {
    var initial = (g.studentName || 'S').charAt(0).toUpperCase()
    return '<div class="att-log-card" onclick="openAttendance(' + idx + ')">' +
        '<div class="att-log-left">' +
            '<div class="att-log-avatar">' + initial + '</div>' +
            '<div>' +
                '<div class="att-log-name">' + g.studentName + '</div>' +
                '<div class="att-log-regno">' + g.regNo + '</div>' +
            '</div>' +
        '</div>' +
        '<div class="att-log-right">' +
            '<div class="att-log-date">📅 ' + formatAttDate(g.date) + '</div>' +
            '<div class="att-log-view">View Details ›</div>' +
        '</div>' +
    '</div>'
}

function renderAttExpanded(g) {
    var rows = g.records.map(function(r) {
        var title = r.subject_name || (r.course && r.course.course_title) || 'Unknown Course'
        var teacher = r.teacher_name || _attTeacherMap[(title || '').trim().toLowerCase()] || '—'
        var st = (r.status || '').toLowerCase()
        var cls = st === 'present' ? 'att-badge-present' : 'att-badge-absent'
        return '<div class="att-course-row">' +
            '<div><div class="att-course-title">' + title + '</div><div class="att-course-teacher">By: ' + teacher + '</div></div>' +
            '<span class="' + cls + '">' + (r.status || '—').toUpperCase() + '</span>' +
        '</div>'
    }).join('')

    return '<div class="att-expand-card">' +
        '<div class="att-expand-header">' +
            '<div class="att-expand-icon"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M9 11l3 3L22 4"/><path d="M21 12v7a2 2 0 01-2 2H5a2 2 0 01-2-2V5a2 2 0 012-2h11"/></svg></div>' +
            '<div class="att-expand-title">Day Attendance</div>' +
        '</div>' +
        '<div class="att-expand-student">' + g.studentName + '</div>' +
        '<div class="att-expand-meta">Reg No: ' + g.regNo + ' • Date: ' + formatAttDate(g.date) + '</div>' +
        rows +
        '<button class="att-close-btn" onclick="closeAttendance()">Close View</button>' +
    '</div>'
}

function openAttendance(idx) { _attExpandedIndex = idx; renderAttList() }
function closeAttendance() { _attExpandedIndex = -1; renderAttList() }

function formatAttDate(d) {
    if (!d) return '—'
    var dt = new Date(d)
    var dd = String(dt.getDate()).padStart(2, '0')
    var mm = String(dt.getMonth() + 1).padStart(2, '0')
    return dd + '-' + mm + '-' + dt.getFullYear()
}

function setText(id, val) { var el = document.getElementById(id); if (el) el.textContent = val }

// ══════════════════════════════════════
// AS A TEACHER — restricted to Advisor-only recipient
// (mirrors teacher-portal.html's logic for a plain Teacher like Dr. Athar:
//  a Teacher can only Meeting/Complaint an Advisor, never a Student or Parent)
// ══════════════════════════════════════
var TCH_ADVISOR_OPTIONS = []   // [{teacherId, userId, username, designation}]
var TCH_ADVISOR_IDS = null     // Set of Teacher._id that are also Advisors
var TCH_NAME_MAP = {}          // Teacher._id/User._id -> display name (for the "With" column)

function ensureAdvisorIdsForTeacherMode() {
    if (TCH_ADVISOR_IDS) return Promise.resolve(TCH_ADVISOR_IDS)
    return advGet('/advisors/all').then(function(list) {
        TCH_ADVISOR_IDS = {}
        ;(Array.isArray(list) ? list : []).forEach(function(a) {
            var tid = (a.teacher && typeof a.teacher === 'object') ? a.teacher._id : a.teacher
            if (tid) TCH_ADVISOR_IDS[tid] = true
        })
        return TCH_ADVISOR_IDS
    }).catch(function() { TCH_ADVISOR_IDS = {}; return TCH_ADVISOR_IDS })
}

function loadAdvisorOptions() {
    return Promise.all([ advGet('/teachers/all'), ensureAdvisorIdsForTeacherMode() ]).then(function(res) {
        var allTeachers = Array.isArray(res[0]) ? res[0] : []

        // Build a name lookup for every teacher (used to label the "With" column),
        // keyed by both Teacher._id and User._id since senderId/receiverId can be either.
        allTeachers.forEach(function(t) {
            var name = t.username || (t.user && t.user.username) || 'Teacher'
            TCH_NAME_MAP[t._id] = name
            if (t.user && t.user._id) TCH_NAME_MAP[t.user._id] = name
        })

        // Every advisor in the system (including yourself, per request)
        TCH_ADVISOR_OPTIONS = allTeachers.filter(function(t) {
            return TCH_ADVISOR_IDS[t._id]
        }).map(function(t) {
            return {
                teacherId: t._id,
                userId: t.user && t.user._id ? t.user._id : t.user,
                username: t.username || (t.user && t.user.username) || 'Advisor',
                designation: t.designation || 'Lecturer'
            }
        }).filter(function(t) { return t.userId })

        var optionsHtml = TCH_ADVISOR_OPTIONS.length
            ? '<option value="">— Select Advisor —</option>' + TCH_ADVISOR_OPTIONS.map(function(t, i) {
                return '<option value="' + i + '">' + t.username + ' (' + t.designation + ')</option>'
            }).join('')
            : '<option value="">No advisors found</option>'

        var msSel = document.getElementById('tch-ms-recipient')
        if (msSel) msSel.innerHTML = optionsHtml
        var cfSel = document.getElementById('tch-cf-recipient')
        if (cfSel) cfSel.innerHTML = optionsHtml
    })
}

function updateTchMsRecipientDisplay() {
    var sel = document.getElementById('tch-ms-recipient')
    var el = document.getElementById('tch-ms-recipient-display')
    if (sel.value !== '') { el.textContent = sel.options[sel.selectedIndex].text; el.classList.remove('placeholder') }
    else { el.textContent = 'Select Advisor'; el.classList.add('placeholder') }
}

function updateTchCfRecipientDisplay() {
    var sel = document.getElementById('tch-cf-recipient')
    var el = document.getElementById('tch-cf-recipient-display')
    if (sel.value !== '') { el.textContent = sel.options[sel.selectedIndex].text; el.classList.remove('placeholder') }
    else { el.textContent = 'Select Advisor'; el.classList.add('placeholder') }
}

function updateTchMsDate() {
    var val = document.getElementById('tch-ms-date-input').value
    var el = document.getElementById('tch-ms-date-display')
    if (val) {
        var d = new Date(val + 'T00:00:00')
        var months = ['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec']
        el.textContent = d.getDate() + ' ' + months[d.getMonth()] + ' ' + d.getFullYear()
        el.classList.remove('placeholder')
    } else {
        el.textContent = 'Select Target Date Window'
        el.classList.add('placeholder')
    }
}

function updateTchMsTime() {
    var val = document.getElementById('tch-ms-time-input').value
    var el = document.getElementById('tch-ms-time-display')
    if (!val) { el.textContent = 'Select'; el.classList.add('placeholder'); return }
    var h = parseInt(val.split(':')[0])
    var m = val.split(':')[1]
    var ampm = h >= 12 ? 'PM' : 'AM'
    var h12 = h % 12 || 12
    el.textContent = h12 + ':' + m + ' ' + ampm
    el.classList.remove('placeholder')
}

function updateTchCfDate() {
    var val = document.getElementById('tch-cf-date').value
    var el = document.getElementById('tch-cf-date-display')
    if (val) {
        var d = new Date(val + 'T00:00:00')
        var months = ['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec']
        el.textContent = d.getDate() + ' ' + months[d.getMonth()] + ' ' + d.getFullYear()
        el.classList.add('filled')
    } else {
        el.textContent = 'Choose Timeline Frame'
        el.classList.remove('filled')
    }
}

function updateTchCfCatDisplay() {
    var sel = document.getElementById('tch-cf-category')
    var el = document.getElementById('tch-cf-cat-display')
    if (sel && el) el.textContent = sel.value || 'Academic'
}

function submitAsTeacherMeeting() {
    var recSel = document.getElementById('tch-ms-recipient')
    var agenda = document.getElementById('tch-ms-agenda').value.trim()
    var date = document.getElementById('tch-ms-date-input').value
    var time = document.getElementById('tch-ms-time-input').value
    var timeDisp = document.getElementById('tch-ms-time-display').textContent
    var btn = document.getElementById('tch-ms-submit-btn')

    if (!recSel.value) { showToast('Please select an advisor first', 'error'); return }
    if (!agenda) { showToast('Please write the meeting agenda!', 'error'); return }
    if (!date)   { showToast('Please select a meeting date!', 'error'); return }
    if (!time)   { showToast('Please select a start time!', 'error'); return }
    if (!TEACHER_ID) { showToast('Faculty profile could not be found', 'error'); return }

    var recipient = TCH_ADVISOR_OPTIONS[recSel.value]
    if (!recipient) { showToast('Recipient data not found', 'error'); return }

    btn.disabled = true
    fetch(ADV_API + '/meetings', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
            senderId: TEACHER_ID, senderRole: 'Teacher',
            receiverId: recipient.userId, receiverRole: 'Teacher',
            description: agenda, meetingDate: date, startTime: timeDisp,
            slotTime: '15 Mins'
        })
    }).then(function(r) { return r.json().then(function(d) { return { ok: r.ok, d: d } }) })
    .then(function(res) {
        btn.disabled = false
        if (res.ok) {
            showToast('Meeting request sent!', 'success')
            document.getElementById('tch-ms-agenda').value = ''
            document.getElementById('tch-ms-date-input').value = ''; updateTchMsDate()
            document.getElementById('tch-ms-time-input').value = ''; updateTchMsTime()
            loadAsTeacherMeetings()
        } else {
            showToast(res.d.message || 'Failed to send request', 'error')
        }
    }).catch(function() { showToast('Server error', 'error'); btn.disabled = false })
}

function submitAsTeacherComplaint() {
    var recSel = document.getElementById('tch-cf-recipient')
    var category = document.getElementById('tch-cf-category').value
    var desc = document.getElementById('tch-cf-desc').value.trim()
    var date = document.getElementById('tch-cf-date').value
    var btn = document.getElementById('tch-cf-submit-btn')

    if (!recSel.value) { showToast('Please select an advisor first', 'error'); return }
    if (!desc) { showToast('Please write a description', 'error'); return }
    if (!date) { showToast('Please select a timeline', 'error'); return }
    if (!TEACHER_ID) { showToast('Faculty profile could not be found', 'error'); return }

    var recipient = TCH_ADVISOR_OPTIONS[recSel.value]
    if (!recipient) { showToast('Recipient data not found', 'error'); return }

    btn.disabled = true
    fetch(ADV_API + '/complaints', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
            senderId: TEACHER_ID, senderRole: 'Teacher',
            receiverId: recipient.userId, receiverRole: 'Teacher',
            category: category, description: desc, complaintDate: date
        })
    }).then(function(r) { return r.json().then(function(d) { return { ok: r.ok, d: d } }) })
    .then(function(res) {
        btn.disabled = false
        if (res.ok) {
            showToast('Complaint submitted!', 'success')
            document.getElementById('tch-cf-desc').value = ''
            document.getElementById('tch-cf-date').value = ''; updateTchCfDate()
            loadAsTeacherComplaints()
        } else {
            showToast(res.d.message || 'Failed to submit complaint', 'error')
        }
    }).catch(function() { showToast('Failed to submit complaint', 'error'); btn.disabled = false })
}

function loadAsTeacherMeetings() {
    var tbody = document.getElementById('tch-meet-table-body')
    if (!tbody) return
    if (!TEACHER_ID) { tbody.innerHTML = '<tr><td colspan="6" class="no-data">Faculty profile not found</td></tr>'; return }
    tbody.innerHTML = '<tr><td colspan="6" class="no-data">Loading...</td></tr>'

    Promise.all([ loadAdvisorOptions(), advGet('/meetings/teacher-fetch/' + TEACHER_ID) ]).then(function(res) {
        var rows = Array.isArray(res[1]) ? res[1] : []
        TCH_MEETINGS = rows
        setRows('tch-meet-table-body', 'tch-meet-count', rows, 6, 'No meetings found', function(r, i) {
            var otherPartyId = (r.senderId === TEACHER_ID) ? r.receiverId : r.senderId
            var withName = TCH_NAME_MAP[otherPartyId] || (r.senderId === TEACHER_ID ? 'Advisor' : (r.senderRole || '—'))
            return '<tr style="cursor:pointer;" onclick="openTchMeetingDossier(\'' + r._id + '\')"><td>' + (i + 1) + '</td><td>' + withName + '</td><td>' + (r.description || '—') + '</td>' +
                '<td>' + (r.meetingDate || '—') + '</td><td>' + (r.startTime || '—') + '</td><td>' + statusBadge(r.status) + '</td></tr>'
        })
    }).catch(function() { tbody.innerHTML = '<tr><td colspan="6" class="no-data">Could not load meetings</td></tr>' })
}

// Jab koi Advisor "As a Teacher" identity ko meeting bhejta hai, ye request usi
// shared dossier (amd-overlay) mein khulti hai jahan se Accept/Reject ho sakta
// hai — chahe recipient isko "Advisor Meetings" tab se dekhe ya "As a Teacher"
// tab se, decision ka logic same rehta hai (renderAmdContent viewer-relative hai).
var TCH_MEETINGS = []

function openTchMeetingDossier(id) {
    var m = TCH_MEETINGS.filter(function(r) { return r._id === id })[0]
    if (!m) return
    AMD_MEETING = m
    Promise.all([ensureTeachersMapAdv(), ensureAllStudentsMapAdv()]).then(function() { renderAmdContent(m) })
}

var TCH_COMPLAINTS = []

function loadAsTeacherComplaints() {
    var tbody = document.getElementById('tch-comp-table-body')
    if (!tbody) return
    if (!TEACHER_ID) { tbody.innerHTML = '<tr><td colspan="6" class="no-data">Faculty profile not found</td></tr>'; return }
    tbody.innerHTML = '<tr><td colspan="6" class="no-data">Loading...</td></tr>'

    Promise.all([ loadAdvisorOptions(), advGet('/complaints/teacher-fetch/' + TEACHER_ID) ]).then(function(res) {
        var rows = Array.isArray(res[1]) ? res[1] : []
        TCH_COMPLAINTS = rows
        setRows('tch-comp-table-body', 'tch-comp-count', rows, 6, 'No complaints found', function(r, i) {
            var otherPartyId = (r.senderId === TEACHER_ID) ? r.receiverId : r.senderId
            var withName = TCH_NAME_MAP[otherPartyId] || (r.senderId === TEACHER_ID ? 'Advisor' : (r.senderRole || '—'))
            return '<tr><td>' + (i + 1) + '</td><td>' + withName + '</td><td>' + (r.category || '—') + '</td>' +
                '<td>' + (r.description || '—') + '</td><td>' + (r.complaintDate || '—') + '</td>' +
                '<td><button class="mini-btn" onclick="openTchComplaintDossier(\'' + r._id + '\')">View</button></td></tr>'
        })
    }).catch(function() { tbody.innerHTML = '<tr><td colspan="6" class="no-data">Could not load complaints</td></tr>' })
}

// "As a Teacher" complaint list ka apna dossier opener — same acd-overlay modal
// reuse karta hai (ADV_COMPLAINTS ke bajaye TCH_COMPLAINTS array se lookup karta
// hai, kyunke ye alag data source hai — teacher-fetch, na ke advisor-fetch).
function openTchComplaintDossier(id) {
    var c = TCH_COMPLAINTS.filter(function(r) { return r._id === id })[0]
    if (!c) return
    ACD_COMPLAINT = c
    Promise.all([ensureTeachersMapAdv(), ensureAllStudentsMapAdv(), ensureParentsMapAdv()]).then(function() { renderAcdContent(c) })
}

// ── LOGOUT ──
function doLogout() {
    localStorage.clear()
    sessionStorage.clear()
    window.location.href = 'index.html'
}
