/* Фото вместо цветных квадратов в выборе отделок.
   Кнопки материалов в приложении — button.swatch со span.sw (цвет) и span.nm (название).
   Скрипт подставляет реальное фото из parts.json по названию опции и группе отделки.
   Источник фото тот же, что использует заказной лист, поэтому в PDF и на сайте
   видно одно и то же. */
(function () {
  'use strict';

  var PARTS = '/uplift-home-preview/assets/designs/parts.json';
  var IMGROOT = '/uplift-home-preview/assets/';

  /* как подпись группы в интерфейсе соотносится с ключом каталога */
  var LABELS = [
    ['отделка двери', 'door'], ['дверь кабины', 'door'], ['двери', 'door'], ['дверь', 'door'],
    ['задняя стена', 'back'], ['задн', 'back'],
    ['отделка стен', 'walls'], ['стены', 'walls'], ['стен', 'walls'],
    ['пол кабины', 'floor'], ['пол', 'floor'],
    ['потолок', 'ceiling'],
    ['освещение', 'temp'], ['свет', 'temp'],
    ['поручен', 'rail'],
    ['плинтус', 'skirt'],
    ['панель', 'panel']
  ];

  var MAP = null;      /* groupKey -> nameLower -> url */
  var FLAT = null;     /* nameLower -> url (уникальные названия) */

  function imgOf(v) {
    if (!v) return null;
    return IMGROOT + (v.indexOf('parts/') === 0 ? v : 'parts/' + v);
  }

  function build() {
    MAP = {}; FLAT = {};
    var seen = {}, withImg = {};
    (window.__UPLIFT_PARTS.groups || []).forEach(function (g) {
      MAP[g.key] = {};
      g.items.forEach(function (it) {
        var n = String(it.ru || '').toLowerCase().trim();
        seen[n] = (seen[n] || 0) + 1;
        if (!it.img) return;
        MAP[g.key][n] = imgOf(it.img);
        withImg[n] = imgOf(it.img);
      });
    });
    /* без группы применяем только названия, которые встречаются в каталоге один раз */
    Object.keys(withImg).forEach(function (n) { if (seen[n] === 1) FLAT[n] = withImg[n]; });
  }

  function groupOf(el) {
    var g = el.closest ? el.closest('.group') : null;
    var txt = '';
    if (g) {
      var lab = g.querySelector('.group-label');
      txt = ((lab ? lab.textContent : g.textContent) || '').toLowerCase().trim();
    } else {
      var node = el, depth = 0;
      while (node && depth < 7 && !txt) {
        txt = (node.innerText || '').split('\n')[0].toLowerCase().trim();
        node = node.parentElement; depth++;
      }
    }
    if (!txt) return null;
    for (var i = 0; i < LABELS.length; i++) {
      if (txt.indexOf(LABELS[i][0]) >= 0) return LABELS[i][1];
    }
    return null;
  }

  function nameOf(btn) {
    var nm = btn.querySelector('.nm');
    if (!nm) return '';
    var clone = nm.cloneNode(true);
    var em = clone.querySelector('em');
    if (em) em.remove();
    return (clone.textContent || '').toLowerCase().trim();
  }

  function apply(btn) {
    if (!MAP) return;
    var sw = btn.querySelector('.sw');
    if (!sw) return;
    var nm = nameOf(btn);
    var g = groupOf(btn);
    var url = (g && MAP[g] && MAP[g][nm]) || FLAT[nm];
    if (!url) return;
    /* React перерисовывает свотчи — сверяем состояние и восстанавливаем при потере */
    if ((sw.style.backgroundImage || '').indexOf(url) !== -1) { sw.classList.add('sw-ph'); return; }
    sw.style.backgroundImage = 'url("' + url + '")';
    sw.style.backgroundSize = 'cover';
    sw.style.backgroundPosition = 'center';
    sw.style.backgroundRepeat = 'no-repeat';
    sw.classList.add('sw-ph');
  }

  function scan(root) {
    var list = (root || document).querySelectorAll('button.swatch');
    for (var i = 0; i < list.length; i++) apply(list[i]);
  }

  function css() {
    if (document.getElementById('sw-photo-css')) return;
    var s = document.createElement('style');
    s.id = 'sw-photo-css';
    s.textContent =
      'button.swatch .sw{width:46px;height:46px;border-radius:8px;' +
      'box-shadow:inset 0 0 0 1px rgba(0,0,0,.10),0 1px 2px rgba(0,0,0,.06);' +
      'transition:transform .15s}' +
      'button.swatch:hover .sw{transform:scale(1.04)}' +
      'button.swatch .sw.sw-ph{image-rendering:auto}';
    document.head.appendChild(s);
  }

  function boot() {
    fetch(PARTS, { cache: 'no-cache' })
      .then(function (r) { return r.json(); })
      .then(function (json) {
        window.__UPLIFT_PARTS = json;
        build(); css(); scan();
        var mo = new MutationObserver(function (muts) {
          for (var i = 0; i < muts.length; i++) {
            var added = muts[i].addedNodes;
            for (var j = 0; j < added.length; j++) {
              var n = added[j];
              if (n.nodeType !== 1) continue;
              if (n.matches && n.matches('button.swatch')) apply(n);
              else if (n.querySelectorAll) scan(n);
            }
          }
        });
        mo.observe(document.body, { childList: true, subtree: true });
        setInterval(function () { scan(); }, 500);
      })
      .catch(function () {});
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();
})();
