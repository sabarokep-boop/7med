/* =============================================================
   مدرستي تتنافس — طبقة الحركة والتفاعل (Effects Layer)
   لا تغيّر أي بيانات، فقط تضيف حيوية للواجهة.
   ============================================================= */
(function () {
  'use strict';

  var doc = document;
  var root = doc.documentElement;
  var reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  if (!reduceMotion) root.classList.add('js');

  /* 0) بعد إعادة التحميل ابدأ من أعلى الصفحة مهما كان الموضع السابق */
  function startAtTop() {
    if (window.location.hash) return; // روابط الأقسام المباشرة تُحترم كما هي
    var previous = root.style.scrollBehavior;
    root.style.scrollBehavior = 'auto';
    window.scrollTo(0, 0);
    root.style.scrollBehavior = previous;
  }

  /* 1) شريط تقدّم القراءة والهيدر */
  var progressBar = doc.getElementById('scrollProgress');
  var header = doc.querySelector('header');
  var ticking = false;

  function onScroll() {
    if (ticking) return;
    ticking = true;
    window.requestAnimationFrame(function () {
      var el = doc.documentElement;
      var max = el.scrollHeight - el.clientHeight;
      var ratio = max > 0 ? el.scrollTop / max : 0;
      if (progressBar) progressBar.style.transform = 'scaleX(' + ratio.toFixed(4) + ')';
      if (header) header.classList.toggle('scrolled', el.scrollTop > 10);
      ticking = false;
    });
  }

  window.addEventListener('scroll', onScroll, { passive: true });
  onScroll();

  /* 2) الظهور التدريجي */
  var revealSelector = [
    '.section-header', '.panel', '.card', '.admin-item', '.hero-card',
    '.meta-box', '.points-list li', '.empty-state', 'footer .footer-inner'
  ].join(',');

  var io = ('IntersectionObserver' in window) ? new IntersectionObserver(function (entries) {
    entries.forEach(function (entry) {
      if (!entry.isIntersecting) return;
      entry.target.classList.add('in');
      io.unobserve(entry.target);
    });
  }, { threshold: 0.12, rootMargin: '0px 0px -40px 0px' }) : null;

  function prepareReveal(scope) {
    if (!io || reduceMotion) return;
    var nodes = (scope || doc).querySelectorAll(revealSelector);
    var fresh = [];
    Array.prototype.forEach.call(nodes, function (node) {
      if (node.dataset.revealReady) return;
      node.dataset.revealReady = '1';
      node.classList.add('reveal');
      fresh.push(node);
    });
    var viewportH = window.innerHeight || doc.documentElement.clientHeight;
    fresh.forEach(function (node, i) {
      // عناصر داخل الشاشة أو أعلاها تظهر فورًا (بدون وميض) بعد التحديث
      var rect = node.getBoundingClientRect();
      if (rect.top < viewportH * 0.98 || rect.bottom < 0) {
        node.classList.add('in');
        return;
      }
      node.style.setProperty('--reveal-delay', Math.min(i, 6) * 55 + 'ms');
      io.observe(node);
    });
  }

  /* 3) العدّادات المتحركة */
  var statIds = ['statSchools', 'statChallenges', 'statApproved'];

  function countUp(node) {
    var target = parseInt(String(node.textContent).replace(/[^\d]/g, ''), 10);
    if (isNaN(target) || target === 0) return;
    var start = 0;
    var duration = 900;
    var t0 = null;
    function frame(now) {
      if (t0 === null) t0 = now;
      var p = Math.min((now - t0) / duration, 1);
      var eased = 1 - Math.pow(1 - p, 3);
      node.textContent = Math.round(start + (target - start) * eased);
      if (p < 1) window.requestAnimationFrame(frame);
      else node.textContent = target;
    }
    window.requestAnimationFrame(frame);
  }

  function bumpStats() {
    statIds.forEach(function (id) {
      var node = doc.getElementById(id);
      if (!node) return;
      node.classList.remove('bump');
      void node.offsetWidth;
      node.classList.add('bump');
    });
  }

  /* 4) توهّج يتبع المؤشر داخل البطاقات */
  var hoverable = '.card, .panel, .hero-card';

  doc.addEventListener('pointermove', function (event) {
    var node = event.target && event.target.closest ? event.target.closest(hoverable) : null;
    if (!node) return;
    var rect = node.getBoundingClientRect();
    node.style.setProperty('--mx', (event.clientX - rect.left) + 'px');
    node.style.setProperty('--my', (event.clientY - rect.top) + 'px');
  }, { passive: true });

  /* 5) موجة الأزرار */
  doc.addEventListener('click', function (event) {
    var btn = event.target && event.target.closest
      ? event.target.closest('.btn, .chip, .asst-action, .asst-chip, .asst-form button')
      : null;
    if (!btn || reduceMotion) return;

    var rect = btn.getBoundingClientRect();
    var size = Math.max(rect.width, rect.height);
    var ripple = doc.createElement('span');
    ripple.className = 'ripple';
    ripple.style.width = ripple.style.height = size + 'px';
    ripple.style.right = (rect.right - event.clientX - size / 2) + 'px';
    ripple.style.top = (rect.top - event.clientY + size / 2) + 'px';
    btn.appendChild(ripple);
    window.setTimeout(function () { ripple.remove(); }, 620);
  });

  /* 6) تفعيل رابط القسم الحالي */
  var navLinks = Array.prototype.slice.call(doc.querySelectorAll('nav a[href^="#"]'));
  var sections = navLinks.map(function (link) {
    var id = link.getAttribute('href').slice(1);
    return doc.getElementById(id);
  }).filter(Boolean);

  function setActive(id) {
    navLinks.forEach(function (link) {
      link.classList.toggle('active', link.getAttribute('href') === '#' + id);
    });
  }

  if ('IntersectionObserver' in window && sections.length) {
    var navObserver = new IntersectionObserver(function (entries) {
      entries.forEach(function (entry) {
        if (entry.isIntersecting) setActive(entry.target.id);
      });
    }, { rootMargin: '-45% 0px -50% 0px', threshold: 0 });

    sections.forEach(function (section) { navObserver.observe(section); });
  }

  /* 7) هالة تتبع المؤشر داخل الهيرو */
  var heroEl = doc.querySelector('.hero');

  if (heroEl && !reduceMotion) {
    heroEl.addEventListener('pointermove', function (event) {
      var rect = heroEl.getBoundingClientRect();
      heroEl.style.setProperty('--hx', (event.clientX - rect.left) + 'px');
      heroEl.style.setProperty('--hy', (event.clientY - rect.top) + 'px');
    }, { passive: true });
  }

  /* 8) ميلان ثلاثي الأبعاد لبطاقة الهيرو */
  var heroCard = doc.querySelector('.hero-card');

  if (heroCard && !reduceMotion && window.matchMedia('(hover: hover)').matches) {
    heroCard.addEventListener('pointermove', function (event) {
      var rect = heroCard.getBoundingClientRect();
      var px = (event.clientX - rect.left) / rect.width - 0.5;
      var py = (event.clientY - rect.top) / rect.height - 0.5;
      heroCard.style.transform =
        'perspective(800px) rotateY(' + (px * 7).toFixed(2) + 'deg) rotateX(' +
        (-py * 7).toFixed(2) + 'deg) translateY(-3px)';
    });

    heroCard.addEventListener('pointerleave', function () {
      heroCard.style.transform = '';
    });
  }

  /* 9) احتفال بصري عند اعتماد مشاركة */
  var confettiColors = ['#7c3aed', '#06b6d4', '#f59e0b', '#d946ef', '#34d399', '#fbbf24'];

  function celebrate() {
    if (reduceMotion) return;
    var count = 34;
    for (var i = 0; i < count; i++) {
      (function (index) {
        window.setTimeout(function () {
          var piece = doc.createElement('span');
          piece.className = 'confetti-piece';
          piece.style.right = Math.random() * 100 + 'vw';
          piece.style.background = confettiColors[index % confettiColors.length];
          piece.style.animationDuration = (1.5 + Math.random() * 1.4) + 's';
          piece.style.animationDelay = (Math.random() * 0.25) + 's';
          piece.style.transform = 'rotate(' + Math.random() * 360 + 'deg)';
          doc.body.appendChild(piece);
          window.setTimeout(function () { piece.remove(); }, 3200);
        }, index * 22);
      })(i);
    }
  }

  /* 10) مراقبة تغيّر محتوى الصفحة */
  var pending = null;

  function refresh() {
    prepareReveal();
    // أي عنصر ظاهر في الشاشة الآن يظهر فورًا (مثلًا بعد استعادة موضع التمرير عند التحديث)
    var viewportH = window.innerHeight || doc.documentElement.clientHeight;
    Array.prototype.forEach.call(doc.querySelectorAll('.reveal:not(.in)'), function (node) {
      if (node.getBoundingClientRect().top < viewportH) node.classList.add('in');
    });
  }

  if ('MutationObserver' in window) {
    var mo = new MutationObserver(function () {
      if (pending) return;
      pending = window.requestAnimationFrame(function () {
        pending = null;
        refresh();
      });
    });
    mo.observe(doc.body, { childList: true, subtree: true });
  }

  doc.addEventListener('mt:change', function (event) {
    var type = event.detail && event.detail.type;
    if (type === 'participation:approved') {
      celebrate();
      bumpStats();
    } else if (type) {
      bumpStats();
    }
    window.requestAnimationFrame(refresh);
  });

  /* التشغيل */
  function init() {
    startAtTop();
    refresh();
    statIds.forEach(function (id) {
      var node = doc.getElementById(id);
      if (node && !reduceMotion) countUp(node);
    });
    onScroll();
  }

  if (doc.readyState === 'loading') {
    doc.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
  window.addEventListener('load', function () {
    window.requestAnimationFrame(refresh);
  });

  // التحديث أو الرجوع لصفحة لم تُحفظ في الكاش: أعلى الصفحة لا آخر موضع
  window.addEventListener('pageshow', function (event) {
    if (event.persisted) return;
    startAtTop();
    window.requestAnimationFrame(refresh);
  });
})();
