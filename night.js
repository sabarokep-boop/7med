/* =============================================================
   مدرستي تتنافس — الوضع الليلي
   -------------------------------------------------------------
   زر في الهيدر يبدّل بين الوضع الليلي (الافتراضي) والوضع النهاري
   بنفس الهوية اللونية (فيروزي • أزرق • ذهبي)، مع حفظ الاختيار في localStorage.
   ============================================================= */
(function () {
  'use strict';

  const root = document.documentElement;
  const THEME_KEY = 'mt_theme';
  const THEME_COLOR = { night: '#071820', light: '#f2f8f8' };
  const themeMeta = document.querySelector('meta[name="theme-color"]');

  /* ========================= 1) الوضع الليلي / النهاري ========================= */
  function isLight() {
    return root.getAttribute('data-theme') === 'light';
  }

  function syncThemeColor(light) {
    if (themeMeta) themeMeta.setAttribute('content', light ? THEME_COLOR.light : THEME_COLOR.night);
  }

  function applyTheme(light) {
    if (light) root.setAttribute('data-theme', 'light');
    else root.removeAttribute('data-theme');
    syncThemeColor(light);
    try {
      localStorage.setItem(THEME_KEY, light ? 'light' : 'night');
    } catch (err) { /* الوضع الخاص قد يمنع التخزين */ }
  }

  syncThemeColor(isLight());

  // مطابقة الواجهة للحالة المحفوظة (النهاري يُطبَّق أصلاً من سكربت الهيدر)
  function triggerThemeSweep(toLight) {
    if (window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const sweep = document.createElement('div');
    sweep.className = 'theme-sweep ' + (toLight ? 'sweep-ltr' : 'sweep-rtl');
    document.body.appendChild(sweep);
    const cleanup = () => { if (sweep.parentNode) sweep.remove(); };
    sweep.addEventListener('animationend', cleanup, { once: true });
    window.setTimeout(cleanup, 2300);
  }

  // الزر موجود في الصفحة؛ وإن لم يوجد ننشئه تلقائيًا
  let toggle = document.getElementById('themeToggle');
  if (!toggle) {
    const navBox = document.querySelector('header .nav-container');
    if (navBox) {
      toggle = document.createElement('button');
      toggle.type = 'button';
      toggle.id = 'themeToggle';
      toggle.className = 'theme-toggle';
      toggle.setAttribute('aria-label', 'تبديل وضع ألوان الموقع');
      toggle.innerHTML = '<span class="tt-icon" aria-hidden="true">☀️</span><span class="tt-label">نهاري</span>';
      navBox.appendChild(toggle);
    }
  }
  if (toggle) {
    const sync = () => {
      const light = isLight();
      toggle.innerHTML = light
        ? '<span class="tt-icon" aria-hidden="true">🌙</span><span class="tt-label">ليلي</span>'
        : '<span class="tt-icon" aria-hidden="true">☀️</span><span class="tt-label">نهاري</span>';
      toggle.setAttribute('aria-pressed', light ? 'true' : 'false');
      toggle.title = light ? 'العودة إلى الوضع الليلي' : 'التحويل إلى الوضع النهاري';
    };

    toggle.addEventListener('click', () => {
      const nextLight = !isLight();
      applyTheme(nextLight);
      sync();
      triggerThemeSweep(nextLight);
    });

    sync();
  }
})();
