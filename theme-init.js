/* =============================================================
   مدرستي تتنافس — تهيئة مبكرة قبل الرسم
   تطبيق الوضع المحفوظ (نهاري/ليلي) وإلغاء استعادة موضع التمرير.
   ============================================================= */
(function () {
  'use strict';
  try {
    if (localStorage.getItem('mt_theme') === 'light') {
      document.documentElement.setAttribute('data-theme', 'light');
    }
  } catch (err) { /* التخزين قد يكون معطلًا */ }
  try {
    history.scrollRestoration = 'manual';
  } catch (err) { /* غير مدعوم */ }
})();
