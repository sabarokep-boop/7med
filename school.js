/* =============================================================
   مدرستي تتنافس — صفحة المدرسة المستقلة (school.html?id=...)
   -------------------------------------------------------------
   - الزائر: يتصفح صفحة المدرسة فقط (المشاركات والحملات المعتمدة).
   - صاحب الحساب (المدرسة نفسها): يرفع المشاركات والحملات ويعدّل صفحته.
   طبقة البيانات تفرض ذلك أيضًا: addParticipation/addCampaign تتطلبان
   جلسة حساب مدرسة نشطة، ولا تقبل إلا مدرسة الحساب نفسه.
   ============================================================= */
(function () {
  'use strict';

  const el = (id) => document.getElementById(id);

  let schoolId = '';
  try { schoolId = String(new URLSearchParams(window.location.search).get('id') || '').trim(); } catch (err) { schoolId = ''; }

  const state = {
    campaignImages: [],
    imagesBusy: false,
    ownerTab: 'participation'
  };

  const MAX_IMAGE_FILE = 8 * 1024 * 1024;

  const PART_FIELDS = {
    challengeId: 'partChallenge', studentName: 'partStudent', grade: 'partGrade',
    contact: 'partContact', notes: 'partNotes'
  };

  const CAMPAIGN_FIELDS = ['campaignTitle', 'campaignType', 'campaignDate', 'campaignLocation',
    'campaignParticipants', 'campaignDescription', 'campaignImages'];

  const PROFILE_FIELDS = ['profileManager', 'profileCity', 'profileWhatsapp', 'profileBio'];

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
    toast._timer = setTimeout(() => node.classList.remove('show'), 3000);
  }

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

  function statusPill(status) {
    return '<span class="status-pill status-' + esc(status) + '">' +
      esc(MT.STATUS_LABELS[status] || status) + '</span>';
  }

  function currentAccount() {
    return MT.currentAccount();
  }

  function isOwner(account) {
    return !!account && !!schoolId && account.schoolId === schoolId;
  }

  /* --------------------------- عرض الصفحة --------------------------- */
  function renderHero(profile, account, owner) {
    const school = profile.school;
    const bio = profile.account && profile.account.bio
      ? profile.account.bio
      : 'صفحة مدرسة على منصة «مدرستي تتنافس» في المسارات التنافسية والحملات التوعوية والتطوعية.';
    const manager = (profile.account && profile.account.managerName) || school.contact || '';
    const meta = [
      '<span class="card-meta-item" title="المدينة">📍 ' + esc(school.city) + '</span>',
      manager ? '<span class="card-meta-item" title="مدير المدرسة">👤 ' + esc(manager) + '</span>' : '',
      '<span class="card-meta-item" title="الترتيب">🏆 الترتيب #' + esc(profile.rank) + ' من ' + esc(profile.totalSchools) + '</span>'
    ].join('');

    el('schoolHero').innerHTML = [
      '<div class="profile-hero school-hero-inner">',
      '  <div class="profile-avatar school-avatar" aria-hidden="true">🏫</div>',
      '  <div class="profile-hero-body">',
      '    <h1 class="school-title">' + esc(school.name) + '</h1>',
      '    <div class="card-meta">' + meta + '</div>',
      '    <p class="profile-bio">' + esc(bio) + '</p>',
      '    <div class="profile-badges">',
      '      <span class="profile-badge profile-badge--total">' + esc(profile.points.total) + ' نقطة</span>',
      '      <span class="profile-badge">نقاط المسابقات: ' + esc(profile.points.competitions) + '</span>',
      '      <span class="profile-badge">نقاط الحملات التوعوية: ' + esc(profile.points.campaigns) + '</span>',
      owner ? '      <span class="status-pill status-approved">صفحتك — الإضافة والتعديل متاحان لك</span>'
            : '      <span class="status-pill status-pending">صفحة عامة — للتصفح فقط</span>',
      '    </div>',
      '  </div>',
      '</div>'
    ].join('');

    document.title = school.name + ' | مدرستي تتنافس';
    const modePill = el('schoolModePill');
    if (modePill) modePill.textContent = owner ? 'صاحب الحساب' : 'صفحة عامة';
  }

  function renderStats(profile) {
    const stats = el('schoolStats');
    if (!stats) return;
    stats.innerHTML = [
      '<div class="stat-card"><strong>#' + esc(profile.rank) + '</strong><span>الترتيب من ' + esc(profile.totalSchools) + ' مدرسة</span></div>',
      '<div class="stat-card"><strong>' + esc(profile.points.total) + '</strong><span>مجموع النقاط</span></div>',
      '<div class="stat-card"><strong>' + esc(profile.points.competitions) + '</strong><span>نقاط المسابقات (' + esc(profile.approved) + ' مشاركة معتمدة)</span></div>',
      '<div class="stat-card"><strong>' + esc(profile.points.campaigns) + '</strong><span>نقاط الحملات التوعوية (' + esc(profile.campaignsCount) + ' حملة معتمدة)</span></div>'
    ].join('');
  }

  function participationView(p) {
    const ch = p.challenge || MT.challengeById(p.challengeId);
    return {
      id: p.id,
      studentName: p.studentName,
      grade: p.grade || '',
      contact: p.contact || '',
      notes: p.notes || '',
      status: p.status || 'approved',
      pointsAwarded: Number(p.pointsAwarded) || 0,
      createdAt: p.createdAt || '',
      challengeTitle: ch ? ch.title : 'مسابقة محذوفة',
      track: ch ? ch.track : ''
    };
  }

  function renderParticipations(profile, owner) {
    const wrap = el('schoolParticipations');
    const count = el('partCount');
    if (!wrap) return;

    let list;
    if (owner) {
      list = MT.participations()
        .filter((p) => p.schoolId === schoolId)
        .sort((a, b) => String(b.createdAt).localeCompare(String(a.createdAt)))
        .map(participationView);
    } else {
      list = profile.participations.map(participationView);
    }

    if (count) count.textContent = list.length + ' مشاركة';
    if (!list.length) {
      wrap.innerHTML = owner
        ? '<div class="empty-state">لا توجد مشاركات بعد. أضف أول مشاركة من «إضافة مشاركة» بالأعلى.</div>'
        : '<div class="empty-state">لا توجد مشاركات معتمدة لهذه المدرسة بعد.</div>';
      return;
    }

    wrap.innerHTML = list.map((p) => {
      const badges = [];
      if (p.track) badges.push('<span class="badge-track">' + esc(p.track) + '</span>');
      if (owner) badges.push(statusPill(p.status));
      return [
        '<article class="feed-card">',
        '  <div class="feed-card-head">' + badges.join(' ') + '</div>',
        '  <h4>' + esc(p.studentName) + '</h4>',
        '  <div class="feed-meta">' + esc(p.challengeTitle) +
             (p.grade ? ' • ' + esc(p.grade) : '') +
             (p.createdAt ? ' • ' + esc(MT.formatDate(p.createdAt)) : '') + '</div>',
        p.notes ? '  <p class="feed-desc">' + esc(p.notes) + '</p>' : '',
        '  <div class="feed-foot">',
        p.status === 'approved'
          ? '<span class="points-pill">+' + esc(p.pointsAwarded) + ' نقطة</span>'
          : '<span class="points-pill">' + (p.status === 'rejected' ? '0 نقطة' : 'تنتظر الاعتماد') + '</span>',
        '  </div>',
        '</article>'
      ].join('');
    }).join('');
  }

  function campaignView(c) {
    return {
      id: c.id,
      title: c.title,
      activityType: c.activityType,
      description: c.description || '',
      location: c.location || '',
      date: c.date || '',
      participants: c.participants || 0,
      images: Array.isArray(c.images) ? c.images : [],
      status: c.status || 'approved',
      pointsAwarded: Number(c.pointsAwarded) || 0,
      createdAt: c.createdAt || ''
    };
  }

  function renderCampaigns(profile, owner) {
    const wrap = el('schoolCampaigns');
    const count = el('campCount');
    if (!wrap) return;

    let list;
    if (owner) {
      list = MT.campaigns()
        .filter((c) => c.schoolId === schoolId)
        .sort((a, b) => String(b.createdAt).localeCompare(String(a.createdAt)))
        .map(campaignView);
    } else {
      list = profile.campaigns.map(campaignView);
    }

    if (count) count.textContent = list.length + ' حملة';
    if (!list.length) {
      wrap.innerHTML = owner
        ? '<div class="empty-state">لا توجد حملات بعد. أرسل أول حملة من «إرسال حملة» بالأعلى.</div>'
        : '<div class="empty-state">لا توجد حملات منشورة لهذه المدرسة بعد.</div>';
      return;
    }

    wrap.innerHTML = list.map((c) => {
      const cover = c.images.length
        ? '<img src="' + esc(c.images[0]) + '" alt="صورة من حملة ' + esc(c.title) + '" loading="lazy" />'
        : '<div class="campaign-cover campaign-cover--empty" aria-hidden="true">🌱</div>';
      const extra = c.images.length > 1
        ? '<div class="admin-campaign-images">' + c.images.slice(1).map((src) => (
            '<img src="' + esc(src) + '" alt="صورة من حملة ' + esc(c.title) + '" loading="lazy" />'
          )).join('') + '</div>'
        : '';
      const meta = [
        c.status === 'approved'
          ? '<span class="card-meta-item">🏅 +' + esc(c.pointsAwarded) + ' نقطة</span>'
          : '<span class="card-meta-item">' + (c.status === 'rejected' ? '0 نقطة' : 'تنتظر الاعتماد') + '</span>',
        c.date ? '<span class="card-meta-item">📅 ' + esc(MT.formatDate(c.date)) + '</span>' : '',
        c.location ? '<span class="card-meta-item">📍 ' + esc(c.location) + '</span>' : '',
        c.participants ? '<span class="card-meta-item">👥 ' + esc(c.participants) + ' مشارك</span>' : ''
      ].filter(Boolean).join('');
      return [
        '<article class="profile-campaign">',
        cover,
        '<div>',
        '  <span class="badge-track">' + esc(c.activityType) + '</span>' + (owner ? ' ' + statusPill(c.status) : ''),
        '  <h4>' + esc(c.title) + '</h4>',
        '  <p>' + esc(c.description) + '</p>',
        '  <div class="card-meta">' + meta + '</div>',
        extra,
        '</div>',
        '</article>'
      ].join('');
    }).join('');
  }

  /* --------------------------- نماذج صاحب الحساب --------------------------- */
  function fillChallenges() {
    const select = el('partChallenge');
    if (!select) return;
    const current = select.value;
    const groups = {};
    MT.challenges().forEach((c) => {
      if (!groups[c.track]) groups[c.track] = [];
      groups[c.track].push(c);
    });
    select.innerHTML = '<option value="">— اختر المسابقة —</option>' + MT.TRACKS.map((track) => {
      const items = groups[track] || [];
      if (!items.length) return '';
      return '<optgroup label="' + esc(track) + '">' + items.map((c) => {
        const expired = MT.isChallengeExpired(c);
        return '<option value="' + esc(c.id) + '"' + (expired ? ' disabled' : '') + '>' +
          esc(c.title) + ' (+' + esc(c.points) + ')' + (expired ? ' — انتهى الموعد' : '') + '</option>';
      }).join('') + '</optgroup>';
    }).join('');
    if (current) select.value = current;
  }

  function fillCampaignTypes() {
    const select = el('campaignType');
    if (!select) return;
    const current = select.value;
    select.innerHTML = '<option value="">— اختر النوع —</option>' + MT.ACTIVITY_TYPES.map((type) => (
      '<option value="' + esc(type) + '">' + esc(type) + '</option>'
    )).join('');
    if (current) select.value = current;
    updateCampaignPointsHint();
  }

  function updateCampaignPointsHint() {
    const type = el('campaignType');
    const hint = el('campaignPointsHint');
    if (!type || !hint) return;
    const points = MT.campaignPointsFor(type.value);
    hint.textContent = points
      ? 'نقاط الحملة عند اعتماد المشرف: +' + points + ' نقطة للمدرسة.'
      : 'اختر نوع الحملة لمعرفة نقاطها عند الاعتماد.';
  }

  function fillProfileForm(account, school) {
    const fill = (id, value) => {
      const input = el(id);
      if (input && document.activeElement !== input) input.value = value == null ? '' : String(value);
    };
    fill('profileManager', account.managerName || school.contact || '');
    fill('profileCity', account.city || (school.city !== 'غير محدد' ? school.city : ''));
    fill('profileWhatsapp', account.whatsapp || '');
    fill('profileBio', account.bio || '');
    const bio = el('profileBio');
    const count = el('profileBioCount');
    if (bio && count) count.textContent = bio.value.length;
  }

  function setOwnerTab(tab) {
    state.ownerTab = (tab === 'campaign' || tab === 'profile') ? tab : 'participation';
    document.querySelectorAll('[data-owner-tab]').forEach((btn) => {
      const active = btn.dataset.ownerTab === state.ownerTab;
      btn.classList.toggle('active', active);
      btn.setAttribute('aria-selected', active ? 'true' : 'false');
    });
    const panels = { participation: 'ownerParticipation', campaign: 'ownerCampaign', profile: 'ownerProfile' };
    Object.keys(panels).forEach((key) => {
      const node = el(panels[key]);
      if (node) node.hidden = state.ownerTab !== key;
    });
  }

  function handleParticipationSubmit(event) {
    event.preventDefault();
    const form = event.target;
    clearErrors(form);
    const result = MT.addParticipation({
      challengeId: el('partChallenge').value,
      studentName: el('partStudent').value,
      grade: el('partGrade').value,
      contact: el('partContact').value,
      notes: el('partNotes').value
    });
    if (!result.ok) {
      showFormError(PART_FIELDS[result.field] || null, result.message);
      return;
    }
    form.reset();
    fillChallenges();
    toast('تم إرسال المشاركة للمشرف. ستظهر في صفحتك بعد اعتمادها وتُضاف نقاطها للمدرسة.');
  }

  function handleProfileSave(event) {
    event.preventDefault();
    const form = event.target;
    clearErrors(form);
    const result = MT.updateAccountProfile({
      managerName: el('profileManager').value,
      city: el('profileCity').value,
      whatsapp: el('profileWhatsapp').value,
      bio: el('profileBio').value
    });
    if (!result.ok) {
      showFormError(result.field || null, result.message);
      return;
    }
    toast('تم حفظ بيانات صفحة المدرسة.');
  }

  /* --------------------------- صور الحملة --------------------------- */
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
    const account = currentAccount();
    if (!isOwner(account)) {
      toast('الإضافة متاحة لصاحب حساب هذه المدرسة فقط.');
      return;
    }
    const result = MT.addCampaign({
      title: el('campaignTitle').value,
      activityType: el('campaignType').value,
      date: el('campaignDate').value,
      location: el('campaignLocation').value,
      participants: el('campaignParticipants').value,
      description: el('campaignDescription').value,
      images: state.campaignImages.slice()
    });
    if (!result.ok) {
      showFormError(result.field || null, result.message);
      return;
    }
    form.reset();
    state.campaignImages = [];
    renderCampaignPreviews();
    updateCampaignPointsHint();
    const descCount = el('campaignDescCount');
    if (descCount) descCount.textContent = '0';
    toast('تم إرسال الحملة للمشرف. ستظهر في صفحتك وفي الصفحة الرئيسية بعد اعتمادها وتُضاف نقاطها للمدرسة.');
  }

  /* --------------------------- العرض الكامل --------------------------- */
  function renderAll() {
    const profile = schoolId ? MT.schoolProfile(schoolId) : null;
    const account = currentAccount();
    const owner = isOwner(account);

    if (el('schoolLoading')) el('schoolLoading').hidden = true;
    if (el('schoolMissing')) el('schoolMissing').hidden = !!profile;
    if (el('schoolContent')) el('schoolContent').hidden = !profile;

    const loginBtn = el('pageLoginBtn');
    const accountSchool = account ? MT.schoolById(account.schoolId) : null;
    if (loginBtn) {
      if (accountSchool) {
        loginBtn.textContent = shorten(accountSchool.name, 16);
        loginBtn.title = 'مسجّل دخولك باسم ' + accountSchool.name;
        loginBtn.href = 'school.html?id=' + encodeURIComponent(accountSchool.id);
      } else {
        loginBtn.textContent = 'دخول';
        loginBtn.title = 'تسجيل مدرسة أو دخول';
        loginBtn.href = 'index.html?login=school';
      }
    }

    if (!profile) return;

    renderHero(profile, account, owner);
    renderStats(profile);

    const ownerPanel = el('ownerPanel');
    if (ownerPanel) ownerPanel.hidden = !owner;
    const guestCta = el('guestCta');
    if (guestCta) guestCta.hidden = owner;

    if (!owner && guestCta) {
      const text = el('guestCtaText');
      const loginLink = el('guestLoginLink');
      const ownLink = el('guestOwnPageLink');
      if (accountSchool) {
        if (text) text.textContent = 'أنت تشاهد صفحة مدرسة أخرى. الإضافة والتعديل متاحان لصاحب حسابها فقط، والزوار يتصفحون فقط.';
        if (loginLink) loginLink.hidden = true;
        if (ownLink) {
          ownLink.hidden = false;
          ownLink.href = 'school.html?id=' + encodeURIComponent(accountSchool.id);
        }
      } else {
        if (text) text.textContent = 'أنت تشاهد صفحة المدرسة للتصفح فقط. الزائر لا يستطيع إضافة مشاركات أو حملات أو تعديل شيء.';
        if (loginLink) loginLink.hidden = false;
        if (ownLink) ownLink.hidden = true;
      }
    }

    if (owner && account) {
      fillChallenges();
      fillProfileForm(account, profile.school);
    }
    renderParticipations(profile, owner);
    renderCampaigns(profile, owner);
  }

  /* --------------------------- ربط الأحداث --------------------------- */
  function bindEvents() {
    document.querySelectorAll('[data-owner-tab]').forEach((btn) => {
      btn.addEventListener('click', () => setOwnerTab(btn.dataset.ownerTab));
    });

    const partForm = el('participationForm');
    if (partForm) {
      partForm.addEventListener('submit', handleParticipationSubmit);
      partForm.addEventListener('input', (event) => {
        const key = Object.keys(PART_FIELDS).find((k) => PART_FIELDS[k] === event.target.id);
        if (key) fieldError(event.target.id, '');
      });
      partForm.addEventListener('reset', () => {
        clearErrors(partForm);
        window.setTimeout(fillChallenges, 0);
      });
    }

    const profileForm = el('profileForm');
    if (profileForm) {
      profileForm.addEventListener('submit', handleProfileSave);
      profileForm.addEventListener('input', (event) => {
        if (PROFILE_FIELDS.indexOf(event.target.id) !== -1) fieldError(event.target.id, '');
        const bio = el('profileBio');
        const count = el('profileBioCount');
        if (bio && count) count.textContent = bio.value.length;
      });
    }

    const campaignForm = el('campaignForm');
    if (campaignForm) {
      campaignForm.addEventListener('submit', handleCampaignSubmit);
      campaignForm.addEventListener('input', (event) => {
        if (CAMPAIGN_FIELDS.indexOf(event.target.id) !== -1) fieldError(event.target.id, '');
        const desc = el('campaignDescription');
        const descCount = el('campaignDescCount');
        if (desc && descCount) descCount.textContent = desc.value.length;
      });
      campaignForm.addEventListener('reset', () => {
        state.campaignImages = [];
        clearErrors(campaignForm);
        renderCampaignPreviews();
        const descCount = el('campaignDescCount');
        if (descCount) descCount.textContent = '0';
        window.setTimeout(fillCampaignTypes, 0);
      });
    }
    const campaignType = el('campaignType');
    if (campaignType) campaignType.addEventListener('change', updateCampaignPointsHint);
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

    MT.subscribe(() => renderAll());
  }

  function init() {
    const year = el('year');
    if (year) year.textContent = new Date().getFullYear();
    fillCampaignTypes();
    fillChallenges();
    bindEvents();
    renderAll();
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();
