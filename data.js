/* =============================================================
   مدرستي تتنافس — طبقة البيانات المركزية (Data Layer)
   -------------------------------------------------------------
   هيكل واحد واضح لكل شيء:
     schools        : المدارس
     challenges     : المسابقات (لكل مسابقة مسار ونقاط)
     participations : المشاركات (تربط مدرسة + مسابقة + طالب + حالة)
     pointsRules    : قواعد احتساب النقاط المعروضة

   كل قراءة/كتابة تمر من هنا، وتُحفظ في localStorage،
   وبعد كل تعديل يُطلق حدث "mt:change" للواجهة والمساعد.
   ============================================================= */
window.MT = (function () {
  'use strict';

  const STORAGE_KEY = 'mt_data_v1';
  const VERSION = 1;

  const TRACKS = [
    'المنافسات العلمية',
    'منافسات اللغات',
    'الابتكار والتقنية',
    'الثقافة والإبداع',
    'المبادرات المجتمعية'
  ];

  const STATUS_LABELS = {
    pending: 'قيد المراجعة',
    approved: 'معتمدة',
    rejected: 'مرفوضة'
  };

  const MONTHS = [
    'يناير', 'فبراير', 'مارس', 'أبريل', 'مايو', 'يونيو',
    'يوليو', 'أغسطس', 'سبتمبر', 'أكتوبر', 'نوفمبر', 'ديسمبر'
  ];

  const DAILY_LABEL = {
    today: 'ينتهي اليوم'
  };

  function uid(prefix) {
    return prefix + '_' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
  }

  /* ------------------------- البيانات الابتدائية ------------------------- */
  function seed() {
    return {
      version: VERSION,

      organizer: {
        name: 'محمد عبدالله بارشيد، محمد بامزعب',
        role: 'إعداد وتأسيس المبادرة',
        scope: 'ساحل حضرموت',
        whatsapp: '+967 7XX XXX XXX'
      },

      schools: [
        { id: 'sc_1', name: 'ثانوية المكلا النموذجية', city: 'المكلا', contact: 'أ. سالم بن عفيف', phone: '7XX XXX 101', createdAt: '2026-10-02' },
        { id: 'sc_2', name: 'مدرسة الشحر الثانوية', city: 'الشحر', contact: 'أ. هدى بامطرف', phone: '7XX XXX 102', createdAt: '2026-10-04' },
        { id: 'sc_3', name: 'ثانوية تريم العلمية', city: 'تريم', contact: 'أ. عبدالله برك', phone: '7XX XXX 103', createdAt: '2026-10-09' },
        { id: 'sc_4', name: 'مدرسة الديس الشرقية', city: 'الديس', contact: 'أ. فاطمة الزهراء', phone: '7XX XXX 104', createdAt: '2026-10-15' },
        { id: 'sc_5', name: 'ثانوية غيل باوزير', city: 'غيل باوزير', contact: 'أ. عمر الشاطري', phone: '7XX XXX 105', createdAt: '2026-10-20' }
      ],

      challenges: [
        {
          id: 'ct_1', track: 'المنافسات العلمية', title: 'أولمبياد الرياضيات',
          description: 'اختبار تحريري في الجبر والهندسة والتفكير المنطقي على مستوى المديريات.',
          points: 30, deadline: '2026-12-18', type: 'فردي', venue: 'ثانوية المكلا النموذجية'
        },
        {
          id: 'ct_2', track: 'المنافسات العلمية', title: 'مسابقة الفيزياء التطبيقية',
          description: 'تجارب عملية وتحديات حسابية في الميكانيكا والكهرباء ضمن فرق من طالبين.',
          points: 25, deadline: '2026-12-24', type: 'فرق', venue: 'مركز العلوم بالمكلا'
        },
        {
          id: 'ct_3', track: 'منافسات اللغات', title: 'مسابقة الخطابة باللغة العربية',
          description: 'خطبة قصيرة لا تتجاوز خمس دقائق في موضوع يُسحب يوم المسابقة.',
          points: 25, deadline: '2027-01-08', type: 'فردي', venue: 'قاعة المدرسة'
        },
        {
          id: 'ct_4', track: 'منافسات اللغات', title: 'تحدي الإنجليزية Spelling Bee',
          description: 'تهجئة كلمات وترجمة فورية ومحادثة قصيرة أمام لجنة تحكيم.',
          points: 20, deadline: '2027-01-12', type: 'فردي', venue: 'مدرسة الشحر الثانوية'
        },
        {
          id: 'ct_5', track: 'الابتكار والتقنية', title: 'هاكاثون الحلول الذكية',
          description: 'فريق من ثلاثة طلاب يقدّم حلًا تقنيًا لمشكلة تعليمية أو مجتمعية خلال يومين.',
          points: 40, deadline: '2027-01-20', type: 'فرق', venue: 'حاضنة الأعمال'
        },
        {
          id: 'ct_6', track: 'الابتكار والتقنية', title: 'مسابقة الروبوت التعليمي',
          description: 'تصميم روبوت صغير ينفذ مسارًا محددًا بأقل زمن وأعلى دقة.',
          points: 35, deadline: '2027-01-26', type: 'فرق', venue: 'نادي التقنية'
        },
        {
          id: 'ct_7', track: 'الثقافة والإبداع', title: 'مسابقة الشعر والقصة القصيرة',
          description: 'نص إبداعي غير منشور يُقيّمه محكّمون من خارج المدارس.',
          points: 25, deadline: '2027-02-02', type: 'فردي', venue: 'بيت الثقافة'
        },
        {
          id: 'ct_8', track: 'الثقافة والإبداع', title: 'معرض الفنون التشكيلية',
          description: 'لوحة أو عمل تشكيلي حول هوية ساحل حضرموت، مع شرح قصير للعمل.',
          points: 20, deadline: '2027-02-07', type: 'فردي', venue: 'قاعة المعارض'
        },
        {
          id: 'ct_9', track: 'المبادرات المجتمعية', title: 'مبادرة تشجير المدارس',
          description: 'منظّمة فريق مدرسي لمبادرة تشجير مع خطة تنفيذ وأثر قابل للقياس.',
          points: 30, deadline: '2027-02-14', type: 'فرق', venue: 'المدارس المشاركة'
        },
        {
          id: 'ct_10', track: 'المبادرات المجتمعية', title: 'حملة التوعية الصحية',
          description: 'حملة داخل المدرسة والحي المحيط تشمل مواد توعوية ويومًا مفتوحًا.',
          points: 25, deadline: '2027-02-20', type: 'فرق', venue: 'المدارس المشاركة'
        }
      ],

      participations: [
        { id: 'pt_1', schoolId: 'sc_1', challengeId: 'ct_1', studentName: 'محمد الصبان', grade: 'الثاني ثانوي', contact: '7XX XXX 201', notes: '', status: 'approved', pointsAwarded: 30, createdAt: '2026-11-20T09:15:00.000Z' },
        { id: 'pt_2', schoolId: 'sc_1', challengeId: 'ct_5', studentName: 'فريق المكلا الذكي', grade: 'الأول ثانوي', contact: '7XX XXX 202', notes: 'حل تطبيقي لإدارة المكتبة', status: 'approved', pointsAwarded: 40, createdAt: '2026-11-22T11:05:00.000Z' },
        { id: 'pt_3', schoolId: 'sc_2', challengeId: 'ct_3', studentName: 'أمل بامطرف', grade: 'الثالث ثانوي', contact: '7XX XXX 203', notes: '', status: 'approved', pointsAwarded: 25, createdAt: '2026-11-24T08:40:00.000Z' },
        { id: 'pt_4', schoolId: 'sc_3', challengeId: 'ct_2', studentName: 'سالم برك', grade: 'الثاني ثانوي', contact: '7XX XXX 204', notes: '', status: 'approved', pointsAwarded: 25, createdAt: '2026-11-25T13:20:00.000Z' },
        { id: 'pt_5', schoolId: 'sc_4', challengeId: 'ct_9', studentName: 'فريق الديس الأخضر', grade: 'متنوع', contact: '7XX XXX 205', notes: '٢٠٠ شتلة', status: 'approved', pointsAwarded: 30, createdAt: '2026-11-27T10:00:00.000Z' },
        { id: 'pt_6', schoolId: 'sc_5', challengeId: 'ct_6', studentName: 'فريق غيل باوزير', grade: 'الأول ثانوي', contact: '7XX XXX 206', notes: '', status: 'pending', pointsAwarded: 0, createdAt: '2026-12-02T09:30:00.000Z' },
        { id: 'pt_7', schoolId: 'sc_2', challengeId: 'ct_4', studentName: 'ريم الشحرية', grade: 'الثاني ثانوي', contact: '7XX XXX 207', notes: '', status: 'pending', pointsAwarded: 0, createdAt: '2026-12-04T12:10:00.000Z' },
        { id: 'pt_8', schoolId: 'sc_3', challengeId: 'ct_7', studentName: 'بلقيس بن برك', grade: 'الثالث ثانوي', contact: '7XX XXX 208', notes: 'نص قصصي', status: 'pending', pointsAwarded: 0, createdAt: '2026-12-05T16:45:00.000Z' },
        { id: 'pt_9', schoolId: 'sc_1', challengeId: 'ct_8', studentName: 'نورة الصبان', grade: 'الأول ثانوي', contact: '7XX XXX 209', notes: '', status: 'rejected', pointsAwarded: 0, createdAt: '2026-11-30T07:25:00.000Z' }
      ],

      pointsRules: [
        { id: 'pr_1', label: 'المركز الأول في مسابقة', points: 30 },
        { id: 'pr_2', label: 'المركز الثاني في مسابقة', points: 20 },
        { id: 'pr_3', label: 'المركز الثالث في مسابقة', points: 10 },
        { id: 'pr_4', label: 'مشاركة معتمدة', points: 5 },
        { id: 'pr_5', label: 'مبادرة مجتمعية منفذة', points: 15 }
      ]
    };
  }

  /* --------------------------- الحفظ والتحميل --------------------------- */
  let db = null;

  function load() {
    if (db) return db;
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed && parsed.version === VERSION && Array.isArray(parsed.schools)) {
          if (parsed.organizer && (parsed.organizer.name === 'محمد بارشيد' || parsed.organizer.name === 'محمد بارشيد، محمد بامزعب')) {
            parsed.organizer.name = 'محمد عبدالله بارشيد، محمد بامزعب';
            db = parsed;
            persist();
            return db;
          }
          db = parsed;
          return db;
        }
      }
    } catch (err) {
      console.warn('[MT] تعذّر قراءة البيانات المحفوظة، سيتم البدء ببيانات جديدة.', err);
    }
    db = seed();
    persist();
    return db;
  }

  function persist() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(db));
    } catch (err) {
      console.warn('[MT] تعذّر حفظ البيانات محليًا.', err);
    }
  }

  function notify(type, payload) {
    persist();
    document.dispatchEvent(new CustomEvent('mt:change', {
      detail: { type: type, payload: payload || null }
    }));
  }

  function subscribe(handler) {
    const listener = (event) => handler(event.detail);
    document.addEventListener('mt:change', listener);
    return () => document.removeEventListener('mt:change', listener);
  }

  /* ------------------------------ قراءة ------------------------------ */
  function schools() {
    return load().schools.slice();
  }

  function schoolById(id) {
    return load().schools.find((s) => s.id === id) || null;
  }

  function challenges() {
    return load().challenges.slice();
  }

  function challengeById(id) {
    return load().challenges.find((c) => c.id === id) || null;
  }

  function participations() {
    return load().participations.slice();
  }

  function participationById(id) {
    return load().participations.find((p) => p.id === id) || null;
  }

  function byStatus(status) {
    return participations().filter((p) => p.status === status);
  }

  function pointsRules() {
    return load().pointsRules.slice();
  }

  function organizer() {
    return Object.assign({}, load().organizer);
  }

  /* ----------------------------- إحصائيات ----------------------------- */
  function schoolStats(schoolId) {
    const list = participations().filter((p) => p.schoolId === schoolId && p.status === 'approved');
    return {
      approved: list.length,
      points: list.reduce((sum, p) => sum + (Number(p.pointsAwarded) || 0), 0)
    };
  }

  function leaderboard() {
    return schools()
      .map((school) => {
        const st = schoolStats(school.id);
        return { school: school, points: st.points, approved: st.approved };
      })
      .sort((a, b) => b.points - a.points || b.approved - a.approved || a.school.name.localeCompare(b.school.name, 'ar'));
  }

  function stats() {
    const data = load();
    return {
      schools: data.schools.length,
      challenges: data.challenges.length,
      approved: data.participations.filter((p) => p.status === 'approved').length,
      pending: data.participations.filter((p) => p.status === 'pending').length,
      totalParticipations: data.participations.length
    };
  }

  function trackCounts() {
    const list = challenges();
    return TRACKS.map((track) => ({
      track: track,
      count: list.filter((c) => c.track === track).length
    }));
  }

  function upcoming(limit) {
    return challenges()
      .slice()
      .sort((a, b) => String(a.deadline).localeCompare(String(b.deadline)))
      .slice(0, limit || 3);
  }

  function findSchoolByName(query) {
    const q = normalize(query);
    if (!q) return null;
    let best = null;
    schools().forEach((school) => {
      const name = normalize(school.name);
      if (name === q) best = school;
      else if (!best && name.indexOf(q) !== -1) best = school;
    });
    return best;
  }

  /* ------------------------------ كتابة ------------------------------ */
  function addSchool(input) {
    const name = String(input.name || '').trim();
    const city = String(input.city || '').trim();
    const contact = String(input.contact || '').trim();
    const phone = String(input.phone || '').trim();

    if (name.length < 3) {
      return { ok: false, message: 'اسم المدرسة قصير جدًا.' };
    }
    const duplicate = load().schools.some((s) => normalize(s.name) === normalize(name));
    if (duplicate) {
      return { ok: false, message: 'هذه المدرسة مسجلة بالفعل.' };
    }

    const school = {
      id: uid('sc'),
      name: name,
      city: city || 'غير محدد',
      contact: contact,
      phone: phone,
      createdAt: new Date().toISOString()
    };
    db.schools.push(school);
    notify('school:added', school);
    return { ok: true, item: school };
  }

  function addParticipation(input) {
    const schoolId = String(input.schoolId || '');
    const challengeId = String(input.challengeId || '');
    const studentName = String(input.studentName || '').trim();

    if (!schoolById(schoolId)) return { ok: false, message: 'اختر مدرسة مسجلة.' };
    if (!challengeById(challengeId)) return { ok: false, message: 'اختر مسابقة.' };
    if (studentName.length < 3) return { ok: false, message: 'اكتب اسم الطالب أو الطالبة.' };

    const item = {
      id: uid('pt'),
      schoolId: schoolId,
      challengeId: challengeId,
      studentName: studentName,
      grade: String(input.grade || '').trim(),
      contact: String(input.contact || '').trim(),
      notes: String(input.notes || '').trim(),
      status: 'pending',
      pointsAwarded: 0,
      createdAt: new Date().toISOString()
    };
    db.participations.unshift(item);
    notify('participation:added', item);
    return { ok: true, item: item };
  }

  function approveParticipation(id) {
    const item = participationById(id);
    if (!item) return { ok: false, message: 'المشاركة غير موجودة.' };
    if (item.status === 'approved') return { ok: false, message: 'المشاركة معتمدة مسبقًا.' };

    const challenge = challengeById(item.challengeId);
    item.status = 'approved';
    item.pointsAwarded = challenge ? Number(challenge.points) || 0 : 0;
    item.reviewedAt = new Date().toISOString();
    notify('participation:approved', item);
    return { ok: true, item: item };
  }

  function rejectParticipation(id) {
    const item = participationById(id);
    if (!item) return { ok: false, message: 'المشاركة غير موجودة.' };
    item.status = 'rejected';
    item.pointsAwarded = 0;
    item.reviewedAt = new Date().toISOString();
    notify('participation:rejected', item);
    return { ok: true, item: item };
  }

  function removeParticipation(id) {
    const before = db.participations.length;
    db.participations = db.participations.filter((p) => p.id !== id);
    if (db.participations.length === before) return { ok: false, message: 'المشاركة غير موجودة.' };
    notify('participation:removed', { id: id });
    return { ok: true };
  }

  function reset() {
    db = seed();
    notify('data:reset', null);
    return { ok: true };
  }

  /* ----------------------------- مساعدات ----------------------------- */
  function normalize(text) {
    return String(text == null ? '' : text)
      .trim()
      .toLowerCase()
      .replace(/[\u064B-\u0652\u0670\u0640]/g, '')
      .replace(/[أإآٱ]/g, 'ا')
      .replace(/ى/g, 'ي')
      .replace(/ة/g, 'ه')
      .replace(/[^\w\u0621-\u064A0-9\s]/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();
  }

  function formatDate(iso) {
    const raw = String(iso || '').slice(0, 10);
    const parts = raw.split('-');
    if (parts.length !== 3) return raw;
    const month = MONTHS[Number(parts[1]) - 1] || '';
    return Number(parts[2]) + ' ' + month + ' ' + parts[0];
  }

  function daysLeft(iso) {
    const target = new Date(String(iso).slice(0, 10) + 'T23:59:59');
    if (isNaN(target.getTime())) return null;
    const now = new Date();
    return Math.ceil((target - now) / 86400000);
  }

  function daysLeftLabel(iso) {
    const left = daysLeft(iso);
    if (left === null) return '';
    if (left < 0) return 'انتهى الموعد';
    if (left === 0) return DAILY_LABEL.today;
    if (left === 1) return 'ينتهي غدًا';
    if (left === 2) return 'ينتهي بعد يومين';
    if (left <= 10) return 'ينتهي بعد ' + left + ' أيام';
    return 'ينتهي بعد ' + left + ' يومًا';
  }

  load();

  return {
    TRACKS: TRACKS,
    STATUS_LABELS: STATUS_LABELS,
    schools: schools,
    schoolById: schoolById,
    challenges: challenges,
    challengeById: challengeById,
    participations: participations,
    participationById: participationById,
    byStatus: byStatus,
    pointsRules: pointsRules,
    organizer: organizer,
    schoolStats: schoolStats,
    leaderboard: leaderboard,
    stats: stats,
    trackCounts: trackCounts,
    upcoming: upcoming,
    findSchoolByName: findSchoolByName,
    addSchool: addSchool,
    addParticipation: addParticipation,
    approveParticipation: approveParticipation,
    rejectParticipation: rejectParticipation,
    removeParticipation: removeParticipation,
    reset: reset,
    subscribe: subscribe,
    normalize: normalize,
    formatDate: formatDate,
    daysLeft: daysLeft,
    daysLeftLabel: daysLeftLabel
  };
})();
