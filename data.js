/* =============================================================
   مدرستي تتنافس — طبقة البيانات المركزية (Data Layer)
   -------------------------------------------------------------
   هيكل واحد واضح لكل شيء:
     schools        : المدارس
     challenges     : المسابقات التنافسية فقط (لكل مسابقة مسار ونقاط وموعد)
     participations : المشاركات في المسابقات التنافسية (مدرسة + مسابقة + طالب + حالة)
     campaigns      : الحملات التطوعية (تشجير وغيره: صور + وصف، ترسلها المدرسة،
                      ويراجعها المشرف، وتحصل المدرسة على نقاط عند اعتمادها)
     pointsRules    : قواعد احتساب النقاط المعروضة

   كل قراءة/كتابة تمر من هنا، وتُحفظ في localStorage،
   وبعد كل تعديل يُطلق حدث "mt:change" للواجهة والمساعد.
   ملاحظة: البيانات محلية في متصفح كل جهاز. عند ربط المنصة
   بقاعدة بيانات SQL تُستبدل دوال القراءة/الكتابة هنا فقط.
   ============================================================= */
window.MT = (function () {
  'use strict';

  const STORAGE_KEY = 'mt_data_v1';
  const VERSION = 5;

  // اسم المؤسسين المعتمد (يُفرض دائمًا مهما كان المحفوظ قديمًا)
  const FOUNDERS = 'محمد عبدالله بارشيد، محمد سرور بامزعب';

  // حماية لوحة المشرف (على مستوى المتصفح):
  // - لا يوجد رمز مكتوب كنص صريح؛ يُحفظ hash مع salt، والافتراضي هو الرمز السابق نفسه.
  // - 5 محاولات خاطئة = قفل مؤقت 60 ثانية.
  // - الجلسة تنتهي تلقائيًا بعد 8 ساعات، ويمكن للمشرف تغيير الرمز من لوحة المشرف.
  // ملاحظة: الواجهة ثابتة بلا خادم، لذا الحماية الحقيقية للبيانات تحتاج ربط SQL.
  const ADMIN_AUTH_KEY = 'mt_admin_auth';
  const ADMIN_GUARD_KEY = 'mt_admin_guard';
  const ADMIN_SESSION_KEY = 'mt_admin_session';
  const ADMIN_DEFAULT_AUTH = { salt: 'mt-admin-v1', hash: 'a9a1faeea8c3df90255ee9b11b08687a7225d6aee0b98fb74bff10c8474610c7' };
  const ADMIN_MAX_FAILS = 5;
  const ADMIN_LOCK_MS = 60000;
  const ADMIN_SESSION_MS = 8 * 3600 * 1000;
  const ADMIN_PIN_MIN = 4;
  const ADMIN_PIN_MAX = 12;
  const ADMIN_PIN_NEW_MIN = 6;

  // حسابات المدارس (بروفايل المدرسة):
  // - التسجيل بطلب يراجعه المشرف، ثم يُنشأ كود دخول من 6 أرقام يرسله المشرف لمدير المدرسة.
  // - كلمة المرور تُحفظ مشفّرة (SHA-256 + salt) ولا تُحفظ كنص صريح.
  // - جلسة الدخول موقّعة وتنتهي بعد 30 يومًا.
  // - 5 محاولات دخول خاطئة = قفل مؤقت 60 ثانية.
  const ACCOUNT_SESSION_KEY = 'mt_account_session';
  const ACCOUNT_GUARD_KEY = 'mt_account_guard';
  const ACCOUNT_SESSION_MS = 30 * 24 * 3600 * 1000;
  const ACCOUNT_MAX_FAILS = 5;
  const ACCOUNT_LOCK_MS = 60000;
  const ACCOUNT_CODE_LEN = 6;
  const PASSWORD_MIN = 6;
  const PASSWORD_MAX = 72;
  const EMAIL_MAX = 120;

  // حدود أمان لمنع ملف مستورد ضخم من تجميد الصفحة
  const MAX_ITEMS = { schools: 300, participations: 5000, campaigns: 500, accounts: 500 };

  const LIMITS = {
    schoolName: 80,
    city: 40,
    contact: 60,
    phone: 20,
    studentName: 60,
    grade: 30,
    notes: 300,
    campaignTitle: 80,
    campaignDescription: 800,
    campaignLocation: 60,
    campaignImages: 4,
    imageDataMax: 350000,
    bio: 500
  };

  // أنواع الحملات التطوعية المتاحة ونقاط كل نوع عند اعتماد المشرف
  const ACTIVITY_TYPES = ['تشجير', 'نظافة', 'توعية صحية', 'عمل تطوعي آخر'];
  const CAMPAIGN_POINTS = { 'تشجير': 30, 'نظافة': 20, 'توعية صحية': 25, 'عمل تطوعي آخر': 15 };

  function campaignPointsFor(type) {
    return CAMPAIGN_POINTS[type] || 0;
  }

  // الصور تُقبل فقط كـ data URL آمنة (png/jpeg/webp) وبحجم محدود
  const IMAGE_RE = /^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/=]+$/;

  function isSafeImage(value) {
    return typeof value === 'string' && value.length <= LIMITS.imageDataMax && IMAGE_RE.test(value);
  }

  // المسارات التنافسية فقط؛ أعمال التشجير والتطوع مكانها الحملات التطوعية
  const TRACKS = [
    'المنافسات العلمية',
    'منافسات اللغات',
    'الابتكار والتقنية',
    'الثقافة والإبداع'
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
        name: FOUNDERS,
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
          points: 30, deadline: '2026-12-30', type: 'فردي', venue: 'ثانوية المكلا النموذجية'
        },
        {
          id: 'ct_2', track: 'المنافسات العلمية', title: 'مسابقة الفيزياء التطبيقية',
          description: 'تجارب عملية وتحديات حسابية في الميكانيكا والكهرباء ضمن فرق من طالبين.',
          points: 25, deadline: '2027-01-06', type: 'فرق', venue: 'مركز العلوم بالمكلا'
        },
        {
          id: 'ct_3', track: 'منافسات اللغات', title: 'مسابقة الخطابة باللغة العربية',
          description: 'خطبة قصيرة لا تتجاوز خمس دقائق في موضوع يُسحب يوم المسابقة.',
          points: 25, deadline: '2027-01-14', type: 'فردي', venue: 'قاعة المدرسة'
        },
        {
          id: 'ct_4', track: 'منافسات اللغات', title: 'تحدي الإنجليزية Spelling Bee',
          description: 'تهجئة كلمات وترجمة فورية ومحادثة قصيرة أمام لجنة تحكيم.',
          points: 20, deadline: '2027-01-21', type: 'فردي', venue: 'مدرسة الشحر الثانوية'
        },
        {
          id: 'ct_5', track: 'الابتكار والتقنية', title: 'هاكاثون الحلول الذكية',
          description: 'فريق من ثلاثة طلاب يقدّم حلًا تقنيًا لمشكلة تعليمية أو مجتمعية خلال يومين.',
          points: 40, deadline: '2027-01-28', type: 'فرق', venue: 'حاضنة الأعمال'
        },
        {
          id: 'ct_6', track: 'الابتكار والتقنية', title: 'مسابقة الروبوت التعليمي',
          description: 'تصميم روبوت صغير ينفذ مسارًا محددًا بأقل زمن وأعلى دقة.',
          points: 35, deadline: '2027-02-04', type: 'فرق', venue: 'نادي التقنية'
        },
        {
          id: 'ct_7', track: 'الثقافة والإبداع', title: 'مسابقة الشعر والقصة القصيرة',
          description: 'نص إبداعي غير منشور يُقيّمه محكّمون من خارج المدارس.',
          points: 25, deadline: '2027-02-11', type: 'فردي', venue: 'بيت الثقافة'
        },
        {
          id: 'ct_8', track: 'الثقافة والإبداع', title: 'معرض الفنون التشكيلية',
          description: 'لوحة أو عمل تشكيلي حول هوية ساحل حضرموت، مع شرح قصير للعمل.',
          points: 20, deadline: '2027-02-18', type: 'فردي', venue: 'قاعة المعارض'
        }
      ],

      participations: [
        { id: 'pt_1', schoolId: 'sc_1', challengeId: 'ct_1', studentName: 'محمد الصبان', grade: 'الثاني ثانوي', contact: '7XX XXX 201', notes: '', status: 'approved', pointsAwarded: 30, createdAt: '2026-11-20T09:15:00.000Z' },
        { id: 'pt_2', schoolId: 'sc_1', challengeId: 'ct_5', studentName: 'فريق المكلا الذكي', grade: 'الأول ثانوي', contact: '7XX XXX 202', notes: 'حل تطبيقي لإدارة المكتبة', status: 'approved', pointsAwarded: 40, createdAt: '2026-11-22T11:05:00.000Z' },
        { id: 'pt_3', schoolId: 'sc_2', challengeId: 'ct_3', studentName: 'أمل بامطرف', grade: 'الثالث ثانوي', contact: '7XX XXX 203', notes: '', status: 'approved', pointsAwarded: 25, createdAt: '2026-11-24T08:40:00.000Z' },
        { id: 'pt_4', schoolId: 'sc_3', challengeId: 'ct_2', studentName: 'سالم برك', grade: 'الثاني ثانوي', contact: '7XX XXX 204', notes: '', status: 'approved', pointsAwarded: 25, createdAt: '2026-11-25T13:20:00.000Z' },
        { id: 'pt_6', schoolId: 'sc_5', challengeId: 'ct_6', studentName: 'فريق غيل باوزير', grade: 'الأول ثانوي', contact: '7XX XXX 206', notes: '', status: 'pending', pointsAwarded: 0, createdAt: '2026-12-02T09:30:00.000Z' },
        { id: 'pt_7', schoolId: 'sc_2', challengeId: 'ct_4', studentName: 'ريم الشحرية', grade: 'الثاني ثانوي', contact: '7XX XXX 207', notes: '', status: 'pending', pointsAwarded: 0, createdAt: '2026-12-04T12:10:00.000Z' },
        { id: 'pt_8', schoolId: 'sc_3', challengeId: 'ct_7', studentName: 'بلقيس بن برك', grade: 'الثالث ثانوي', contact: '7XX XXX 208', notes: 'نص قصصي', status: 'pending', pointsAwarded: 0, createdAt: '2026-12-05T16:45:00.000Z' },
        { id: 'pt_9', schoolId: 'sc_1', challengeId: 'ct_8', studentName: 'نورة الصبان', grade: 'الأول ثانوي', contact: '7XX XXX 209', notes: '', status: 'rejected', pointsAwarded: 0, createdAt: '2026-11-30T07:25:00.000Z' }
      ],

      // الحملات التطوعية: ترسلها المدرسة (صور + وصف) ويراجعها المشرف،
      // وعند الاعتماد تنشر في المعرض وتحصل المدرسة على نقاط الحملة
      campaigns: [
        {
          id: 'cp_1', schoolId: 'sc_4', title: 'حملة تشجير الديس الشرقية',
          activityType: 'تشجير',
          description: 'غرس ٢٠٠ شتلة في ساحة المدرسة وشارك 40 طالبًا في الحملة مع أولياء الأمور.',
          location: 'ساحة مدرسة الديس الشرقية', date: '2026-11-26', participants: 40,
          images: [], status: 'approved', pointsAwarded: 30, reviewNote: '',
          createdAt: '2026-11-26T10:00:00.000Z', reviewedAt: '2026-11-27T09:00:00.000Z'
        },
        {
          id: 'cp_2', schoolId: 'sc_3', title: 'حملة نظافة حي تريم',
          activityType: 'نظافة',
          description: 'نظّف الفريق الشارع المحيط بالمدرسة وجمع مخلفات الحي مع رسائل توعية للأهالي.',
          location: 'حي السوق — تريم', date: '2026-12-10', participants: 25,
          images: [], status: 'pending', pointsAwarded: 0, reviewNote: '',
          createdAt: '2026-12-10T08:30:00.000Z'
        }
      ],

      // حسابات المدارس: طلب تسجيل يراجعه المشرف ثم يحصل صاحبه على كود دخول.
      // كل حساب مرتبط بمدرسة واحدة ويُستخدم لإنشاء بروفايل المدرسة ونشر الحملات.
      accounts: [],

      // قواعد مطابقة لسلوك المنصة الفعلي: نقاط كل مسابقة تُضاف كاملة عند الاعتماد،
      // ونقاط الحملة التطوعية تُضاف للمدرسة عند اعتماد المشرف لها
      pointsRules: [
        { id: 'pr_1', label: 'نقاط المسابقات التنافسية', badge: '20 – 40 نقطة' },
        { id: 'pr_2', label: 'اعتماد المشاركة في المسابقة', badge: '+ نقاط المسابقة' },
        { id: 'pr_3', label: 'المشاركة قيد المراجعة', badge: '0 نقطة' },
        { id: 'pr_4', label: 'رفض المشاركة', badge: '0 نقطة' },
        { id: 'pr_5', label: 'اعتماد الحملة التطوعية', badge: '15 – 30 نقطة' },
        { id: 'pr_6', label: 'إضافة مدرسة جديدة', badge: '0 نقطة' }
      ]
    };
  }

  /* --------------------------- مساعدات النصوص --------------------------- */
  function cleanText(value, max) {
    // إزالة محارف التحكم والمحارف الخفية (اتجاه النص وعرض صفر) لمنع التلاعب بالنص
    const text = String(value == null ? '' : value)
      .replace(/[\u0000-\u001F\u007F-\u009F\u061C\u200B\u200E\u200F\u202A-\u202E\u2060\u2066-\u2069\uFEFF]/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();
    if (typeof max === 'number' && max > 0) return text.slice(0, max + 1);
    return text;
  }

  function toLatinDigits(text) {
    return String(text == null ? '' : text)
      .replace(/[\u0660-\u0669]/g, (d) => String(d.charCodeAt(0) - 0x0660))
      .replace(/[\u06F0-\u06F9]/g, (d) => String(d.charCodeAt(0) - 0x06F0));
  }

  // يحوّل الرقم إلى أرقام لاتينية فقط (بدون مسافات أو رموز)
  function normalizePhone(value) {
    return toLatinDigits(value).replace(/[^\d]/g, '');
  }

  // عدد الحروف الفعلية (عربي/لاتيني) لرفض الأسماء المكوّنة من أرقام أو رموز فقط
  function letterCount(text) {
    const matches = String(text == null ? '' : text).match(/[A-Za-z\u0621-\u064A\u066E-\u06D3]/g);
    return matches ? matches.length : 0;
  }

  // تاريخ حقيقي بصيغة YYYY-MM-DD ضمن نطاق معقول
  function isValidDateString(value) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(String(value || ''))) return false;
    const parts = String(value).split('-').map(Number);
    if (parts[0] < 2000 || parts[0] > 2100) return false;
    const d = new Date(Date.UTC(parts[0], parts[1] - 1, parts[2]));
    return d.getUTCFullYear() === parts[0] && d.getUTCMonth() === parts[1] - 1 && d.getUTCDate() === parts[2];
  }

  function clampInt(value, min, max, fallback) {
    const n = parseInt(toLatinDigits(value), 10);
    if (!isFinite(n)) return fallback;
    return Math.max(min, Math.min(max, n));
  }

  function isValidPhone(digits) {
    return /^\d{7,15}$/.test(String(digits || ''));
  }

  /* --------------------------- التحقق والتطبيع --------------------------- */
  // يحوّل أي بيانات محفوظة (حتى القديمة أو المعدّلة يدويًا) إلى هيكل سليم
  function sanitize(raw) {
    if (!raw || typeof raw !== 'object') return null;
    const base = seed();
    const out = { version: VERSION };

    const org = raw.organizer && typeof raw.organizer === 'object' ? raw.organizer : {};
    out.organizer = {
      name: FOUNDERS,
      role: 'إعداد وتأسيس المبادرة',
      scope: cleanText(org.scope, LIMITS.city) || base.organizer.scope,
      whatsapp: cleanText(org.whatsapp, 30) || base.organizer.whatsapp
    };

    // المدارس
    const seenSchoolIds = {};
    const seenNames = {};
    out.schools = [];
    (Array.isArray(raw.schools) ? raw.schools : []).forEach((s) => {
      if (!s || typeof s !== 'object' || out.schools.length >= MAX_ITEMS.schools) return;
      const name = cleanText(s.name, LIMITS.schoolName);
      if (name.length < 2 || letterCount(name) < 2) return;
      const key = normalize(name);
      if (seenNames[key]) return;
      let id = cleanText(s.id, 40) || uid('sc');
      if (seenSchoolIds[id]) id = uid('sc');
      seenSchoolIds[id] = true;
      seenNames[key] = true;
      out.schools.push({
        id: id,
        name: name,
        city: cleanText(s.city, LIMITS.city) || 'غير محدد',
        contact: cleanText(s.contact, LIMITS.contact),
        phone: cleanText(s.phone, LIMITS.phone),
        createdAt: cleanText(s.createdAt, 40) || new Date().toISOString()
      });
    });

    // المسابقات: المصدر هو القائمة الرسمية في الكود (لا تُعدّل من الواجهة)
    out.challenges = base.challenges.map((c) => Object.assign({}, c));

    // المشاركات
    const schoolIds = {};
    out.schools.forEach((s) => { schoolIds[s.id] = true; });
    const challengeByIdMap = {};
    out.challenges.forEach((c) => { challengeByIdMap[c.id] = c; });
    const seenP = {};
    out.participations = [];
    (Array.isArray(raw.participations) ? raw.participations : []).forEach((p) => {
      if (!p || typeof p !== 'object' || out.participations.length >= MAX_ITEMS.participations) return;
      if (!schoolIds[p.schoolId] || !challengeByIdMap[p.challengeId]) return;
      const studentName = cleanText(p.studentName, LIMITS.studentName);
      if (studentName.length < 2 || letterCount(studentName) < 2) return;
      let id = cleanText(p.id, 40) || uid('pt');
      if (seenP[id]) id = uid('pt');
      seenP[id] = true;
      const status = STATUS_LABELS[p.status] ? p.status : 'pending';
      const challenge = challengeByIdMap[p.challengeId];
      const item = {
        id: id,
        schoolId: p.schoolId,
        challengeId: p.challengeId,
        studentName: studentName,
        grade: cleanText(p.grade, LIMITS.grade),
        contact: cleanText(p.contact, LIMITS.phone),
        notes: cleanText(p.notes, LIMITS.notes),
        status: status,
        pointsAwarded: status === 'approved' ? (Number(challenge.points) || 0) : 0,
        createdAt: cleanText(p.createdAt, 40) || new Date().toISOString()
      };
      const reviewedAt = cleanText(p.reviewedAt, 40);
      if (reviewedAt) item.reviewedAt = reviewedAt;
      out.participations.push(item);
    });

    // الحملات التطوعية
    const seenC = {};
    out.campaigns = [];
    (Array.isArray(raw.campaigns) ? raw.campaigns : []).forEach((c) => {
      if (!c || typeof c !== 'object' || out.campaigns.length >= MAX_ITEMS.campaigns) return;
      if (!schoolIds[c.schoolId]) return;
      const title = cleanText(c.title, LIMITS.campaignTitle);
      if (title.length < 2 || letterCount(title) < 2) return;
      let id = cleanText(c.id, 40) || uid('cp');
      if (seenC[id]) id = uid('cp');
      seenC[id] = true;
      const status = STATUS_LABELS[c.status] ? c.status : 'pending';
      const type = cleanText(c.activityType, 40);
      const activityType = ACTIVITY_TYPES.indexOf(type) !== -1 ? type : 'عمل تطوعي آخر';
      const campDate = cleanText(c.date, 10);
      const item = {
        id: id,
        schoolId: c.schoolId,
        title: title,
        activityType: activityType,
        description: cleanText(c.description, LIMITS.campaignDescription),
        location: cleanText(c.location, LIMITS.campaignLocation),
        date: isValidDateString(campDate) ? campDate : '',
        participants: Math.max(0, Math.min(9999, parseInt(toLatinDigits(c.participants), 10) || 0)),
        images: (Array.isArray(c.images) ? c.images : []).filter(isSafeImage).slice(0, LIMITS.campaignImages),
        status: status,
        pointsAwarded: status === 'approved' ? campaignPointsFor(activityType) : 0,
        reviewNote: cleanText(c.reviewNote, LIMITS.notes),
        createdAt: cleanText(c.createdAt, 40) || new Date().toISOString()
      };
      const reviewedAt = cleanText(c.reviewedAt, 40);
      if (reviewedAt) item.reviewedAt = reviewedAt;
      out.campaigns.push(item);
    });

    // حسابات المدارس (طلبات التسجيل وبروفايلات المدارس)
    const seenA = {};
    const seenEmails = {};
    out.accounts = [];
    (Array.isArray(raw.accounts) ? raw.accounts : []).forEach((a) => {
      if (!a || typeof a !== 'object' || out.accounts.length >= MAX_ITEMS.accounts) return;
      const email = cleanText(a.email, EMAIL_MAX).toLowerCase();
      if (!isValidEmail(email)) return;
      if (seenEmails[email]) return;
      const passSalt = typeof a.passSalt === 'string' && /^[a-z0-9-]{1,64}$/i.test(a.passSalt) ? a.passSalt : '';
      const passHash = typeof a.passHash === 'string' && /^[0-9a-f]{64}$/.test(a.passHash) ? a.passHash : '';
      if (!passSalt || !passHash) return;
      const schoolName = cleanText(a.schoolName, LIMITS.schoolName);
      if (schoolName.length < 3 || letterCount(schoolName) < 2) return;
      let id = cleanText(a.id, 40) || uid('ac');
      if (seenA[id]) id = uid('ac');
      let status = STATUS_LABELS[a.status] ? a.status : 'pending';
      let schoolId = cleanText(a.schoolId, 40);
      if (status === 'approved') {
        if (!schoolIds[schoolId]) {
          const key = normalize(schoolName);
          const match = out.schools.find((s) => normalize(s.name) === key);
          if (match) schoolId = match.id;
          else { status = 'pending'; schoolId = ''; }
        }
      } else {
        schoolId = '';
      }
      let code = '';
      if (status === 'approved') {
        const stored = normalizePhone(a.code);
        code = /^\d{6}$/.test(stored) ? stored : randomCode();
      }
      const whatsapp = normalizePhone(a.whatsapp);
      seenA[id] = true;
      seenEmails[email] = true;
      const item = {
        id: id,
        schoolId: schoolId,
        schoolName: schoolName,
        city: cleanText(a.city, LIMITS.city),
        managerName: cleanText(a.managerName, LIMITS.contact),
        email: email,
        whatsapp: isValidPhone(whatsapp) ? whatsapp : '',
        passSalt: passSalt,
        passHash: passHash,
        status: status,
        code: code,
        activated: status === 'approved' ? !!a.activated : false,
        bio: cleanText(a.bio, LIMITS.bio),
        createdAt: cleanText(a.createdAt, 40) || new Date().toISOString()
      };
      const reviewedAt = cleanText(a.reviewedAt, 40);
      if (reviewedAt) item.reviewedAt = reviewedAt;
      out.accounts.push(item);
    });

    out.pointsRules = base.pointsRules.map((r) => Object.assign({}, r));
    return out;
  }

  /* --------------------------- الحفظ والتحميل --------------------------- */
  let db = null;

  function load() {
    if (db) return db;
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        const clean = sanitize(parsed);
        if (clean) {
          db = clean;
          persist();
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
      return true;
    } catch (err) {
      console.warn('[MT] تعذّر حفظ البيانات محليًا.', err);
      return false;
    }
  }

  /* ---------------------- حماية لوحة المشرف (رمز مشفّر) ---------------------- */
  // SHA-256 متزامن (بدون Web Crypto) ليعمل في كل المتصفحات وحتى بدون HTTPS.
  function sha256hex(text) {
    const K = [
      0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1, 0x923f82a4, 0xab1c5ed5,
      0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3, 0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174,
      0xe49b69c1, 0xefbe4786, 0x0fc19dc6, 0x240ca1cc, 0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da,
      0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7, 0xc6e00bf3, 0xd5a79147, 0x06ca6351, 0x14292967,
      0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13, 0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85,
      0xa2bfe8a1, 0xa81a664b, 0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070,
      0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a, 0x5b9cca4f, 0x682e6ff3,
      0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208, 0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2
    ];
    const str = String(text == null ? '' : text);
    const bytes = [];
    for (let i = 0; i < str.length; i++) {
      let code = str.charCodeAt(i);
      if (code < 0x80) {
        bytes.push(code);
      } else if (code < 0x800) {
        bytes.push(0xC0 | (code >> 6), 0x80 | (code & 0x3F));
      } else if (code >= 0xD800 && code <= 0xDBFF && i + 1 < str.length) {
        const low = str.charCodeAt(++i);
        code = 0x10000 + ((code - 0xD800) << 10) + (low - 0xDC00);
        bytes.push(0xF0 | (code >> 18), 0x80 | ((code >> 12) & 0x3F), 0x80 | ((code >> 6) & 0x3F), 0x80 | (code & 0x3F));
      } else {
        bytes.push(0xE0 | (code >> 12), 0x80 | ((code >> 6) & 0x3F), 0x80 | (code & 0x3F));
      }
    }
    const bitLen = bytes.length * 8;
    bytes.push(0x80);
    while (bytes.length % 64 !== 56) bytes.push(0);
    bytes.push(0, 0, 0, 0, (bitLen >>> 24) & 0xFF, (bitLen >>> 16) & 0xFF, (bitLen >>> 8) & 0xFF, bitLen & 0xFF);
    const rotr = (x, n) => (x >>> n) | (x << (32 - n));
    let h0 = 0x6a09e667, h1 = 0xbb67ae85, h2 = 0x3c6ef372, h3 = 0xa54ff53a;
    let h4 = 0x510e527f, h5 = 0x9b05688c, h6 = 0x1f83d9ab, h7 = 0x5be0cd19;
    const w = new Array(64);
    for (let off = 0; off < bytes.length; off += 64) {
      for (let i = 0; i < 16; i++) {
        w[i] = (bytes[off + i * 4] << 24) | (bytes[off + i * 4 + 1] << 16) | (bytes[off + i * 4 + 2] << 8) | bytes[off + i * 4 + 3];
      }
      for (let i = 16; i < 64; i++) {
        const s0 = rotr(w[i - 15], 7) ^ rotr(w[i - 15], 18) ^ (w[i - 15] >>> 3);
        const s1 = rotr(w[i - 2], 17) ^ rotr(w[i - 2], 19) ^ (w[i - 2] >>> 10);
        w[i] = (w[i - 16] + s0 + w[i - 7] + s1) | 0;
      }
      let a = h0, b = h1, c = h2, d = h3, e = h4, f = h5, g = h6, h = h7;
      for (let i = 0; i < 64; i++) {
        const S1 = rotr(e, 6) ^ rotr(e, 11) ^ rotr(e, 25);
        const ch = (e & f) ^ (~e & g);
        const t1 = (h + S1 + ch + K[i] + w[i]) | 0;
        const S0 = rotr(a, 2) ^ rotr(a, 13) ^ rotr(a, 22);
        const maj = (a & b) ^ (a & c) ^ (b & c);
        const t2 = (S0 + maj) | 0;
        h = g; g = f; f = e; e = (d + t1) | 0; d = c; c = b; b = a; a = (t1 + t2) | 0;
      }
      h0 = (h0 + a) | 0; h1 = (h1 + b) | 0; h2 = (h2 + c) | 0; h3 = (h3 + d) | 0;
      h4 = (h4 + e) | 0; h5 = (h5 + f) | 0; h6 = (h6 + g) | 0; h7 = (h7 + h) | 0;
    }
    return [h0, h1, h2, h3, h4, h5, h6, h7].map((x) => (x >>> 0).toString(16).padStart(8, '0')).join('');
  }

  function randomHex(count) {
    const bytes = new Uint8Array(count);
    try {
      if (window.crypto && window.crypto.getRandomValues) window.crypto.getRandomValues(bytes);
      else throw new Error('no crypto');
    } catch (err) {
      for (let i = 0; i < count; i++) bytes[i] = Math.floor(Math.random() * 256);
    }
    return Array.prototype.map.call(bytes, (b) => (b < 16 ? '0' : '') + b.toString(16)).join('');
  }

  function readJSON(key, fallback) {
    try {
      const raw = localStorage.getItem(key);
      if (!raw) return fallback;
      const parsed = JSON.parse(raw);
      return parsed && typeof parsed === 'object' ? parsed : fallback;
    } catch (err) {
      return fallback;
    }
  }

  function writeJSON(key, value) {
    try {
      localStorage.setItem(key, JSON.stringify(value));
      return true;
    } catch (err) {
      return false;
    }
  }

  function safeEqual(a, b) {
    if (typeof a !== 'string' || typeof b !== 'string' || a.length !== b.length) return false;
    let diff = 0;
    for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
    return diff === 0;
  }

  function isAuthRecord(value) {
    return !!value && typeof value === 'object' &&
      typeof value.salt === 'string' && /^[a-z0-9-]{1,64}$/i.test(value.salt) &&
      typeof value.hash === 'string' && /^[0-9a-f]{64}$/.test(value.hash);
  }

  function hashPin(auth, pin) {
    return sha256hex(auth.salt + ':' + String(pin == null ? '' : pin));
  }

  let authMem = null;

  function adminAuth() {
    if (authMem) return authMem;
    const stored = readJSON(ADMIN_AUTH_KEY, null);
    if (isAuthRecord(stored)) {
      authMem = { salt: stored.salt, hash: stored.hash };
      return authMem;
    }
    authMem = { salt: ADMIN_DEFAULT_AUTH.salt, hash: ADMIN_DEFAULT_AUTH.hash };
    writeJSON(ADMIN_AUTH_KEY, authMem);
    return authMem;
  }

  function readGuard() {
    const g = readJSON(ADMIN_GUARD_KEY, null);
    if (!g) return { fails: 0, lockUntil: 0 };
    return {
      fails: clampInt(g.fails, 0, ADMIN_MAX_FAILS, 0),
      lockUntil: clampInt(g.lockUntil, 0, Date.now() + ADMIN_LOCK_MS, 0)
    };
  }

  function writeGuard(guard) {
    writeJSON(ADMIN_GUARD_KEY, { fails: guard.fails, lockUntil: guard.lockUntil });
  }

  function pinLockRemaining() {
    const guard = readGuard();
    const left = guard.lockUntil - Date.now();
    return left > 0 ? Math.ceil(left / 1000) : 0;
  }

  function sessionToken(exp) {
    const auth = adminAuth();
    return sha256hex(auth.hash + ':session:' + exp + ':' + auth.salt);
  }

  function clearAdminSession() {
    try { sessionStorage.removeItem(ADMIN_SESSION_KEY); } catch (err) { /* التخزين معطل */ }
  }

  function createAdminSession() {
    const exp = Date.now() + ADMIN_SESSION_MS;
    const session = { exp: exp, token: sessionToken(exp) };
    try { sessionStorage.setItem(ADMIN_SESSION_KEY, JSON.stringify(session)); } catch (err) { /* التخزين معطل */ }
    return session;
  }

  function hasAdminSession() {
    try {
      const raw = sessionStorage.getItem(ADMIN_SESSION_KEY);
      if (!raw) return false;
      const session = JSON.parse(raw);
      const ok = !!session && typeof session.exp === 'number' && typeof session.token === 'string' &&
        session.exp > Date.now() && session.exp <= Date.now() + ADMIN_SESSION_MS + 60000 &&
        safeEqual(session.token, sessionToken(session.exp));
      if (!ok) clearAdminSession();
      return ok;
    } catch (err) {
      return false;
    }
  }

  // التحقق من رمز المشرف مع حد للمحاولات وقفل مؤقت
  function verifyAdminPin(pin) {
    const guard = readGuard();
    const now = Date.now();
    const left = guard.lockUntil - now;
    if (left > 0) {
      return { ok: false, locked: true, waitSeconds: Math.ceil(left / 1000),
        message: 'محاولات كثيرة خاطئة. أعد المحاولة بعد ' + Math.ceil(left / 1000) + ' ثانية.' };
    }
    if (guard.lockUntil) { guard.fails = 0; guard.lockUntil = 0; }

    const value = normalizePhone(pin);
    const auth = adminAuth();
    if (value.length >= ADMIN_PIN_MIN && value.length <= ADMIN_PIN_MAX && safeEqual(hashPin(auth, value), auth.hash)) {
      writeGuard({ fails: 0, lockUntil: 0 });
      createAdminSession();
      return { ok: true };
    }

    guard.fails += 1;
    if (guard.fails >= ADMIN_MAX_FAILS) {
      writeGuard({ fails: 0, lockUntil: now + ADMIN_LOCK_MS });
      return { ok: false, locked: true, waitSeconds: Math.ceil(ADMIN_LOCK_MS / 1000),
        message: 'محاولات كثيرة خاطئة. أعد المحاولة بعد ' + Math.ceil(ADMIN_LOCK_MS / 1000) + ' ثانية.' };
    }
    writeGuard(guard);
    return { ok: false, locked: false, remaining: ADMIN_MAX_FAILS - guard.fails,
      message: 'رمز المشرف غير صحيح. المحاولات المتبقية: ' + (ADMIN_MAX_FAILS - guard.fails) + '.' };
  }

  // تغيير رمز المشرف من داخل اللوحة المفتوحة
  function changeAdminPin(currentPin, nextPin) {
    if (!hasAdminSession()) return { ok: false, message: 'لوحة المشرف مقفلة. أدخل الرمز أولًا.' };
    const auth = adminAuth();
    const current = normalizePhone(currentPin);
    const next = normalizePhone(nextPin);
    if (!current || !safeEqual(hashPin(auth, current), auth.hash)) {
      return { ok: false, field: 'currentAdminPin', message: 'الرمز الحالي غير صحيح.' };
    }
    if (next.length < ADMIN_PIN_NEW_MIN || next.length > ADMIN_PIN_MAX) {
      return { ok: false, field: 'newAdminPin',
        message: 'الرمز الجديد يجب أن يكون من ' + ADMIN_PIN_NEW_MIN + ' إلى ' + ADMIN_PIN_MAX + ' رقمًا.' };
    }
    if (next === current) {
      return { ok: false, field: 'newAdminPin', message: 'اختر رمزًا مختلفًا عن الرمز الحالي.' };
    }
    const nextAuth = { salt: randomHex(16), hash: '' };
    nextAuth.hash = sha256hex(nextAuth.salt + ':' + next);
    if (!writeJSON(ADMIN_AUTH_KEY, nextAuth)) {
      return { ok: false, field: 'newAdminPin', message: 'تعذّر حفظ الرمز الجديد على هذا المتصفح.' };
    }
    authMem = nextAuth;
    writeGuard({ fails: 0, lockUntil: 0 });
    createAdminSession();
    return { ok: true, message: 'تم تغيير رمز المشرف.' };
  }

  function requireAdmin() {
    return { ok: false, message: 'لوحة المشرف مقفلة. أدخل رمز المشرف أولًا.' };
  }

  /* ---------------------- حسابات المدارس وبروفايلاتها ---------------------- */
  function isValidEmail(value) {
    const text = String(value || '');
    return text.length <= EMAIL_MAX && /^[^\s@]{1,64}@[^\s@]{1,190}\.[^\s@]{2,}$/.test(text);
  }

  function randomCode() {
    const bytes = new Uint8Array(ACCOUNT_CODE_LEN);
    try {
      if (window.crypto && window.crypto.getRandomValues) window.crypto.getRandomValues(bytes);
      else throw new Error('no crypto');
    } catch (err) {
      for (let i = 0; i < ACCOUNT_CODE_LEN; i++) bytes[i] = Math.floor(Math.random() * 256);
    }
    let code = '';
    for (let i = 0; i < bytes.length; i++) code += String(bytes[i] % 10);
    return code;
  }

  function readAccountGuard() {
    const g = readJSON(ACCOUNT_GUARD_KEY, null);
    if (!g) return { fails: 0, lockUntil: 0 };
    return {
      fails: clampInt(g.fails, 0, ACCOUNT_MAX_FAILS, 0),
      lockUntil: clampInt(g.lockUntil, 0, Date.now() + ACCOUNT_LOCK_MS, 0)
    };
  }

  function writeAccountGuard(guard) {
    writeJSON(ACCOUNT_GUARD_KEY, { fails: guard.fails, lockUntil: guard.lockUntil });
  }

  function accountLockRemaining() {
    const left = readAccountGuard().lockUntil - Date.now();
    return left > 0 ? Math.ceil(left / 1000) : 0;
  }

  function failAccountLogin() {
    const guard = readAccountGuard();
    guard.fails += 1;
    if (guard.fails >= ACCOUNT_MAX_FAILS) {
      writeAccountGuard({ fails: 0, lockUntil: Date.now() + ACCOUNT_LOCK_MS });
      return { ok: false, locked: true, waitSeconds: Math.ceil(ACCOUNT_LOCK_MS / 1000),
        message: 'محاولات كثيرة خاطئة. أعد المحاولة بعد ' + Math.ceil(ACCOUNT_LOCK_MS / 1000) + ' ثانية.' };
    }
    writeAccountGuard(guard);
    return { ok: false, locked: false, remaining: ACCOUNT_MAX_FAILS - guard.fails,
      message: 'كود الدخول أو كلمة المرور غير صحيحة. المحاولات المتبقية: ' + (ACCOUNT_MAX_FAILS - guard.fails) + '.' };
  }

  function accounts() {
    return load().accounts.slice();
  }

  function accountById(id) {
    return load().accounts.find((a) => a.id === id) || null;
  }

  function accountByEmail(email) {
    const value = cleanText(email, EMAIL_MAX).toLowerCase();
    if (!value) return null;
    return load().accounts.find((a) => a.email === value) || null;
  }

  function accountSessionToken(account, exp) {
    return sha256hex(account.passHash + ':account:' + account.id + ':' + exp + ':' + account.passSalt);
  }

  function clearAccountSession() {
    try { localStorage.removeItem(ACCOUNT_SESSION_KEY); } catch (err) { /* التخزين معطل */ }
  }

  function clearAccountSessionIf(id) {
    const session = readJSON(ACCOUNT_SESSION_KEY, null);
    if (session && session.id === id) clearAccountSession();
  }

  function createAccountSession(account) {
    const exp = Date.now() + ACCOUNT_SESSION_MS;
    writeJSON(ACCOUNT_SESSION_KEY, { id: account.id, exp: exp, token: accountSessionToken(account, exp) });
  }

  function currentAccount() {
    const session = readJSON(ACCOUNT_SESSION_KEY, null);
    if (!session || typeof session.id !== 'string' || typeof session.exp !== 'number' || typeof session.token !== 'string') return null;
    const now = Date.now();
    if (session.exp <= now || session.exp > now + ACCOUNT_SESSION_MS + 60000) {
      clearAccountSession();
      return null;
    }
    const account = accountById(session.id);
    if (!account || account.status !== 'approved' || !safeEqual(session.token, accountSessionToken(account, session.exp))) {
      clearAccountSession();
      return null;
    }
    return account;
  }

  function accountSchool() {
    const account = currentAccount();
    return account ? schoolById(account.schoolId) : null;
  }

  function registerAccount(input) {
    const data = load();
    const src = input && typeof input === 'object' ? input : {};
    const schoolName = cleanText(src.schoolName);
    const managerName = cleanText(src.managerName);
    const city = cleanText(src.city);
    const email = cleanText(src.email).toLowerCase();
    const rawWhatsapp = cleanText(src.whatsapp);
    const whatsapp = normalizePhone(rawWhatsapp);
    const password = String(src.password == null ? '' : src.password);

    if (schoolName.length < 3 || letterCount(schoolName) < 2) {
      return { ok: false, field: 'signupSchoolName', message: 'اكتب اسم المدرسة حروفًا (3 أحرف على الأقل).' };
    }
    if (schoolName.length > LIMITS.schoolName) {
      return { ok: false, field: 'signupSchoolName', message: 'اسم المدرسة طويل جدًا (الحد ' + LIMITS.schoolName + ' حرفًا).' };
    }
    if (managerName.length < 3 || letterCount(managerName) < 2) {
      return { ok: false, field: 'signupManagerName', message: 'اكتب اسم مدير المدرسة أو المسؤول (3 أحرف على الأقل).' };
    }
    if (managerName.length > LIMITS.contact) {
      return { ok: false, field: 'signupManagerName', message: 'اسم المسؤول طويل جدًا.' };
    }
    if (city.length > LIMITS.city) {
      return { ok: false, field: 'signupCity', message: 'اسم المدينة طويل جدًا.' };
    }
    if (!isValidEmail(email)) {
      return { ok: false, field: 'signupEmail', message: 'اكتب بريدًا إلكترونيًا صحيحًا (مثال: name@example.com).' };
    }
    if (!rawWhatsapp || !isValidPhone(whatsapp)) {
      return { ok: false, field: 'signupWhatsapp', message: 'رقم الواتساب غير صحيح. اكتب الأرقام فقط (7 إلى 15 رقمًا).' };
    }
    if (password.length < PASSWORD_MIN) {
      return { ok: false, field: 'signupPassword', message: 'كلمة المرور يجب أن تكون ' + PASSWORD_MIN + ' أحرف على الأقل.' };
    }
    if (password.length > PASSWORD_MAX) {
      return { ok: false, field: 'signupPassword', message: 'كلمة المرور طويلة جدًا (الحد ' + PASSWORD_MAX + ' حرفًا).' };
    }

    const sameEmail = data.accounts.find((a) => a.email === email && a.status !== 'rejected');
    if (sameEmail) {
      return { ok: false, field: 'signupEmail', message: sameEmail.status === 'pending'
        ? 'هذا البريد مسجّل في طلب قيد المراجعة. انتظر كود الدخول من المشرف.'
        : 'هذا البريد مسجّل بالفعل. استخدم «دخول المدرسة».' };
    }
    const schoolKey = normalize(schoolName);
    const sameSchool = data.accounts.find((a) => normalize(a.schoolName) === schoolKey && a.status !== 'rejected');
    if (sameSchool) {
      return { ok: false, field: 'signupSchoolName', message: 'لهذه المدرسة طلب تسجيل أو حساب مسجّل بالفعل. استخدم «دخول المدرسة».' };
    }

    // إزالة الطلبات المرفوضة القديمة لنفس البريد أو المدرسة حتى يمكن إعادة التسجيل
    data.accounts = data.accounts.filter((a) => !(a.status === 'rejected' && (a.email === email || normalize(a.schoolName) === schoolKey)));

    const passSalt = randomHex(16);
    const account = {
      id: uid('ac'),
      schoolId: '',
      schoolName: schoolName,
      city: city,
      managerName: managerName,
      email: email,
      whatsapp: whatsapp,
      passSalt: passSalt,
      passHash: sha256hex(passSalt + ':' + password),
      status: 'pending',
      code: '',
      activated: false,
      bio: '',
      createdAt: new Date().toISOString()
    };
    data.accounts.push(account);
    notify('account:registered', account);
    return { ok: true, item: account };
  }

  function approveAccount(id) {
    if (!hasAdminSession()) return requireAdmin();
    const data = load();
    const account = data.accounts.find((a) => a.id === id);
    if (!account) return { ok: false, message: 'طلب التسجيل غير موجود.' };
    if (account.status === 'approved') return { ok: false, message: 'طلب التسجيل معتمد مسبقًا.' };

    const key = normalize(account.schoolName);
    let school = account.schoolId ? data.schools.find((s) => s.id === account.schoolId) : null;
    if (!school) school = data.schools.find((s) => normalize(s.name) === key) || null;
    if (school && data.accounts.some((a) => a.id !== id && a.schoolId === school.id && a.status === 'approved')) {
      return { ok: false, message: 'هذه المدرسة لديها حساب معتمد بالفعل.' };
    }
    if (!school) {
      school = {
        id: uid('sc'),
        name: account.schoolName,
        city: account.city || 'غير محدد',
        contact: account.managerName,
        phone: account.whatsapp,
        createdAt: new Date().toISOString()
      };
      data.schools.push(school);
    }
    account.schoolId = school.id;
    account.status = 'approved';
    account.code = randomCode();
    account.activated = false;
    account.reviewedAt = new Date().toISOString();
    notify('account:approved', account);
    return { ok: true, item: account, code: account.code };
  }

  function rejectAccount(id) {
    if (!hasAdminSession()) return requireAdmin();
    const account = accountById(id);
    if (!account) return { ok: false, message: 'طلب التسجيل غير موجود.' };
    if (account.status === 'rejected') return { ok: false, message: 'طلب التسجيل مرفوض مسبقًا.' };
    account.status = 'rejected';
    account.code = '';
    account.activated = false;
    account.reviewedAt = new Date().toISOString();
    clearAccountSessionIf(id);
    notify('account:rejected', account);
    return { ok: true, item: account };
  }

  function refreshAccountCode(id) {
    if (!hasAdminSession()) return requireAdmin();
    const account = accountById(id);
    if (!account) return { ok: false, message: 'طلب التسجيل غير موجود.' };
    if (account.status !== 'approved') return { ok: false, message: 'لا يوجد كود إلا لحساب معتمد.' };
    account.code = randomCode();
    account.reviewedAt = new Date().toISOString();
    notify('account:code', account);
    return { ok: true, item: account, code: account.code };
  }

  function removeAccount(id) {
    if (!hasAdminSession()) return requireAdmin();
    const data = load();
    const before = data.accounts.length;
    data.accounts = data.accounts.filter((a) => a.id !== id);
    if (data.accounts.length === before) return { ok: false, message: 'طلب التسجيل غير موجود.' };
    clearAccountSessionIf(id);
    notify('account:removed', { id: id });
    return { ok: true };
  }

  function loginAccount(email, secret) {
    const emailClean = cleanText(email, EMAIL_MAX).toLowerCase();
    const rawSecret = String(secret == null ? '' : secret).trim();
    if (!emailClean) return { ok: false, field: 'accountLoginEmail', message: 'اكتب بريدك الإلكتروني.' };
    if (!rawSecret) return { ok: false, field: 'accountLoginSecret', message: 'اكتب كود الدخول أو كلمة المرور.' };

    const left = accountLockRemaining();
    if (left > 0) {
      return { ok: false, locked: true, waitSeconds: left,
        message: 'محاولات كثيرة خاطئة. أعد المحاولة بعد ' + left + ' ثانية.' };
    }
    if (readAccountGuard().lockUntil) writeAccountGuard({ fails: 0, lockUntil: 0 });

    const account = accountByEmail(emailClean);
    if (!account) return failAccountLogin();
    if (account.status === 'pending') {
      return { ok: false, code: 'pending', field: 'accountLoginSecret',
        message: 'طلبك قيد مراجعة المشرف. انتظر أن يرسل لك المشرف كود الدخول.' };
    }
    if (account.status === 'rejected') {
      return { ok: false, code: 'rejected', field: 'accountLoginEmail',
        message: 'طلب تسجيل هذه المدرسة مرفوض. يمكنك تسجيل مدرسة جديدة بالبيانات نفسها أو التواصل مع إدارة المنصة.' };
    }

    const digits = normalizePhone(rawSecret);
    const byCode = !!account.code && /^\d{6}$/.test(digits) && safeEqual(digits, account.code);
    let byPassword = false;
    if (!byCode) {
      byPassword = safeEqual(sha256hex(account.passSalt + ':' + rawSecret), account.passHash);
      if (byPassword && !account.activated) {
        return { ok: false, code: 'code-required', field: 'accountLoginSecret',
          message: 'أدخل كود الدخول المكوّن من 6 أرقام الذي أرسله لك المشرف أولًا.' };
      }
    }
    if (!byCode && !byPassword) return failAccountLogin();

    account.activated = true;
    writeAccountGuard({ fails: 0, lockUntil: 0 });
    createAccountSession(account);
    const school = schoolById(account.schoolId);
    notify('account:login', account);
    return { ok: true, item: account, message: 'تم دخول المدرسة: ' + (school ? school.name : account.schoolName) + '.' };
  }

  function logoutAccount() {
    clearAccountSession();
    notify('account:logout', null);
    return { ok: true };
  }

  function updateAccountProfile(input) {
    const account = currentAccount();
    if (!account) return { ok: false, message: 'سجّل دخول المدرسة أولًا.' };
    const src = input && typeof input === 'object' ? input : {};
    const managerName = cleanText(src.managerName);
    const city = cleanText(src.city);
    const rawWhatsapp = cleanText(src.whatsapp);
    const whatsapp = normalizePhone(rawWhatsapp);
    const bio = cleanText(src.bio);

    if (managerName.length < 3 || letterCount(managerName) < 2) {
      return { ok: false, field: 'profileManager', message: 'اكتب اسم مدير المدرسة أو المسؤول (3 أحرف على الأقل).' };
    }
    if (managerName.length > LIMITS.contact) {
      return { ok: false, field: 'profileManager', message: 'اسم المسؤول طويل جدًا.' };
    }
    if (city.length > LIMITS.city) {
      return { ok: false, field: 'profileCity', message: 'اسم المدينة طويل جدًا.' };
    }
    if (!rawWhatsapp || !isValidPhone(whatsapp)) {
      return { ok: false, field: 'profileWhatsapp', message: 'رقم الواتساب غير صحيح. اكتب الأرقام فقط (7 إلى 15 رقمًا).' };
    }
    if (bio.length > LIMITS.bio) {
      return { ok: false, field: 'profileBio', message: 'نبذة المدرسة طويلة جدًا (الحد ' + LIMITS.bio + ' حرفًا).' };
    }

    account.managerName = managerName;
    account.city = city;
    account.whatsapp = whatsapp;
    account.bio = bio;
    const school = schoolById(account.schoolId);
    if (school) {
      school.contact = managerName;
      school.phone = whatsapp;
      if (city) school.city = city;
    }
    notify('account:updated', account);
    return { ok: true, item: account };
  }

  // بروفايل المدرسة العام: الإنجازات والنقاط والترتيب والحملات المنشورة
  function schoolProfile(schoolId) {
    const data = load();
    const school = data.schools.find((s) => s.id === schoolId);
    if (!school) return null;
    const board = leaderboard();
    const rankIndex = board.findIndex((row) => row.school.id === schoolId);
    const account = data.accounts.find((a) => a.schoolId === schoolId && a.status === 'approved') || null;
    const challengeMap = {};
    data.challenges.forEach((c) => { challengeMap[c.id] = c; });
    const parts = data.participations
      .filter((p) => p.schoolId === schoolId && p.status === 'approved')
      .map((p) => {
        const ch = challengeMap[p.challengeId] || null;
        return {
          id: p.id,
          studentName: p.studentName,
          grade: p.grade,
          pointsAwarded: Number(p.pointsAwarded) || 0,
          createdAt: p.createdAt,
          challenge: ch ? { id: ch.id, title: ch.title, track: ch.track, points: ch.points } : null
        };
      });
    const camps = data.campaigns
      .filter((c) => c.schoolId === schoolId && c.status === 'approved')
      .slice()
      .sort((a, b) => String(b.date || b.createdAt).localeCompare(String(a.date || a.createdAt)));
    const competitionPoints = parts.reduce((sum, p) => sum + p.pointsAwarded, 0);
    const campaignPoints = camps.reduce((sum, c) => sum + (Number(c.pointsAwarded) || 0), 0);
    return {
      school: Object.assign({}, school),
      account: account ? { bio: account.bio, managerName: account.managerName, city: account.city,
        joinedAt: account.reviewedAt || account.createdAt } : null,
      rank: rankIndex === -1 ? 0 : rankIndex + 1,
      totalSchools: board.length,
      approved: parts.length,
      campaignsCount: camps.length,
      points: { total: competitionPoints + campaignPoints, competitions: competitionPoints, campaigns: campaignPoints },
      participations: parts,
      campaigns: camps
    };
  }

  // آخر صور الحملات المعتمدة (للعرض في الصفحة الرئيسية)
  function latestCampaignImages(limit) {
    const max = Math.max(1, Math.min(24, parseInt(limit, 10) || 6));
    const data = load();
    const schoolMap = {};
    data.schools.forEach((s) => { schoolMap[s.id] = s; });
    const items = [];
    data.campaigns
      .filter((c) => c.status === 'approved')
      .slice()
      .sort((a, b) => String(b.reviewedAt || b.createdAt).localeCompare(String(a.reviewedAt || a.createdAt)))
      .forEach((c) => {
        if (items.length >= max) return;
        const school = schoolMap[c.schoolId] || null;
        c.images.forEach((img) => {
          if (items.length >= max) return;
          items.push({
            image: img,
            campaignId: c.id,
            title: c.title,
            activityType: c.activityType,
            pointsAwarded: Number(c.pointsAwarded) || 0,
            schoolId: c.schoolId,
            schoolName: school ? school.name : 'مدرسة',
            city: school ? school.city : ''
          });
        });
      });
    return items.slice(0, max);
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

  function campaigns() {
    return load().campaigns.slice();
  }

  function campaignById(id) {
    return load().campaigns.find((c) => c.id === id) || null;
  }

  function approvedCampaigns() {
    return campaigns()
      .filter((c) => c.status === 'approved')
      .sort((a, b) => String(b.date || b.createdAt).localeCompare(String(a.date || a.createdAt)));
  }

  function organizer() {
    return Object.assign({}, load().organizer);
  }

  /* ----------------------------- إحصائيات ----------------------------- */
  // نقاط المدرسة = نقاط المشاركات المعتمدة + نقاط الحملات التطوعية المعتمدة
  function schoolStats(schoolId) {
    const data = load();
    const list = data.participations.filter((p) => p.schoolId === schoolId && p.status === 'approved');
    const camps = data.campaigns.filter((c) => c.schoolId === schoolId && c.status === 'approved');
    return {
      approved: list.length,
      campaigns: camps.length,
      points: list.reduce((sum, p) => sum + (Number(p.pointsAwarded) || 0), 0) +
        camps.reduce((sum, c) => sum + (Number(c.pointsAwarded) || 0), 0)
    };
  }

  function leaderboard() {
    return schools()
      .map((school) => {
        const st = schoolStats(school.id);
        return { school: school, points: st.points, approved: st.approved, campaigns: st.campaigns };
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
      rejected: data.participations.filter((p) => p.status === 'rejected').length,
      totalParticipations: data.participations.length,
      campaigns: data.campaigns.length,
      campaignsPending: data.campaigns.filter((c) => c.status === 'pending').length,
      campaignsApproved: data.campaigns.filter((c) => c.status === 'approved').length,
      accounts: data.accounts.length,
      accountsPending: data.accounts.filter((a) => a.status === 'pending').length
    };
  }

  function trackCounts() {
    const list = challenges();
    return TRACKS.map((track) => ({
      track: track,
      count: list.filter((c) => c.track === track).length
    }));
  }

  // المسابقات التي لم ينتهِ موعدها فقط، مرتبة بالأقرب موعدًا
  function upcoming(limit) {
    return challenges()
      .filter((c) => {
        const left = daysLeft(c.deadline);
        return left !== null && left >= 0;
      })
      .sort((a, b) => String(a.deadline).localeCompare(String(b.deadline)))
      .slice(0, limit || 3);
  }

  function isChallengeExpired(challenge) {
    if (!challenge) return false;
    const left = daysLeft(challenge.deadline);
    return left !== null && left < 0;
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
    const data = load();
    const src = input && typeof input === 'object' ? input : {};
    const name = cleanText(src.name);
    const city = cleanText(src.city);
    const contact = cleanText(src.contact);
    const rawPhone = cleanText(src.phone);
    const phone = normalizePhone(rawPhone);

    if (name.length < 3 || letterCount(name) < 2) {
      return { ok: false, field: 'name', message: 'اكتب اسم المدرسة حروفًا (3 أحرف على الأقل).' };
    }
    if (name.length > LIMITS.schoolName) {
      return { ok: false, field: 'name', message: 'اسم المدرسة طويل جدًا (الحد ' + LIMITS.schoolName + ' حرفًا).' };
    }
    if (city.length > LIMITS.city) {
      return { ok: false, field: 'city', message: 'اسم المدينة طويل جدًا.' };
    }
    if (contact.length > LIMITS.contact) {
      return { ok: false, field: 'contact', message: 'اسم مسؤول التواصل طويل جدًا.' };
    }
    if (rawPhone && !isValidPhone(phone)) {
      return { ok: false, field: 'phone', message: 'رقم الهاتف غير صحيح. اكتب الأرقام فقط (7 إلى 15 رقمًا).' };
    }
    const duplicate = data.schools.some((s) => normalize(s.name) === normalize(name));
    if (duplicate) {
      return { ok: false, field: 'name', message: 'هذه المدرسة مسجلة بالفعل.' };
    }

    const school = {
      id: uid('sc'),
      name: name,
      city: city || 'غير محدد',
      contact: contact,
      phone: rawPhone ? phone : '',
      createdAt: new Date().toISOString()
    };
    db.schools.push(school);
    notify('school:added', school);
    return { ok: true, item: school };
  }

  function addParticipation(input) {
    const account = currentAccount();
    if (!account) return { ok: false, message: 'سجّل دخول المدرسة أولًا لإضافة مشاركة من صفحة مدرستك.' };
    const data = load();
    const src = input && typeof input === 'object' ? input : {};
    const schoolId = account.schoolId;
    const challengeId = String(src.challengeId || '').trim();
    const studentName = cleanText(src.studentName);
    const grade = cleanText(src.grade);
    const rawContact = cleanText(src.contact);
    const contact = normalizePhone(rawContact);
    const notes = cleanText(src.notes);

    if (!schoolById(schoolId)) return { ok: false, message: 'حساب المدرسة غير مرتبط بمدرسة مسجلة.' };
    const challenge = challengeById(challengeId);
    if (!challenge) return { ok: false, field: 'challengeId', message: 'اختر مسابقة.' };
    if (isChallengeExpired(challenge)) {
      return { ok: false, field: 'challengeId', message: 'انتهى موعد هذه المسابقة، اختر مسابقة أخرى.' };
    }
    if (studentName.length < 3 || letterCount(studentName) < 2) {
      return { ok: false, field: 'studentName', message: 'اكتب اسم الطالب أو الطالبة حروفًا (3 أحرف على الأقل).' };
    }
    if (studentName.length > LIMITS.studentName) {
      return { ok: false, field: 'studentName', message: 'اسم الطالب طويل جدًا.' };
    }
    if (grade.length > LIMITS.grade) {
      return { ok: false, field: 'grade', message: 'اسم الصف طويل جدًا.' };
    }
    if (rawContact && !isValidPhone(contact)) {
      return { ok: false, field: 'contact', message: 'رقم التواصل غير صحيح. اكتب الأرقام فقط (7 إلى 15 رقمًا).' };
    }
    if (notes.length > LIMITS.notes) {
      return { ok: false, field: 'notes', message: 'الملاحظات طويلة جدًا (الحد ' + LIMITS.notes + ' حرفًا).' };
    }
    const duplicate = data.participations.some((p) => (
      p.schoolId === schoolId &&
      p.challengeId === challengeId &&
      normalize(p.studentName) === normalize(studentName) &&
      p.status !== 'rejected'
    ));
    if (duplicate) {
      return { ok: false, field: 'studentName', message: 'يوجد طلب مسجل بهذا الاسم لنفس المسابقة.' };
    }

    const item = {
      id: uid('pt'),
      schoolId: schoolId,
      challengeId: challengeId,
      studentName: studentName,
      grade: grade,
      contact: rawContact ? contact : '',
      notes: notes,
      status: 'pending',
      pointsAwarded: 0,
      createdAt: new Date().toISOString()
    };
    db.participations.unshift(item);
    notify('participation:added', item);
    return { ok: true, item: item };
  }

  function approveParticipation(id) {
    if (!hasAdminSession()) return requireAdmin();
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
    if (!hasAdminSession()) return requireAdmin();
    const item = participationById(id);
    if (!item) return { ok: false, message: 'المشاركة غير موجودة.' };
    if (item.status === 'rejected') return { ok: false, message: 'المشاركة مرفوضة مسبقًا.' };
    item.status = 'rejected';
    item.pointsAwarded = 0;
    item.reviewedAt = new Date().toISOString();
    notify('participation:rejected', item);
    return { ok: true, item: item };
  }

  function removeParticipation(id) {
    if (!hasAdminSession()) return requireAdmin();
    const before = db.participations.length;
    db.participations = db.participations.filter((p) => p.id !== id);
    if (db.participations.length === before) return { ok: false, message: 'المشاركة غير موجودة.' };
    notify('participation:removed', { id: id });
    return { ok: true };
  }

  /* --------------------------- الحملات التطوعية --------------------------- */
  function addCampaign(input) {
    const account = currentAccount();
    if (!account) return { ok: false, field: 'campaignSchool', message: 'سجّل دخول المدرسة أولًا لإرسال الحملة من صفحة مدرستك.' };
    const data = load();
    const src = input && typeof input === 'object' ? input : {};
    const schoolId = account.schoolId;
    const title = cleanText(src.title);
    const activityType = cleanText(src.activityType);
    const description = cleanText(src.description);
    const location = cleanText(src.location);
    const date = cleanText(src.date, 10);
    const participants = Math.max(0, Math.min(9999, parseInt(toLatinDigits(src.participants), 10) || 0));
    const rawImages = Array.isArray(src.images) ? src.images : [];

    if (!schoolById(schoolId)) {
      return { ok: false, field: 'campaignSchool', message: 'حساب المدرسة غير مرتبط بمدرسة مسجلة.' };
    }
    if (title.length < 3) {
      return { ok: false, field: 'campaignTitle', message: 'اكتب عنوانًا للحملة (3 أحرف على الأقل).' };
    }
    if (title.length > LIMITS.campaignTitle) {
      return { ok: false, field: 'campaignTitle', message: 'عنوان الحملة طويل جدًا (الحد ' + LIMITS.campaignTitle + ' حرفًا).' };
    }
    if (ACTIVITY_TYPES.indexOf(activityType) === -1) {
      return { ok: false, field: 'campaignType', message: 'اختر نوع الحملة.' };
    }
    if (description.length < 10) {
      return { ok: false, field: 'campaignDescription', message: 'اكتب وصفًا مختصرًا للحملة (10 أحرف على الأقل).' };
    }
    if (description.length > LIMITS.campaignDescription) {
      return { ok: false, field: 'campaignDescription', message: 'وصف الحملة طويل جدًا (الحد ' + LIMITS.campaignDescription + ' حرفًا).' };
    }
    if (location.length > LIMITS.campaignLocation) {
      return { ok: false, field: 'campaignLocation', message: 'اسم المكان طويل جدًا.' };
    }
    if (date && !isValidDateString(date)) {
      return { ok: false, field: 'campaignDate', message: 'تاريخ الحملة غير صحيح.' };
    }
    if (data.campaigns.some((c) => c.schoolId === schoolId && c.status !== 'rejected' && normalize(c.title) === normalize(title))) {
      return { ok: false, field: 'campaignTitle', message: 'توجد حملة مسجلة بهذا العنوان لنفس المدرسة.' };
    }
    if (rawImages.length > LIMITS.campaignImages) {
      return { ok: false, field: 'campaignImages', message: 'الحد الأقصى ' + LIMITS.campaignImages + ' صور للحملة.' };
    }
    if (rawImages.some((img) => !isSafeImage(img))) {
      return { ok: false, field: 'campaignImages', message: 'إحدى الصور غير صالحة أو كبيرة جدًا.' };
    }
    if (!rawImages.length) {
      return { ok: false, field: 'campaignImages', message: 'أرفق صورة واحدة على الأقل من الحملة.' };
    }

    const item = {
      id: uid('cp'),
      schoolId: schoolId,
      title: title,
      activityType: activityType,
      description: description,
      location: location,
      date: date,
      participants: participants,
      images: rawImages.slice(),
      status: 'pending',
      pointsAwarded: 0,
      reviewNote: '',
      createdAt: new Date().toISOString()
    };
    data.campaigns.unshift(item);
    if (!persist()) {
      data.campaigns.shift();
      return { ok: false, field: 'campaignImages', message: 'مساحة التخزين في المتصفح ممتلئة. قلّل عدد الصور أو احذف حملات قديمة.' };
    }
    notify('campaign:added', item);
    return { ok: true, item: item };
  }

  function approveCampaign(id) {
    if (!hasAdminSession()) return requireAdmin();
    const item = campaignById(id);
    if (!item) return { ok: false, message: 'الحملة غير موجودة.' };
    if (item.status === 'approved') return { ok: false, message: 'الحملة معتمدة مسبقًا.' };
    item.status = 'approved';
    item.pointsAwarded = campaignPointsFor(item.activityType);
    item.reviewedAt = new Date().toISOString();
    notify('campaign:approved', item);
    return { ok: true, item: item };
  }

  function rejectCampaign(id) {
    if (!hasAdminSession()) return requireAdmin();
    const item = campaignById(id);
    if (!item) return { ok: false, message: 'الحملة غير موجودة.' };
    if (item.status === 'rejected') return { ok: false, message: 'الحملة مرفوضة مسبقًا.' };
    item.status = 'rejected';
    item.pointsAwarded = 0;
    item.reviewedAt = new Date().toISOString();
    notify('campaign:rejected', item);
    return { ok: true, item: item };
  }

  function removeCampaign(id) {
    if (!hasAdminSession()) return requireAdmin();
    const data = load();
    const before = data.campaigns.length;
    data.campaigns = data.campaigns.filter((c) => c.id !== id);
    if (data.campaigns.length === before) return { ok: false, message: 'الحملة غير موجودة.' };
    notify('campaign:removed', { id: id });
    return { ok: true };
  }

  /* --------------------- نسخ احتياطي واستيراد واستعادة --------------------- */
  function exportData() {
    const data = load();
    return JSON.stringify({
      app: 'مدرستي تتنافس',
      exportedAt: new Date().toISOString(),
      data: {
        version: data.version,
        organizer: data.organizer,
        schools: data.schools,
        challenges: data.challenges,
        participations: data.participations,
        campaigns: data.campaigns,
        accounts: data.accounts,
        pointsRules: data.pointsRules
      }
    }, null, 2);
  }

  function importData(text) {
    if (!hasAdminSession()) return requireAdmin();
    const rawText = String(text || '');
    if (rawText.length > 2500000) return { ok: false, message: 'الملف كبير جدًا.' };
    let parsed;
    try {
      parsed = JSON.parse(rawText);
    } catch (err) {
      return { ok: false, message: 'الملف ليس بصيغة JSON صحيحة.' };
    }
    const source = parsed && parsed.data ? parsed.data : parsed;
    if (!source || typeof source !== 'object' ||
        !Array.isArray(source.schools) || !Array.isArray(source.participations)) {
      return { ok: false, message: 'الملف لا يحتوي بيانات منصة صحيحة.' };
    }
    const clean = sanitize(source);
    if (!clean) return { ok: false, message: 'الملف لا يحتوي بيانات منصة صحيحة.' };
    const previous = db;
    db = clean;
    if (!persist()) {
      db = previous;
      return { ok: false, message: 'الملف أكبر من مساحة التخزين في المتصفح.' };
    }
    notify('data:imported', null);
    return { ok: true, message: 'تم استيراد البيانات بنجاح.' };
  }

  function reset() {
    if (!hasAdminSession()) return requireAdmin();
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
    ACTIVITY_TYPES: ACTIVITY_TYPES,
    CAMPAIGN_POINTS: CAMPAIGN_POINTS,
    campaignPointsFor: campaignPointsFor,
    STATUS_LABELS: STATUS_LABELS,
    LIMITS: LIMITS,
    MAX_ITEMS: MAX_ITEMS,
    ADMIN_PIN_MIN: ADMIN_PIN_MIN,
    ADMIN_PIN_NEW_MIN: ADMIN_PIN_NEW_MIN,
    ADMIN_PIN_MAX: ADMIN_PIN_MAX,
    verifyAdminPin: verifyAdminPin,
    pinLockRemaining: pinLockRemaining,
    hasAdminSession: hasAdminSession,
    clearAdminSession: clearAdminSession,
    changeAdminPin: changeAdminPin,
    PASSWORD_MIN: PASSWORD_MIN,
    schools: schools,
    schoolById: schoolById,
    challenges: challenges,
    challengeById: challengeById,
    participations: participations,
    participationById: participationById,
    byStatus: byStatus,
    pointsRules: pointsRules,
    campaigns: campaigns,
    campaignById: campaignById,
    approvedCampaigns: approvedCampaigns,
    organizer: organizer,
    schoolStats: schoolStats,
    leaderboard: leaderboard,
    stats: stats,
    trackCounts: trackCounts,
    upcoming: upcoming,
    isChallengeExpired: isChallengeExpired,
    findSchoolByName: findSchoolByName,
    addSchool: addSchool,
    addParticipation: addParticipation,
    approveParticipation: approveParticipation,
    rejectParticipation: rejectParticipation,
    removeParticipation: removeParticipation,
    addCampaign: addCampaign,
    approveCampaign: approveCampaign,
    rejectCampaign: rejectCampaign,
    removeCampaign: removeCampaign,
    accounts: accounts,
    accountById: accountById,
    accountByEmail: accountByEmail,
    accountLockRemaining: accountLockRemaining,
    currentAccount: currentAccount,
    accountSchool: accountSchool,
    registerAccount: registerAccount,
    loginAccount: loginAccount,
    logoutAccount: logoutAccount,
    updateAccountProfile: updateAccountProfile,
    approveAccount: approveAccount,
    rejectAccount: rejectAccount,
    refreshAccountCode: refreshAccountCode,
    removeAccount: removeAccount,
    schoolProfile: schoolProfile,
    latestCampaignImages: latestCampaignImages,
    exportData: exportData,
    importData: importData,
    reset: reset,
    subscribe: subscribe,
    normalize: normalize,
    normalizePhone: normalizePhone,
    isValidPhone: isValidPhone,
    isValidDateString: isValidDateString,
    formatDate: formatDate,
    daysLeft: daysLeft,
    daysLeftLabel: daysLeftLabel
  };
})();
