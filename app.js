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
    adminTab: 'participations',
    adminUnlocked: false,
    campaignImages: [],
    imagesBusy: false
  };

  const SCHOOL_KEY = 'mt_school_session';
  const MAX_IMAGE_FILE = 8 * 1024 * 1024;

  const SCHOOL_FIELDS = {
    name: 'schoolName', city: 'schoolCity', contact: 'schoolContact', phone: 'schoolPhone'
  };

  const REGISTER_FIELDS = {
    schoolId: 'regSchool', challengeId: 'regChallenge', studentName: 'regStudent',
    grade: 'regGrade', contact: 'regContact', notes: 'regNotes'
  };

  const CAMPAIGN_FIELDS = {
    campaignTitle: 'campaignTitle', campaignType: 'campaignType', campaignDate: 'campaignDate',
    campaignDescription: 'campaignDescription', campaignLocation: 'campaignLocation',
    campaignImages: 'campaignImages'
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

  function updateCounters() {
    const notes = el('regNotes');
    const notesCount = el('regNotesCount');
    if (notes && notesCount) notesCount.textContent = notes.value.length;
    const desc = el('campaignDescription');
    const descCount = el('campaignDescCount');
    if (desc && descCount) descCount.textContent = desc.value.length;
  }

  /* ----------------------------- جلسة المدرسة ----------------------------- */
  function readSchoolId() {
    try { return localStorage.getItem(SCHOOL_KEY) || ''; } catch (err) { return ''; }
  }

  function writeSchoolId(id) {
    try {
      if (id) localStorage.setItem(SCHOOL_KEY, id);
      else localStorage.removeItem(SCHOOL_KEY);
    } catch (err) { /* التخزين قد يكون معطلًا */ }
  }

  function sessionSchool() {
    const id = readSchoolId();
    if (!id) return null;
    return MT.schoolById(id);
  }

  function setSchoolSession(id) {
    let school = id ? MT.schoolById(id) : null;
    if (id && !school) school = null;
    writeSchoolId(school ? school.id : '');
    clearErrors(el('registerForm'));
    fillSelects();
    syncSessionUI();
    if (school) toast('تم دخول المدرسة: ' + school.name);
  }

  function applySchoolPreset() {
    const select = el('regSchool');
    const school = sessionSchool();
    if (!select) return;
    if (school) {
      select.value = school.id;
    } else if (select.value && !MT.schoolById(select.value)) {
      select.value = '';
    }
  }

  function fillSchoolLoginSelect() {
    const select = el('schoolLoginSelect');
    if (!select) return;
    const current = select.value;
    const list = MT.schools().slice().sort((a, b) => a.name.localeCompare(b.name, 'ar'));
    select.innerHTML = '<option value="">— اختر مدرستك —</option>' + list.map((s) => (
      '<option value="' + esc(s.id) + '">' + esc(s.name) + ' — ' + esc(s.city) + '</option>'
    )).join('');
    if (current && MT.schoolById(current)) select.value = current;
  }

  function syncSessionUI() {
    if (readSchoolId() && !sessionSchool()) writeSchoolId('');
    const school = sessionSchool();

    const loginBtn = el('loginBtn');
    if (loginBtn) {
      loginBtn.textContent = school ? shorten(school.name, 16) : 'دخول';
      loginBtn.title = school ? ('مسجّل دخولك باسم ' + school.name) : 'دخول المدرسة أو المشرف';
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

    const note = el('campaignLoginNote');
    const form = el('campaignForm');
    if (note) note.hidden = !!school;
    if (form) form.hidden = !school;

    const box = el('loginSessionBox');
    const forms = el('loginSchoolForms');
    if (box) box.hidden = !school;
    if (forms) forms.hidden = !!school;
    const nameEl = el('sessionSchoolName');
    if (nameEl && school) nameEl.textContent = school.name;

    fillSchoolLoginSelect();
    applySchoolPreset();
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
      : (sessionSchool() ? el('modalSchoolLogout') : el('schoolLoginSelect'));
    window.setTimeout(() => {
      if (focusTarget && typeof focusTarget.focus === 'function') focusTarget.focus();
    }, 30);
  }

  function closeLoginModal() {
    const modal = el('loginModal');
    if (!modal || modal.hidden) return;
    modal.hidden = true;
    document.body.classList.remove('modal-open');
    clearErrors(el('schoolForm'));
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
    if (!schoolSelect || !challengeSelect) return;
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
    applySchoolPreset();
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
    updateCounters();
    fillSelects();
    toast('تم إرسال طلب المشاركة، وسيُراجع من لوحة المشرف.');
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
    setSchoolSession(result.item.id);
    closeLoginModal();
  }

  /* --------------------------- الحملات التطوعية --------------------------- */
  function fillCampaignTypes() {
    const select = el('campaignType');
    if (!select) return;
    const current = select.value;
    select.innerHTML = '<option value="">— اختر النوع —</option>' + MT.ACTIVITY_TYPES.map((type) => (
      '<option value="' + esc(type) + '">' + esc(type) + '</option>'
    )).join('');
    if (current) select.value = current;
  }

  function encodeImage(img, maxSide) {
    const scale = Math.min(1, maxSide / Math.max(img.width || 1, img.height || 1));
    const w = Math.max(1, Math.round((img.width || 1) * scale));
    const h = Math.max(1, Math.round((img.height || 1) * scale));
    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d');
    if (!ctx) return '';
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, w, h);
    ctx.drawImage(img, 0, 0, w, h);
    for (let q = 0.76; q >= 0.38; q -= 0.08) {
      const data = canvas.toDataURL('image/jpeg', q);
      if (data.length <= MT.LIMITS.imageDataMax) return data;
    }
    return '';
  }

  function compressImage(file) {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onerror = () => reject(new Error('read'));
      reader.onload = () => {
        const img = new Image();
        img.onerror = () => reject(new Error('decode'));
        img.onload = () => {
          let data = '';
          const sides = [960, 720, 520];
          for (let i = 0; i < sides.length; i++) {
            data = encodeImage(img, sides[i]);
            if (data) break;
          }
          if (data) resolve(data);
          else reject(new Error('large'));
        };
        img.src = String(reader.result || '');
      };
      reader.readAsDataURL(file);
    });
  }

  async function handleCampaignImages(event) {
    const input = event.target;
    const files = Array.prototype.slice.call(input.files || []);
    input.value = '';
    if (!files.length) return;

    const max = MT.LIMITS.campaignImages;
    const remaining = max - state.campaignImages.length;
    if (remaining <= 0) {
      fieldError('campaignImages', 'الحد الأقصى ' + max + ' صور للحملة.');
      return;
    }
    if (files.length > remaining) toast('يمكن إضافة ' + max + ' صور كحد أقصى للحملة.');
    const picked = files.slice(0, remaining);
    const accepted = [];
    const submitBtn = el('campaignSubmit');
    state.imagesBusy = true;
    if (submitBtn) {
      submitBtn.disabled = true;
      submitBtn.setAttribute('aria-busy', 'true');
      submitBtn.textContent = 'جاري تجهيز الصور…';
    }
    try {
      for (let i = 0; i < picked.length; i++) {
        const file = picked[i];
        if (!/^image\/(png|jpeg|webp)$/.test(file.type)) {
          toast('صيغة غير مدعومة: ' + file.name + ' (المسموح PNG أو JPG أو WebP).');
          continue;
        }
        if (file.size > MAX_IMAGE_FILE) {
          toast('الصورة كبيرة جدًا (الحد 8 ميجابايت): ' + file.name);
          continue;
        }
        try {
          accepted.push(await compressImage(file));
        } catch (err) {
          toast('تعذّر قراءة الصورة: ' + file.name);
        }
      }
    } finally {
      state.imagesBusy = false;
      if (submitBtn) {
        submitBtn.disabled = false;
        submitBtn.removeAttribute('aria-busy');
        submitBtn.textContent = 'إرسال الحملة للمشرف';
      }
    }
    state.campaignImages = state.campaignImages.concat(accepted).slice(0, max);
    if (state.campaignImages.length) fieldError('campaignImages', '');
    renderCampaignPreviews();
  }

  function renderCampaignPreviews() {
    const wrap = el('campaignPreviews');
    if (!wrap) return;
    wrap.innerHTML = state.campaignImages.map((src, index) => (
      '<div class="img-preview">' +
        '<img src="' + esc(src) + '" alt="صورة الحملة رقم ' + (index + 1) + '" />' +
        '<button class="img-remove" type="button" data-remove-image="' + index + '" aria-label="حذف الصورة رقم ' + (index + 1) + '">×</button>' +
      '</div>'
    )).join('');
  }

  function handleCampaignSubmit(event) {
    event.preventDefault();
    const form = event.target;
    clearErrors(form);

    if (state.imagesBusy) {
      toast('انتظر حتى ينتهي تجهيز الصور.');
      return;
    }

    const school = sessionSchool();
    if (!school) {
      toast('سجّل دخول المدرسة أولًا لإرسال الحملة.');
      openLoginModal('school');
      return;
    }

    const payload = {
      schoolId: school.id,
      title: el('campaignTitle').value,
      activityType: el('campaignType').value,
      date: el('campaignDate').value,
      location: el('campaignLocation').value,
      participants: el('campaignParticipants').value,
      description: el('campaignDescription').value,
      images: state.campaignImages.slice()
    };

    const result = MT.addCampaign(payload);
    if (!result.ok) {
      showFormError(CAMPAIGN_FIELDS[result.field] || null, result.message);
      return;
    }

    form.reset();
    state.campaignImages = [];
    renderCampaignPreviews();
    updateCounters();
    toast('تم إرسال الحملة للمشرف، وستظهر في المعرض بعد اعتمادها.');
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
        '<span class="card-meta-item" title="المدرسة">🏫 ' + esc(school ? school.name : 'مدرسة') + '</span>',
        c.date ? '<span class="card-meta-item" title="تاريخ الحملة">📅 ' + esc(MT.formatDate(c.date)) + '</span>' : '',
        c.location ? '<span class="card-meta-item" title="مكان الحملة">📍 ' + esc(c.location) + '</span>' : '',
        c.participants ? '<span class="card-meta-item" title="عدد المشاركين">👥 ' + esc(c.participants) + ' مشارك</span>' : ''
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
    state.adminTab = tab === 'campaigns' ? 'campaigns' : 'participations';
    document.querySelectorAll('[data-admin-tab]').forEach((btn) => {
      const active = btn.dataset.adminTab === state.adminTab;
      btn.classList.toggle('active', active);
      btn.setAttribute('aria-selected', active ? 'true' : 'false');
    });
    const p1 = el('adminPanelParticipations');
    const p2 = el('adminPanelCampaigns');
    if (p1) p1.hidden = state.adminTab !== 'participations';
    if (p2) p2.hidden = state.adminTab !== 'campaigns';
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

  function renderAdmin() {
    if (!state.adminUnlocked) return;
    const tcp = el('tabCountParticipations');
    const tcc = el('tabCountCampaigns');
    if (tcp) tcp.textContent = MT.participations().length;
    if (tcc) tcc.textContent = MT.campaigns().length;
    renderAdminParticipations();
    renderAdminCampaigns();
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

    el('challengesGrid').addEventListener('click', (event) => {
      const button = event.target.closest('[data-register]');
      if (!button) return;
      presetRegistration(button.dataset.register);
    });

    // نموذج تسجيل المشاركة
    el('registerForm').addEventListener('submit', handleRegister);
    el('registerForm').addEventListener('input', (event) => {
      const key = Object.keys(REGISTER_FIELDS).find((k) => REGISTER_FIELDS[k] === event.target.id);
      if (key) fieldError(event.target.id, '');
      updateCounters();
    });
    el('registerForm').addEventListener('reset', () => {
      clearErrors(el('registerForm'));
      window.setTimeout(() => {
        updateCounters();
        applySchoolPreset();
      }, 0);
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

    // دخول مدرسة مسجلة
    const schoolLoginForm = el('schoolLoginForm');
    if (schoolLoginForm) {
      schoolLoginForm.addEventListener('submit', (event) => {
        event.preventDefault();
        const select = el('schoolLoginSelect');
        const id = select ? select.value : '';
        if (!id || !MT.schoolById(id)) {
          toast('اختر مدرستك من القائمة أولًا.');
          if (select) select.focus();
          return;
        }
        setSchoolSession(id);
        closeLoginModal();
      });
    }

    // إضافة مدرسة جديدة
    const schoolForm = el('schoolForm');
    if (schoolForm) {
      schoolForm.addEventListener('submit', handleSchoolSubmit);
      schoolForm.addEventListener('input', (event) => {
        const key = Object.keys(SCHOOL_FIELDS).find((k) => SCHOOL_FIELDS[k] === event.target.id);
        if (key) fieldError(event.target.id, '');
      });
    }

    const modalLogout = el('modalSchoolLogout');
    if (modalLogout) {
      modalLogout.addEventListener('click', () => {
        setSchoolSession('');
        closeLoginModal();
        toast('تم تسجيل خروج المدرسة.');
      });
    }

    // نموذج الحملة التطوعية
    const campaignForm = el('campaignForm');
    if (campaignForm) {
      campaignForm.addEventListener('submit', handleCampaignSubmit);
      campaignForm.addEventListener('input', (event) => {
        const key = Object.keys(CAMPAIGN_FIELDS).find((k) => CAMPAIGN_FIELDS[k] === event.target.id);
        if (key) fieldError(event.target.id, '');
        updateCounters();
      });
      campaignForm.addEventListener('reset', () => {
        state.campaignImages = [];
        clearErrors(campaignForm);
        renderCampaignPreviews();
        window.setTimeout(updateCounters, 0);
      });
    }
    const campaignImages = el('campaignImages');
    if (campaignImages) campaignImages.addEventListener('change', handleCampaignImages);
    const previews = el('campaignPreviews');
    if (previews) {
      previews.addEventListener('click', (event) => {
        const btn = event.target.closest('[data-remove-image]');
        if (!btn) return;
        const index = Number(btn.dataset.removeImage);
        state.campaignImages.splice(index, 1);
        renderCampaignPreviews();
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
          afterAdminAction(MT.approveCampaign(approve.dataset.campaignApprove), 'تم اعتماد الحملة ونشرها في المعرض.');
          return;
        }
        if (reject) {
          afterAdminAction(MT.rejectCampaign(reject.dataset.campaignReject), 'تم رفض الحملة.');
          return;
        }
        if (remove) {
          afterAdminAction(MT.removeCampaign(remove.dataset.campaignRemove), 'تم حذف الحملة.');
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
    fillSelects();
    renderCampaigns();
    renderAdminGate();
    syncSessionUI();
    updateCounters();
  }

  function init() {
    const year = document.getElementById('year');
    if (year) year.textContent = new Date().getFullYear();
    state.adminUnlocked = MT.hasAdminSession();
    fillCampaignTypes();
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
    openLogin: openLoginModal,
    flash: flash,
    toast: toast
  };
})();
