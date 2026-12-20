/* =============================================================
   مدرستي تتنافس — واجهة المستخدم (UI Layer)
   كل العرض مبني على طبقة البيانات في data.js
   ============================================================= */
(function () {
  'use strict';

  const el = (id) => document.getElementById(id);

  const state = {
    track: 'الكل',
    leaderSearch: '',
    adminStatus: 'all',
    adminUnlocked: false
  };

  const UNLOCK_KEY = 'mt_admin_unlocked';

  const SCHOOL_FIELDS = {
    name: 'schoolName', city: 'schoolCity', contact: 'schoolContact', phone: 'schoolPhone'
  };

  const REGISTER_FIELDS = {
    schoolId: 'regSchool', challengeId: 'regChallenge', studentName: 'regStudent',
    grade: 'regGrade', contact: 'regContact', notes: 'regNotes'
  };

  function esc(value) {
    return String(value == null ? '' : value).replace(/[&<>"']/g, (ch) => ({
      '&': '&amp;',
      '<': '&lt;',
      '>': '&gt;',
      '"': '&quot;',
      "'": '&#39;'
    }[ch]));
  }

  function toast(message) {
    const node = el('toast');
    if (!node) return;
    node.textContent = message;
    node.classList.add('show');
    clearTimeout(toast._timer);
    toast._timer = setTimeout(() => node.classList.remove('show'), 2800);
  }

  function flash(target) {
    const node = typeof target === 'string' ? document.querySelector(target) : target;
    if (!node) return;
    node.classList.remove('flash');
    void node.offsetWidth;
    node.classList.add('flash');
  }

  /* --------------------------- رسائل أخطاء الحقول --------------------------- */
  function fieldError(id, message) {
    const input = el(id);
    if (!input) return;
    const group = input.closest('.form-group') || input.parentNode;
    let node = group.querySelector('.field-error');
    if (!node) {
      node = document.createElement('small');
      node.className = 'field-error';
      group.appendChild(node);
    }
    if (message) {
      node.textContent = message;
      node.hidden = false;
      input.setAttribute('aria-invalid', 'true');
      input.classList.add('is-invalid');
    } else {
      node.textContent = '';
      node.hidden = true;
      input.removeAttribute('aria-invalid');
      input.classList.remove('is-invalid');
    }
  }

  function clearErrors(form) {
    if (!form) return;
    form.querySelectorAll('.field-error').forEach((node) => {
      node.textContent = '';
      node.hidden = true;
    });
    form.querySelectorAll('[aria-invalid]').forEach((input) => {
      input.removeAttribute('aria-invalid');
      input.classList.remove('is-invalid');
    });
  }

  function showFormError(fieldId, message) {
    if (fieldId) {
      fieldError(fieldId, message);
      const input = el(fieldId);
      if (input && typeof input.focus === 'function') input.focus({ preventScroll: false });
    }
    toast(message);
  }

  /* ----------------------------- إحصائيات الهيرو ----------------------------- */
  function renderStats() {
    const data = MT.stats();
    el('statSchools').textContent = data.schools;
    el('statChallenges').textContent = data.challenges;
    el('statApproved').textContent = data.approved;
  }

  /* -------------------------------- المسابقات -------------------------------- */
  function renderChallenges() {
    const grid = el('challengesGrid');
    const list = MT.challenges().filter((c) => state.track === 'الكل' || c.track === state.track);

    if (!list.length) {
      grid.innerHTML = '<div class="empty-state">لا توجد مسابقات في هذا المجال حاليًا.</div>';
      return;
    }

    grid.innerHTML = list.map((c) => {
      const expired = MT.isChallengeExpired(c);
      const typeIcon = c.type === 'فرق' ? '👥' : '👤';
      const meta = [
        '<span class="card-meta-item" title="آخر موعد للتسجيل">📅 ' + esc(MT.formatDate(c.deadline)) + '</span>',
        c.venue ? '<span class="card-meta-item" title="مكان المسابقة">📍 ' + esc(c.venue) + '</span>' : '',
        c.type ? '<span class="card-meta-item" title="نوع المشاركة">' + typeIcon + ' ' + esc(c.type) + '</span>' : ''
      ].join('');
      return [
        '<article class="card' + (expired ? ' is-expired' : '') + '">',
        '  <div>',
        '    <span class="badge-track">' + esc(c.track) + '</span>',
        '    <h3>' + esc(c.title) + '</h3>',
        '    <p>' + esc(c.description) + '</p>',
        '    <div class="card-meta">' + meta + '</div>',
        '  </div>',
        '  <div class="card-footer">',
        '    <span class="points-pill">+' + esc(c.points) + ' نقاط</span>',
        '    <span class="deadline' + (expired ? ' deadline-over' : '') + '">' + esc(MT.daysLeftLabel(c.deadline)) + '</span>',
        expired
          ? '    <button class="btn btn-outline btn-sm" type="button" disabled>انتهى الموعد</button>'
          : '    <button class="btn btn-secondary btn-sm" type="button" data-register="' + esc(c.id) + '">سجّل</button>',
        '  </div>',
        '</article>'
      ].join('');
    }).join('');
  }

  function setTrack(track, silent) {
    state.track = MT.TRACKS.indexOf(track) === -1 && track !== 'الكل' ? 'الكل' : track;
    document.querySelectorAll('#trackFilters .chip').forEach((chip) => {
      chip.classList.toggle('active', chip.dataset.track === state.track);
    });
    renderChallenges();
    if (silent) return;
    document.dispatchEvent(new CustomEvent('mt:ui', {
      detail: { type: 'filter', track: state.track, count: visibleChallenges().length }
    }));
  }

  function visibleChallenges() {
    return MT.challenges().filter((c) => state.track === 'الكل' || c.track === state.track);
  }

  /* ------------------------------ لوحة الترتيب ------------------------------ */
  function renderLeaderboard() {
    const body = el('leaderboardBody');
    const term = MT.normalize(state.leaderSearch);
    const rows = MT.leaderboard().filter((row) => {
      if (!term) return true;
      return MT.normalize(row.school.name + ' ' + row.school.city).indexOf(term) !== -1;
    });

    if (!rows.length) {
      body.innerHTML = '<tr><td colspan="5"><div class="empty-state">لا توجد نتائج مطابقة للبحث.</div></td></tr>';
      return;
    }

    body.innerHTML = rows.map((row, index) => {
      const rank = index + 1;
      const rankClass = rank <= 3 ? ' rank-' + rank : '';
      return [
        '<tr>',
        '  <td><span class="rank-badge' + rankClass + '">' + rank + '</span></td>',
        '  <td><strong>' + esc(row.school.name) + '</strong></td>',
        '  <td>' + esc(row.school.city) + '</td>',
        '  <td>' + esc(row.approved) + '</td>',
        '  <td><span class="pts-val">' + esc(row.points) + '</span></td>',
        '</tr>'
      ].join('');
    }).join('');
  }

  function renderPointsRules() {
    el('pointsList').innerHTML = MT.pointsRules().map((rule) => (
      '<li><span>' + esc(rule.label) + '</span><span class="points-badge">' +
      esc(rule.badge || ('+' + rule.points)) + '</span></li>'
    )).join('');
  }

  /* ------------------------------- المدارس ------------------------------- */
  function renderSchools() {
    const body = el('schoolsBody');
    const list = MT.schools();
    el('schoolsCount').textContent = list.length + ' مدرسة';

    if (!list.length) {
      body.innerHTML = '<tr><td colspan="4"><div class="empty-state">لم تُضف مدارس بعد.</div></td></tr>';
      return;
    }

    body.innerHTML = list.map((school) => {
      const st = MT.schoolStats(school.id);
      return [
        '<tr>',
        '  <td><strong>' + esc(school.name) + '</strong></td>',
        '  <td>' + esc(school.city) + '</td>',
        '  <td>' + esc(school.contact || '—') + '</td>',
        '  <td><span class="pts-val">' + esc(st.points) + '</span></td>',
        '</tr>'
      ].join('');
    }).join('');
  }

  /* ------------------------------- التسجيل ------------------------------- */
  function fillSelects() {
    const schoolSelect = el('regSchool');
    const challengeSelect = el('regChallenge');
    const currentSchool = schoolSelect.value;
    const currentChallenge = challengeSelect.value;

    const schools = MT.schools()
      .slice()
      .sort((a, b) => a.name.localeCompare(b.name, 'ar'));

    schoolSelect.innerHTML = '<option value="">— اختر المدرسة —</option>' + schools.map((s) => (
      '<option value="' + esc(s.id) + '">' + esc(s.name) + ' — ' + esc(s.city) + '</option>'
    )).join('');

    const groups = {};
    MT.challenges().forEach((c) => {
      if (!groups[c.track]) groups[c.track] = [];
      groups[c.track].push(c);
    });

    challengeSelect.innerHTML = '<option value="">— اختر المسابقة —</option>' + MT.TRACKS.map((track) => {
      const items = groups[track] || [];
      if (!items.length) return '';
      return '<optgroup label="' + esc(track) + '">' + items.map((c) => {
        const expired = MT.isChallengeExpired(c);
        return '<option value="' + esc(c.id) + '"' + (expired ? ' disabled' : '') + '>' +
          esc(c.title) + ' (+' + esc(c.points) + ')' + (expired ? ' — انتهى الموعد' : '') + '</option>';
      }).join('') + '</optgroup>';
    }).join('');

    schoolSelect.value = currentSchool;
    challengeSelect.value = currentChallenge;
  }

  function presetRegistration(challengeId) {
    fillSelects();
    const challenge = MT.challengeById(challengeId);
    if (!challenge) return;
    if (MT.isChallengeExpired(challenge)) {
      toast('انتهى موعد هذه المسابقة.');
      return;
    }
    const select = el('regChallenge');
    select.value = challengeId;
    document.getElementById('register').scrollIntoView({ behavior: 'smooth', block: 'start' });
    flash('#register');
    setTimeout(() => el('regStudent').focus({ preventScroll: true }), 500);
    document.dispatchEvent(new CustomEvent('mt:ui', {
      detail: { type: 'preset', challengeId: challengeId }
    }));
  }

  function handleRegister(event) {
    event.preventDefault();
    const form = event.target;
    clearErrors(form);

    const payload = {
      schoolId: el('regSchool').value,
      challengeId: el('regChallenge').value,
      studentName: el('regStudent').value,
      grade: el('regGrade').value,
      contact: el('regContact').value,
      notes: el('regNotes').value
    };

    if (!payload.schoolId) return showFormError('regSchool', 'اختر مدرسة مسجلة.');
    if (!payload.challengeId) return showFormError('regChallenge', 'اختر مسابقة.');
    if (String(payload.studentName || '').trim().length < 3) {
      return showFormError('regStudent', 'اكتب اسم الطالب أو الطالبة (3 أحرف على الأقل).');
    }

    const result = MT.addParticipation(payload);
    if (!result.ok) {
      showFormError(REGISTER_FIELDS[result.field] || null, result.message);
      return;
    }

    form.reset();
    fillSelects();
    toast('تم إرسال طلب المشاركة، وسيُراجع من إدارة النتائج.');
  }

  function handleSchoolSubmit(event) {
    event.preventDefault();
    const form = event.target;
    clearErrors(form);

    const result = MT.addSchool({
      name: el('schoolName').value,
      city: el('schoolCity').value,
      contact: el('schoolContact').value,
      phone: el('schoolPhone').value
    });
    if (!result.ok) {
      showFormError(SCHOOL_FIELDS[result.field] || null, result.message);
      return;
    }
    form.reset();
    toast('أُضيفت المدرسة: ' + result.item.name);
  }

  /* ------------------------------- الإدارة ------------------------------- */
  function readUnlocked() {
    try { return sessionStorage.getItem(UNLOCK_KEY) === '1'; } catch (err) { return false; }
  }

  function writeUnlocked(value) {
    try {
      if (value) sessionStorage.setItem(UNLOCK_KEY, '1');
      else sessionStorage.removeItem(UNLOCK_KEY);
    } catch (err) { /* التخزين قد يكون معطلًا */ }
  }

  function statusPill(status) {
    return '<span class="status-pill status-' + esc(status) + '">' +
      esc(MT.STATUS_LABELS[status] || status) + '</span>';
  }

  function renderAdmin() {
    if (!state.adminUnlocked) return;
    const wrap = el('adminList');
    if (!wrap) return;
    let list = MT.participations();

    if (state.adminStatus !== 'all') {
      list = list.filter((p) => p.status === state.adminStatus);
    }

    if (!list.length) {
      wrap.innerHTML = '<div class="empty-state">لا توجد طلبات في هذه القائمة.</div>';
      return;
    }

    wrap.innerHTML = list.map((p) => {
      const school = MT.schoolById(p.schoolId);
      const challenge = MT.challengeById(p.challengeId);
      const canReview = p.status === 'pending';
      return [
        '<div class="admin-item">',
        '  <div>',
        '    <h4>' + esc(p.studentName) + ' — ' + esc(challenge ? challenge.title : 'مسابقة محذوفة') + '</h4>',
        '    <div class="meta">' + esc(school ? school.name : 'مدرسة غير معروفة') +
             ' • ' + esc(MT.formatDate(p.createdAt)) + (p.grade ? ' • ' + esc(p.grade) : '') + '</div>',
        '  </div>',
        '  <div class="side">',
        '    ' + statusPill(p.status),
        '    <div class="admin-actions">',
        canReview ? '      <button class="btn btn-secondary btn-sm" type="button" data-approve="' + esc(p.id) + '">اعتماد</button>' : '',
        canReview ? '      <button class="btn btn-outline btn-sm" type="button" data-reject="' + esc(p.id) + '">رفض</button>' : '',
        '      <button class="btn btn-outline btn-sm" type="button" data-remove="' + esc(p.id) + '">حذف</button>',
        '    </div>',
        '  </div>',
        '</div>'
      ].join('');
    }).join('');
  }

  function renderAdminGate() {
    const lock = el('adminLock');
    const content = el('adminContent');
    if (!lock || !content) return;
    lock.hidden = state.adminUnlocked;
    content.hidden = !state.adminUnlocked;
    if (state.adminUnlocked) renderAdmin();
  }

  function unlockAdmin() {
    state.adminUnlocked = true;
    writeUnlocked(true);
    const pin = el('adminPin');
    if (pin) pin.value = '';
    renderAdminGate();
    toast('تم فتح لوحة الإدارة لهذه الجلسة.');
  }

  function lockAdmin() {
    state.adminUnlocked = false;
    writeUnlocked(false);
    renderAdminGate();
    toast('تم قفل لوحة الإدارة.');
  }

  /* ----------------------------- ربط الأزرار ----------------------------- */
  function bindEvents() {
    document.querySelectorAll('#trackFilters .chip').forEach((chip) => {
      chip.addEventListener('click', () => setTrack(chip.dataset.track));
    });

    el('schoolSearch').addEventListener('input', (event) => {
      state.leaderSearch = event.target.value;
      renderLeaderboard();
    });

    el('challengesGrid').addEventListener('click', (event) => {
      const button = event.target.closest('[data-register]');
      if (!button) return;
      presetRegistration(button.dataset.register);
    });

    el('registerForm').addEventListener('submit', handleRegister);
    el('registerForm').addEventListener('input', (event) => {
      const key = Object.keys(REGISTER_FIELDS).find((k) => REGISTER_FIELDS[k] === event.target.id);
      if (key) fieldError(event.target.id, '');
    });

    el('schoolForm').addEventListener('submit', handleSchoolSubmit);
    el('schoolForm').addEventListener('input', (event) => {
      const key = Object.keys(SCHOOL_FIELDS).find((k) => SCHOOL_FIELDS[k] === event.target.id);
      if (key) fieldError(event.target.id, '');
    });

    el('adminFilter').addEventListener('change', (event) => {
      state.adminStatus = event.target.value;
      renderAdmin();
    });

    el('adminList').addEventListener('click', (event) => {
      if (!state.adminUnlocked) return;
      const approve = event.target.closest('[data-approve]');
      const reject = event.target.closest('[data-reject]');
      const remove = event.target.closest('[data-remove]');

      if (approve) {
        const res = MT.approveParticipation(approve.dataset.approve);
        toast(res.ok ? 'تم اعتماد المشاركة وإضافة النقاط.' : res.message);
        return;
      }
      if (reject) {
        const res = MT.rejectParticipation(reject.dataset.reject);
        toast(res.ok ? 'تم رفض المشاركة.' : res.message);
        return;
      }
      if (remove) {
        const res = MT.removeParticipation(remove.dataset.remove);
        toast(res.ok ? 'تم حذف الطلب.' : res.message);
      }
    });

    // قفل لوحة الإدارة
    const lockForm = el('adminLockForm');
    if (lockForm) {
      lockForm.addEventListener('submit', (event) => {
        event.preventDefault();
        const input = el('adminPin');
        const error = el('adminPinError');
        setLockError(false);

        function setLockError(show) {
          if (error) {
            error.hidden = !show;
            error.textContent = show ? 'رمز الإدارة غير صحيح.' : '';
          }
          const lock = el('adminLock');
          if (show && lock) {
            lock.classList.remove('shake');
            void lock.offsetWidth;
            lock.classList.add('shake');
          }
          if (input) {
            if (show) input.setAttribute('aria-invalid', 'true');
            else input.removeAttribute('aria-invalid');
            if (show) {
              input.value = '';
              input.focus();
            }
          }
        }

        const value = String(input ? input.value : '').trim();
        if (value && value === String(MT.ADMIN_PIN)) {
          unlockAdmin();
        } else if (value) {
          setLockError(true);
        } else {
          toast('أدخل رمز الإدارة.');
          if (input) input.focus();
        }
      });
    }

    const logout = el('adminLogout');
    if (logout) logout.addEventListener('click', lockAdmin);

    // نسخة احتياطية (JSON)
    const exportBtn = el('adminExport');
    if (exportBtn) {
      exportBtn.addEventListener('click', () => {
        const blob = new Blob([MT.exportData()], { type: 'application/json;charset=utf-8' });
        const url = URL.createObjectURL(blob);
        const link = document.createElement('a');
        link.href = url;
        link.download = 'madrasati-data-' + new Date().toISOString().slice(0, 10) + '.json';
        document.body.appendChild(link);
        link.click();
        link.remove();
        setTimeout(() => URL.revokeObjectURL(url), 1000);
        toast('تم تنزيل النسخة الاحتياطية.');
      });
    }

    // استيراد نسخة
    const importInput = el('adminImport');
    if (importInput) {
      importInput.addEventListener('change', (event) => {
        const file = event.target.files && event.target.files[0];
        event.target.value = '';
        if (!file) return;
        if (file.size > 2 * 1024 * 1024) {
          toast('الملف كبير جدًا (الحد 2 ميجابايت).');
          return;
        }
        const reader = new FileReader();
        reader.onload = () => {
          const res = MT.importData(String(reader.result || ''));
          toast(res.message);
        };
        reader.onerror = () => toast('تعذّر قراءة الملف.');
        reader.readAsText(file);
      });
    }

    // استعادة البيانات الافتراضية
    const resetBtn = el('adminReset');
    if (resetBtn) {
      resetBtn.addEventListener('click', () => {
        const ok = window.confirm('سيتم حذف كل التعديلات المحلية والعودة إلى البيانات الافتراضية. هل أنت متأكد؟');
        if (!ok) return;
        MT.reset();
        toast('تمت استعادة البيانات الافتراضية.');
      });
    }

    // روابط الأقسام: إبلاغ المساعد بالانتقال
    document.querySelectorAll('a[href^="#"]').forEach((link) => {
      link.addEventListener('click', () => {
        const target = link.getAttribute('href');
        document.dispatchEvent(new CustomEvent('mt:ui', {
          detail: { type: 'navigate', target: target }
        }));
      });
    });

    // تحديث الواجهة عند أي تغيير في البيانات
    MT.subscribe(() => renderAll());
  }

  function renderAll() {
    renderStats();
    renderChallenges();
    renderLeaderboard();
    renderPointsRules();
    renderSchools();
    fillSelects();
    renderAdminGate();
  }

  function init() {
    const year = document.getElementById('year');
    if (year) year.textContent = new Date().getFullYear();
    state.adminUnlocked = readUnlocked();
    bindEvents();
    renderAll();
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }

  // واجهة صغيرة يستخدمها المساعد
  window.APP_UI = {
    setTrack: (track) => setTrack(track),
    presetRegistration: presetRegistration,
    flash: flash,
    toast: toast
  };
})();
