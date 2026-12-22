/* Заказной лист — печатный документ по составленной конфигурации.
   Данные: ../designs/parts.json (каталог деталей), ../designs/designs.json (фото кабин).
   Состояние берётся из hash-параметра p= так же, как в панели дизайнов. */
(function () {
  'use strict';

  var BASE = '/uplift-home-preview/assets/designs/';
  var IMGROOT = '/uplift-home-preview/assets/';
  function partImg(v){ return v ? IMGROOT + (v.indexOf('parts/') === 0 ? v : 'parts/' + v) : null; }
  function cabinImg(id){ return id ? BASE + id + '.jpg' : null; }
  var LS_KEY = 'uplift.orders.v1';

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

  function enc(o) {
    return btoa(unescape(encodeURIComponent(JSON.stringify(o))))
      .replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  }
  function dec(s) {
    return JSON.parse(decodeURIComponent(escape(
      atob(s.replace(/-/g, '+').replace(/_/g, '/')))));
  }
  function state() {
    var p = new URLSearchParams((location.hash.split('?')[1] || '')).get('p');
    if (p) {
      try {
        var s = dec(p);
        return { tech: Object.assign({}, DEFAULT_TECH, s.tech || {}),
                 cabin: Object.assign({}, DEFAULT_CABIN, s.cabin || {}),
                 designId: s.designId || null };
      } catch (e) {}
    }
    return { tech: Object.assign({}, DEFAULT_TECH), cabin: Object.assign({}, DEFAULT_CABIN), designId: null };
  }

  function hashi(str) {
    var h = 5381;
    for (var i = 0; i < str.length; i++) h = ((h << 5) + h + str.charCodeAt(i)) >>> 0;
    return h;
  }
  function pad(n) { return n < 10 ? '0' + n : '' + n; }
  function today() { var d = new Date(); return pad(d.getDate()) + '.' + pad(d.getMonth() + 1) + '.' + d.getFullYear(); }

  /* Номер заказа фиксируется за конфигурацией и не меняется при повторной печати */
  function orderFor(st) {
    var key = JSON.stringify({ t: st.tech, c: st.cabin, d: st.designId });
    var store = {};
    try { store = JSON.parse(localStorage.getItem(LS_KEY) || '{}'); } catch (e) {}
    if (store[key]) return store[key];
    var h = hashi(key);
    var d = new Date();
    var no = 'UPL-' + String(d.getFullYear()).slice(2) + pad(d.getMonth() + 1) + pad(d.getDate()) +
             '-' + ('000' + (h % 65536).toString(16).toUpperCase()).slice(-4);
    var rec = { no: no, date: today(), code: ('000' + (h % 46656).toString(36).toUpperCase()).slice(-3) +
                                             ('0000' + (h % 1296).toString(36).toUpperCase()).slice(-2) };
    store[key] = rec;
    try { localStorage.setItem(LS_KEY, JSON.stringify(store)); } catch (e) {}
    return rec;
  }

  var P = null, D = null;

  function group(key) { return (P.groups || []).filter(function (g) { return g.key === key; })[0]; }
  function item(key, id) {
    var g = group(key);
    if (!g) return null;
    return g.items.filter(function (i) { return i.id === id; })[0] || null;
  }
  function cabinOf(st) {
    if (!st.designId && st.cabin && st.cabin.designId) st.designId = st.cabin.designId;
    if (!D || !st.designId) return null;
    return D.designs.filter(function (d) { return d.id === st.designId; })[0] || null;
  }

  function row(label, value) {
    return '<tr><td class="k">' + label + '</td><td class="v">' + (value || '—') + '</td></tr>';
  }
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"]/g, function (c) { return ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'})[c]; }); }

  function build(st) {
    var ord = orderFor(st);
    var cab = cabinOf(st);
    var series = (P.series || []).filter(function (s) { return s.id === st.tech.seriesId; })[0] || { code: 'UPL', name: '' };

    var picks = [
      ['walls', st.cabin.walls, 'Стены кабины'],
      ['back', st.cabin.back, 'Задняя стена'],
      ['floor', st.cabin.floor, 'Пол кабины'],
      ['ceiling', st.cabin.ceiling, 'Потолок'],
      ['temp', st.cabin.temp, 'Освещение'],
      ['door', st.cabin.door, 'Дверь кабины'],
      ['rail', st.cabin.rail, 'Поручень'],
      ['skirt', st.cabin.skirt, 'Плинтус'],
      ['panel', st.cabin.panel, 'Панель управления']
    ].map(function (p) {
      return { key: p[0], label: p[2], it: item(p[0], p[1]) };
    }).filter(function (p) { return p.it; });

    var positions = [];
    if (cab) positions.push({ code: 'UPL-CB-' + ('00' + cab.n).slice(-3), name: 'Кабина в сборе — дизайн ' + cab.n,
                              img: cabinImg(cab.id), note: cab.code });
    picks.forEach(function (p) {
      positions.push({ code: p.it.code, name: p.it.ru, img: partImg(p.it.img),
                       note: p.label, hex: p.it.hex });
    });
    if (st.cabin.mirror) positions.push({ code: 'UPL-MR-01', name: 'Зеркало в кабине', img: null, note: 'Зеркало', hex: '#C9D3D6' });

    var techRows = [
      ['Грузоподъёмность', st.tech.load + ' кг'],
      ['Скорость', String(st.tech.speed).replace('.', ',') + ' м/с'],
      ['Остановок', st.tech.stops],
      ['Высота этажа', st.tech.floorHeight + ' мм'],
      ['Кабина (Ш×Г×В)', st.tech.cabinW + '×' + st.tech.cabinD + '×' + st.tech.cabinH + ' мм'],
      ['Шахта (Ш×Г)', st.tech.shaftW + '×' + st.tech.shaftD + ' мм'],
      ['Проём двери', st.tech.doorW + '×' + st.tech.doorH + ' мм'],
      ['Приямок / верх', st.tech.pit + ' / ' + st.tech.overhead + ' мм'],
      ['Машинное помещение', st.tech.mrl ? 'без МП (MRL)' : 'с МП']
    ];

    var thumb = function (p) {
      if (p.img) return '<span class="os-th"><img src="' + p.img + '" alt=""></span>';
      return '<span class="os-th os-chip" style="background:' + (p.hex || '#ddd') + '"></span>';
    };

    var cardsHtml = positions.filter(function (p) { return p.img; }).map(function (p) {
      return '<div class="os-card">' +
        '<div class="os-card-img"><img src="' + p.img + '" alt=""></div>' +
        '<div class="os-card-body">' +
          '<div class="os-code">' + esc(p.code) + '</div>' +
          '<div class="os-name">' + esc(p.name) + '</div>' +
          (p.note ? '<div class="os-note">' + esc(p.note) + '</div>' : '') +
        '</div></div>';
    }).join('');

    var swatches = picks.filter(function (p) { return !p.it.img; }).map(function (p) {
      return '<div class="os-sw"><span style="background:' + (p.it.hex || '#ddd') + '"></span>' +
             '<b>' + esc(p.it.code) + '</b>' + esc(p.it.ru) + '</div>';
    }).join('');

    return '' +
    '<div class="os-page">' +
      '<div class="os-head">' +
        '<div><div class="os-brand">UPLIFT SYSTEMS</div>' +
        '<div class="os-doc">ЗАКАЗНАЯ СПЕЦИФИКАЦИЯ</div></div>' +
        '<div class="os-head-right"><div class="os-no">' + ord.no + '</div>' +
        '<div class="os-date">Дата заказа: ' + ord.date + '</div></div>' +
      '</div>' +
      '<div class="os-meta">' +
        '<div><span>Номер заказа</span><b>' + ord.no + '</b></div>' +
        '<div><span>Код проекта</span><b>' + ord.code + '</b></div>' +
        '<div><span>Изделие</span><b>' + esc(P.meta.product) + '</b></div>' +
        '<div><span>Серия</span><b>' + esc(series.code) + ' · ' + esc(series.name) + '</b></div>' +
      '</div>' +
      (cab ? '<div class="os-hero"><img src="' + cabinImg(cab.id) + '" alt=""></div>' : '') +
      '<table class="os-spec">' + techRows.map(function (r) { return row(r[0], r[1]); }).join('') + '</table>' +
      '<div class="os-legal">Документ сформирован конфигуратором Uplift Systems ' + ord.date +
        '. Изображения отделок носят иллюстративный характер; точный материал и оттенок подтверждает образец. ' +
        'Габариты уточняются по опросному листу и габаритному чертежу до подписания договора.</div>' +
    '</div>' +

    '<div class="os-page">' +
      '<div class="os-h2">СПЕЦИФИКАЦИЯ ПОЗИЦИЙ</div>' +
      '<div class="os-h2-sub">' + ord.no + ' · ' + ord.date + '</div>' +
      '<table class="os-table"><thead><tr><th>№</th><th>Артикул</th><th>Наименование</th><th>Позиция</th><th class="c">Кол.</th></tr></thead><tbody>' +
      positions.map(function (p, i) {
        return '<tr><td class="c">' + (i + 1) + '</td><td class="mono">' + esc(p.code) + '</td>' +
               '<td>' + esc(p.name) + '</td><td class="th">' + thumb(p) + '</td><td class="c">1</td></tr>';
      }).join('') +
      '</tbody></table>' +
      '<div class="os-total">Итого позиций: <b>' + positions.length + '</b> · Все позиции в единственном экземпляре</div>' +
    '</div>' +

    '<div class="os-page">' +
      '<div class="os-h2">ВЫБРАННЫЕ ДЕТАЛИ</div>' +
      '<div class="os-h2-sub">Фотографии и артикулы позиций заказа ' + ord.no + '</div>' +
      '<div class="os-cards">' + (cardsHtml || '<div class="os-empty">Нет позиций с фотографиями</div>') + '</div>' +
      (swatches ? '<div class="os-h3">Материалы и цветовые решения</div><div class="os-sws">' + swatches + '</div>' : '') +
    '</div>' +

    '<div class="os-page">' +
      '<div class="os-h2">ПРИМЕЧАНИЯ И ПОДПИСИ</div>' +
      '<div class="os-h2-sub">' + ord.no + ' · ' + ord.date + ' · код проекта ' + ord.code + '</div>' +
      '<ol class="os-notes">' +
        '<li>Документ сформирован автоматически конфигуратором Uplift Systems по проекту ' + ord.code +
          ' и содержит ' + positions.length + ' позиций.</li>' +
        '<li>Артикулы соответствуют каталогу отделок; при замене материала или цвета артикул меняется, ' +
          'заказ оформляется по артикулам настоящего листа.</li>' +
        '<li>Изображения отделок носят иллюстративный характер. Точный оттенок, фактуру и рисунок ' +
          'подтверждает физический образец материала.</li>' +
        '<li>Габариты кабины, шахты, приямка и верхнего перекрытия уточняются по опросному листу ' +
          'и габаритному чертежу до подписания договора.</li>' +
        '<li>Стоимость, сроки поставки и условия оплаты фиксируются в коммерческом предложении и договоре. ' +
          'Настоящий документ не является офертой.</li>' +
      '</ol>' +
      '<div class="os-sign">' +
        '<div><span>Заказчик</span><i></i><em>подпись / ФИО / дата</em></div>' +
        '<div><span>Uplift Systems</span><i></i><em>подпись / ФИО / дата</em></div>' +
      '</div>' +
      '<div class="os-legal">Uplift Systems · конфигуратор пассажирских лифтов · документ ' + ord.no + '</div>' +
    '</div>';
  }

  var host, btn, busy = false;

  function css() {
    return [
      '.os-wrap{position:fixed;inset:0;z-index:2147483600;background:#f3f3f1;overflow:auto;display:none}',
      '.os-wrap.on{display:block}',
      '.os-bar{position:sticky;top:0;z-index:2;display:flex;gap:10px;align-items:center;padding:12px 18px;',
      'background:rgba(20,20,18,.96);color:#efeae0;font:13px/1.4 -apple-system,BlinkMacSystemFont,"Segoe UI",Roboto,Arial,sans-serif}',
      '.os-bar b{font-size:13.5px;font-weight:600}',
      '.os-bar .sp{flex:1}',
      '.os-b{border:1px solid rgba(255,255,255,.2);background:transparent;color:#efeae0;border-radius:8px;',
      'padding:8px 14px;cursor:pointer;font:inherit}',
      '.os-b.prim{background:#c9a961;border-color:#c9a961;color:#1b1b18;font-weight:600}',
      '.os-pages{padding:18px;display:flex;flex-direction:column;gap:18px;align-items:center}',
      '.os-page{width:210mm;min-height:297mm;background:#fff;box-sizing:border-box!important;box-shadow:0 6px 24px rgba(0,0,0,.12);',
      'padding:14mm 13mm;box-sizing:border-box;font:11px/1.45 -apple-system,BlinkMacSystemFont,"Segoe UI",Roboto,Arial,sans-serif;color:#1a1a1a}',
      '.os-head{display:flex;justify-content:space-between;align-items:flex-start;border-bottom:1.5px solid #111;padding-bottom:8px}',
      '.os-brand{font-size:15px;font-weight:700;letter-spacing:.14em}',
      '.os-doc{font-size:10px;letter-spacing:.16em;color:#666;margin-top:3px}',
      '.os-head-right{text-align:right}',
      '.os-no{font-size:15px;font-weight:700;letter-spacing:.04em}',
      '.os-date{font-size:10px;color:#666;margin-top:2px}',
      '.os-meta{display:grid;grid-template-columns:repeat(4,1fr);gap:8px;margin:12px 0}',
      '.os-meta div{border:1px solid #e3e3e3;border-radius:6px;padding:7px 9px}',
      '.os-meta span{display:block;font-size:8.5px;letter-spacing:.08em;text-transform:uppercase;color:#888}',
      '.os-meta b{font-size:11px}',
      '.os-hero{height:96mm;display:grid;place-items:center;border:1px solid #e3e3e3;border-radius:6px;overflow:hidden;margin-bottom:10px;background:#fafafa}',
      '.os-hero img{height:100%!important;width:auto!important;max-width:100%;max-height:100%;object-fit:contain}',
      '.os-spec{width:100%;border-collapse:collapse}',
      '.os-spec td{border-bottom:1px solid #eee;padding:5px 4px;font-size:10.5px}',
      '.os-spec .k{color:#777;width:38%}',
      '.os-spec .v{font-weight:600}',
      '.os-spec-2 .k{width:45%}',
      '.os-h2{font-size:13px;font-weight:700;letter-spacing:.1em;border-bottom:1.5px solid #111;padding-bottom:6px}',
      '.os-h2-sub{font-size:9.5px;color:#777;margin:4px 0 12px;letter-spacing:.06em}',
      '.os-h3{font-size:11px;font-weight:700;margin:14px 0 8px;letter-spacing:.06em}',
      '.os-table{width:100%;border-collapse:collapse}',
      '.os-table th{font-size:9px;letter-spacing:.08em;text-transform:uppercase;color:#777;text-align:left;',
      'border-bottom:1px solid #ccc;padding:6px 4px}',
      '.os-table td{border-bottom:1px solid #eee;padding:5px 4px;font-size:10px;vertical-align:middle}',
      '.os-table .c{text-align:center}',
      '.os-table .mono{font-family:ui-monospace,Menlo,monospace;font-size:9.5px}',
      '.os-table .th{width:16mm}',
      '.os-th{display:grid;place-items:center;width:14mm;height:11mm;border:1px solid #e6e6e6;border-radius:3px;overflow:hidden}',
      '.os-th img{height:11mm!important;width:auto!important;max-width:100%;object-fit:contain}',
      '.os-chip{display:block;width:14mm;height:11mm}',
      '.os-total{margin-top:10px;font-size:10px;color:#555}',
      '.os-cards{display:grid;grid-template-columns:repeat(3,1fr);gap:9px}',
      '.os-card{border:1px solid #e6e6e6;border-radius:6px;overflow:hidden}',
      '.os-card-img{height:34mm;display:grid;place-items:center;background:#fafafa}',
      '.os-card-img img{height:34mm!important;width:auto!important;max-width:100%;object-fit:contain}',
      '.os-card-body{padding:6px 7px}',
      '.os-code{font-family:ui-monospace,Menlo,monospace;font-size:9px;color:#8a6a3a;letter-spacing:.04em}',
      '.os-name{font-size:10px;font-weight:600;margin-top:2px}',
      '.os-note{font-size:8.5px;color:#888;margin-top:2px}',
      '.os-sws{display:grid;grid-template-columns:repeat(3,1fr);gap:7px}',
      '.os-sw{display:flex;align-items:center;gap:7px;border:1px solid #eee;border-radius:5px;padding:5px 7px;font-size:9.5px}',
      '.os-sw span{width:9mm;height:7mm;border-radius:3px;border:1px solid rgba(0,0,0,.08);flex:0 0 auto}',
      '.os-sw b{font-family:ui-monospace,Menlo,monospace;font-weight:600;font-size:8.5px;color:#8a6a3a}',
      '.os-legal{margin-top:auto;padding-top:10px;font-size:8.5px;line-height:1.5;color:#777;border-top:1px solid #eee}',
      '.os-sign{display:grid;grid-template-columns:1fr 1fr;gap:16px;margin:18mm 0 0}',
      '.os-sign div{font-size:9.5px;color:#555}',
      '.os-sign i{display:block;border-bottom:1px solid #999;height:10mm;margin:4px 0 2px}',
      '.os-sign em{font-style:normal;font-size:8px;color:#999}',
      '.os-empty{color:#999;font-size:10px}',
      '.os-notes{margin:6px 0 0;padding-left:16px;font-size:10.5px;line-height:1.7;color:#333}',
      '.os-notes li{margin-bottom:5px}',
      '@media print{@page{size:A4;margin:0}',
      ' body>*:not(#os-host){display:none!important}',
      ' #os-host{display:block!important}',
      ' .os-wrap{position:static;background:#fff;overflow:visible}',
      ' .os-bar{display:none}',
      ' .os-pages{padding:0;gap:0}',
      ' .os-page{box-shadow:none;break-after:page;page-break-after:always;min-height:auto;height:297mm;width:210mm}',
      ' .os-page:last-child{break-after:auto;page-break-after:auto}}'
    ].join('');
  }

  function render(st) {
    host.innerHTML = '<style>' + css() + '</style>' +
      '<div class="os-wrap on"><div class="os-bar"><b>Заказной лист</b>' +
      '<span class="sp"></span>' +
      '<button class="os-b prim" id="os-print">Скачать PDF</button>' +
      '<button class="os-b" id="os-close">Закрыть</button></div>' +
      '<div class="os-pages">' + build(st) + '</div></div>';
    host.querySelector('#os-print').onclick = function () { window.print(); };
    host.querySelector('#os-close').onclick = function () { host.querySelector('.os-wrap').classList.remove('on'); };
    var imgs = [].slice.call(host.querySelectorAll('img'));
    return Promise.all(imgs.map(function (im) {
      return im.complete ? Promise.resolve() : new Promise(function (r) { im.onload = im.onerror = r; });
    }));
  }

  function mount(st) {
    if (!host) {
      host = document.createElement('div');
      host.id = 'os-host';
      document.body.appendChild(host);
    }
    return render(st);
  }

  function open() {
    if (busy || !P || !D) return;
    busy = true;
    var b = document.getElementById('os-launch');
    if (b) b.textContent = 'Формирую…';
    mount(state()).then(function () {
      busy = false;
      if (b) b.textContent = 'Заказной лист';
    });
  }

  function isPassenger() { return (location.hash || '').indexOf('#/passenger') === 0; }

  function ui() {
    if (document.getElementById('os-launch')) return;
    btn = document.createElement('div');
    btn.id = 'os-launch';
    btn.textContent = 'Заказной лист';
    btn.style.cssText = 'position:fixed;left:22px;bottom:70px;z-index:2147483000;padding:11px 16px;' +
      'border:1px solid rgba(255,255,255,.16);border-radius:999px;background:rgba(18,18,16,.94);' +
      'color:#f2ede2;font:500 13px/1 -apple-system,BlinkMacSystemFont,"Segoe UI",Roboto,Arial,sans-serif;' +
      'cursor:pointer;backdrop-filter:blur(10px);box-shadow:0 8px 26px rgba(0,0,0,.35)';
    btn.onclick = open;
    document.body.appendChild(btn);
    var sync = function () { btn.style.display = isPassenger() ? '' : 'none'; };
    sync();
    window.addEventListener('hashchange', sync);
  }

  function boot() {
    Promise.all([
      fetch(BASE + 'parts.json', { cache: 'no-cache' }).then(function (r) { return r.json(); }),
      fetch(BASE + 'designs.json', { cache: 'no-cache' }).then(function (r) { return r.json(); })
    ]).then(function (res) { P = res[0]; D = res[1]; ui(); })
      .catch(function () {});
    if (/[?&]os=1\b/.test(location.search)) {
      var t = setInterval(function () {
        if (P && D) { clearInterval(t); open(); }
      }, 200);
    }
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();
})();
