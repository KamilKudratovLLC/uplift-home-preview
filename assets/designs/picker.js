/* Дизайны каталога — панель выбора отделки кабины для пассажирского конфигуратора.
   Живёт в Shadow DOM: стили приложения не влияют на панель и наоборот.
   Состояние конфигуратора целиком в hash-параметре p=, поэтому дизайн
   применяется сменой hash (приложение слушает hashchange).
   Данные: ./designs.json, превью: ./dXX.jpg */
(function () {
  'use strict';

  var ASSET_BASE = '/uplift-home-preview/assets/designs/';

  var DEFAULT_TECH = {
    application: 'residential', seriesId: 'p630', stops: 9, floorHeight: 3000,
    load: 630, speed: 1.6, cars: 1, entrances: 1, shaftW: 2000, shaftD: 2200,
    cabinW: 1400, cabinD: 1600, cabinH: 2300, doorW: 900, doorH: 2100,
    pit: 1500, overhead: 4200, mrl: true
  };
  var DEFAULT_CABIN = {
    walls: 'lacquer', back: 'mirror', floor: 'granite', ceiling: 'led', temp: 'neutral',
    door: 'brushed', rail: 'steel', skirt: 'steel', panel: 'display',
    mirror: true, braille: true, collection: 'business'
  };

  var CSS = [
    ':host{all:initial}',
    '.wrap{position:fixed;left:22px;bottom:22px;z-index:2147483000;',
    'font:13px/1.45 -apple-system,BlinkMacSystemFont,"Segoe UI",Roboto,Arial,sans-serif;color:#efeae0}',
    '.btn{display:flex;align-items:center;gap:10px;padding:11px 16px;border:1px solid rgba(255,255,255,.16);',
    'border-radius:999px;cursor:pointer;background:rgba(18,18,16,.94);color:#f2ede2;',
    'font:500 13px/1 inherit;letter-spacing:.01em;backdrop-filter:blur(10px);',
    'box-shadow:0 8px 26px rgba(0,0,0,.35);transition:transform .15s,border-color .15s}',
    '.btn:hover{transform:translateY(-1px);border-color:rgba(201,169,97,.55)}',
    '.btn b{display:grid;place-items:center;min-width:22px;height:22px;padding:0 6px;border-radius:999px;',
    'background:#c9a961;color:#1b1b18;font-size:11.5px;font-weight:700}',
    '.panel{display:none;flex-direction:column;width:376px;max-height:min(74vh,660px);overflow:hidden;',
    'border-radius:16px;background:rgba(16,16,14,.975);border:1px solid rgba(255,255,255,.14);',
    'box-shadow:0 24px 60px rgba(0,0,0,.55);backdrop-filter:blur(14px)}',
    '.wrap.open .panel{display:flex}',
    '.wrap.open .btn{display:none}',
    '.head{display:flex;align-items:center;justify-content:space-between;gap:10px;padding:14px 16px 10px;',
    'border-bottom:1px solid rgba(255,255,255,.09)}',
    '.head b{font-size:14px;font-weight:600}',
    '.count{display:inline-grid;place-items:center;min-width:22px;height:20px;margin-left:8px;padding:0 7px;',
    'border-radius:999px;background:rgba(201,169,97,.18);color:#d8bd7c;font-size:11px;font-weight:600}',
    '.x{border:0;background:transparent;color:#9b968c;font-size:22px;line-height:1;cursor:pointer;padding:0 2px}',
    '.x:hover{color:#efeae0}',
    '.filters{display:flex;gap:6px;padding:10px 16px 4px;flex-wrap:wrap}',
    '.chip{padding:5px 11px;border-radius:999px;border:1px solid rgba(255,255,255,.16);background:transparent;',
    'color:#b7b2a7;font:500 11.5px/1 inherit;cursor:pointer}',
    '.chip:hover{border-color:rgba(255,255,255,.3);color:#efeae0}',
    '.chip.on{background:#c9a961;border-color:#c9a961;color:#1b1b18}',
    '.grid{display:grid;grid-template-columns:repeat(3,1fr);gap:9px;padding:12px 16px 6px;',
    'overflow:auto;align-content:start}',
    '.card{position:relative;padding:0;margin:0;border:1px solid rgba(255,255,255,.12);border-radius:10px;',
    'overflow:hidden;background:#141412;cursor:pointer;font:inherit;line-height:normal;height:158px}',
    '.card:hover{border-color:rgba(201,169,97,.6)}',
    '.card.sel{border-color:#c9a961;box-shadow:0 0 0 2px rgba(201,169,97,.25)}',
    '.card.sel:after{content:"\\2713";position:absolute;top:5px;right:5px;width:18px;height:18px;border-radius:50%;',
    'display:grid;place-items:center;background:#c9a961;color:#1b1b18;font-size:11px;font-weight:700}',
    '.ph{display:block;width:100%;height:126px;background:#0f0f0e;overflow:hidden}',
    '.ph img{display:block;width:100%;height:126px;object-fit:cover;object-position:center top;border:0}',
    '.cap{display:flex;align-items:center;justify-content:space-between;gap:4px;padding:0 7px;height:32px;',
    'border-top:1px solid rgba(255,255,255,.08)}',
    '.cap b{font-size:11.5px;font-weight:600;color:#efeae0}',
    '.cap i{font-style:normal;font-size:9.5px;color:#8d887f;letter-spacing:.03em}',
    '.foot{padding:9px 16px 13px;border-top:1px solid rgba(255,255,255,.09);color:#8d887f;font-size:11px}',
    '@media (max-width:560px){.wrap{left:10px;right:10px;bottom:10px}.panel{width:auto}',
    '.ph,.ph img{height:104px}.grid{gap:7px;padding:10px 12px 4px}}'
  ].join('');

  function enc(obj) {
    return btoa(unescape(encodeURIComponent(JSON.stringify(obj))))
      .replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  }
  function dec(str) {
    return JSON.parse(decodeURIComponent(escape(
      atob(str.replace(/-/g, '+').replace(/_/g, '/')))));
  }

  function readState() {
    var hash = location.hash || '';
    var q = hash.split('?')[1] || '';
    var p = new URLSearchParams(q).get('p');
    if (p) {
      try {
        var s = dec(p);
        return {
          tech: Object.assign({}, DEFAULT_TECH, s.tech || {}),
          cabin: Object.assign({}, DEFAULT_CABIN, s.cabin || {}),
          view: s.view || 'interior',
          locale: s.locale || 'ru',
          designId: s.designId || null
        };
      } catch (e) {}
    }
    return { tech: Object.assign({}, DEFAULT_TECH), cabin: Object.assign({}, DEFAULT_CABIN),
             view: 'interior', locale: 'ru', designId: null };
  }

  function applyDesign(d) {
    var st = readState();
    var cabin = Object.assign({}, st.cabin, d.patch, { designId: d.id });
    var hash = '#/passenger?p=' + enc({
      tech: st.tech, cabin: cabin, view: st.view, locale: st.locale, designId: d.id
    });
    try { sessionStorage.setItem('udOpen', '1'); } catch (e) {}
    location.hash = hash;
    /* Приложение читает p= только при загрузке, поэтому перезагружаем
       с уже готовым адресом — конфигурация и 3D применяются целиком. */
    setTimeout(function () { location.reload(); }, 120);
  }

  var DATA = null, filter = 'all', host, root, grid;

  function isPassenger() { return (location.hash || '').indexOf('#/passenger') === 0; }

  function paint() {
    if (!DATA || !grid) return;
    var st = readState();
    var list = DATA.designs.filter(function (d) {
      if (filter === 'metal') return ['brushed', 'mirror', 'titanium'].indexOf(d.patch.walls) >= 0;
      if (filter === 'gold') return ['gold', 'rose', 'titan-gold', 'champagne'].indexOf(d.patch.walls) >= 0;
      if (filter === 'bronze') return ['bronze', 'copper'].indexOf(d.patch.walls) >= 0;
      return true;
    });
    grid.innerHTML = list.map(function (d) {
      return '<div class="card' + (st.designId === d.id ? ' sel' : '') + '" role="button" tabindex="0"' +
             ' data-id="' + d.id + '" title="' + d.spec.ceiling.replace(/"/g, '') + '">' +
             '<span class="ph"><img src="' + ASSET_BASE + d.id + '.jpg" loading="lazy" alt=""></span>' +
             '<span class="cap"><b>' + d.n + '</b><i>' + d.code + '</i></span></div>';
    }).join('');
    Array.prototype.forEach.call(grid.querySelectorAll('.card'), function (b) {
      var pick = function () {
        var d = DATA.designs.filter(function (x) { return x.id === b.getAttribute('data-id'); })[0];
        if (d) applyDesign(d);
      };
      b.onclick = pick;
      b.onkeydown = function (e) {
        if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); pick(); }
      };
    });
  }

  function build() {
    root.innerHTML =
      '<div class="panel">' +
        '<div class="head"><div><b>Дизайны каталога</b><span class="count">' + DATA.designs.length + '</span></div>' +
        '<button class="x" aria-label="Закрыть">×</button></div>' +
        '<div class="filters">' +
          '<button class="chip' + (filter === 'all' ? ' on' : '') + '" data-f="all">Все</button>' +
          '<button class="chip' + (filter === 'metal' ? ' on' : '') + '" data-f="metal">Сталь</button>' +
          '<button class="chip' + (filter === 'gold' ? ' on' : '') + '" data-f="gold">Золото</button>' +
          '<button class="chip' + (filter === 'bronze' ? ' on' : '') + '" data-f="bronze">Бронза</button>' +
        '</div>' +
        '<div class="grid"></div>' +
        '<div class="foot">Отделка применяется к 3D-кабине и сохраняется в ссылке проекта</div>' +
      '</div>' +
      '<button class="btn"><span>Дизайны каталога</span><b>' + DATA.designs.length + '</b></button>';
    root.querySelector('.btn span').textContent = 'Дизайны каталога';
    grid = root.querySelector('.grid');
    root.querySelector('.x').onclick = function () { setOpen(false); };
    root.querySelector('.btn').onclick = function () { setOpen(true); };
    Array.prototype.forEach.call(root.querySelectorAll('.chip'), function (c) {
      c.onclick = function () {
        filter = c.getAttribute('data-f');
        Array.prototype.forEach.call(root.querySelectorAll('.chip'), function (o) {
          o.className = 'chip' + (o.getAttribute('data-f') === filter ? ' on' : '');
        });
        paint();
      };
    });
  }

  function setOpen(v) {
    root.classList.toggle('open', v);
    if (v) paint();
  }

  function sync() {
    if (!root) return;
    var on = isPassenger();
    root.style.display = on ? 'block' : 'none';
    if (!on) setOpen(false);
  }

  function mount() {
    if (host) return;
    host = document.createElement('div');
    host.id = 'ud-designs-host';
    document.body.appendChild(host);
    var sh = host.attachShadow({ mode: 'open' });
    sh.innerHTML = '<style>' + CSS + '</style><div class="wrap"></div>';
    root = sh.querySelector('.wrap');
    build();
    sync();
    window.addEventListener('hashchange', function () { sync(); if (root.classList.contains('open')) paint(); });
    var keepOpen = false;
    try { keepOpen = sessionStorage.getItem('udOpen') === '1'; } catch (e) {}
    /* если панель открыта после выбора дизайна — рисуем её с задержкой,
       чтобы не конкурировать с инициализацией 3D на слабых устройствах */
    if (keepOpen) setTimeout(function () { setOpen(true); }, 1500);
    else if (/[?&]ud=1\b/.test(location.search)) setOpen(true);
    root.querySelector('.x').addEventListener('click', function () {
      try { sessionStorage.removeItem('udOpen'); } catch (e) {}
    });
  }

  function boot() {
    fetch(ASSET_BASE + 'designs.json', { cache: 'no-cache' })
      .then(function (r) { return r.json(); })
      .then(function (json) { DATA = json; mount(); })
      .catch(function () {});
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();
})();
