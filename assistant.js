/* =============================================================
   رفيق — المساعد التفاعلي الصغير للمنصة
   -------------------------------------------------------------
   يعمل داخل الصفحة بالكامل (بدون مفاتيح API) ويقرأ من طبقة
   البيانات MT، فيجيب عن المسابقات والنقاط والترتيب، ويتفاعل مع
   أزرار الموقع: يفتح الأقسام، يفلتر المسارات، ويجهّز نموذج التسجيل.
   ============================================================= */
(function () {
  'use strict';

  if (!window.MT) return;

  const el = (id) => document.getElementById(id);

  const CHIPS = [
    'منو المتصدر؟',
    'أعلى 3 مدارس',
    'وش معنى الاعتماد؟',
    'معلومات عن الموقع',
    'كيف أسجل؟'
  ];

  const TRACK_HINTS = {
    'علم': ['علم', 'علوم', 'رياضيات', 'فيزياء', 'اولمبياد', 'كيمياء', 'احياء'],
    'لغات': ['لغه', 'لغات', 'عربي', 'عربيه', 'انجليزي', 'انجليزيه', 'خطابه', 'spelling', 'تهجئه'],
    'تقن': ['ابتكار', 'تقني', 'تقنيه', 'روبوت', 'هاكاثون', 'برمجه', 'تكنولوجيا', 'ذكاء'],
    'ثقاف': ['ثقافه', 'ابداع', 'شعر', 'قصه', 'قصص', 'فن', 'فنون', 'رسم', 'تشكيلي'],
    'مجتمع': ['مجتمع', 'مجتمعيه', 'مبادره', 'مبادرات', 'تشجير', 'توعيه', 'صحيه']
  };

  /* ------------------- فهم اللهجة العامية ------------------- */
  // نطبّع الجملة أولًا عبر MT.normalize ثم نستبدل كلمات العامية
  // بمرادفاتها الفصحى حتى تعمل نفس أنماط المطابقة.
  function dialectWord(body) {
    return new RegExp('(?<![\\u0621-\\u064A])(' + body + ')(?![\\u0621-\\u064A])', 'g');
  }

  const COLLOQUIAL = [
    ['وشو|وش|ايش|ايشه|شو|شنو', 'ماذا'],
    ['منو|مين', 'من'],
    ['عطني|عطيني|عطوني|اعطيني', 'اعطني'],
    ['ابغي|ابغا|ابغى|ابغيت|بغيت|ابي|ابيه|ودي|حاب|ارغب', 'اريد'],
    ['تكفي|تكفون|لو سمحت|لو تكرمت', 'من فضلك'],
    ['وين', 'اين'],
    ['ليش', 'لماذا'],
    ['شلون|كيفاش', 'كيف'],
    ['جم|كمن', 'كم'],
    ['خبرني|قولي|علمني|عرفني|وضح لي|وضحلي', 'اخبرني'],
    ['زين|حلو|تمام|كويس', 'جيد']
  ];

  function expandDialect(norm) {
    let out = norm;
    for (let i = 0; i < COLLOQUIAL.length; i += 1) {
      out = out.replace(dialectWord(COLLOQUIAL[i][0]), ' ' + COLLOQUIAL[i][1] + ' ');
    }
    return out.replace(/\s+/g, ' ').trim();
  }

  // عدد المدارس المطلوب عرضها في قائمة المتصدرين (صدرين = 2).
  function topCount(t) {
    // أي رقم يكتبه المستخدم يُستخدم مباشرة (من 1 إلى 10).
    const digits = t.match(/\d+/);
    if (digits) return Math.min(10, Math.max(1, parseInt(digits[0], 10)));
    if (/(صدرين|الصدرين|اثنين|ثنتين|اثنتين|مدرستين|2)/.test(t)) return 2;
    if (/(ثلاث|ثلاثه|ثلاثة|مدارس ثلاث)/.test(t)) return 3;
    if (/(اربع|اربعه|اربعة)/.test(t)) return 4;
    if (/(خمس|خمسه|خمسة)/.test(t)) return 5;
    if (/(عشر|عشره|عشرة)/.test(t)) return 10;
    return 3;
  }

  const GLOSSARY = [
    '• المسار — مجموعة مسابقات في مجال واحد (5 مسارات).',
    '• المشاركة — طلب تسجيل طالب في مسابقة.',
    '• قيد المراجعة — مشاركة تنتظر قرار الإدارة.',
    '• الاعتماد — موافقة الإدارة، وبعدها تُضاف النقاط.',
    '• النقطة — وحدة قياس نتيجة المدرسة.',
    '• المتصدر — المدرسة الأعلى نقاطًا حاليًا (الترتيب بالنقاط فقط).',
    '• لوحة الترتيب — جدول المدارس مرتّب حسب النقاط.',
    '• رفيق — المساعد الذكي الذي يجيب عن أسئلتك.'
  ].join('\n');

  const ABOUT_SITE = [
    '«مدرستي تتنافس» منصة إلكترونية لمدارس ساحل حضرموت.',
    '• تجمع المدارس والمسابقات في مكان واحد.',
    '• خمسة مسارات: علمية، لغات، ابتكار وتقنية، ثقافة وإبداع، مبادرات مجتمعية.',
    '• لوحة ترتيب حسب النقاط، وتعتمد الإدارة كل مشاركة.',
    '• تسجيل إلكتروني بسيط، ثم اعتماد، ثم إضافة النقاط.',
    '• مساعد ذكي «رفيق» يجيب بالعامية أو بالفصحى.',
    'الهدف: تحفيز التنافس الأكاديمي وتوثيق الإنجازات.'
  ].join('\n');

  let panelOpen = false;
  let unread = 0;

  /* ------------------------------ بناء الواجهة ------------------------------ */
  const root = document.createElement('div');
  root.className = 'assistant';
  root.innerHTML = [
    '<div class="assistant-panel" id="asstPanel" hidden role="dialog" aria-label="مساعد المنصة رفيق">',
    '  <div class="asst-head">',
    '    <div class="asst-avatar" aria-hidden="true">ر</div>',
    '    <div>',
    '      <strong>رفيق</strong>',
    '      <span class="asst-online">مساعد المنصة • متاح</span>',
    '    </div>',
    '    <button class="asst-close" type="button" id="asstClose" aria-label="إغلاق المساعد">×</button>',
    '  </div>',
    '  <div class="asst-body" id="asstBody" aria-live="polite"></div>',
    '  <div class="asst-chips" id="asstChips"></div>',
    '  <form class="asst-form" id="asstForm">',
    '    <input id="asstInput" type="text" autocomplete="off" placeholder="اسألني عن المسابقات أو النقاط…" aria-label="سؤالك لرفيق" />',
    '    <button type="submit">إرسال</button>',
    '  </form>',
    '</div>',
    '<button class="assistant-launch" type="button" id="asstLaunch" aria-expanded="false" aria-controls="asstPanel">',
    '  <svg viewBox="0 0 24 24" fill="none" aria-hidden="true">',
    '    <path d="M12 3C7 3 3 6.6 3 11c0 2.5 1.3 4.7 3.4 6.2V21l3.2-1.7c.8.2 1.6.3 2.4.3 5 0 9-3.6 9-8S17 3 12 3Z" fill="#f59e0b"/>',
    '    <circle cx="8.6" cy="11" r="1.2" fill="#0f294a"/>',
    '    <circle cx="12" cy="11" r="1.2" fill="#0f294a"/>',
    '    <circle cx="15.4" cy="11" r="1.2" fill="#0f294a"/>',
    '  </svg>',
    '  <span class="asst-launch-text">اسأل رفيق</span>',
    '  <span class="assistant-badge" id="asstBadge">0</span>',
    '</button>'
  ].join('');
  document.body.appendChild(root);

  const panel = el('asstPanel');
  const body = el('asstBody');
  const badge = el('asstBadge');
  const launch = el('asstLaunch');

  /* -------------------------------- رسائل -------------------------------- */
  function addMessage(kind, text) {
    const node = document.createElement('div');
    node.className = 'asst-msg ' + kind;
    node.textContent = text;
    body.appendChild(node);
    body.scrollTop = body.scrollHeight;
    return node;
  }

  function addActions(actions) {
    if (!actions || !actions.length) return;
    const wrap = document.createElement('div');
    wrap.className = 'asst-actions';
    actions.forEach((action) => {
      const button = document.createElement('button');
      button.type = 'button';
      button.className = 'asst-action';
      button.textContent = action.label;
      button.addEventListener('click', () => runAction(action));
      wrap.appendChild(button);
    });
    body.appendChild(wrap);
    body.scrollTop = body.scrollHeight;
  }

  function typing() {
    const node = document.createElement('div');
    node.className = 'asst-typing';
    node.innerHTML = '<i></i><i></i><i></i>';
    body.appendChild(node);
    body.scrollTop = body.scrollHeight;
    return node;
  }

  function botReply(reply, delay) {
    const wait = typeof delay === 'number' ? delay : 240;
    const dots = typing();
    setTimeout(() => {
      dots.remove();
      addMessage('bot', reply.text);
      addActions(reply.actions);
      if (!panelOpen) {
        unread += 1;
        badge.textContent = unread > 9 ? '9+' : String(unread);
        badge.classList.add('show');
      }
    }, wait);
  }

  /* ------------------------------- الأوامر ------------------------------- */
  function runAction(action) {
    if (!action) return;
    if (action.type === 'go' && action.target) {
      const node = document.querySelector(action.target);
      if (node) {
        node.scrollIntoView({ behavior: 'smooth', block: 'start' });
        if (window.APP_UI) window.APP_UI.flash(action.target);
      }
      return;
    }
    if (action.type === 'filter' && window.APP_UI) {
      window.APP_UI.setTrack(action.track);
      const node = document.getElementById('competitions');
      if (node) node.scrollIntoView({ behavior: 'smooth', block: 'start' });
      return;
    }
    if (action.type === 'preset' && window.APP_UI) {
      window.APP_UI.presetRegistration(action.challengeId);
    }
  }

  /* ------------------------------ محرك الإجابات ------------------------------ */
  function pickTrack(text) {
    const norm = MT.normalize(text);
    for (let i = 0; i < MT.TRACKS.length; i += 1) {
      const track = MT.TRACKS[i];
      const trackNorm = MT.normalize(track);
      if (norm.indexOf(trackNorm) !== -1) return track;
      const hints = TRACK_HINTS[trackNorm.slice(0, 4)] || [];
      for (let h = 0; h < hints.length; h += 1) {
        if (norm.indexOf(hints[h]) !== -1) return track;
      }
    }
    return null;
  }

  function listChallenges(track) {
    const list = track
      ? MT.challenges().filter((c) => c.track === track)
      : MT.challenges();
    return list.map((c) => '• ' + c.title + ' (+' + c.points + ' نقطة)').join('\n');
  }

  function answer(rawText) {
    const text = String(rawText || '').trim();
    const t = expandDialect(MT.normalize(text));
    const stats = MT.stats();
    const board = MT.leaderboard();
    const track = pickTrack(text);

    if (!t) {
      return { text: 'اكتب سؤالك، مثل: «كم مدرسة مشاركة؟» أو «من المتصدر؟».' };
    }

    if (/(اهلا|مرحبا|هلا|السلام عليكم|صباح الخير|مساء الخير|hi|hello)/.test(t)) {
      return {
        text: 'أهلًا بك! أنا رفيق، مساعد منصة «مدرستي تتنافس».\nأقدر أشرح لك المسارات والنقاط، وأعرض الترتيب، وأجهّز لك نموذج التسجيل.',
        actions: [{ label: 'المسارات', type: 'go', target: '#competitions' }, { label: 'التسجيل', type: 'go', target: '#register' }]
      };
    }

    if (/(من انت|منو انت|مين انت|من هي|عرف نفسك|من رفيق)/.test(t)) {
      return {
        text: 'أنا رفيق، مساعد منصة «مدرستي تتنافس».\nأجيب بالعامية أو بالفصحى عن المدارس والمسابقات والنقاط والترتيب، وأفتح لك الأقسام وأجهّز نموذج التسجيل.'
      };
    }

    if (/(عن الموقع|(ماذا|ما) (هو )?الموقع|معلومات|تفاصيل|اهداف الموقع|هدف الموقع|فائده الموقع|فوائد|مميزات|لماذا الموقع|سالفه|موضوع)/.test(t)) {
      return {
        text: ABOUT_SITE,
        actions: [
          { label: 'المسارات', type: 'go', target: '#competitions' },
          { label: 'لوحة الترتيب', type: 'go', target: '#leaderboard' }
        ]
      };
    }

    if (/(مصطلح|مصطلحات|قاموس|معني|معنى|تعريف|ماذا يعني|يعني|معناها)/.test(t)) {
      return {
        text: 'مصطلحات المنصة:\n' + GLOSSARY,
        actions: [{ label: 'لوحة الترتيب', type: 'go', target: '#leaderboard' }]
      };
    }

    if (/(ساعدني|مساعده|ماذا تفعل|ماذا تعرف|ماذا تقدر|ماذا تسوي|اوامر|قدرات|امكانيات)/.test(t)) {
      return {
        text: 'أقدر أساعدك في:\n• عدد المدارس والمسابقات والمشاركات المعتمدة\n• قائمة المتصدرين وترتيب المدارس (مثال: «أعلى 3 مدارس»)\n• مواعيد آخر موعد لكل مسابقة\n• شرح المسارات الخمسة ونظام النقاط\n• معنى المصطلحات (اعتماد، مشاركة، مسار…)\n• معلومات كاملة عن المنصة وأهدافها\n• تجهيز نموذج التسجيل لك\nاسألني بالعامية أو بالفصحى.',
        actions: [{ label: 'من المتصدر؟', type: 'go', target: '#leaderboard' }]
      };
    }

    // نقاط مدرسة محددة
    const school = MT.schools().find((s) => {
      const fullName = MT.normalize(s.name);
      if (t.indexOf(fullName) !== -1) return true;
      if (t.indexOf('مدرسه') === -1) return false;
      const words = fullName.split(' ').filter((w) => w.length > 3 && w !== 'مدرسه' && w !== 'ثانويه');
      return words.some((w) => t.indexOf(w) !== -1);
    });
    if (school && /(نقاط|كم|ترتيب|مشاركات|نتيجه)/.test(t)) {
      const st = MT.schoolStats(school.id);
      const rank = board.findIndex((row) => row.school.id === school.id) + 1;
      return {
        text: school.name + ':\n• النقاط: ' + st.points + '\n• المشاركات المعتمدة: ' + st.approved + '\n• الترتيب الحالي: ' + (rank || '—') + ' من ' + board.length,
        actions: [{ label: 'لوحة الترتيب', type: 'go', target: '#leaderboard' }]
      };
    }

    if (/(نقاط|احتساب|نظام النقاط|كم نقطه)/.test(t) && !track && !/(متصدر|ترتيب|صدرين|افضل|احسن)/.test(t)) {
      const rules = MT.pointsRules().map((r) => '• ' + r.label + ': +' + r.points).join('\n');
      return {
        text: 'نظام النقاط:\n' + rules + '\nوتُضاف نقاط المسابقة نفسها عند اعتماد المشاركة.',
        actions: [{ label: 'قسم النقاط', type: 'go', target: '#leaderboard' }]
      };
    }

    const asksBoard = /(متصدر|متصدره|متصدرين|صدرين|الصدرين|صداره|الاول|الاولي|الاوله|الاوائل|طليعه|المقدمه|مراكز|مركز|ترتيب|لوحه الترتيب|قائمه المدارس)/.test(t);
    const asksBest = /(افضل|احسن|اقوى|اعلي|اعلى)/.test(t) && /(مدرسه|مدرستين|مدرست|مدارس|نتائج|صف)/.test(t);
    if (asksBoard || asksBest) {
      if (!board.length) return { text: 'لا توجد مدارس مسجلة بعد.' };
      const n = topCount(t);
      const top = board.slice(0, n).map((row, index) => (index + 1) + '. ' + row.school.name + ' — ' + row.points + ' نقطة (' + row.approved + ' مشاركة معتمدة)').join('\n');
      return {
        text: 'أعلى ' + n + ' مدارس بالنقاط حاليًا:\n' + top + '\nالترتيب حسب النقاط فقط، وكل مدرسة تقدر تتقدم في أي وقت.',
        actions: [{ label: 'لوحة الترتيب كاملة', type: 'go', target: '#leaderboard' }]
      };
    }

    if (/(معلقه|قيد المراجعه|بانتظار|اعتماد|اقرر|اراجع)/.test(t)) {
      const pending = MT.byStatus('pending');
      if (!pending.length) {
        return {
          text: 'ما فيه طلبات معلّقة الآن — كل المشاركات تمت مراجعتها ✅',
          actions: [{ label: 'إدارة النتائج', type: 'go', target: '#admin' }]
        };
      }
      const lines = pending.slice(0, 4).map((p) => {
        const s = MT.schoolById(p.schoolId);
        const c = MT.challengeById(p.challengeId);
        return '• ' + p.studentName + ' — ' + (c ? c.title : 'مسابقة') + ' (' + (s ? s.name : 'مدرسة') + ')';
      }).join('\n');
      return {
        text: 'عندك ' + pending.length + ' طلب بانتظار الاعتماد:\n' + lines,
        actions: [{ label: 'افتح إدارة النتائج', type: 'go', target: '#admin' }]
      };
    }

    if (/(كيف|طريقه|اريد|ابغي|اين).*(سجل|تسجيل|اشترك|شارك)|^(سجل|تسجيل|اريد اسجل|اين اسجل)$/.test(t)) {
      return {
        text: 'التسجيل بسيط:\n1. اختر المدرسة والمسابقة\n2. اكتب اسم الطالب ورقم التواصل\n3. تراجع الإدارة الطلب (قيد المراجعة)\n4. عند الاعتماد تُضاف النقاط تلقائيًا للوحة الترتيب',
        actions: [{ label: 'افتح نموذج التسجيل', type: 'go', target: '#register' }]
      };
    }

    if (/(اضيف|اضافه|اسجل مدرسه|مدرسه جديده)/.test(t)) {
      return {
        text: 'لإضافة مدرسة: انزل إلى قسم «المدارس والإنجازات» واملأ نموذج «إضافة مدرسة جديدة» (الاسم، المدينة، مسؤول التواصل، الهاتف). تظهر مباشرة في لوحة الترتيب وفي نموذج التسجيل.',
        actions: [{ label: 'إضافة مدرسة', type: 'go', target: '#schools' }]
      };
    }

    if (/(موعد|مواعيد|اخر يوم|ينتهي|تسليم| deadline|متى)/.test(t) && !/(نقاط)/.test(t)) {
      const next = MT.upcoming(3);
      const lines = next.map((c) => '• ' + c.title + ' — ' + MT.formatDate(c.deadline) + ' (' + MT.daysLeftLabel(c.deadline) + ')').join('\n');
      return {
        text: 'أقرب المواعيد:\n' + lines,
        actions: [{ label: 'كل المسابقات', type: 'go', target: '#competitions' }]
      };
    }

    if (/(مسارات|مجالات|اقسام|فروع|ما هي المسابقات|المسابقات)/.test(t) || track) {
      const counts = MT.trackCounts();
      if (track) {
        return {
          text: 'مسابقات ' + track + ':\n' + listChallenges(track),
          actions: [
            { label: 'اعرضها في الصفحة', type: 'filter', track: track },
            { label: 'سجّل فيها', type: 'go', target: '#register' }
          ]
        };
      }
      return {
        text: 'المسارات الخمسة:\n' + counts.map((row) => '• ' + row.track + ' (' + row.count + ' مسابقة)').join('\n'),
        actions: [{ label: 'تصفح المسابقات', type: 'go', target: '#competitions' }]
      };
    }

    if (/(كم|عدد)/.test(t)) {
      if (/(مدرسه|مدارس)/.test(t)) {
        return { text: 'عدد المدارس المسجلة: ' + stats.schools + ' مدرسة.', actions: [{ label: 'قائمة المدارس', type: 'go', target: '#schools' }] };
      }
      if (/(مشاركه|مشاركات|طالب|طلاب)/.test(t)) {
        return { text: 'المشاركات المعتمدة: ' + stats.approved + '\nبانتظار المراجعة: ' + stats.pending + '\nالإجمالي: ' + stats.totalParticipations };
      }
      if (/(مسابقه|مسابقات)/.test(t)) {
        return { text: 'عدد المسابقات: ' + stats.challenges + ' مسابقة موزعة على ' + MT.TRACKS.length + ' مسارات.' };
      }
      return { text: 'حاليًا: ' + stats.schools + ' مدرسة، ' + stats.challenges + ' مسابقة، و' + stats.approved + ' مشاركة معتمدة.' };
    }

    if (/(من هو|من صاحب|من اسس|صاحب|مؤسس|اعداد|مسؤول|تواصل|رقم|واتساب|هاتف|جوال)/.test(t)) {
      const org = MT.organizer();
      return {
        text: 'المبادرة من إعداد وتأسيس: ' + org.name + '\nالنطاق: ' + org.scope + '\nللتواصل عبر واتساب: ' + org.whatsapp
      };
    }

    if (/(شكرا|مشكور|جزاك|يعطيك)/.test(t)) {
      return { text: 'العفو! أنا هنا إن احتجت أي معلومة عن المسابقات أو النقاط.' };
    }

    return {
      text: 'ما فهمت سؤالك تمامًا 🤔\nاكتب كلمة واحدة تكفي، مثل:\n• المتصدر\n• أعلى 3 مدارس\n• معنى الاعتماد\n• كم مدرسة مشاركة؟\n• كيف أسجل؟',
      actions: [
        { label: 'من المتصدر؟', type: 'go', target: '#leaderboard' },
        { label: 'كيف أسجل؟', type: 'go', target: '#register' }
      ]
    };
  }

  /* ------------------------------ إرسال السؤال ------------------------------ */
  function ask(text) {
    const clean = String(text || '').trim();
    if (!clean) return;
    addMessage('user', clean);
    botReply(answer(clean));
  }

  /* ---------------------------- تفاعل مع أزرار الموقع ---------------------------- */
  MT.subscribe((event) => {
    if (!event) return;

    if (event.type === 'participation:added') {
      const item = event.payload;
      const school = MT.schoolById(item.schoolId);
      const challenge = MT.challengeById(item.challengeId);
      botReply({
        text: 'استلمت مشاركة «' + item.studentName + '» في ' + (challenge ? challenge.title : 'مسابقة') +
          ' من ' + (school ? school.name : 'المدرسة') + ' ✅\nالطلب الآن قيد المراجعة، وستُضاف النقاط بعد الاعتماد.',
        actions: [{ label: 'إدارة النتائج', type: 'go', target: '#admin' }]
      }, 700);
      return;
    }

    if (event.type === 'participation:approved') {
      const item = event.payload;
      const school = MT.schoolById(item.schoolId);
      const top = MT.leaderboard()[0];
      botReply({
        text: 'اعتُمدت مشاركة «' + item.studentName + '» وأُضيفت ' + item.pointsAwarded + ' نقطة إلى ' +
          (school ? school.name : 'المدرسة') + ' 🎉' +
          (top ? '\nالمتصدر الآن: ' + top.school.name + ' بـ ' + top.points + ' نقطة.' : ''),
        actions: [{ label: 'لوحة الترتيب', type: 'go', target: '#leaderboard' }]
      }, 500);
      return;
    }

    if (event.type === 'participation:rejected') {
      const item = event.payload;
      const school = MT.schoolById(item.schoolId);
      botReply({
        text: 'رُفض طلب «' + item.studentName + '» من ' + (school ? school.name : 'المدرسة') + ' بدون إضافة نقاط. يمكن إعادة التسجيل بعد تصحيح البيانات.'
      }, 500);
      return;
    }

    if (event.type === 'school:added') {
      botReply({
        text: 'أُضيفت مدرسة «' + event.payload.name + '» إلى المنصة — صار عندنا ' + MT.schools().length + ' مدرسة.',
        actions: [{ label: 'قائمة المدارس', type: 'go', target: '#schools' }]
      }, 500);
    }
  });

  document.addEventListener('mt:ui', (event) => {
    const detail = event.detail || {};

    if (detail.type === 'preset') {
      const challenge = MT.challengeById(detail.challengeId);
      if (challenge) {
        botReply({
          text: 'جهّزت لك نموذج التسجيل على «' + challenge.title + '». أكمل اسم الطالب ورقم التواصل ثم أرسل الطلب.',
          actions: []
        }, 500);
      }
      return;
    }

    // ردود خفيفة فقط عندما يكون المساعد مفتوحًا
    if (!panelOpen) return;

    if (detail.type === 'filter') {
      botReply({ text: detail.track === 'الكل' ? 'عرضت كل المسابقات (' + detail.count + ').' : 'عرضت ' + detail.count + ' مسابقة في «' + detail.track + '».' }, 260);
      return;
    }

    if (detail.type === 'navigate') {
      const labels = {
        '#competitions': 'قسم المسابقات',
        '#leaderboard': 'لوحة الترتيب',
        '#schools': 'قسم المدارس',
        '#register': 'نموذج التسجيل',
        '#admin': 'إدارة النتائج'
      };
      if (labels[detail.target]) {
        botReply({ text: 'أخذتك إلى ' + labels[detail.target] + ' — تحتاج أي توضيح عنه؟' }, 260);
      }
    }
  });

  /* -------------------------------- الأحداث -------------------------------- */
  function setOpen(open) {
    panelOpen = open;
    panel.hidden = !open;
    launch.setAttribute('aria-expanded', open ? 'true' : 'false');
    if (open) {
      unread = 0;
      badge.classList.remove('show');
      setTimeout(() => el('asstInput').focus({ preventScroll: true }), 80);
      body.scrollTop = body.scrollHeight;
    }
  }

  launch.addEventListener('click', () => setOpen(!panelOpen));
  el('asstClose').addEventListener('click', () => setOpen(false));

  el('asstForm').addEventListener('submit', (event) => {
    event.preventDefault();
    const input = el('asstInput');
    const value = input.value;
    input.value = '';
    ask(value);
  });

  el('asstChips').innerHTML = CHIPS.map((chip) => (
    '<button class="asst-chip" type="button">' + chip + '</button>'
  )).join('');

  el('asstChips').addEventListener('click', (event) => {
    const chip = event.target.closest('.asst-chip');
    if (chip) ask(chip.textContent);
  });

  document.addEventListener('keydown', (event) => {
    if (event.key === 'Escape' && panelOpen) setOpen(false);
  });
  /* --------------------- واجهة صغيرة للروبوت «رفيق» --------------------- */
  window.ASST = {
    open: function () { setOpen(true); },
    close: function () { setOpen(false); },
    isOpen: function () { return panelOpen; },
    ask: function (text) { setOpen(true); ask(text); }
  };
  // رسالة الترحيب
  addMessage('bot', 'أهلًا! أنا رفيق، مساعد منصة «مدرستي تتنافس».\nاسألني بالعامية أو بالفصحى عن المسابقات والنقاط والترتيب والمصطلحات، وأقدر أفتح لك الأقسام وأجهّز نموذج التسجيل.\nجرّب: «منو المتصدر؟» أو «أعلى 3 مدارس».');
})();
