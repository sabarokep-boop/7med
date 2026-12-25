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
    adminCampaignStatus: 'all',
    adminAccountStatus: 'all',
    adminTab: 'participations',
    adminUnlocked: false
  };

  const LEGACY_SCHOOL_KEY = 'mt_school_session';

  const SIGNUP_FIELDS = ['signupSchoolName', 'signupManagerName', 'signupCity', 'signupEmail', 'signupWhatsapp', 'signupPassword'];
  const ACCOUNT_LOGIN_FIELDS = ['accountLoginEmail', 'accountLoginSecret'];

  function esc(value) {
    return String(value == null ? '' : value).replace(/[&<>"']/g, (ch) => ({
      '&': '&amp;',
      '<': '&lt;',
      '>': '&gt;',
      '"': '&quot;',
      "'": '&#39;'
    }[ch]));
  }

  function shorten(text, max) {
    const s = String(text || '');
    return s.length > max ? s.slice(0, max - 1).trim() + '…' : s;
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

  /* ---------------------- جلسة المدرسة (حساب مدير المدرسة) ---------------------- */
  function sessionAccount() {
    return MT.currentAccount();
  }

  function sessionSchool() {
    const account = sessionAccount();
    return account ? MT.schoolById(account.schoolId) : null;
  }

  function showAccountPending(account) {
    const pending = el('accountPendingBox');
    const wrap = el('accountSignupWrap');
    if (pending) pending.hidden = false;
    if (wrap) wrap.hidden = true;
    if (el('accountPendingSchool')) el('accountPendingSchool').textContent = account.schoolName;
    if (el('accountPendingEmail')) el('accountPendingEmail').textContent = account.email;
    const email = el('accountLoginEmail');
    if (email) email.value = account.email;
    const secret = el('accountLoginSecret');
    if (secret) secret.focus();
  }

  function resetAccountForms() {
    const pending = el('accountPendingBox');
    const wrap = el('accountSignupWrap');
    if (pending) pending.hidden = true;
    if (wrap) wrap.hidden = false;
  }

  function syncSessionUI() {
    if (sessionAccount() && !sessionSchool()) MT.logoutAccount();
    const account = sessionAccount();
    const school = account ? MT.schoolById(account.schoolId) : null;
    const schoolHref = school ? 'school.html?id=' + encodeURIComponent(school.id) : 'school.html';

    const loginBtn = el('loginBtn');
    if (loginBtn) {
      loginBtn.textContent = school ? shorten(school.name, 16) : 'دخول';
      loginBtn.title = school ? ('مسجّل دخولك باسم ' + school.name) : 'تسجيل مدرسة أو دخول';
    }

    const pill = el('schoolSessionPill');
    if (pill) {
      pill.textContent = school ? school.name : 'غير مسجّل';
      pill.classList.toggle('status-approved', !!school);
      pill.classList.toggle('status-pending', !school);
    }

    const tag = el('campaignSchoolTag');
    if (tag) {
      tag.hidden = !school;
      tag.textContent = school ? school.name : '';
    }

    const guestBtn = el('campaignGuestBtn');
    const ownerLink = el('campaignOwnerLink');
    if (guestBtn) guestBtn.hidden = !!school;
    if (ownerLink) {
      ownerLink.hidden = !school;
      if (school) ownerLink.href = schoolHref;
    }

    const navLink = el('navProfile');
    if (navLink) {
      navLink.hidden = !school;
      if (school) navLink.href = schoolHref;
    }
    const goProfile = el('modalGoProfile');
    if (goProfile && school) goProfile.href = schoolHref;

    const box = el('loginSessionBox');
    const forms = el('loginSchoolForms');
    if (box) box.hidden = !school;
    if (forms) forms.hidden = !!school;
    const nameEl = el('sessionSchoolName');
    if (nameEl && account && school) nameEl.textContent = school.name;

    if (school) {
      const pending = el('accountPendingBox');
      if (pending) pending.hidden = true;
    }
  }

  /* ----------------------------- نافذة الدخول ----------------------------- */
  let lastFocus = null;

  function setLoginTab(tab) {
    const target = tab === 'admin' ? 'admin' : 'school';
    document.querySelectorAll('[data-login-tab]').forEach((btn) => {
      const active = btn.dataset.loginTab === target;
      btn.classList.toggle('active', active);
      btn.setAttribute('aria-selected', active ? 'true' : 'false');
    });
    const schoolPanel = el('loginSchoolPanel');
    const adminPanel = el('loginAdminPanel');
    if (schoolPanel) schoolPanel.hidden = target !== 'school';
    if (adminPanel) adminPanel.hidden = target !== 'admin';
    if (target === 'admin') {
      syncPinLockUI();
    } else {
      stopPinTimer();
      const pinError = el('adminPinError');
      if (pinError) { pinError.hidden = true; pinError.textContent = ''; }
    }
  }

  function openLoginModal(tab) {
    const modal = el('loginModal');
    if (!modal) return;
    lastFocus = document.activeElement;
    syncSessionUI();
    modal.hidden = false;
    document.body.classList.add('modal-open');
    setLoginTab(tab);
    syncPinLockUI();
    const focusTarget = tab === 'admin'
      ? el('adminPin')
      : (sessionSchool() ? el('modalGoProfile') : el('signupSchoolName'));
    window.setTimeout(() => {
      if (focusTarget && typeof focusTarget.focus === 'function') focusTarget.focus();
    }, 30);
  }

  function closeLoginModal() {
    const modal = el('loginModal');
    if (!modal || modal.hidden) return;
    modal.hidden = true;
    document.body.classList.remove('modal-open');
    clearErrors(el('accountSignupForm'));
    clearErrors(el('accountLoginForm'));
    stopPinTimer();
    const pin = el('adminPin');
    if (pin) pin.value = '';
    const pinError = el('adminPinError');
    if (pinError) { pinError.hidden = true; pinError.textContent = ''; }
    setLoginTab('school');
    if (lastFocus && typeof lastFocus.focus === 'function') lastFocus.focus();
  }

  // حصر التركيز داخل نافذة الدخول عند استخدام Tab
  function trapModalFocus(event) {
    if (event.key !== 'Tab') return;
    const modal = el('loginModal');
    if (!modal || modal.hidden) return;
    const card = modal.querySelector('.modal-card');
    if (!card) return;
    const nodes = Array.prototype.filter.call(
      card.querySelectorAll('a[href], button:not([disabled]), input:not([disabled]):not([type="hidden"]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])'),
      (node) => node.offsetParent !== null
    );
    if (!nodes.length) return;
    const first = nodes[0];
    const last = nodes[nodes.length - 1];
    if (event.shiftKey && document.activeElement === first) {
      event.preventDefault();
      last.focus();
    } else if (!event.shiftKey && document.activeElement === last) {
      event.preventDefault();
      first.focus();
    }
  }

  /* -------------------------- قفل محاولات رمز المشرف -------------------------- */
  let pinTimer = null;
  let pinCountdown = 0;

  function stopPinTimer() {
    if (pinTimer) {
      clearInterval(pinTimer);
      pinTimer = null;
    }
  }

  function setPinLocked(seconds) {
    const input = el('adminPin');
    const button = el('adminPinSubmit');
    const error = el('adminPinError');
    stopPinTimer();
    pinCountdown = seconds > 0 ? seconds : 0;

    const paint = () => {
      if (pinCountdown > 0) {
        if (input) input.disabled = true;
        if (button) button.disabled = true;
        if (error) {
          error.hidden = false;
          error.textContent = 'محاولات كثيرة خاطئة. أعد المحاولة بعد ' + pinCountdown + ' ثانية.';
        }
        return;
      }
      if (input) input.disabled = false;
      if (button) button.disabled = false;
      stopPinTimer();
      if (error && /أعد المحاولة بعد/.test(error.textContent || '')) {
        error.hidden = true;
        error.textContent = '';
      }
      if (input) input.focus({ preventScroll: true });
    };

    paint();
    if (pinCountdown > 0) {
      pinTimer = setInterval(() => {
        pinCountdown -= 1;
        paint();
      }, 1000);
    }
  }

  function syncPinLockUI() {
    const left = MT.pinLockRemaining();
    if (left > 0) setPinLocked(left);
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
        expired ? '    <span class="status-pill status-pending">انتهى الموعد</span>' : '',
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
      body.innerHTML = '<tr><td colspan="6"><div class="empty-state">لا توجد نتائج مطابقة للبحث.</div></td></tr>';
      return;
    }

    body.innerHTML = rows.map((row, index) => {
      const rank = index + 1;
      const rankClass = rank <= 3 ? ' rank-' + rank : '';
      return [
        '<tr>',
        '  <td><span class="rank-badge' + rankClass + '">' + rank + '</span></td>',
        '  <td><a class="link-btn" href="school.html?id=' + encodeURIComponent(row.school.id) + '">' + esc(row.school.name) + '</a></td>',
        '  <td>' + esc(row.school.city) + '</td>',
        '  <td>' + esc(row.approved) + '</td>',
        '  <td>' + esc(row.campaigns) + '</td>',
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
        '  <td><a class="link-btn" href="school.html?id=' + encodeURIComponent(school.id) + '">' + esc(school.name) + '</a></td>',
        '  <td>' + esc(school.city) + '</td>',
        '  <td>' + esc(school.contact || '—') + '</td>',
        '  <td><span class="pts-val">' + esc(st.points) + '</span></td>',
        '</tr>'
      ].join('');
    }).join('');
  }

  function renderCampaigns() {
    const gallery = el('campaignsGallery');
    const countBadge = el('campaignsCount');
    if (!gallery) return;
    const list = MT.approvedCampaigns();
    if (countBadge) countBadge.textContent = list.length + ' حملة';

    if (!list.length) {
      gallery.innerHTML = '<div class="empty-state">لا توجد حملات منشورة بعد. سجّل دخول مدرستك وأرسل أول حملة تطوعية.</div>';
      return;
    }

    gallery.innerHTML = list.map((c) => {
      const school = MT.schoolById(c.schoolId);
      const cover = c.images.length ? c.images[0] : '';
      const meta = [
        '<span class="card-meta-item" title="المدرسة">🏫 ' + (school
          ? '<a class="link-btn" href="school.html?id=' + encodeURIComponent(school.id) + '">' + esc(school.name) + '</a>'
          : 'مدرسة') + '</span>',
        c.date ? '<span class="card-meta-item" title="تاريخ الحملة">📅 ' + esc(MT.formatDate(c.date)) + '</span>' : '',
        c.location ? '<span class="card-meta-item" title="مكان الحملة">📍 ' + esc(c.location) + '</span>' : '',
        c.participants ? '<span class="card-meta-item" title="عدد المشاركين">👥 ' + esc(c.participants) + ' مشارك</span>' : '',
        c.pointsAwarded ? '<span class="card-meta-item" title="نقاط الحملة">🏅 +' + esc(c.pointsAwarded) + ' نقطة للمدرسة</span>' : ''
      ].join('');
      const extra = c.images.length > 1
        ? '<div class="admin-campaign-images">' + c.images.slice(1).map((src) => (
          '<img src="' + esc(src) + '" alt="صورة من حملة ' + esc(c.title) + '" loading="lazy" />'
        )).join('') + '</div>'
        : '';
      return [
        '<article class="card campaign-card">',
        cover
          ? '  <img class="campaign-cover" src="' + esc(cover) + '" alt="صورة من حملة ' + esc(c.title) + '" loading="lazy" />'
          : '  <div class="campaign-cover campaign-cover--empty" aria-hidden="true">🌱</div>',
        '  <div>',
        '    <span class="badge-track">' + esc(c.activityType) + '</span>',
        '    <h3>' + esc(c.title) + '</h3>',
        '    <p>' + esc(c.description) + '</p>',
        '    <div class="card-meta">' + meta + '</div>',
        extra,
        '  </div>',
        '</article>'
      ].join('');
    }).join('');
  }

  /* --------------------------- آخر صور الحملات --------------------------- */
  function renderLatestImages() {
    const wrap = el('latestImages');
    if (!wrap) return;
    const list = MT.latestCampaignImages(6);
    if (!list.length) {
      wrap.innerHTML = '<div class="empty-state latest-empty">لم تُنشر صور حملات بعد. ستظهر هنا آخر 6 صور عند اعتماد حملات المدارس.</div>';
      return;
    }
    wrap.innerHTML = list.map((item) => (
      '<a class="latest-card" href="school.html?id=' + encodeURIComponent(item.schoolId) + '" aria-label="فتح صفحة ' + esc(item.schoolName) + '">' +
        '<img src="' + esc(item.image) + '" alt="' + esc(item.title) + '" loading="lazy" />' +
        '<span class="latest-caption"><strong>' + esc(item.schoolName) + '</strong><span>' + esc(item.title) + '</span></span>' +
      '</a>'
    )).join('');
  }

  function handleAccountSignup(event) {
    event.preventDefault();
    const form = event.target;
    clearErrors(form);
    const result = MT.registerAccount({
      schoolName: el('signupSchoolName').value,
      managerName: el('signupManagerName').value,
      city: el('signupCity').value,
      email: el('signupEmail').value,
      whatsapp: el('signupWhatsapp').value,
      password: el('signupPassword').value
    });
    if (!result.ok) {
      showFormError(result.field || null, result.message);
      return;
    }
    form.reset();
    showAccountPending(result.item);
    toast('وصل طلب التسجيل للمشرف. انتظر كود الدخول ثم أدخله هنا.');
  }

  function handleAccountLogin(event) {
    event.preventDefault();
    const form = event.target;
    clearErrors(form);
    const email = el('accountLoginEmail').value;
    const secret = el('accountLoginSecret').value;
    const result = MT.loginAccount(email, secret);
    if (!result.ok) {
      if (result.field) fieldError(result.field, result.message);
      toast(result.message);
      return;
    }
    const pwd = el('accountLoginSecret');
    if (pwd) pwd.value = '';
    form.reset();
    resetAccountForms();
    afterSchoolLogin();
  }

  function afterSchoolLogin() {
    syncSessionUI();
    closeLoginModal();
    const school = sessionSchool();
    if (school) {
      toast('تم دخول المدرسة: ' + school.name);
      window.location.href = 'school.html?id=' + encodeURIComponent(school.id);
    }
  }

  /* ------------------------------- المشرف ------------------------------- */
  function hidePinPanel() {
    const panel = el('adminPinPanel');
    if (panel) panel.hidden = true;
    const form = el('adminPinForm');
    if (form) {
      form.reset();
      clearErrors(form);
    }
  }

  function afterAdminAction(result, okMessage) {
    if (!MT.hasAdminSession()) {
      state.adminUnlocked = false;
      hidePinPanel();
      renderAdminGate();
      toast('انتهت جلسة المشرف. أعد إدخال الرمز من زر «دخول».');
      return;
    }
    toast(result.ok ? okMessage : result.message);
  }

  function statusPill(status) {
    return '<span class="status-pill status-' + esc(status) + '">' +
      esc(MT.STATUS_LABELS[status] || status) + '</span>';
  }

  function setAdminTab(tab) {
    state.adminTab = (tab === 'campaigns' || tab === 'accounts') ? tab : 'participations';
    document.querySelectorAll('[data-admin-tab]').forEach((btn) => {
      const active = btn.dataset.adminTab === state.adminTab;
      btn.classList.toggle('active', active);
      btn.setAttribute('aria-selected', active ? 'true' : 'false');
    });
    const p1 = el('adminPanelParticipations');
    const p2 = el('adminPanelCampaigns');
    const p3 = el('adminPanelAccounts');
    if (p1) p1.hidden = state.adminTab !== 'participations';
    if (p2) p2.hidden = state.adminTab !== 'campaigns';
    if (p3) p3.hidden = state.adminTab !== 'accounts';
  }

  function renderAdminParticipations() {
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

  function renderAdminCampaigns() {
    const wrap = el('adminCampaignList');
    if (!wrap) return;
    let list = MT.campaigns();
    if (state.adminCampaignStatus !== 'all') {
      list = list.filter((c) => c.status === state.adminCampaignStatus);
    }

    if (!list.length) {
      wrap.innerHTML = '<div class="empty-state">لا توجد حملات في هذه القائمة.</div>';
      return;
    }

    wrap.innerHTML = list.map((c) => {
      const school = MT.schoolById(c.schoolId);
      const canReview = c.status === 'pending';
      const metaBits = [
        school ? school.name : 'مدرسة غير معروفة',
        c.activityType,
        c.date ? 'تاريخ الحملة: ' + MT.formatDate(c.date) : '',
        c.location ? 'المكان: ' + c.location : '',
        c.participants ? c.participants + ' مشارك' : '',
        c.status === 'approved'
          ? 'النقاط المضافة: +' + (Number(c.pointsAwarded) || 0)
          : 'النقاط عند الاعتماد: +' + MT.campaignPointsFor(c.activityType),
        'أُرسلت: ' + MT.formatDate(c.createdAt)
      ].filter(Boolean).map((bit) => esc(bit)).join(' • ');
      const images = c.images.length
        ? '<div class="admin-campaign-images">' + c.images.map((src) => (
          '<img src="' + esc(src) + '" alt="صورة من حملة ' + esc(c.title) + '" loading="lazy" />'
        )).join('') + '</div>'
        : '<div class="meta">لا توجد صور مرفقة.</div>';
      return [
        '<div class="admin-item admin-item--campaign">',
        '  <div class="admin-item-body">',
        '    <h4>' + esc(c.title) + '</h4>',
        '    <div class="meta">' + metaBits + '</div>',
        c.description ? '    <p class="campaign-desc">' + esc(c.description) + '</p>' : '',
        images,
        '  </div>',
        '  <div class="side">',
        '    ' + statusPill(c.status),
        '    <div class="admin-actions">',
        canReview ? '      <button class="btn btn-secondary btn-sm" type="button" data-campaign-approve="' + esc(c.id) + '">اعتماد ونشر</button>' : '',
        canReview ? '      <button class="btn btn-outline btn-sm" type="button" data-campaign-reject="' + esc(c.id) + '">رفض</button>' : '',
        '      <button class="btn btn-outline btn-sm" type="button" data-campaign-remove="' + esc(c.id) + '">حذف</button>',
        '    </div>',
        '  </div>',
        '</div>'
      ].join('');
    }).join('');
  }

  function renderAdminAccounts() {
    const wrap = el('adminAccountList');
    if (!wrap) return;
    let list = MT.accounts()
      .slice()
      .sort((a, b) => String(b.createdAt).localeCompare(String(a.createdAt)));
    if (state.adminAccountStatus !== 'all') {
      list = list.filter((a) => a.status === state.adminAccountStatus);
    }

    if (!list.length) {
      wrap.innerHTML = '<div class="empty-state">لا توجد طلبات تسجيل في هذه القائمة.</div>';
      return;
    }

    wrap.innerHTML = list.map((a) => {
      const metaBits = [
        a.managerName ? 'المسؤول: ' + a.managerName : '',
        a.city ? 'المدينة: ' + a.city : '',
        'البريد: ' + a.email,
        a.whatsapp ? 'واتساب: ' + a.whatsapp : '',
        'أُرسل: ' + MT.formatDate(a.createdAt)
      ].filter(Boolean).map((bit) => esc(bit)).join(' • ');
      const codeBox = a.status === 'approved'
        ? '<div class="account-code">كود الدخول: <code dir="ltr">' + esc(a.code) + '</code>' +
          '<button class="btn btn-outline btn-sm" type="button" data-copy-code="' + esc(a.code) + '">نسخ</button>' +
          '<button class="btn btn-outline btn-sm" type="button" data-account-code="' + esc(a.id) + '">كود جديد</button></div>' +
          '<div class="meta">' + (a.activated ? 'الحساب مفعّل ويدخل به صاحبه.' : 'لم يدخل صاحب الحساب بعد. أرسل الكود لمدير المدرسة.') + '</div>'
        : (a.status === 'pending'
            ? '<div class="meta">ينتظر مراجعتك. عند الموافقة يُنشأ كود من 6 أرقام ترسله لمدير المدرسة.</div>'
            : '<div class="meta">طلب مرفوض. يمكن لصاحبه إعادة التسجيل بالبيانات نفسها.</div>');
      const canApprove = a.status !== 'approved';
      return [
        '<div class="admin-item admin-item--campaign">',
        '  <div class="admin-item-body">',
        '    <h4>' + esc(a.schoolName) + (a.schoolId ? ' <span class="status-pill status-approved">مرتبط بمدرسة مسجلة</span>' : '') + '</h4>',
        '    <div class="meta">' + metaBits + '</div>',
        codeBox,
        '  </div>',
        '  <div class="side">',
        '    ' + statusPill(a.status),
        '    <div class="admin-actions">',
        canApprove ? '      <button class="btn btn-secondary btn-sm" type="button" data-account-approve="' + esc(a.id) + '">موافقة وإنشاء كود</button>' : '',
        a.status !== 'rejected' ? '      <button class="btn btn-outline btn-sm" type="button" data-account-reject="' + esc(a.id) + '">رفض</button>' : '',
        '      <button class="btn btn-outline btn-sm" type="button" data-account-remove="' + esc(a.id) + '">حذف</button>',
        '    </div>',
        '  </div>',
        '</div>'
      ].join('');
    }).join('');
  }

  function renderAdmin() {
    if (!state.adminUnlocked) return;
    const tcp = el('tabCountParticipations');
    const tcc = el('tabCountCampaigns');
    const tca = el('tabCountAccounts');
    if (tcp) tcp.textContent = MT.participations().length;
    if (tcc) tcc.textContent = MT.campaigns().length;
    if (tca) tca.textContent = MT.accounts().filter((a) => a.status === 'pending').length;
    renderAdminParticipations();
    renderAdminCampaigns();
    renderAdminAccounts();
    setAdminTab(state.adminTab);
  }

  function renderAdminGate() {
    const lock = el('adminLock');
    const content = el('adminContent');
    if (!lock || !content) return;
    lock.hidden = state.adminUnlocked;
    content.hidden = !state.adminUnlocked;
    if (state.adminUnlocked) renderAdmin();
  }

  function unlockAdmin(fromModal) {
    state.adminUnlocked = MT.hasAdminSession();
    if (!state.adminUnlocked) {
      toast('انتهت جلسة المشرف. أعد إدخال الرمز.');
      return;
    }
    const pin = el('adminPin');
    if (pin) pin.value = '';
    renderAdminGate();
    if (fromModal) closeLoginModal();
    const section = el('admin');
    if (section && fromModal) {
      section.scrollIntoView({ behavior: 'smooth', block: 'start' });
      flash(section);
    }
    toast('تم فتح لوحة المشرف لهذه الجلسة (تنتهي تلقائيًا بعد 8 ساعات).');
  }

  function lockAdmin() {
    state.adminUnlocked = false;
    MT.clearAdminSession();
    hidePinPanel();
    renderAdminGate();
    toast('تم قفل لوحة المشرف.');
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

    // نافذة الدخول
    const loginBtn = el('loginBtn');
    if (loginBtn) loginBtn.addEventListener('click', () => openLoginModal('school'));
    document.querySelectorAll('[data-open-login]').forEach((btn) => {
      btn.addEventListener('click', () => openLoginModal(btn.dataset.openLogin));
    });
    document.querySelectorAll('[data-close-modal]').forEach((btn) => {
      btn.addEventListener('click', closeLoginModal);
    });
    document.addEventListener('keydown', (event) => {
      if (event.key === 'Escape') closeLoginModal();
      trapModalFocus(event);
    });
    document.querySelectorAll('[data-login-tab]').forEach((btn) => {
      btn.addEventListener('click', () => setLoginTab(btn.dataset.loginTab));
    });

    // تسجيل مدرسة جديدة (حساب مدير المدرسة)
    const signupForm = el('accountSignupForm');
    if (signupForm) {
      signupForm.addEventListener('submit', handleAccountSignup);
      signupForm.addEventListener('input', (event) => {
        if (SIGNUP_FIELDS.indexOf(event.target.id) !== -1) fieldError(event.target.id, '');
      });
    }
    const signupAgain = el('accountSignupAgain');
    if (signupAgain) {
      signupAgain.addEventListener('click', () => {
        resetAccountForms();
        const first = el('signupSchoolName');
        if (first) first.focus();
      });
    }

    // دخول المدرسة بالكود أو كلمة المرور
    const accountLoginForm = el('accountLoginForm');
    if (accountLoginForm) {
      accountLoginForm.addEventListener('submit', handleAccountLogin);
      accountLoginForm.addEventListener('input', (event) => {
        if (ACCOUNT_LOGIN_FIELDS.indexOf(event.target.id) !== -1) fieldError(event.target.id, '');
      });
    }

    const modalLogout = el('modalSchoolLogout');
    if (modalLogout) {
      modalLogout.addEventListener('click', () => {
        MT.logoutAccount();
        closeLoginModal();
        syncSessionUI();
        toast('تم تسجيل خروج المدرسة.');
      });
    }

    // لوحة المشرف
    document.querySelectorAll('[data-admin-tab]').forEach((btn) => {
      btn.addEventListener('click', () => setAdminTab(btn.dataset.adminTab));
    });

    el('adminFilter').addEventListener('change', (event) => {
      state.adminStatus = event.target.value;
      renderAdminParticipations();
    });

    const campaignAdminFilter = el('campaignAdminFilter');
    if (campaignAdminFilter) {
      campaignAdminFilter.addEventListener('change', (event) => {
        state.adminCampaignStatus = event.target.value;
        renderAdminCampaigns();
      });
    }

    el('adminList').addEventListener('click', (event) => {
      if (!state.adminUnlocked) return;
      const approve = event.target.closest('[data-approve]');
      const reject = event.target.closest('[data-reject]');
      const remove = event.target.closest('[data-remove]');

      if (approve) {
        afterAdminAction(MT.approveParticipation(approve.dataset.approve), 'تم اعتماد المشاركة وإضافة النقاط.');
        return;
      }
      if (reject) {
        afterAdminAction(MT.rejectParticipation(reject.dataset.reject), 'تم رفض المشاركة.');
        return;
      }
      if (remove) {
        afterAdminAction(MT.removeParticipation(remove.dataset.remove), 'تم حذف الطلب.');
      }
    });

    const adminCampaignList = el('adminCampaignList');
    if (adminCampaignList) {
      adminCampaignList.addEventListener('click', (event) => {
        if (!state.adminUnlocked) return;
        const approve = event.target.closest('[data-campaign-approve]');
        const reject = event.target.closest('[data-campaign-reject]');
        const remove = event.target.closest('[data-campaign-remove]');

        if (approve) {
          afterAdminAction(MT.approveCampaign(approve.dataset.campaignApprove), 'تم اعتماد الحملة ونشرها في المعرض وإضافة نقاطها للمدرسة.');
          return;
        }
        if (reject) {
          afterAdminAction(MT.rejectCampaign(reject.dataset.campaignReject), 'تم رفض الحملة بدون إضافة نقاط.');
          return;
        }
        if (remove) {
          afterAdminAction(MT.removeCampaign(remove.dataset.campaignRemove), 'تم حذف الحملة.');
        }
      });
    }

    // طلبات تسجيل المدارس
    const accountAdminFilter = el('accountAdminFilter');
    if (accountAdminFilter) {
      accountAdminFilter.addEventListener('change', (event) => {
        state.adminAccountStatus = event.target.value;
        renderAdminAccounts();
      });
    }

    const adminAccountList = el('adminAccountList');
    if (adminAccountList) {
      adminAccountList.addEventListener('click', (event) => {
        if (!state.adminUnlocked) return;
        const approve = event.target.closest('[data-account-approve]');
        const reject = event.target.closest('[data-account-reject]');
        const remove = event.target.closest('[data-account-remove]');
        const regen = event.target.closest('[data-account-code]');
        const copy = event.target.closest('[data-copy-code]');

        if (approve) {
          const res = MT.approveAccount(approve.dataset.accountApprove);
          afterAdminAction(res, res.ok
            ? 'تمت الموافقة على التسجيل. كود الدخول: ' + res.code + ' — أرسله لمدير المدرسة.'
            : '');
          return;
        }
        if (reject) {
          afterAdminAction(MT.rejectAccount(reject.dataset.accountReject), 'تم رفض طلب التسجيل بدون إنشاء حساب.');
          return;
        }
        if (remove) {
          afterAdminAction(MT.removeAccount(remove.dataset.accountRemove), 'تم حذف طلب التسجيل.');
          return;
        }
        if (regen) {
          const res = MT.refreshAccountCode(regen.dataset.accountCode);
          afterAdminAction(res, res.ok ? 'تم إنشاء كود دخول جديد: ' + res.code : '');
          return;
        }
        if (copy) {
          const code = copy.dataset.copyCode || '';
          const done = () => toast('تم نسخ الكود: ' + code);
          if (navigator.clipboard && navigator.clipboard.writeText) {
            navigator.clipboard.writeText(code).then(done, () => toast('الكود: ' + code));
          } else {
            toast('الكود: ' + code);
          }
        }
      });
    }

    // دخول المشرف بالرمز (تحقق مشفّر + حد للمحاولات + قفل مؤقت)
    const lockForm = el('adminLockForm');
    if (lockForm) {
      lockForm.addEventListener('submit', (event) => {
        event.preventDefault();
        const input = el('adminPin');
        const error = el('adminPinError');
        const value = String(input ? input.value : '').trim();

        function setLockError(show, message) {
          if (error) {
            error.hidden = !show;
            error.textContent = show ? (message || 'رمز المشرف غير صحيح.') : '';
          }
          const card = document.querySelector('#loginModal .modal-card');
          if (show && card) {
            card.classList.remove('shake');
            void card.offsetWidth;
            card.classList.add('shake');
          }
          if (input) {
            if (show) input.setAttribute('aria-invalid', 'true');
            else input.removeAttribute('aria-invalid');
          }
        }

        if (!value) {
          toast('أدخل رمز المشرف.');
          if (input) input.focus();
          return;
        }

        const result = MT.verifyAdminPin(value);
        if (input) input.value = '';
        if (result.ok) {
          setLockError(false);
          unlockAdmin(true);
          return;
        }
        setLockError(true, result.message);
        if (result.locked) {
          setPinLocked(result.waitSeconds);
        } else if (input) {
          input.focus();
        }
      });
    }

    // تغيير رمز المشرف من داخل اللوحة
    const changePinBtn = el('adminChangePin');
    const pinPanel = el('adminPinPanel');
    if (changePinBtn && pinPanel) {
      changePinBtn.addEventListener('click', () => {
        if (!state.adminUnlocked) return;
        pinPanel.hidden = !pinPanel.hidden;
        if (pinPanel.hidden) {
          hidePinPanel();
        } else {
          const first = el('currentAdminPin');
          if (first) first.focus();
        }
      });
    }
    const pinCancel = el('adminPinCancel');
    if (pinCancel) pinCancel.addEventListener('click', hidePinPanel);
    const pinForm = el('adminPinForm');
    if (pinForm) {
      pinForm.addEventListener('input', (event) => {
        if (event.target && event.target.id) fieldError(event.target.id, '');
      });
      pinForm.addEventListener('submit', (event) => {
        event.preventDefault();
        clearErrors(pinForm);
        if (!state.adminUnlocked || !MT.hasAdminSession()) {
          lockAdmin();
          return;
        }
        const current = el('currentAdminPin') ? el('currentAdminPin').value : '';
        const next = el('newAdminPin') ? el('newAdminPin').value : '';
        const confirm = el('confirmAdminPin') ? el('confirmAdminPin').value : '';
        if (!current) return showFormError('currentAdminPin', 'اكتب الرمز الحالي.');
        const nextDigits = MT.normalizePhone(next);
        if (nextDigits.length < MT.ADMIN_PIN_NEW_MIN || nextDigits.length > MT.ADMIN_PIN_MAX) {
          return showFormError('newAdminPin', 'الرمز الجديد يجب أن يكون من ' + MT.ADMIN_PIN_NEW_MIN + ' إلى ' + MT.ADMIN_PIN_MAX + ' رقمًا.');
        }
        if (nextDigits !== MT.normalizePhone(confirm)) {
          return showFormError('confirmAdminPin', 'الرمزان الجديدان غير متطابقين.');
        }
        const res = MT.changeAdminPin(current, next);
        if (!res.ok) {
          showFormError(res.field || null, res.message);
          return;
        }
        hidePinPanel();
        toast(res.message);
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
    state.adminUnlocked = MT.hasAdminSession();
    renderStats();
    renderChallenges();
    renderLeaderboard();
    renderPointsRules();
    renderSchools();
    renderCampaigns();
    renderLatestImages();
    renderAdminGate();
    syncSessionUI();
  }

  function init() {
    const year = document.getElementById('year');
    if (year) year.textContent = new Date().getFullYear();
    try { localStorage.removeItem(LEGACY_SCHOOL_KEY); } catch (err) { /* التخزين معطل */ }
    state.adminUnlocked = MT.hasAdminSession();
    bindEvents();
    renderAll();
    let wantsLogin = '';
    try { wantsLogin = new URLSearchParams(window.location.search).get('login') || ''; } catch (err) { wantsLogin = ''; }
    if (wantsLogin === 'school' || wantsLogin === 'admin') openLoginModal(wantsLogin);
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }

  // واجهة صغيرة يستخدمها المساعد
  window.APP_UI = {
    setTrack: (track) => setTrack(track),
    openLogin: openLoginModal,
    flash: flash,
    toast: toast
  };
})();
