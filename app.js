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
    adminStatus: 'all'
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

    grid.innerHTML = list.map((c) => [
      '<article class="card">',
      '  <div>',
      '    <span class="badge-track">' + esc(c.track) + '</span>',
      '    <h3>' + esc(c.title) + '</h3>',
      '    <p>' + esc(c.description) + '</p>',
      '  </div>',
      '  <div class="card-footer">',
      '    <span class="points-pill">+' + esc(c.points) + ' نقاط</span>',
      '    <span>' + esc(MT.daysLeftLabel(c.deadline)) + '</span>',
      '    <button class="btn btn-secondary btn-sm" type="button" data-register="' + esc(c.id) + '">سجّل</button>',
      '  </div>',
      '</article>'
    ].join('')).join('');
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
      '<li><span>' + esc(rule.label) + '</span><span class="points-badge">+' + esc(rule.points) + '</span></li>'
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
      return '<optgroup label="' + esc(track) + '">' + items.map((c) => (
        '<option value="' + esc(c.id) + '">' + esc(c.title) + ' (+' + esc(c.points) + ')</option>'
      )).join('') + '</optgroup>';
    }).join('');

    schoolSelect.value = currentSchool;
    challengeSelect.value = currentChallenge;
  }

  function presetRegistration(challengeId) {
    fillSelects();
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
    const payload = {
      schoolId: el('regSchool').value,
      challengeId: el('regChallenge').value,
      studentName: el('regStudent').value,
      grade: el('regGrade').value,
      contact: el('regContact').value,
      notes: el('regNotes').value
    };

    const result = MT.addParticipation(payload);
    if (!result.ok) {
      toast(result.message);
      return;
    }

    event.target.reset();
    fillSelects();
    toast('تم إرسال طلب المشاركة، وسيُراجع من إدارة النتائج.');
  }

  /* ------------------------------- الإدارة ------------------------------- */
  function statusPill(status) {
    return '<span class="status-pill status-' + esc(status) + '">' +
      esc(MT.STATUS_LABELS[status] || status) + '</span>';
  }

  function renderAdmin() {
    const wrap = el('adminList');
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

    el('schoolForm').addEventListener('submit', (event) => {
      event.preventDefault();
      const result = MT.addSchool({
        name: el('schoolName').value,
        city: el('schoolCity').value,
        contact: el('schoolContact').value,
        phone: el('schoolPhone').value
      });
      if (!result.ok) {
        toast(result.message);
        return;
      }
      event.target.reset();
      toast('أُضيفت المدرسة: ' + result.item.name);
    });

    el('adminFilter').addEventListener('change', (event) => {
      state.adminStatus = event.target.value;
      renderAdmin();
    });

    el('adminList').addEventListener('click', (event) => {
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
    renderAdmin();
  }

  function init() {
    const year = document.getElementById('year');
    if (year) year.textContent = new Date().getFullYear();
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
