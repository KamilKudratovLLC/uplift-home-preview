/* UPLIFT SYSTEMS catalog v2 — interactions */
(function () {
  var D = window.UPLIFT_DATA || { products: [] };
  var B = D.base || '';
  var P = D.products || [];
  var byId = {};
  P.forEach(function (p) { byId[p.gid] = p; });

  var LS = {
    get: function (k, d) { try { return JSON.parse(localStorage.getItem(k)) || d; } catch (e) { return d; } },
    set: function (k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} }
  };
  var CMP = 'uplift_cmp', FAV = 'uplift_fav', SEEN = 'uplift_seen';

  function track(name, params) {
    window.dataLayer = window.dataLayer || [];
    window.dataLayer.push(Object.assign({ event: name }, params || {}));
    if (typeof window.gtag === 'function') window.gtag('event', name, params || {});
    if (typeof window.ym === 'function' && window.UPLIFT_YM_ID) window.ym(window.UPLIFT_YM_ID, 'reachGoal', name, params || {});
  }
  window.upliftTrack = track;

  function money(n) { return '$' + Number(n).toLocaleString('ru-RU').replace(/\u00a0/g, ' ').replace(',', ' '); }
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"]/g, function (c) { return ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]; }); }

  /* ---------- compare / favorites ---------- */
  function getCmp() { return LS.get(CMP, []).filter(function (id) { return byId[id]; }); }
  function setCmp(a) { LS.set(CMP, a.slice(0, 3)); syncBadges(); renderBar(); }
  function getFav() { return LS.get(FAV, []); }
  function setFav(a) { LS.set(FAV, a); syncBadges(); }

  function syncBadges() {
    var c = getCmp().length, f = getFav().length;
    document.querySelectorAll('[data-cmp-count]').forEach(function (el) { el.textContent = c; el.style.display = c ? '' : 'none'; });
    document.querySelectorAll('[data-fav-count]').forEach(function (el) { el.textContent = f; el.style.display = f ? '' : 'none'; });
  }

  function renderBar() {
    var bar = document.querySelector('.cmp-bar');
    if (!bar) return;
    var items = getCmp();
    bar.classList.toggle('show', items.length > 0);
    var box = bar.querySelector('.items');
    if (!box) return;
    box.innerHTML = items.map(function (id) {
      var p = byId[id];
      return '<span class="it"><img src="' + B + p.img + '" alt=""><span>' + esc(p.title) + '</span><button type="button" aria-label="Убрать" data-cmp-remove="' + id + '">×</button></span>';
    }).join('');
    var go = bar.querySelector('[data-cmp-open]');
    if (go) {
      go.textContent = items.length > 1 ? 'Сравнить (' + items.length + ')' : 'Нужно 2 модели';
      go.classList.toggle('disabled', items.length < 2);
      go.setAttribute('aria-disabled', items.length < 2 ? 'true' : 'false');
    }
  }

  function toggleCmp(id, btn) {
    var a = getCmp();
    var i = a.indexOf(id);
    if (i >= 0) { a.splice(i, 1); }
    else {
      if (a.length >= 3) { alert('Можно сравнить не более 3 моделей. Уберите одну из выбранных.'); return; }
      a.push(id); track('add_to_compare', { item_id: id });
    }
    setCmp(a);
    document.querySelectorAll('[data-cmp-toggle="' + id + '"]').forEach(function (b) { b.classList.toggle('on', a.indexOf(id) >= 0); b.setAttribute('aria-pressed', a.indexOf(id) >= 0 ? 'true' : 'false'); });
  }
  window.upliftToggleCmp = toggleCmp;

  function toggleFav(id) {
    var a = getFav(); var i = a.indexOf(id);
    if (i >= 0) a.splice(i, 1); else { a.push(id); track('add_to_favorite', { item_id: id }); }
    setFav(a);
    document.querySelectorAll('[data-fav-toggle="' + id + '"]').forEach(function (b) { b.classList.toggle('on', a.indexOf(id) >= 0); });
    if (document.body.dataset.page === 'catalog') applyFilters();
  }

  document.addEventListener('click', function (e) {
    var t = e.target.closest('[data-cmp-toggle],[data-fav-toggle],[data-cmp-remove],[data-cmp-open],[data-cmp-clear],[data-open-filters],[data-close-filters]');
    if (!t) return;
    if (t.dataset.cmpToggle) { e.preventDefault(); toggleCmp(t.dataset.cmpToggle); }
    else if (t.dataset.favToggle) { e.preventDefault(); toggleFav(t.dataset.favToggle); }
    else if (t.dataset.cmpRemove) { e.preventDefault(); var a = getCmp().filter(function (x) { return x !== t.dataset.cmpRemove; }); setCmp(a); if (document.body.dataset.page === 'compare') location.reload(); }
    else if (t.dataset.cmpClear) { e.preventDefault(); setCmp([]); if (document.body.dataset.page === 'compare') location.reload(); }
    else if (t.dataset.cmpOpen) {
      e.preventDefault();
      if (getCmp().length < 2) { alert('Выберите минимум 2 модели для сравнения.'); return; }
      track('open_compare', { items: getCmp().join(',') });
      location.href = t.getAttribute('href') || (D.base || '') + 'compare.html';
    }
    else if (t.hasAttribute('data-open-filters')) { document.querySelector('.filters').classList.add('open'); }
    else if (t.hasAttribute('data-close-filters')) { document.querySelector('.filters').classList.remove('open'); }
  });

  /* ---------- catalog filters ---------- */
  var state = { q: '', section: '', height: '', capacity: '', drive: '', price: '', fav: false, sort: 'pop' };

  function card(p) {
    var inCmp = getCmp().indexOf(p.gid) >= 0, inFav = getFav().indexOf(p.gid) >= 0;
    var chips = '';
    if (p.param && p.labels && p.labels.length) chips += '<span class="chip param">' + esc(p.param) + ': ' + esc(p.labels.join(' / ')) + '</span>';
    (p.chips || []).forEach(function (c) { chips += '<span class="chip">' + esc(c) + '</span>'; });
    var price = p.price ? '<div class="price"><span class="val">' + (p.merged ? 'от ' : '') + money(p.price) + '</span><small>заводская цена EXW</small></div>'
      : '<div class="price"><span class="ask">Цена по запросу</span><small>заводская цена EXW</small></div>';
    return '<article class="pcard" data-gid="' + p.gid + '">' +
      '<a class="thumb" href="' + B + p.url + '" aria-label="' + esc(p.title) + '"><img loading="lazy" src="' + B + p.img + '" alt="' + esc(p.title) + ' — фото" width="640" height="480"></a>' +
      '<div class="body"><div class="cat">' + esc(p.catTitle) + '</div>' +
      '<h3><a href="' + B + p.url + '">' + esc(p.title) + '</a></h3>' +
      '<div class="chips">' + chips + '</div>' + price +
      '<div class="actions"><a class="btn ghost sm" href="' + B + p.url + '">Подробнее</a>' +
      '<button class="tgl' + (inCmp ? ' on' : '') + '" type="button" title="В сравнение" aria-label="Добавить в сравнение" aria-pressed="' + inCmp + '" data-cmp-toggle="' + p.gid + '">⇄</button>' +
      '<button class="tgl fav' + (inFav ? ' on' : '') + '" type="button" title="В избранное" aria-label="Добавить в избранное" data-fav-toggle="' + p.gid + '">♥</button>' +
      '</div></div></article>';
  }
  window.upliftCard = card;

  function match(p) {
    if (state.section && p.section !== state.section) return false;
    if (state.drive && p.drive !== state.drive) return false;
    if (state.fav && getFav().indexOf(p.gid) < 0) return false;
    if (state.q) {
      var q = state.q.toLowerCase();
      var hay = (p.title + ' ' + p.catTitle + ' ' + p.series + ' ' + (p.labels || []).join(' ') + ' ' + (p.chips || []).join(' ')).toLowerCase();
      if (hay.indexOf(q) < 0) return false;
    }
    if (state.height) {
      var r = state.height.split('-').map(Number);
      if (p.height == null) return false;
      if (r.length === 2 ? (p.height < r[0] || p.height > r[1]) : p.height < r[0]) return false;
    }
    if (state.capacity) {
      var c = state.capacity.split('-').map(Number);
      if (p.capacity == null) return false;
      if (c.length === 2 ? (p.capacity < c[0] || p.capacity > c[1]) : p.capacity < c[0]) return false;
    }
    if (state.price) {
      var pr = state.price.split('-').map(Number);
      if (p.price == null) return false;
      if (pr.length === 2 ? (p.price < pr[0] || p.price > pr[1]) : p.price < pr[0]) return false;
    }
    return true;
  }

  function applyFilters() {
    var grid = document.getElementById('grid');
    if (!grid) return;
    var list = P.filter(match);
    var s = state.sort;
    list.sort(function (a, b) {
      if (s === 'price-asc') return (a.price || 1e9) - (b.price || 1e9);
      if (s === 'price-desc') return (b.price || 0) - (a.price || 0);
      if (s === 'height-desc') return (b.height || 0) - (a.height || 0);
      if (s === 'cap-desc') return (b.capacity || 0) - (a.capacity || 0);
      if (s === 'name') return a.title.localeCompare(b.title, 'ru');
      return 0;
    });
    grid.innerHTML = list.map(card).join('');
    var cnt = document.getElementById('count');
    if (cnt) cnt.textContent = 'Найдено: ' + list.length + ' ' + plural(list.length, 'позиция', 'позиции', 'позиций');
    var empty = document.getElementById('empty');
    if (empty) empty.style.display = list.length ? 'none' : 'block';
    renderActive();
    track('filter_apply', { filters: JSON.stringify(state), results: list.length });
  }
  function plural(n, one, few, many) { n = Math.abs(n) % 100; var n1 = n % 10; if (n > 10 && n < 20) return many; if (n1 > 1 && n1 < 5) return few; if (n1 === 1) return one; return many; }

  function renderActive() {
    var box = document.getElementById('active');
    if (!box) return;
    var chips = [];
    if (state.section) chips.push(['Раздел', state.section]);
    if (state.height) chips.push(['Высота', state.height]);
    if (state.capacity) chips.push(['Нагрузка', state.capacity]);
    if (state.drive) chips.push(['Привод', state.drive]);
    if (state.price) chips.push(['Цена', state.price]);
    if (state.q) chips.push(['Поиск', state.q]);
    if (state.fav) chips.push(['Избранное', '']);
    box.innerHTML = chips.map(function (c) { return '<span class="chip-x">' + esc(c[0]) + (c[1] ? ': ' + esc(c[1]) : '') + ' <b data-clear="' + esc(c[0]) + '">×</b></span>'; }).join('');
  }

  function initCatalog() {
    if (!document.getElementById('grid')) return;
    document.querySelectorAll('[data-f]').forEach(function (el) {
      el.addEventListener('change', function () {
        if (el.type === 'checkbox') state[el.dataset.f] = el.checked;
        else state[el.dataset.f] = el.value;
        applyFilters();
      });
    });
    var q = document.getElementById('q');
    if (q) {
      var t;
      q.addEventListener('input', function () { clearTimeout(t); t = setTimeout(function () { state.q = q.value.trim(); applyFilters(); }, 120); });
      var qs = new URLSearchParams(location.search).get('q');
      if (qs) { q.value = qs; state.q = qs; }
    }
    var sort = document.getElementById('sort');
    if (sort) sort.addEventListener('change', function () { state.sort = sort.value; applyFilters(); });
    document.querySelectorAll('[data-sort]').forEach(function (b) {
      b.addEventListener('click', function () { state.sort = b.dataset.sort; if (sort) sort.value = b.dataset.sort; applyFilters(); });
    });
    var reset = document.getElementById('reset');
    if (reset) reset.addEventListener('click', function () {
      state = { q: '', section: '', height: '', capacity: '', drive: '', price: '', fav: false, sort: 'pop' };
      document.querySelectorAll('[data-f]').forEach(function (el) { if (el.type === 'checkbox') el.checked = false; else el.value = ''; });
      if (q) q.value = '';
      applyFilters();
    });
    document.addEventListener('click', function (e) {
      var c = e.target.closest('[data-clear]');
      if (!c) return;
      var k = c.dataset.clear;
      if (k === 'Раздел') { state.section = ''; var s = document.querySelector('[data-f="section"]'); if (s) s.value = ''; }
      if (k === 'Высота') { state.height = ''; var h = document.querySelector('[data-f="height"]'); if (h) h.value = ''; }
      if (k === 'Нагрузка') { state.capacity = ''; var cp = document.querySelector('[data-f="capacity"]'); if (cp) cp.value = ''; }
      if (k === 'Привод') { state.drive = ''; var d = document.querySelector('[data-f="drive"]'); if (d) d.value = ''; }
      if (k === 'Цена') { state.price = ''; var pr = document.querySelector('[data-f="price"]'); if (pr) pr.value = ''; }
      if (k === 'Поиск') { state.q = ''; if (q) q.value = ''; }
      if (k === 'Избранное') { state.fav = false; var f = document.querySelector('[data-f="fav"]'); if (f) f.checked = false; }
      applyFilters();
    });
    var params = new URLSearchParams(location.search);
    if (params.get('section')) { state.section = params.get('section'); var s = document.querySelector('[data-f="section"]'); if (s) s.value = state.section; }
    if (params.get('fav')) { state.fav = true; var f = document.querySelector('[data-f="fav"]'); if (f) f.checked = true; }
    applyFilters();
  }

  /* ---------- compare page ---------- */
  function initCompare() {
    var root = document.getElementById('cmp');
    if (!root) return;
    var items = getCmp();
    if (items.length < 2) {
      root.innerHTML = '<div class="empty">Для сравнения выберите 2–3 модели в каталоге — кнопка «⇄» на карточке товара.<br><br><a class="btn" href="catalog.html">Перейти в каталог</a></div>';
      return;
    }
    var rows = [
      ['Цена, EXW', function (p) { return p.price ? money(p.price) : 'по запросу'; }],
      ['Раздел', function (p) { return p.catTitle; }],
      ['Рабочая высота', function (p) { return p.height ? p.height + ' м' : '—'; }],
      ['Грузоподъёмность', function (p) { return p.capacity ? p.capacity + ' кг' : '—'; }],
      ['Платформа', function (p) { return p.platform ? p.platform + ' мм' : '—'; }],
      ['Масса', function (p) { return p.mass ? p.mass + ' кг' : '—'; }],
      ['Привод', function (p) { return p.drive || '—'; }],
      ['Исполнений', function (p) { return p.optionsCount > 1 ? p.optionsCount : 1; }]
    ];
    var keys = {};
    items.forEach(function (id) { var s = byId[id].specs || {}; Object.keys(s).forEach(function (k) { keys[k] = 1; }); });
    var head = '<tr><th class="rowh"></th>' + items.map(function (id) {
      var p = byId[id];
      return '<th><img src="' + B + p.img + '" alt="' + esc(p.title) + '"><div style="margin-top:8px"><a href="' + B + p.url + '"><b>' + esc(p.title) + '</b></a></div><div class="muted small">' + esc(p.catTitle) + '</div></th>';
    }).join('') + '</tr>';
    function row(label, fn) {
      var vals = items.map(function (id) { return fn(byId[id]); });
      var diff = vals.some(function (v) { return v !== vals[0]; });
      return '<tr><th class="rowh">' + esc(label) + '</th>' + vals.map(function (v) { return '<td class="' + (diff ? 'diff' : '') + '">' + esc(v) + '</td>'; }).join('') + '</tr>';
    }
    var body = rows.map(function (r) { return row(r[0], r[1]); }).join('');
    var specRows = Object.keys(keys).map(function (k) {
      return row(k, function (p) { return (p.specs && p.specs[k]) || '—'; });
    }).join('');
    root.innerHTML = '<div class="cmp-scroll"><table class="cmp-table"><thead>' + head + '</thead><tbody>' + body + specRows + '</tbody></table></div>' +
      '<div style="display:flex;gap:10px;flex-wrap:wrap;margin-top:18px"><a class="btn" href="mailto:info@upliftsystem.uz?subject=' + encodeURIComponent('КП по сравниваемым моделям') + '">Запросить КП</a><a class="btn ghost" href="https://wa.me/998978686000" target="_blank" rel="noopener">Получить консультацию</a></div>';
    track('compare_view', { items: items.join(',') });
  }

  /* ---------- product page ---------- */
  function initProduct() {
    var g = document.getElementById('gallery');
    if (g) {
      var imgs = [].slice.call(g.querySelectorAll('.thumbs img'));
      var big = g.querySelector('#bigimg');
      var idx = 0;
      function show(i) { idx = (i + imgs.length) % imgs.length; big.src = imgs[idx].src; imgs.forEach(function (t, j) { t.classList.toggle('on', j === idx); }); }
      imgs.forEach(function (t, i) { t.addEventListener('click', function () { show(i); }); });
      var prev = g.querySelector('.gnav.prev'), next = g.querySelector('.gnav.next');
      if (prev) prev.addEventListener('click', function () { show(idx - 1); });
      if (next) next.addEventListener('click', function () { show(idx + 1); });
      document.addEventListener('keydown', function (e) { if (e.key === 'ArrowLeft') show(idx - 1); if (e.key === 'ArrowRight') show(idx + 1); });
    }
    var sel = document.querySelector('.sel');
    if (sel) {
      sel.querySelectorAll('button').forEach(function (b) { b.addEventListener('click', function () { sel.querySelectorAll('button').forEach(function (x) { x.classList.remove('on'); }); b.classList.add('on'); if (window.upliftPick) window.upliftPick(+b.dataset.i); }); });
    }
    var gid = document.body.dataset.gid;
    if (gid && byId[gid]) {
      var seen = LS.get(SEEN, []).filter(function (x) { return x !== gid; });
      seen.unshift(gid); LS.set(SEEN, seen.slice(0, 8));
      track('view_item', { item_id: gid, item_name: byId[gid].title });
      var box = document.getElementById('recent');
      if (box) {
        var others = LS.get(SEEN, []).filter(function (x) { return x !== gid && byId[x]; }).slice(0, 4);
        if (others.length) box.innerHTML = others.map(function (id) { return card(byId[id]); }).join('');
      }
    }
  }

  /* ---------- recently viewed on catalog ---------- */
  function initRecent() {
    var box = document.getElementById('recent-catalog');
    if (!box) return;
    var ids = LS.get(SEEN, []).filter(function (x) { return byId[x]; }).slice(0, 4);
    if (!ids.length) { var sec = box.closest('section'); if (sec) sec.style.display = 'none'; return; }
    box.innerHTML = ids.map(function (id) { return card(byId[id]); }).join('');
  }

  /* ---------- wizard ---------- */
  var W = null;
  function initWizard() {
    var root = document.getElementById('wizard');
    if (!root) return;
    W = { step: 0, answers: { task: '', height: 0, capacity: 0, budget: 0 } };
    var steps = [
      { key: 'task', q: 'Для каких задач нужно оборудование?', opts: [
        { v: 'visota', t: 'Работы на высоте', s: 'монтаж, отделка, фасады, склад' },
        { v: 'pogruzka', t: 'Погрузка и разгрузка', s: 'рампы, док-левелеры, платформы' },
        { v: 'stacionar', t: 'Подъём грузов между уровнями', s: 'стационарные платформы, сцены' },
        { v: 'lifty', t: 'Лифт или доступная среда', s: 'дом, офис, маломобильные посетители' },
        { v: 'avto', t: 'Автомобильный подъёмник', s: 'СТО, паркинг, гараж' },
        { v: '', t: 'Пока не знаю', s: 'покажу всё, что подходит по параметрам' }
      ] },
      { key: 'height', q: 'Какая высота подъёма нужна?', opts: [
        { v: '3', t: 'до 3 м', s: '' }, { v: '6', t: 'до 6 м', s: '' }, { v: '10', t: 'до 10 м', s: '' },
        { v: '14', t: 'до 14 м', s: '' }, { v: '22', t: 'до 22 м', s: '' }, { v: '0', t: 'Не знаю', s: 'не критично' }
      ] },
      { key: 'capacity', q: 'Какая грузоподъёмность нужна?', opts: [
        { v: '300', t: 'до 300 кг', s: 'один человек с инструментом' }, { v: '500', t: 'до 500 кг', s: 'два человека или лёгкий груз' },
        { v: '1000', t: 'до 1 т', s: '' }, { v: '3000', t: 'до 3 т', s: '' }, { v: '5000', t: 'до 5 т', s: '' }, { v: '0', t: 'Не знаю', s: 'не критично' }
      ] },
      { key: 'budget', q: 'Какой бюджет предусмотрен?', opts: [
        { v: '5000', t: 'до $5 000', s: '' }, { v: '8000', t: 'до $8 000', s: '' }, { v: '15000', t: 'до $15 000', s: '' },
        { v: '30000', t: 'до $30 000', s: '' }, { v: '999999', t: 'Бюджет не ограничен', s: '' }, { v: '0', t: 'Пока не определён', s: '' }
      ] }
    ];
    function render() {
      if (W.step >= steps.length) { renderResults(); return; }
      var s = steps[W.step];
      var bars = steps.map(function (_, i) { return '<i class="' + (i <= W.step ? 'on' : '') + '"></i>'; }).join('');
      var opts = s.opts.map(function (o) { return '<button type="button" class="wopt" data-v="' + o.v + '"><b>' + o.t + '</b><span>' + o.s + '</span></button>'; }).join('');
      root.innerHTML = '<div class="wcard"><div class="wsteps">' + bars + '</div><div class="small muted">Шаг ' + (W.step + 1) + ' из ' + steps.length + '</div><h2 class="wq">' + s.q + '</h2><div class="wopts">' + opts + '</div>' +
        '<div class="wfoot"><button class="btn ghost sm" type="button" id="wback"' + (W.step === 0 ? ' disabled' : '') + '>Назад</button><span class="small muted">Ответы не сохраняются на сервере</span></div></div>';
      root.querySelectorAll('.wopt').forEach(function (b) {
        b.addEventListener('click', function () { W.answers[s.key] = b.dataset.v; track('selector_step', { step: s.key, value: b.dataset.v }); W.step++; render(); });
      });
      var back = document.getElementById('wback');
      if (back) back.addEventListener('click', function () { if (W.step > 0) { W.step--; render(); } });
    }
    function renderResults() {
      var a = W.answers;
      var needH = +a.height || 0, needC = +a.capacity || 0, budget = +a.budget || 0;
      var scored = [];
      P.forEach(function (p) {
        if (a.task && p.section !== a.task) return;
        if (needH && (p.height == null || p.height + 0.01 < needH)) return;
        if (needC && (p.capacity == null || p.capacity < needC)) return;
        if (budget && p.price && p.price > budget) return;
        var score = 0, why = [];
        if (needH && p.height) { var dh = p.height - needH; if (dh <= 3) { score += 3; why.push('высота ' + p.height + ' м — ближайшая к запросу ' + needH + ' м'); } else { score += 1; why.push('высота ' + p.height + ' м — с запасом'); } }
        if (needC && p.capacity) { why.push('нагрузка ' + p.capacity + ' кг — не ниже требуемой ' + needC + ' кг'); score += 2; }
        if (budget && p.price) { why.push('заводская цена ' + money(p.price) + ' — в пределах бюджета'); score += 2; }
        if (!p.price) { why.push('цена по запросу — уточняется у завода'); }
        if (a.task) { why.push('раздел «' + p.catTitle + '» соответствует задаче'); }
        scored.push({ p: p, score: score, why: why });
      });
      scored.sort(function (x, y) { return y.score - x.score || (x.p.price || 1e9) - (y.p.price || 1e9); });
      var top = scored.slice(0, 4), alt = scored.slice(4, 8);
      var html = '';
      if (!top.length) {
        html = '<div class="wcard"><h2 class="wq">Под точный запрос ничего не нашлось</h2><p class="muted">В базе нет позиций, одновременно подходящих по разделу, высоте, нагрузке и бюджету. Уменьшите требования или запросите подбор у инженера — часть параметров (исполнение, размер платформы) завод согласует индивидуально.</p><div class="wfoot"><button class="btn ghost" type="button" id="wrestart">Начать заново</button><a class="btn gold" href="https://wa.me/998978686000" target="_blank" rel="noopener">Спросить инженера</a></div></div>';
      } else {
        html = '<div class="wcard"><div class="small muted">Подбор по фактическим характеристикам каталога</div><h2 class="wq">Подходящие модели</h2><div class="wres">' +
          top.map(function (r) {
            var p = r.p;
            return '<div class="rcard"><a href="' + B + p.url + '"><img loading="lazy" src="' + B + p.img + '" alt="' + esc(p.title) + '"></a><div><div class="cat small muted">' + esc(p.catTitle) + '</div><h3><a href="' + B + p.url + '">' + esc(p.title) + '</a></h3><div class="chips" style="margin:6px 0">' + (p.chips || []).map(function (c) { return '<span class="chip">' + esc(c) + '</span>'; }).join('') + '</div><div class="price"><span class="val">' + (p.price ? money(p.price) : 'Цена по запросу') + '</span></div><ul class="why">' + r.why.map(function (w) { return '<li>' + esc(w) + '</li>'; }).join('') + '</ul><div style="margin-top:8px;display:flex;gap:8px"><a class="btn sm" href="' + B + p.url + '">Открыть товар</a><button class="btn ghost sm" type="button" data-cmp-toggle="' + p.gid + '">В сравнение</button></div></div></div>';
          }).join('') + '</div>' +
          (alt.length ? '<h3 style="margin:26px 0 8px">Альтернативы</h3><div class="wres">' + alt.map(function (r) {
            var p = r.p;
            return '<div class="rcard"><a href="' + B + p.url + '"><img loading="lazy" src="' + B + p.img + '" alt="' + esc(p.title) + '"></a><div><h3><a href="' + B + p.url + '">' + esc(p.title) + '</a></h3><div class="small muted">' + esc(p.catTitle) + ' · ' + (p.price ? money(p.price) : 'цена по запросу') + '</div></div></div>';
          }).join('') + '</div>' : '') +
          '<div class="wfoot"><button class="btn ghost" type="button" id="wrestart">Начать заново</button><a class="btn gold" href="https://wa.me/998978686000" target="_blank" rel="noopener">Уточнить у инженера</a></div></div>';
      }
      root.innerHTML = html;
      var rs = document.getElementById('wrestart');
      if (rs) rs.addEventListener('click', function () { W.step = 0; W.answers = { task: '', height: 0, capacity: 0, budget: 0 }; render(); });
      track('selector_results', { answers: JSON.stringify(a), count: top.length });
    }
    render();
  }

  /* ---------- lead forms ---------- */
  function initForms() {
    document.querySelectorAll('form.lead').forEach(function (f) {
      f.addEventListener('submit', function (e) {
        e.preventDefault();
        var st = f.querySelector('.status');
        var fd = new FormData(f);
        var name = (fd.get('name') || '').toString().trim();
        var phone = (fd.get('phone') || '').toString().trim();
        if (!name || phone.length < 5) { show(st, 'err', 'Укажите имя и телефон — без них мы не сможем связаться.'); return; }
        var payload = { name: name, phone: phone, model: (fd.get('model') || '').toString(), comment: (fd.get('comment') || '').toString(), page: location.pathname, ts: new Date().toISOString() };
        track('lead_form_start', { model: payload.model });
        var ep = window.UPLIFT_LEAD_ENDPOINT;
        if (!ep) {
          var text = 'Заявка Uplift Systems%0AИмя: ' + encodeURIComponent(name) + '%0AТелефон: ' + encodeURIComponent(phone) + '%0AМодель: ' + encodeURIComponent(payload.model) + '%0AКомментарий: ' + encodeURIComponent(payload.comment);
          show(st, 'info', 'Приём заявок с сайта пока не подключён к CRM — форма не отправлена. <br>Отправьте заявку напрямую: <a href="https://wa.me/998978686000?text=' + text + '" target="_blank" rel="noopener"><b>WhatsApp</b></a> или <a href="mailto:info@upliftsystem.uz?subject=' + encodeURIComponent('Заявка с каталога: ' + payload.model) + '&body=' + text + '"><b>e-mail</b></a>, либо позвоните: <a href="tel:+998978686000"><b>+998 97 868-60-00</b></a>.');
          return;
        }
        fetch(ep, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload) })
          .then(function (r) { if (!r.ok) throw new Error('HTTP ' + r.status); return r.json().catch(function () { return {}; }); })
          .then(function () { show(st, 'ok', 'Заявка отправлена. Инженер Uplift Systems свяжется с вами в рабочее время.'); track('lead_form_success', { model: payload.model }); f.reset(); })
          .catch(function () { show(st, 'err', 'Не удалось отправить заявку. Позвоните: +998 97 868-60-00 или напишите на info@upliftsystem.uz.'); });
      });
    });
    function show(el, cls, html) { if (!el) return; el.className = 'status show ' + cls; el.innerHTML = html; }
  }

  document.addEventListener('click', function (e) {
    var a = e.target.closest('a.btn, button.btn');
    if (a) track('cta_click', { text: (a.textContent || '').trim().slice(0, 60), href: a.getAttribute('href') || '' });
  }, true);

  document.addEventListener('DOMContentLoaded', function () {
    syncBadges(); renderBar(); initCatalog(); initCompare(); initProduct(); initRecent(); initWizard(); initForms();
    track('page_view', { page: document.body.dataset.page || '', path: location.pathname });
  });
})();
