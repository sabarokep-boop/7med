/* =============================================================
   مدرستي تتنافس — الوضع الليلي + روبوت «رفيق» المعلّق
   -------------------------------------------------------------
   1) زر في الهيدر يبدّل بين الوضع الليلي (الأسود، الافتراضي)
      والوضع النهاري، مع حفظ الاختيار في localStorage.
   2) روبوت صغير ينزل من أعلى الصفحة بحبل عند الضغط على المقبض،
      ويتفاعل مع الزائر بكلمات وجُمل عشوائية من بيانات الموقع.
   ============================================================= */
(function () {
  'use strict';

  const root = document.documentElement;
  const THEME_KEY = 'mt_theme';
  const reduceMotion = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  /* ========================= 1) الوضع الليلي / النهاري ========================= */
  function isLight() {
    return root.getAttribute('data-theme') === 'light';
  }

  function applyTheme(light) {
    if (light) root.setAttribute('data-theme', 'light');
    else root.removeAttribute('data-theme');
    try {
      localStorage.setItem(THEME_KEY, light ? 'light' : 'night');
    } catch (err) { /* الوضع الخاص قد يمنع التخزين */ }
  }

  // مطابقة الواجهة للحالة المحفوظة (النهاري يُطبَّق أصلاً من سكربت الهيدر)
  const navBox = document.querySelector('header .nav-container');
  if (navBox) {
    const toggle = document.createElement('button');
    toggle.type = 'button';
    toggle.className = 'theme-toggle';
    toggle.setAttribute('aria-label', 'تبديل وضع ألوان الموقع');
    toggle.innerHTML = '<span class="tt-icon" aria-hidden="true">☀️</span><span class="tt-label">نهاري</span>';
    navBox.appendChild(toggle);

    const sync = () => {
      const light = isLight();
      toggle.innerHTML = light
        ? '<span class="tt-icon" aria-hidden="true">🌙</span><span class="tt-label">ليلي</span>'
        : '<span class="tt-icon" aria-hidden="true">☀️</span><span class="tt-label">نهاري</span>';
      toggle.setAttribute('aria-pressed', light ? 'true' : 'false');
      toggle.title = light ? 'العودة إلى الوضع الليلي' : 'التحويل إلى الوضع النهاري';
    };

    toggle.addEventListener('click', () => {
      applyTheme(!isLight());
      sync();
    });

    sync();
  }

  /* ============================== 2) روبوت «رفيق» ============================== */
  const ROBOT_SVG = [
    '<svg viewBox="0 0 64 64" width="46" height="46" fill="none" aria-hidden="true">',
    '<line x1="32" y1="5" x2="32" y2="12" stroke="#a5f3fc" stroke-width="2.6" stroke-linecap="round"/>',
    '<circle cx="32" cy="5" r="3" fill="#fbbf24"/>',
    '<rect x="10" y="12" width="44" height="35" rx="13" fill="#111a33" stroke="#c4b5fd" stroke-width="2"/>',
    '<circle class="rb-eye" cx="23.5" cy="28" r="5.2" fill="#22d3ee"/>',
    '<circle class="rb-eye" cx="40.5" cy="28" r="5.2" fill="#22d3ee"/>',
    '<path d="M24 37.5 Q32 43 40 37.5" stroke="#c4b5fd" stroke-width="2.4" stroke-linecap="round"/>',
    '<rect x="17" y="48" width="30" height="7" rx="3.5" fill="#7c3aed" opacity="0.85"/>',
    '</svg>'
  ].join('');

  const dock = document.createElement('div');
  dock.className = 'robot-dock';
  dock.innerHTML = [
    '<button class="robot-handle" id="robotHandle" type="button" aria-expanded="false" aria-controls="robotStage">',
    '  <span class="rh-ico" aria-hidden="true">▼</span>',
    '  <span class="rh-txt">رفيق</span>',
    '</button>',
    '<div class="robot-stage" id="robotStage">',
    '  <span class="robot-rope" aria-hidden="true"></span>',
    '  <div class="robot-hang">',
    '    <button class="robot-bot" id="robotBot" type="button" aria-label="اضغط على الروبوت رفيق لتسمع كلمة">' + ROBOT_SVG + '</button>',
    '    <div class="robot-say" id="robotSay" role="status" aria-live="polite">',
    '      <span class="rs-text" id="robotSayText"></span>',
    '      <button class="rs-open" id="robotOpen" type="button">اسألني 💬</button>',
    '    </div>',
    '  </div>',
    '</div>'
  ].join('');
  document.body.appendChild(dock);

  const handle = document.getElementById('robotHandle');
  const bot = document.getElementById('robotBot');
  const sayText = document.getElementById('robotSayText');
  const openBtn = document.getElementById('robotOpen');

  const WORDS = [
    'رائع!', 'بطل 💪', 'ممتاز', 'تحدٍّ جديد', 'نقاط +', 'الترتيب', 'شارك الآن',
    'أبدع', 'مسار', 'هدف', 'علوم', 'لغات', 'تقنية', 'ثقافة', 'مجتمع',
    '🏆', '🚀', '✨', '🤖', '📚', '💡'
  ];

  const TIPS = [
    'اضغط عليّ مرة أخرى… أقول كلمة جديدة 🎲',
    'أنا رفيق، أنزل وأرتفع متى شئت!',
    'خمسة مسارات تنتظرك، اختر مسارك.',
    'اعرف ترتيب مدرستك في لوحة الترتيب 👀',
    'كل نقطة تصنع فرقًا في الترتيب!',
    'سجّل مشاركتك وخلّ مدرستك تتصدّر 🚀',
    'اسألني عن المواعيد أو نظام النقاط.',
    'هل تعلم؟ الاعتماد وحده يضيف النقاط.',
    'تحدٍّ صغير: ما أقرب مسابقة؟',
    'بالعِلم نتنافس، وبالمعرفة نرتقي ✨'
  ];

  const FACTS = [];
  try {
    if (window.MT) {
      const top = MT.leaderboard()[0];
      if (top) FACTS.push('المتصدر: ' + top.school.name + ' بـ ' + top.points + ' نقطة 🏆');
      const next = MT.upcoming(1)[0];
      if (next) FACTS.push('أقرب موعد: ' + next.title + ' — ' + MT.formatDate(next.deadline));
      FACTS.push(MT.schools().length + ' مدرسة في ' + MT.challenges().length + ' مسابقة');
      FACTS.push('المشاركات المعتمدة: ' + MT.stats().approved + ' ✅');
    }
  } catch (err) { /* البيانات غير جاهزة */ }

  let isOpen = false;
  let loopTimer = null;
  let hideTimer = null;

  const pick = (list) => list[Math.floor(Math.random() * list.length)];
  const randomPhrase = () => pick(Math.random() < 0.45 ? FACTS.concat(TIPS) : TIPS);

  function say(text) {
    if (!text) return;
    sayText.textContent = text;
    dock.classList.add('speaking');
    window.clearTimeout(hideTimer);
    hideTimer = window.setTimeout(() => dock.classList.remove('speaking'), 5200);
  }

  function wordRain(count) {
    const layer = document.querySelector('.word-rain') || (function () {
      const node = document.createElement('div');
      node.className = 'word-rain';
      document.body.appendChild(node);
      return node;
    })();

    const total = reduceMotion ? 3 : count;
    for (let i = 0; i < total; i += 1) {
      const token = document.createElement('span');
      token.textContent = pick(WORDS);
      const x = 42 + Math.random() * 16;      // حول منتصف الشاشة
      const drift = (Math.random() * 160 - 80).toFixed(0) + 'px';
      token.style.left = x + 'vw';
      token.style.setProperty('--dx', drift);
      token.style.animationDelay = (i * 90) + 'ms';
      layer.appendChild(token);
      window.setTimeout(() => token.remove(), 3400 + i * 90);
    }
  }

  function drop() {
    isOpen = true;
    dock.classList.add('open');
    handle.setAttribute('aria-expanded', 'true');
    window.setTimeout(() => say(randomPhrase()), reduceMotion ? 60 : 520);

    window.clearInterval(loopTimer);
    loopTimer = window.setInterval(() => {
      if (document.hidden) return;
      say(randomPhrase());
    }, 7200);
  }

  function raise() {
    isOpen = false;
    dock.classList.remove('open', 'speaking');
    handle.setAttribute('aria-expanded', 'false');
    window.clearInterval(loopTimer);
    loopTimer = null;
    window.clearTimeout(hideTimer);
  }

  handle.addEventListener('click', () => {
    if (isOpen) raise();
    else drop();
  });

  bot.addEventListener('click', () => {
    bot.classList.remove('hop');
    void bot.offsetWidth;            // إعادة تشغيل الحركة
    bot.classList.add('hop');
    say(randomPhrase());
    wordRain(7);
  });

  openBtn.addEventListener('click', () => {
    if (window.ASST) window.ASST.open();
    else {
      const launch = document.getElementById('asstLaunch');
      if (launch) launch.click();
    }
  });

  document.addEventListener('keydown', (event) => {
    if (event.key === 'Escape' && isOpen) raise();
  });

  // مفاجأة أولى: نزول تلقائي مرة واحدة في الجلسة
  let introduced = false;
  try {
    introduced = sessionStorage.getItem('mt_robot_intro') === '1';
  } catch (err) { /* تجاهل */ }

  if (!introduced) {
    window.setTimeout(() => {
      if (isOpen) return;
      drop();
      say('أهلًا! أنا رفيق 🤖 اضغط عليّ… أنزل لك كلمة!');
      window.setTimeout(() => { if (isOpen) raise(); }, 9000);
      try { sessionStorage.setItem('mt_robot_intro', '1'); } catch (err) { /* تجاهل */ }
    }, 3800);
  }
})();
