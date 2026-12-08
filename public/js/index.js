var API = '/api';

function saveUser(u, extra) {
  localStorage.setItem('authUser', JSON.stringify(Object.assign({}, u, extra || {})));
}

function doLogin() {
  var email = (document.getElementById('inp-email').value || '').trim().toLowerCase();
  var pass  = (document.getElementById('inp-pass').value || '').trim();
  var errEl = document.getElementById('login-error');
  var btn   = document.getElementById('btn-login');

  errEl.style.display = 'none';

  if (!email || !pass) {
    errEl.textContent = 'Email aur password dono zaruri hain.';
    errEl.style.display = 'block';
    return;
  }

  btn.disabled = true;
  btn.innerHTML = '<span class="spinner"></span>Logging in...';

  fetch(API + '/users/login', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email: email, password: pass })
  })
  .then(function(r) { return r.json().then(function(d) { return { ok: r.ok, d: d }; }); })
  .then(function(res) {
    if (res.ok && res.d.user) {
      saveUser(res.d.user, {
        is_advisor:  res.d.is_advisor,
        teacher_id:  res.d.teacher_id,
        advisor_id:  res.d.advisor_id
      });
      var role = (res.d.user.role || '').toLowerCase();
      if (res.d.is_advisor)        window.location.href = 'advisor-portal.html';
      else if (role === 'admin')   window.location.href = 'dashboard.html';
      else if (role === 'teacher') window.location.href = 'teacher-portal.html';
      else if (role === 'student') window.location.href = 'student-portal.html';
      else if (role === 'parent')  window.location.href = 'parent-portal.html';
      else                         window.location.href = 'dashboard.html';
    } else {
      errEl.textContent = res.d.message || 'Invalid email ya password.';
      errEl.style.display = 'block';
      document.getElementById('inp-pass').value = '';
      btn.disabled = false;
      btn.textContent = 'Login';
    }
  })
  .catch(function() {
    errEl.textContent = '❌ Server se connection nahi ho raha. Backend chalu karein: node server.js';
    errEl.style.display = 'block';
    btn.disabled = false;
    btn.textContent = 'Login';
  });
}

function togglePwd() {
  var inp = document.getElementById('inp-pass');
  var svg = document.getElementById('eye-svg');
  if (inp.type === 'password') {
    inp.type = 'text';
    svg.innerHTML = '<path d="M17.94 17.94A10 10 0 0112 20c-7 0-11-8-11-8a18 18 0 015.06-5.94"/><path d="M9.9 4.24A9 9 0 0112 4c7 0 11 8 11 8a18 18 0 01-2.16 3.19"/><line x1="1" y1="1" x2="23" y2="23"/>';
  } else {
    inp.type = 'password';
    svg.innerHTML = '<path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"/><circle cx="12" cy="12" r="3"/>';
  }
}
