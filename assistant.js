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
    'ثقاف': ['ثقافه', 'ابداع', 'شعر', 'قصه', 'قصص', 'فن', 'فنون', 'رسم', 'تشكيلي']
  };

  /* ------------------- فهم اللهجة العامية ------------------- */
  // نطبّع الجملة أولًا عبر MT.normalize ثم نستبدل كلمات العامية
  // بمرادفاتها الفصحى حتى تعمل نفس أنماط المطابقة.
  function dialectWord(body) {
    return new RegExp('(^|\\s)(?:' + body + ')(?=\\s|$)', 'g');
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
      out = out.replace(dialectWord(COLLOQUIAL[i][0]), '$1 ' + COLLOQUIAL[i][1] + ' ');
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
    return null;
  }

  // كل مصطلح مع تعريفه، حتى يُجيب رفيق عن المصطلح المطلوب فقط.
  const TERMS = [
    ['قيد المراجعة', 'قيد المراجعة — مشاركة تنتظر قرار الإدارة.'],
    ['لوحة الترتيب', 'لوحة الترتيب — جدول المدارس مرتّب حسب النقاط.'],
    ['اعتماد', 'الاعتماد — موافقة الإدارة، وبعدها تُضاف النقاط.'],
    ['مشاركة', 'المشاركة — طلب تسجيل طالب في مسابقة تنافسية.'],
    ['متصدر', 'المتصدر — المدرسة الأعلى نقاطًا حاليًا.'],
    ['مسار', 'المسار — مجموعة مسابقات في مجال تنافسي واحد (4 مسارات).'],
    ['نقطة', 'النقطة — وحدة قياس نتيجة المدرسة.'],
    ['رفيق', 'رفيق — مساعد المنصة الذي يجيب عن أسئلتك.'],
    ['حملة تطوعية', 'الحملة التطوعية — نشاط تنفذه المدرسة (تشجير، نظافة، توعية) وترسل صوره ووصفه ليراجعه المشرف، وتحصل على نقاط عند اعتمادها.'],
    ['لوحة المشرف', 'لوحة المشرف — قسم خاص بالمشرف لمراجعة طلبات المشاركة والحملات التطوعية واعتمادها.']
  ];

  const GLOSSARY = 'مصطلحات المنصة:\n' + TERMS.map((row) => '• ' + row[1]).join('\n');

  const ABOUT_SITE = [
    '«مدرستي تتنافس» منصة إلكترونية لمدارس ساحل حضرموت.',
    '• تجمع المدارس والمسابقات في مكان واحد.',
    '• أربعة مسارات تنافسية: علمية، لغات، ابتكار وتقنية، ثقافة وإبداع.',
    '• لوحة ترتيب حسب النقاط، وتعتمد الإدارة كل مشاركة.',
    '• تسجيل إلكتروني بسيط، ثم اعتماد، ثم إضافة النقاط.',
    '• حملات تطوعية (تشجير وغيره): ترسل المدرسة صور الحملة ووصفها، ويراجعها المشرف، وتحصل على نقاط عند اعتمادها.',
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
    '    <input id="asstInput" type="text" autocomplete="off" maxlength="300" placeholder="اسألني عن المسابقات أو النقاط…" aria-label="سؤالك لرفيق" />',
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
    if (action.type === 'openLogin' && window.APP_UI) {
      window.APP_UI.openLogin(action.target || 'school');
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
    return list.map((c) => '• ' + c.title + ' (+' + c.points + ' نقطة)' +
      (MT.isChallengeExpired(c) ? ' — انتهى الموعد' : '')).join('\n');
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
        text: 'أهلًا بك! أنا رفيق، مساعد المنصة. اسأل عن أي شيء يخص المسابقات أو النقاط.'
      };
    }

    if (/(من انت|منو انت|مين انت|من هي|عرف نفسك|من رفيق)/.test(t)) {
      return {
        text: 'أنا رفيق، مساعد منصة «مدرستي تتنافس». أجيب عن أسئلتك في المسابقات والنقاط والترتيب.'
      };
    }

    if (/(عن الموقع|(ماذا|ما) (هو )?الموقع|معلومات|تفاصيل|اهداف الموقع|هدف الموقع|فائده الموقع|فوائد|مميزات|لماذا الموقع|سالفه|موضوع)/.test(t)) {
      return {
        text: ABOUT_SITE
      };
    }

    // كلمة «مصطلحات» تعطي القائمة، وكلمة واحدة تعطي تعريفها فقط.
    if (/(مصطلحات|قاموس)/.test(t)) {
      return { text: GLOSSARY };
    }
    const term = TERMS.find((row) => {
      const key = MT.normalize(row[0]);
      return new RegExp('(^|\\s)(?:ال)?' + key + '(?=\\s|$)').test(t);
    });
    if (term && /(معني|معنى|معناه|معناها|تعريف|يعني|ماذا يعني)/.test(t)) {
      return { text: term[1] };
    }
    if (/(معني|معنى|معناه|معناها|تعريف|ماذا يعني)/.test(t)) {
      return { text: 'أي مصطلح تقصد؟ اذكر الكلمة فقط.' };
    }

    if (/(ساعدني|مساعده|ماذا تفعل|ماذا تعرف|ماذا تقدر|ماذا تسوي|اوامر|قدرات|امكانيات)/.test(t)) {
      return {
        text: 'أقدر أساعدك في:\n• عدد المدارس والمسابقات والمشاركات المعتمدة\n• قائمة المتصدرين وترتيب المدارس (مثال: «أعلى 3 مدارس»)\n• مواعيد آخر موعد لكل مسابقة\n• شرح المسارات التنافسية الأربعة ونظام النقاط\n• الحملات التطوعية ونقاطها وكيف ترسل المدرسة حملتها\n• معنى المصطلحات (اعتماد، مشاركة، مسار…)\n• معلومات كاملة عن المنصة وأهدافها\n• تجهيز نموذج التسجيل لك\nاسألني بالعامية أو بالفصحى.'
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
      const lines = ['• النقاط: ' + st.points];
      if (/(مشاركات|مشاركه)/.test(t)) lines.push('• المشاركات المعتمدة: ' + st.approved);
      if (/(ترتيب|مركز|كم)/.test(t)) lines.push('• الترتيب: ' + (rank || '—') + ' من ' + board.length);
      return { text: school.name + ':\n' + lines.join('\n') };
    }

    if (/(نقاط|احتساب|نظام النقاط|كم نقطه)/.test(t) && !track && !/(متصدر|ترتيب|صدرين|افضل|احسن)/.test(t)) {
      const rules = MT.pointsRules().map((r) => '• ' + r.label + ': ' + (r.badge || ('+' + r.points))).join('\n');
      return {
        text: 'نظام النقاط:\n' + rules
      };
    }

    const asksBoard = /(متصدر|متصدره|متصدرين|صدرين|الصدرين|صداره|الاول|الاولي|الاوله|الاوائل|طليعه|المقدمه|مراكز|مركز|ترتيب|لوحه الترتيب|قائمه المدارس)/.test(t);
    const asksBest = /(افضل|احسن|اقوى|اعلي|اعلى)/.test(t) && /(مدرسه|مدرستين|مدرست|مدارس|نتائج|صف)/.test(t);
    if (asksBoard || asksBest) {
      if (!board.length) return { text: 'لا توجد مدارس مسجلة بعد.' };
      const wanted = topCount(t);
      const n = wanted || (/ترتيب|لوحه|قائمه|الاوائل|مراكز|مدارس|مدرسه|صدرين|اعلي|اعلى/.test(t) ? 3 : 1);
      if (n === 1) {
        const first = board[0];
        return { text: 'المتصدر: ' + first.school.name + ' — ' + first.points + ' نقطة (' + first.approved + ' مشاركة معتمدة).' };
      }
      const count = Math.min(n, board.length);
      const top = board.slice(0, count).map((row, index) => (index + 1) + '. ' + row.school.name + ' — ' + row.points + ' نقطة').join('\n');
      return { text: 'أعلى ' + count + ' مدارس بالنقاط:\n' + top };
    }

    if (/(معلقه|قيد المراجعه|بانتظار|اعتماد|اقرر|اراجع)/.test(t)) {
      const pending = MT.byStatus('pending');
      if (!pending.length) {
        return { text: 'ما فيه طلبات معلّقة الآن — كل المشاركات تمت مراجعتها ✅' };
      }
      const lines = pending.slice(0, 4).map((p) => {
        const s = MT.schoolById(p.schoolId);
        const c = MT.challengeById(p.challengeId);
        return '• ' + p.studentName + ' — ' + (c ? c.title : 'مسابقة') + ' (' + (s ? s.name : 'مدرسة') + ')';
      }).join('\n');
      return { text: 'عندك ' + pending.length + ' طلب بانتظار الاعتماد:\n' + lines };
    }

    if (/(كود|بروفايل|حساب مدرسه|تسجيل مدرسه|اسجل مدرسه|مدرسه جديده|دخول مدرسه|اضيف مدرسه|اضافه مدرسه|كيف اسجل مدرسه|انشاء حساب)/.test(t)) {
      return {
        text: 'تسجيل المدرسة صار بحساب خاص لمدير المدرسة:\n1. اضغط زر «تسجيل مدرسة / دخول» أعلى الموقع.\n2. اكتب اسم مدرستك كتابيًا (لا تختارها من قائمة)، واسم المسؤول، والبريد الإلكتروني، ورقم الواتساب، وكلمة المرور، ثم اضغط «موافق».\n3. يراجع المشرف الطلب، ويظهر لك كود دخول من 6 أرقام يرسله لك المشرف.\n4. أدخل البريد الإلكتروني والكود لتفتح «بروفايل المدرسة».\nمن البروفايل: تنشر الحملات التوعوية والتطوعية، وتشاهد نقاطك وتصنيفك بين المدارس. والبروفايل عام؛ يفتحه الزوار من الصفحة الرئيسية ويظهر فيه آخر الصور والإنجازات.',
        actions: [{ label: 'تسجيل مدرسة / دخول', type: 'openLogin', target: 'school' }]
      };
    }

    if (/(كيف|طريقه|اريد|ابغي|اين).*(سجل|تسجيل|اشترك|شارك)|^(سجل|تسجيل|اريد اسجل|اين اسجل)$/.test(t)) {
      return {
        text: 'تسجيل مشاركة الطالب في المسابقات التنافسية:\n1. اختر المدرسة والمسابقة\n2. اكتب اسم الطالب ورقم التواصل\n3. تراجع الإدارة الطلب (قيد المراجعة)\n4. عند الاعتماد تُضاف النقاط تلقائيًا للوحة الترتيب\nملاحظة: الحملات التطوعية ترسلها المدرسة من بروفايلها.'
      };
    }

    if (/(حمله تطوعيه|حملات تطوعيه|حملات|حمله|تشجير|تطوعي|تطوع)/.test(t) && !track) {
      const list = MT.approvedCampaigns();
      const lines = list.slice(0, 3).map((c) => {
        const s = MT.schoolById(c.schoolId);
        return '• ' + c.title + ' — ' + (s ? s.name : 'مدرسة');
      });
      let text = 'الحملات التوعوية والتطوعية: تنفّذ المدرسة حملة (تشجير، نظافة، توعية صحية، عمل تطوعي) وترسل صورها ووصفها من بروفايل المدرسة، ثم يراجعها المشرف قبل نشرها. عند اعتماد الحملة تحصل المدرسة على نقاط: التشجير 30، التوعية الصحية 25، النظافة 20، العمل التطوعي الآخر 15. وتظهر صورة الحملة في قسم «آخر صور الحملات» بالصفحة الرئيسية.';
      text += '\nعدد الحملات المنشورة: ' + list.length + (stats.campaignsPending ? '\nبانتظار المراجعة: ' + stats.campaignsPending : '');
      if (lines.length) text += '\nأحدث الحملات:\n' + lines.join('\n');
      text += '\nلإرسال حملة: سجّل دخول مدرستك (حساب المدير يُفتح بكود من المشرف)، ثم املأ نموذج الحملة من بروفايلك أو من قسم الحملات التطوعية.';
      return {
        text: text,
        actions: [{ label: 'الحملات التطوعية', type: 'go', target: '#campaigns' }]
      };
    }

    if (/(موعد|مواعيد|اخر يوم|ينتهي|تسليم| deadline|متى)/.test(t) && !/(نقاط)/.test(t)) {
      const next = MT.upcoming(3);
      if (!next.length) return { text: 'لا توجد مواعيد قادمة للمسابقات حاليًا.' };
      const lines = next.map((c) => '• ' + c.title + ' — ' + MT.formatDate(c.deadline) + ' (' + MT.daysLeftLabel(c.deadline) + ')').join('\n');
      return {
        text: 'أقرب المواعيد:\n' + lines
      };
    }

    if (/(مسارات|مجالات|اقسام|فروع|ما هي المسابقات|المسابقات)/.test(t) || track) {
      const counts = MT.trackCounts();
      if (track) {
        return { text: 'مسابقات ' + track + ':\n' + listChallenges(track) };
      }
      return {
        text: 'المسارات التنافسية الأربعة:\n' + counts.map((row) => '• ' + row.track + ' (' + row.count + ' مسابقة)').join('\n')
      };
    }

    if (/(كم|عدد)/.test(t)) {
      if (/(مدرسه|مدارس)/.test(t)) {
        return { text: 'عدد المدارس المسجلة: ' + stats.schools + ' مدرسة.' };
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
      return { text: 'العفو.' };
    }

    return {
      text: 'ما فهمت السؤال. اكتب الكلمة المهمة فقط: المتصدر، النقاط، المسارات، التسجيل، الاعتماد.'
    };
  }

  /* ------------------------------ إرسال السؤال ------------------------------ */
  function ask(text) {
    const clean = String(text || '').trim().slice(0, 300);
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
        actions: [{ label: 'لوحة المشرف', type: 'go', target: '#admin' }]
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
      return;
    }

    if (event.type === 'account:registered') {
      botReply({
        text: 'وصل طلب تسجيل مدرسة «' + event.payload.schoolName + '» ✅\nبانتظار مراجعة المشرف، وبعد الموافقة يُرسل لمدير المدرسة كود دخول من 6 أرقام.',
        actions: [{ label: 'لوحة المشرف', type: 'go', target: '#admin' }]
      }, 600);
      return;
    }

    if (event.type === 'account:approved') {
      const item = event.payload;
      botReply({
        text: 'تمت الموافقة على تسجيل مدرسة «' + item.schoolName + '» ✅\nكود الدخول: ' + item.code + ' — أرسله لمدير المدرسة ليدخل من «دخول المدرسة».',
        actions: [{ label: 'لوحة المشرف', type: 'go', target: '#admin' }]
      }, 500);
      return;
    }

    if (event.type === 'campaign:added') {
      const item = event.payload;
      const school = MT.schoolById(item.schoolId);
      botReply({
        text: 'استلمت حملة «' + item.title + '» من ' + (school ? school.name : 'المدرسة') +
          ' مع ' + item.images.length + ' صورة ✅\nالحملة الآن قيد المراجعة، وستظهر في المعرض وتُضاف نقاطها للمدرسة بعد اعتماد المشرف.',
        actions: [{ label: 'الحملات التطوعية', type: 'go', target: '#campaigns' }]
      }, 700);
      return;
    }

    if (event.type === 'campaign:approved') {
      const item = event.payload;
      const school = MT.schoolById(item.schoolId);
      botReply({
        text: 'اعتُمدت حملة «' + item.title + '» من ' + (school ? school.name : 'المدرسة') + ' ونُشرت في معرض الحملات 🌱' +
          (item.pointsAwarded ? ' وأُضيفت ' + item.pointsAwarded + ' نقطة إلى ' + (school ? school.name : 'المدرسة') + '.' : ''),
        actions: [{ label: 'معرض الحملات', type: 'go', target: '#campaigns' }]
      }, 500);
      return;
    }

    if (event.type === 'campaign:rejected') {
      const item = event.payload;
      botReply({
        text: 'رُفضت حملة «' + item.title + '» بدون إضافة نقاط. يمكن للمدرسة إرسال حملة جديدة بصور وبيانات أوضح.'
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
        '#latest': 'آخر صور الحملات',
        '#campaigns': 'قسم الحملات التطوعية',
        '#profile': 'بروفايل المدرسة',
        '#register': 'نموذج التسجيل',
        '#admin': 'لوحة المشرف'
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
