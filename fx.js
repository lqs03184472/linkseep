/* =========================================================
   LinkSeep Team · 视觉特效层 fx.js
   ---------------------------------------------------------
   配合 fx.css 使用，包含八种效果与一个主题切换组件：
     01 导航流体高亮（.nav-fluid）
     02 卡片追光（.fx-spot / .fx-glow）
     03 错落浮现（.fx-reveal / .is-in）
     04 原位展开（.fx-peek-btn / dialog.fx-peek）
     05 磁吸按钮（.btn.is-magnet）
     06 一键总览（dialog.fx-overview，按钮 data-fx-overview）
     07 透视轮播（.fx-carousel / .fx-slide）
     08 玻璃停靠栏（.fx-dock，含主题切换按钮）
     09 首屏链路星图（.hero-net：主页 Hero 背景 Canvas，指针接入发光链路）
   全部支持键盘操作；prefers-reduced-motion 下自动降级；
   打印时由 fx.css 隐藏；无 JS 时页面保持完整可读。
   ========================================================= */
(function () {
  'use strict';

  var root = document.documentElement;
  var reduce = false;
  try { reduce = !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches); } catch (e) {}
  var finePointer = false;
  try { finePointer = !!(window.matchMedia && window.matchMedia('(hover: hover) and (pointer: fine)').matches); } catch (e) {}

  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }
  function raf(fn) {
    if (window.requestAnimationFrame) return window.requestAnimationFrame(fn);
    return setTimeout(fn, 16);
  }
  function on(el, ev, fn, opt) { if (el) el.addEventListener(ev, fn, opt || false); }

  /* ============ 01 导航流体高亮 ============ */
  function initNavFluid() {
    var nav = document.querySelector('.site-nav');
    if (!nav || reduce) return;
    var fluid = document.createElement('span');
    fluid.className = 'nav-fluid';
    fluid.setAttribute('aria-hidden', 'true');
    nav.appendChild(fluid);
    root.classList.add('fx-nav-ready');

    var links = Array.prototype.slice.call(nav.querySelectorAll('a'));
    var cur = null;
    function moveTo(a) {
      if (!a) { fluid.classList.remove('is-on'); return; }
      var nr = nav.getBoundingClientRect();
      var r = a.getBoundingClientRect();
      if (!r.width) { fluid.classList.remove('is-on'); return; }
      var cs = getComputedStyle(nav);
      var bl = parseFloat(cs.borderLeftWidth || '0') || 0;
      var bt = parseFloat(cs.borderTopWidth || '0') || 0;
      fluid.style.width = r.width + 'px';
      fluid.style.height = r.height + 'px';
      fluid.style.transform = 'translate(' + (r.left - nr.left - bl + (nav.scrollLeft || 0)) + 'px,' + (r.top - nr.top - bt + (nav.scrollTop || 0)) + 'px)';
      fluid.classList.add('is-on');
    }
    function rest() {
      var a = nav.querySelector('a[aria-current="page"]');
      moveTo(a || null);
    }
    links.forEach(function (a) {
      on(a, 'mouseenter', function () { moveTo(a); });
      on(a, 'focus', function () { moveTo(a); });
    });
    on(nav, 'mouseleave', rest);
    on(nav, 'scroll', rest);
    on(nav, 'focusout', function (e) {
      if (!nav.contains(e.relatedTarget)) rest();
    });
    on(window, 'resize', rest);
    on(window, 'load', rest);
    if (window.ResizeObserver) {
      try { new ResizeObserver(rest).observe(nav); } catch (eRO) {}
    }
    if (document.fonts && document.fonts.ready) document.fonts.ready.then(rest).catch(function () {});
    setTimeout(rest, 120);
    setTimeout(rest, 500);
    setTimeout(rest, 1200);
    rest();
  }

  /* ============ 02 卡片追光 ============ */
  function initSpotlight() {
    if (reduce || !finePointer) return;
    var SEL = '.work-card, .entry-card, .track-card, .layer-card, .lcard, .path-card, .term-card, .pub-sheet, .hud, .lesson-pitfall, .about-card, .step-card, .capstone-step, .route-card';
    var nodes = Array.prototype.slice.call(document.querySelectorAll(SEL)).filter(function (el) {
      return !el.classList.contains('fx-spot') && !el.closest('.fx-dock, dialog, .lesson-rail, .rail-list');
    });
    if (!nodes.length) return;
    nodes.forEach(function (el) {
      el.classList.add('fx-spot');
      var glow = document.createElement('span');
      glow.className = 'fx-glow';
      glow.setAttribute('aria-hidden', 'true');
      el.appendChild(glow);
    });
    var frame = 0, pending = null;
    document.addEventListener('pointermove', function (e) {
      var host = e.target && e.target.closest ? e.target.closest('.fx-spot') : null;
      if (!host) return;
      pending = { host: host, x: e.clientX, y: e.clientY };
      if (frame) return;
      frame = raf(function () {
        frame = 0;
        if (!pending) return;
        var h = pending.host, r = h.getBoundingClientRect();
        h.style.setProperty('--mx', (pending.x - r.left).toFixed(1) + 'px');
        h.style.setProperty('--my', (pending.y - r.top).toFixed(1) + 'px');
        pending = null;
      });
    }, { passive: true });
  }

  /* ============ 03 错落浮现 ============ */
  function initReveal() {
    if (reduce || !('IntersectionObserver' in window)) return;
    var SEL = '.home-sec, .entry-grid > *, .work-grid > *, .track-grid > *, .layer-grid > *, .lesson-list > *, .path-card, .glossary-group, .lesson-sec, .lesson-pitfall, .path-step, .capstone-step, .hud, .learn-search, .record-card, .site-foot-base';
    var nodes = Array.prototype.slice.call(document.querySelectorAll(SEL)).filter(function (el) {
      return !el.closest('.fx-dock, dialog, .lesson-rail, .rail-list, .lesson-toc');
    });
    if (!nodes.length) return;
    root.classList.add('fx-io');
    nodes.forEach(function (el, i) {
      el.classList.add('fx-reveal');
      el.style.setProperty('--fx-d', Math.min(i, 5) * 55 + 'ms');
    });
    var io = new IntersectionObserver(function (entries) {
      entries.forEach(function (en) {
        if (en.isIntersecting) {
          en.target.classList.add('is-in');
          io.unobserve(en.target);
        }
      });
    }, { rootMargin: '0px 0px -8% 0px', threshold: 0.06 });
    nodes.forEach(function (el) {
      if (el.getBoundingClientRect().top < window.innerHeight * 0.92) el.classList.add('is-in');
      else io.observe(el);
    });
  }

  /* ============ 04 原位展开（项目卡片 → 全屏档案预览） ============ */
  function initPeek() {
    var dlg = document.createElement('dialog');
    dlg.className = 'fx-peek';
    dlg.setAttribute('aria-labelledby', 'fxPeekTitle');
    dlg.innerHTML = '<div class="fx-peek-inner"></div>';
    document.body.appendChild(dlg);
    var inner = dlg.querySelector('.fx-peek-inner');
    var host = null;
    var opener = null;

    function close() {
      if (typeof dlg.close === 'function') dlg.close();
      else dlg.removeAttribute('open');
    }
    function open(card) {
      host = card;
      opener = document.activeElement;
      /* 按优先级取元素（querySelector 的逗号列表是按文档顺序匹配的，会选中前面的无关节点） */
      function pick(sel) { for (var i = 0; i < sel.length; i++) { var n = card.querySelector(sel[i]); if (n) return n; } return null; }
      var media = card.querySelector('img');
      var kicker = pick(['.work-kicker', '.eyebrow', '.work-en']);
      var titleEl = pick(['h2', 'h3', '.work-title', '.entry-title', '.track-name', '.lcard-title', 'b']);
      var subEl = pick(['.work-en', '.work-summary', '.work-sum', '.work-meta', '.entry-desc', '.track-desc', '.lcard-goal', '.work-desc', '.track-en', '.path-en']);
      var descEl = pick(['.work-summary', '.entry-desc', '.track-desc', '.lcard-goal', '.work-desc', '.path-goal', 'p']);
      var title = titleEl ? titleEl.textContent.trim() : '作品预览';
      var sub = subEl && subEl !== titleEl ? subEl.textContent.trim() : '';
      var desc = descEl && descEl !== subEl && descEl !== titleEl ? descEl.textContent.trim() : '';
      var hrefEl = card.querySelector('a[href]');
      var href = card.getAttribute('href') || card.getAttribute('data-fx-href') || (hrefEl ? hrefEl.getAttribute('href') : '');
      var kickerText = kicker ? kicker.textContent.trim() : '';
      var tags = Array.prototype.slice.call(card.querySelectorAll('.work-tags em, .tag, .lcard-tag, .lcard-meta span')).map(function (t) { return t.textContent.trim(); }).filter(Boolean).slice(0, 5);
      var crgb = card.style.getPropertyValue('--crgb') || '';
      var hasMedia = !!(media && media.getAttribute('src'));
      inner.style.setProperty('--crgb', crgb || '127,226,255');
      inner.classList.toggle('no-media', !hasMedia);
      inner.innerHTML =
        '<div class="fx-peek-media' + (hasMedia ? '' : ' no-media') + '">' +
          (hasMedia ? '<img src="' + esc(media.getAttribute('src')) + '" alt="">' : '') +
        '</div>' +
        '<div class="fx-peek-body">' +
          '<button type="button" class="fx-peek-close" data-fx-peek-close aria-label="关闭预览">✕</button>' +
          '<p class="fx-peek-kicker">' + esc(kickerText || 'LinkSeep') + '</p>' +
          '<h2 id="fxPeekTitle">' + esc(title) + '</h2>' +
          (sub ? '<p class="fx-peek-sub">' + esc(sub) + '</p>' : '') +
          (desc ? '<p class="fx-peek-desc">' + esc(desc) + '</p>' : '') +
          (tags.length ? '<ul class="fx-peek-tags">' + tags.map(function (t) { return '<li>' + esc(t) + '</li>'; }).join('') + '</ul>' : '') +
          '<div class="btn-row">' +
            (href ? '<a class="btn btn-primary" href="' + esc(href) + '">打开完整页面 <span aria-hidden="true">→</span></a>' : '') +
            '<button type="button" class="btn btn-ghost" data-fx-peek-close>关闭</button>' +
          '</div>' +
        '</div>';
      if (typeof dlg.showModal === 'function') dlg.showModal();
      else dlg.setAttribute('open', '');
      var first = dlg.querySelector('.fx-peek-close');
      if (first) try { first.focus(); } catch (e) {}
    }
    on(dlg, 'click', function (e) {
      if (e.target === dlg || !!(e.target.closest && e.target.closest('[data-fx-peek-close]'))) close();
    });
    on(dlg, 'close', function () {
      if (host) {
        var b = host.querySelector('.fx-peek-btn');
        if (b) b.focus();
      } else if (opener && opener.focus) try { opener.focus(); } catch (e) {}
      host = null;
    });
    var cards = Array.prototype.slice.call(document.querySelectorAll('a.work-card[href^="work.html#"], .lcard, .path-card'));
    cards.forEach(function (card) {
      if (card.querySelector('.fx-peek-btn')) return;
      var btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'fx-peek-btn';
      var labelEl = card.querySelector('.work-title, .lcard-title, h2, h3, b');
      btn.setAttribute('aria-label', '快速预览：' + ((labelEl || {}).textContent || '项目').trim());
      btn.innerHTML = '⤢';
      card.classList.add('fx-peek-host');
      btn.addEventListener('click', function (e) {
        e.preventDefault();
        e.stopPropagation();
        open(card);
      });
      card.appendChild(btn);
    });
  }

  /* ============ 05 磁吸按钮 ============ */
  function initMagnet() {
    if (reduce || !finePointer) return;
    var btns = Array.prototype.slice.call(document.querySelectorAll('.btn'));
    btns.forEach(function (b) {
      if (b.closest('dialog, .fx-dock') || b.classList.contains('is-magnet')) return;
      b.classList.add('is-magnet');
      var frame = 0, tx = 0, ty = 0;
      function apply() {
        frame = 0;
        b.style.transform = 'translate(' + tx.toFixed(1) + 'px,' + ty.toFixed(1) + 'px)';
      }
      function leave() {
        tx = 0; ty = 0;
        if (!frame) frame = raf(apply);
      }
      on(b, 'pointermove', function (e) {
        if (e.pointerType === 'touch') return;
        var r = b.getBoundingClientRect();
        tx = ((e.clientX - (r.left + r.width / 2)) / r.width) * 10;
        ty = ((e.clientY - (r.top + r.height / 2)) / r.height) * 8;
        tx = Math.max(-8, Math.min(8, tx));
        ty = Math.max(-6, Math.min(6, ty));
        if (!frame) frame = raf(apply);
      });
      on(b, 'pointerleave', leave);
      on(b, 'blur', leave);
    });
  }

  /* ============ 06 一键总览 ============ */
  function initOverview() {
    var catalog = window.LS_CATALOG;
    if (!catalog || !catalog.lessons) return;
    var trigger = document.querySelector('[data-fx-overview]');
    if (!trigger) return;
    var dlg = document.createElement('dialog');
    dlg.className = 'fx-overview';
    dlg.setAttribute('aria-labelledby', 'fxOvTitle');
    dlg.innerHTML =
      '<div class="fx-ov-inner">' +
        '<div class="fx-ov-head">' +
          '<div><p class="eyebrow"><span class="dot" aria-hidden="true"></span>Overview</p><h2 id="fxOvTitle">全站总览</h2></div>' +
          '<div class="fx-ov-tools">' +
            '<label class="sr-only" for="fxOvFilter">筛选页面或课程</label>' +
            '<div class="ls-search ls-search-sm"><svg class="ls-search-ico" viewBox="0 0 20 20" aria-hidden="true" width="16" height="16"><circle cx="8.8" cy="8.8" r="5.3"/><path d="M12.8 12.8 17 17"/></svg>' +
            '<input id="fxOvFilter" type="search" placeholder="输入关键词，如 dify、响应式…" autocomplete="off"></div>' +
            '<button type="button" class="btn-sm" data-fx-ov-close>关闭 <kbd>Esc</kbd></button>' +
          '</div>' +
        '</div>' +
        '<p class="fx-ov-count" id="fxOvCount" role="status" aria-live="polite"></p>' +
        '<div class="fx-ov-body" id="fxOvBody"></div>' +
      '</div>';
    document.body.appendChild(dlg);

    /* 站点页面清单优先取 learn-data.js（随 build 生成，新增页面只改 build.mjs 一处） */
    var pageItems = (catalog.pages && catalog.pages.length ? catalog.pages : [
      { title: '主页', href: 'index.html' },
      { title: '沉浸式展厅', href: 'gallery.html' },
      { title: '教程中心', href: 'learn.html' },
      { title: '学习路线', href: 'paths.html' },
      { title: '术语表', href: 'glossary.html' },
      { title: '学习记录', href: 'record.html' },
      { title: '发布作品', href: 'publish.html' },
      { title: '关于我们', href: 'about.html' }
    ]).map(function (p) { return { title: p.title, meta: p.href, href: p.href }; });

    var groups = [
      { key: 'page', name: '站点页面', items: pageItems },
      { key: 'matrix', name: '项目矩阵', items: [] },
      { key: 'web', name: '网站开发', items: [] },
      { key: 'dify', name: 'Dify 工作流', items: [] },
      { key: 'tips', name: '实用小技巧', items: [] }
    ];
    var byKey = {};
    groups.forEach(function (g) { byKey[g.key] = g; });
    (catalog.matrix || []).forEach(function (m) {
      if (!m || !m.title) return;
      var metaBits = ['项目矩阵', m.catName || '项目', m.badge || ''].filter(Boolean);
      byKey.matrix.items.push({
        title: m.title, meta: metaBits.join(' · '), href: m.href || ('projects.html#' + encodeURIComponent(m.id)),
        hay: [m.title, m.en, m.catName, m.badge, (m.stack || []).join(' '), m.summary, '项目矩阵 项目 源码 下载'].join(' ').toLowerCase()
      });
    });
    (catalog.tracks || []).forEach(function (t) {
      if (!byKey[t.id]) return;
      (t.lessonIds || []).forEach(function (id) {
        var l = (catalog.lessons || []).filter(function (x) { return x.id === id; })[0];
        if (l) byKey[t.id].items.push({ title: l.title, meta: '第 ' + l.num + ' 课 · ' + l.minutes + ' 分钟', href: l.href, hay: (l.search || l.title || '').toLowerCase() });
      });
    });
    groups.forEach(function (g) { g.items.forEach(function (it) { it.hay = (it.hay || (it.title + ' ' + it.meta).toLowerCase()); }); });

    var body = dlg.querySelector('#fxOvBody');
    var count = dlg.querySelector('#fxOvCount');
    var filter = dlg.querySelector('#fxOvFilter');

    function render() {
      var terms = String(filter.value || '').trim().toLowerCase().split(/\s+/).filter(Boolean);
      var total = 0, shown = 0;
      var html = '';
      groups.forEach(function (g) {
        var items = g.items.filter(function (it) { return !terms.length || terms.every(function (t) { return it.hay.indexOf(t) !== -1; }); });
        total += g.items.length;
        shown += items.length;
        if (!items.length) return;
        html += '<div class="fx-ov-group" data-ov-group="' + g.key + '">' +
          '<h3><i style="--c:var(--c-' + g.key + ', #7fe2ff)"></i>' + esc(g.name) + '</h3>' +
          '<ul class="fx-ov-grid">' +
          items.map(function (it, i) {
            return '<li><a class="fx-ov-item" data-track="' + g.key + '" href="' + esc(it.href) + '" style="--i:' + Math.min(i, 14) + '">' +
              '<span class="fx-ov-thumb" aria-hidden="true"></span>' +
              '<span class="fx-ov-text"><b>' + esc(it.title) + '</b><small>' + esc(it.meta) + '</small></span>' +
            '</a></li>';
          }).join('') +
          '</ul>' +
        '</div>';
      });
      if (!shown) html = '<p class="qs-empty">没有找到相关页面或课程，换个关键词试试（例如 dify、css、git、api）。</p>';
      body.innerHTML = html;
      count.textContent = terms.length ? ('找到 ' + shown + ' 个相关项（共 ' + total + ' 个）') : ('共 ' + total + ' 个页面与课程');
    }
    on(filter, 'input', render);
    on(dlg, 'click', function (e) {
      if (e.target === dlg || !!(e.target.closest && e.target.closest('[data-fx-ov-close]'))) close();
    });
    on(dlg, 'close', function () { root.classList.remove('fx-ov-open'); });
    function open() {
      render();
      if (typeof dlg.showModal === 'function') dlg.showModal();
      else dlg.setAttribute('open', '');
      root.classList.add('fx-ov-open');
      setTimeout(function () { try { filter.focus(); } catch (e) {} }, 30);
    }
    function close() {
      if (typeof dlg.close === 'function') dlg.close();
      else { dlg.removeAttribute('open'); root.classList.remove('fx-ov-open'); }
    }
    trigger.addEventListener('click', function (e) { e.preventDefault(); open(); });
  }

  /* ============ 07 透视轮播 ============ */
  function initCarousel() {
    var car = document.querySelector('.fx-carousel');
    if (!car) return;
    var track = car.querySelector('.fx-carousel-track');
    var slides = Array.prototype.slice.call(car.querySelectorAll('.fx-slide'));
    if (!track || slides.length < 2) return;
    var dotsBox = car.querySelector('.fx-car-dots');
    var prevBtn = car.querySelector('[data-fx-prev], [data-car-prev]');
    var nextBtn = car.querySelector('[data-fx-next], [data-car-next]');
    var live = car.querySelector('.fx-car-live, #fxCarStatus');
    var active = 0;
    var n = slides.length;

    function posOf(i) {
      var d = ((i - active) % n + n) % n;
      if (d === 0) return 0;
      if (d === 1) return 1;
      if (d === n - 1) return -1;
      if (d === 2) return 2;
      if (d === n - 2) return -2;
      return 'far';
    }
    function paint() {
      slides.forEach(function (s, i) {
        var p = posOf(i);
        s.setAttribute('data-pos', String(p));
        var a = s.querySelector('a');
        if (a) a.setAttribute('tabindex', p === 0 ? '0' : '-1');
      });
      if (dotsBox) {
        Array.prototype.forEach.call(dotsBox.children, function (d, i) {
          d.setAttribute('aria-current', i === active ? 'true' : 'false');
        });
      }
      if (live) {
        var t = slides[active].querySelector('.fx-slide-title');
        live.textContent = '第 ' + (active + 1) + ' / ' + n + ' 项：' + (t ? t.textContent.trim() : '');
      }
    }
    function go(i, focusSlide) {
      active = ((i % n) + n) % n;
      paint();
      if (focusSlide) {
        var a = slides[active].querySelector('a');
        if (a) try { a.focus(); } catch (e) {}
      }
    }
    if (dotsBox) {
      if (!dotsBox.querySelector('.fx-car-dot')) {
        dotsBox.innerHTML = '';
        slides.forEach(function (s, i) {
          var b = document.createElement('button');
          b.type = 'button';
          b.className = 'fx-car-dot';
          b.setAttribute('aria-label', '查看第 ' + (i + 1) + ' 项');
          dotsBox.appendChild(b);
        });
      }
      Array.prototype.forEach.call(dotsBox.querySelectorAll('.fx-car-dot'), function (b, i) {
        on(b, 'click', function () { go(i); });
      });
    }
    on(prevBtn, 'click', function () { go(active - 1); });
    on(nextBtn, 'click', function () { go(active + 1); });
    on(car, 'keydown', function (e) {
      if (e.key === 'ArrowLeft') { e.preventDefault(); go(active - 1, true); }
      else if (e.key === 'ArrowRight') { e.preventDefault(); go(active + 1, true); }
    });
    /* 桌面端：停在舞台上的前后两张卡片也可点击切换 */
    slides.forEach(function (s, i) {
      on(s, 'click', function (e) {
        if (s.getAttribute('data-pos') === '0') return;
        if (e.target.closest && e.target.closest('a')) { e.preventDefault(); go(i); }
      });
    });
    /* 触屏：左右滑动切换 */
    var sx = 0, sy = 0, tracking = false;
    on(car, 'touchstart', function (e) {
      var t = e.touches && e.touches[0];
      if (!t) return;
      sx = t.clientX; sy = t.clientY; tracking = true;
    }, { passive: true });
    on(car, 'touchend', function (e) {
      if (!tracking) return;
      tracking = false;
      var t = e.changedTouches && e.changedTouches[0];
      if (!t) return;
      var dx = t.clientX - sx, dy = t.clientY - sy;
      if (Math.abs(dx) > 42 && Math.abs(dx) > Math.abs(dy)) go(active + (dx < 0 ? 1 : -1));
    }, { passive: true });
    car.classList.add('is-ready');
    paint();
  }

  /* ============ 08 玻璃停靠栏（含主题切换） ============ */
  function initDock() {
    if (document.querySelector('.fx-dock')) return;
    var here = (location.pathname.split('/').pop() || 'index.html').toLowerCase();
    if (here === 'gallery.html' || here === 'publish.html') return;
    if (!document.querySelector('.site-head')) return;

    var theme = window.LSTheme;
    var items = [
      { href: 'index.html', label: '主页', key: 'home', icon: '<path d="M3.2 9.6 10 3.6l6.8 6"/><path d="M5.2 8.6v7.2h9.6V8.6"/><path d="M8.4 15.8v-4.2h3.2v4.2"/>' },
      { href: 'gallery.html', label: '展厅', key: 'gallery', icon: '<rect x="2.8" y="4.2" width="14.4" height="11.6" rx="2"/><path d="M2.8 11.4 7 8.2l3.4 3 2.4-1.8 4.4 3.4"/><circle cx="7" cy="7.4" r="1"/>' },
      { href: 'learn.html', label: '教程中心', key: 'learn', icon: '<path d="M10 5.6c-2-1.2-4.4-1.3-6.6-.7v10c2.2-.6 4.6-.5 6.6.7 2-1.2 4.4-1.3 6.6-.7v-10c-2.2-.6-4.6-.5-6.6.7Z"/><path d="M10 5.6v10"/>' },
      { href: 'paths.html', label: '学习路线', key: 'paths', icon: '<circle cx="5.2" cy="5.2" r="1.8"/><circle cx="14.8" cy="14.8" r="1.8"/><path d="M6.8 6.8c3.4 0 2.4 6.4 6.4 6.4"/>' },
      { href: 'playground.html', label: '演练场', key: 'play', icon: '<path d="M7.2 6 3.4 10l3.8 4"/><path d="M12.8 6l3.8 4-3.8 4"/><path d="M11.2 4.6 8.8 15.4"/>' },
      { href: 'quest.html', label: '闯关', key: 'quest', icon: '<path d="M4 15.5V4.5"/><path d="M4 5h10l-2 3 2 3H4"/>' },
      { href: 'glossary.html', label: '术语表', key: 'glossary', icon: '<path d="M4 4.2h8.4a3 3 0 0 1 3 3v9H7a3 3 0 0 1-3-3Z"/><path d="M6.8 7.4h5.2M6.8 10.2h5.2"/>' },
      { href: 'publish.html', label: '发布作品', key: 'publish', icon: '<path d="M10 13.2V4.4M6.4 7.8 10 4.2l3.6 3.6"/><path d="M4 13.4v2.2h12v-2.2"/>' },
      { href: 'record.html', label: '学习记录', key: 'record', icon: '<circle cx="10" cy="8" r="3"/><path d="M4.4 16.6c.8-2.8 3-4.2 5.6-4.2s4.8 1.4 5.6 4.2"/>' }
    ];
    var nav = document.createElement('nav');
    nav.className = 'fx-dock';
    nav.setAttribute('aria-label', '快捷停靠栏');
    var html = '<ul class="fx-dock-list">';
    items.forEach(function (it) {
      var cur = here === it.href ? ' aria-current="page"' : '';
      html += '<li><a class="fx-dock-item" href="' + it.href + '" data-label="' + it.label + '"' + cur + '>' +
        '<svg viewBox="0 0 20 20" aria-hidden="true" focusable="false">' + it.icon + '</svg>' +
        '<span class="sr-only">' + it.label + '</span></a></li>';
      if (it.key === 'learn') html += '<li class="fx-dock-sep" aria-hidden="true"></li>';
    });
    html += '<li class="fx-dock-sep" aria-hidden="true"></li>';
    if (theme && !theme.fixed) {
      html += '<li><button type="button" class="fx-dock-item" id="fxThemeBtn" data-label="切换浅色/暗色主题">' +
        '<svg class="ico-moon" viewBox="0 0 20 20" aria-hidden="true" focusable="false"><path d="M15.8 11.8A6.2 6.2 0 0 1 8.2 4.2a6.4 6.4 0 1 0 7.6 7.6Z"/></svg>' +
        '<svg class="ico-sun" viewBox="0 0 20 20" aria-hidden="true" focusable="false"><circle cx="10" cy="10" r="3.6"/><path d="M10 2.6v2M10 15.4v2M2.6 10h2M15.4 10h2M4.8 4.8l1.4 1.4M13.8 13.8l1.4 1.4M15.2 4.8l-1.4 1.4M6.2 13.8l-1.4 1.4"/></svg>' +
        '<span class="sr-only">切换浅色 / 暗色主题</span></button></li>';
    }
    html += '</ul>';
    nav.innerHTML = html;
    document.body.appendChild(nav);
    root.classList.add('fx-has-dock');

    var themeBtn = nav.querySelector('#fxThemeBtn');
    if (themeBtn && theme) {
      on(themeBtn, 'click', function () {
        var m = theme.toggle();
        themeBtn.setAttribute('data-label', m === 'light' ? '切换到暗色主题' : '切换到浅色主题');
        if (window.LSToast) window.LSToast(m === 'light' ? '已切换到浅色主题' : '已切换到暗色主题');
      });
    }

    /* 玻璃放大：鼠标靠近时图标按距离放大（停靠栏通用） */
    if (reduce || !finePointer) return;
    var links = Array.prototype.slice.call(nav.querySelectorAll('.fx-dock-item'));
    var frame = 0;
    on(nav, 'pointermove', function (e) {
      if (frame) return;
      frame = raf(function () {
        frame = 0;
        links.forEach(function (it) {
          var r = it.getBoundingClientRect();
          var cx = r.left + r.width / 2;
          var d = Math.abs(e.clientX - cx) / 90;
          var s = Math.max(1, 1.32 - d * 0.34);
          it.style.setProperty('--s', s.toFixed(3));
        });
      });
    });
    on(nav, 'pointerleave', function () {
      links.forEach(function (it) { it.style.setProperty('--s', '1'); });
    });
  }

  /* ============ 09 首屏链路星图（主页 Hero 背景） ============ */
  function initHeroNet() {
    var hero = document.querySelector('.home-hero');
    if (!hero) return;
    var canvas = document.createElement('canvas');
    canvas.className = 'hero-net';
    canvas.setAttribute('aria-hidden', 'true');
    hero.insertBefore(canvas, hero.firstChild);
    var ctx = canvas.getContext && canvas.getContext('2d');
    if (!ctx) { hero.removeChild(canvas); return; }

    function palette() {
      return document.documentElement.getAttribute('data-theme') === 'light'
        ? [[14, 110, 168], [104, 72, 214], [10, 140, 122], [204, 92, 44]]
        : [[79, 216, 255], [154, 123, 255], [63, 224, 200], [255, 164, 120]];
    }
    var COLORS = palette();
    var LINK = 138, REACH = 178;
    var W = 0, H = 0, dpr = 1, seededW = 0;
    var nodes = [];
    var pointer = { x: -9999, y: -9999, on: false };
    var frame = 0, last = 0, running = false, inView = true;

    function rand(a, b) { return a + Math.random() * (b - a); }
    function rgba(c, a) { return 'rgba(' + c[0] + ',' + c[1] + ',' + c[2] + ',' + a + ')'; }

    function seed() {
      var count = Math.max(18, Math.min(44, Math.round(W * H / 17000)));
      nodes = [];
      for (var i = 0; i < count; i++) {
        nodes.push({
          x: rand(0, W), y: rand(0, H),
          vx: rand(-0.18, 0.18), vy: rand(-0.15, 0.15),
          r: rand(1.1, 2.4), c: COLORS[i % COLORS.length], ph: rand(0, 6.28)
        });
      }
    }

    function resize() {
      var r = hero.getBoundingClientRect();
      W = Math.max(1, Math.round(r.width));
      H = Math.max(1, Math.round(r.height));
      dpr = Math.min(2, window.devicePixelRatio || 1);
      canvas.width = Math.round(W * dpr);
      canvas.height = Math.round(H * dpr);
      canvas.style.width = W + 'px';
      canvas.style.height = H + 'px';
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      if (!nodes.length || Math.abs(W - seededW) > 120) { seed(); seededW = W; }
      if (reduce) draw(0);
    }

    function step(k) {
      for (var i = 0; i < nodes.length; i++) {
        var n = nodes[i];
        n.x += n.vx * k;
        n.y += n.vy * k;
        if (n.x < -14) n.x = W + 14; else if (n.x > W + 14) n.x = -14;
        if (n.y < -14) n.y = H + 14; else if (n.y > H + 14) n.y = -14;
      }
    }

    function draw(t) {
      var i, j, a, b, dx, dy, d, al;
      ctx.clearRect(0, 0, W, H);
      /* 节点之间的连线：距离越近越亮 */
      for (i = 0; i < nodes.length; i++) {
        a = nodes[i];
        for (j = i + 1; j < nodes.length; j++) {
          b = nodes[j];
          dx = a.x - b.x; dy = a.y - b.y;
          if (dx > LINK || dx < -LINK || dy > LINK || dy < -LINK) continue;
          d = Math.sqrt(dx * dx + dy * dy);
          if (d > LINK) continue;
          al = (1 - d / LINK) * 0.34;
          ctx.strokeStyle = rgba(a.c, al.toFixed(3));
          ctx.lineWidth = 1;
          ctx.beginPath();
          ctx.moveTo(a.x, a.y);
          ctx.lineTo(b.x, b.y);
          ctx.stroke();
        }
      }
      /* 指针靠近时像接入链路：从指针向附近节点拉出更亮的光纤 */
      if (pointer.on) {
        for (i = 0; i < nodes.length; i++) {
          a = nodes[i];
          dx = a.x - pointer.x; dy = a.y - pointer.y;
          d = Math.sqrt(dx * dx + dy * dy);
          if (d > REACH) continue;
          ctx.strokeStyle = rgba(COLORS[0], ((1 - d / REACH) * 0.7).toFixed(3));
          ctx.lineWidth = 1.1;
          ctx.beginPath();
          ctx.moveTo(pointer.x, pointer.y);
          ctx.lineTo(a.x, a.y);
          ctx.stroke();
        }
        var g = ctx.createRadialGradient(pointer.x, pointer.y, 0, pointer.x, pointer.y, 46);
        g.addColorStop(0, rgba(COLORS[0], '0.22'));
        g.addColorStop(1, rgba(COLORS[0], '0'));
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.arc(pointer.x, pointer.y, 46, 0, Math.PI * 2);
        ctx.fill();
      }
      /* 节点：外圈柔光 + 内芯，带一点点呼吸节奏 */
      for (i = 0; i < nodes.length; i++) {
        a = nodes[i];
        var pulse = 1 + Math.sin(t * 0.0012 + a.ph) * 0.22;
        ctx.fillStyle = rgba(a.c, '0.07');
        ctx.beginPath();
        ctx.arc(a.x, a.y, a.r * 4.2 * pulse, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = rgba(a.c, '0.88');
        ctx.beginPath();
        ctx.arc(a.x, a.y, a.r * pulse, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    function loop(ts) {
      if (!running) return;
      if (document.hidden || !inView) { running = false; frame = 0; return; }
      if (!last) last = ts;
      var k = Math.min(2.6, (ts - last) / 16.67) || 1;
      last = ts;
      step(k);
      draw(ts || 0);
      frame = raf(loop);
    }
    function start() {
      if (reduce || running || document.hidden || !inView) return;
      running = true;
      last = 0;
      frame = raf(loop);
    }
    function stop() {
      running = false;
      if (frame) { try { window.cancelAnimationFrame(frame); } catch (e) {} }
      frame = 0;
    }

    var pending = 0;
    function queueResize() {
      if (pending) return;
      pending = raf(function () { pending = 0; resize(); });
    }
    on(window, 'resize', queueResize);
    if (window.ResizeObserver) {
      try { new ResizeObserver(queueResize).observe(hero); } catch (e) {}
    }
    if (!reduce) {
      on(hero, 'pointermove', function (e) {
        var r = canvas.getBoundingClientRect();
        pointer.x = e.clientX - r.left;
        pointer.y = e.clientY - r.top;
        pointer.on = true;
        start();
      });
      on(hero, 'pointerleave', function () { pointer.on = false; });
    }
    on(document, 'visibilitychange', function () {
      if (document.hidden) stop(); else start();
    });
    document.addEventListener('ls:theme', function () {
      COLORS = palette();
      for (var i = 0; i < nodes.length; i++) nodes[i].c = COLORS[i % COLORS.length];
      if (reduce) draw(0);
    });
    if (window.IntersectionObserver) {
      try {
        new IntersectionObserver(function (entries) {
          inView = !!(entries[0] && entries[0].isIntersecting);
          if (inView) start(); else stop();
        }, { threshold: 0.02 }).observe(hero);
      } catch (e) {}
    }
    resize();
    if (reduce) return;
    start();
  }

  function domReady(fn) {
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', fn);
    else fn();
  }

  domReady(function () {
    initNavFluid();
    initSpotlight();
    initReveal();
    initPeek();
    initMagnet();
    initOverview();
    initCarousel();
    initDock();
    initHeroNet();
  });
})();
