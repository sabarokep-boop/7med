/* =============================================================
   مدرستي تتنافس — الوضع الليلي
   -------------------------------------------------------------
   زر في الهيدر يبدّل بين الوضع الليلي (الأسود، الافتراضي)
   والوضع النهاري، مع حفظ الاختيار في localStorage.
   ============================================================= */
(function () {
  'use strict';

  const root = document.documentElement;
  const THEME_KEY = 'mt_theme';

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
})();
