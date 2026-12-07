/* =============================================================
   مدرستي تتنافس — واجهة المستخدم (UI Layer)
   كل العرض مبني على طبقة البيانات في data.js
   ============================================================= */
(function () {
  'use strict';

  const el = (id) => document.getElementById(id);

  const state = {
    track: 'الكل',
    leaderSearch: '',
    adminStatus: 'all'
  };

  function esc(value) {
    return String(value == null ? '' : value).replace(/[&<>"']/g, (ch) => ({
      '&': '&amp;',
      '<': '&lt;',
      '>': '&gt;',
      '"': '&quot;',
      "'": '&#39;'
    }[ch]));
  }

  function toast(message) {
    const node = el('toast');
    if (!node) return;
    node.textContent = message;
    node.classList.add('show');
    clearTimeout(toast._timer);
    toast._timer = setTimeout(() => node.classList.remove('show'), 2800);
  }

  function flash(target) {
    const node = typeof target === 'string' ? document.querySelector(target) : target;
    if (!node) return;
    node.classList.remove('flash');
    void node.offsetWidth;
    node.classList.add('flash');
  }

  /* ----------------------------- إحصائيات الهيرو ----------------------------- */
  function renderStats() {
    const data = MT.stats();
    el('statSchools').textContent = data.schools;
    el('statChallenges').textContent = data.challenges;
    el('statApproved').textContent = data.approved;
  }

  /* -------------------------------- المسابقات -------------------------------- */
  function renderChallenges() {
    const grid = el('challengesGrid');
    const list = MT.challenges().filter((c) => state.track === 'الكل' || c.track === state.track);

    if (!list.length) {
      grid.innerHTML = '<div class="empty-state">لا توجد مسابقات في هذا المجال حاليًا.</div>';
      return;
    }

    grid.innerHTML = list.map((c) => [
      '<article class="card">',
      '  <div>',
      '    <span class="badge-track">' + esc(c.track) + '</span>',
      '    <h3>' + esc(c.title) + '</h3>',
      '    <p>' + esc(c.description) + '</p>',
      '  </div>',
      '  <div class="card-footer">',
      '    <span class="points-pill">+' + esc(c.points) + ' نقاط</span>',
      '    <span>' + esc(MT.daysLeftLabel(c.deadline)) + '</span>',
      '    <button class="btn btn-secondary btn-sm" type="button" data-register="' + esc(c.id) + '">سجّل</button>',
      '  </div>',
      '</article>'
    ].join('')).join('');
  }

  function setTrack(track, silent) {
    state.track = MT.TRACKS.indexOf(track) === -1 && track !== 'الكل' ? 'الكل' : track;
    document.querySelectorAll('#trackFilters .chip').forEach((chip) => {
      chip.classList.toggle('active', chip.dataset.track === state.track);
    });
    renderChallenges();
    if (silent) return;
    document.dispatchEvent(new CustomEvent('mt:ui', {
      detail: { type: 'filter', track: state.track, count: visibleChallenges().length }
    }));
  }

  function visibleChallenges() {
    return MT.challenges().filter((c) => state.track === 'الكل' || c.track === state.track);
  }

  /* ------------------------------ لوحة الترتيب ------------------------------ */
  function renderLeaderboard() {
    const body = el('leaderboardBody');
    const term = MT.normalize(state.leaderSearch);
    const rows = MT.leaderboard().filter((row) => {
      if (!term) return true;
      return MT.normalize(row.school.name + ' ' + row.school.city).indexOf(term) !== -1;
    });

    if (!rows.length) {
      body.innerHTML = '<tr><td colspan="5"><div class="empty-state">لا توجد نتائج مطابقة للبحث.</div></td></tr>';
      return;
    }

    body.innerHTML = rows.map((row, index) => {
      const rank = index + 1;
      const rankClass = rank <= 3 ? ' rank-' + rank : '';
      return [
        '<tr>',
        '  <td><span class="rank-badge' + rankClass + '">' + rank + '</span></td>',
        '  <td><strong>' + esc(row.school.name) + '</strong></td>',
        '  <td>' + esc(row.school.city) + '</td>',
        '  <td>' + esc(row.approved) + '</td>',
        '  <td><span class="pts-val">' + esc(row.points) + '</span></td>',
        '</tr>'
      ].join
