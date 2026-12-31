/* =========================================================
   LinkSeep Team · 沉浸式展厅（gallery.html 专用脚本）
   ---------------------------------------------------------
   由旧版单页 app.js 精简而来：只保留展厅舞台、项目档案弹层、
   搜索与键盘 / 滚轮 / 拖拽切换；主页、教程、发布、关于已拆成独立页面。
   数据来自 projects.js → window.EXHIBITION（community.js 会合并本地投稿）
   ========================================================= */
(function () {
  'use strict';

  /* ---------------------------------------------------------
     数据来自 projects.js → window.EXHIBITION，并与多元项目 / 用户投稿统一排名
     · 展厅只展览「本周热度榜」前 10 名（ranking.js → LSRanking.exhibition()）
     · 数据源缺失时退回 EXHIBITION 原始列表，保证离线可用
     --------------------------------------------------------- */
  var DATA = window.EXHIBITION || {};
  var SITE = DATA.site || {};
  var ABOUT = DATA.about || {};
  var RK = window.LSRanking || null;
  function exhibitionList() {
    if (RK) {
      try {
        var list = RK.exhibition();
        if (list && list.length) return list.slice();
      } catch (e) {}
    }
    return (DATA.projects || []).filter(function (p) {
      return p && !(window.LSSocial && window.LSSocial.isHidden(p.id));
    });
  }
  function stampIndexes(list) {
    (list || []).forEach(function (p, i) { p.index = pad2(i + 1); });
    return list;
  }
  /* 管理员在后台隐藏（下架）的作品不再出现在展厅里；其余按本周热度取前 10 */
  var PROJECTS = stampIndexes(exhibitionList());
  var N = PROJECTS.length;

  if (!N) {
    document.body.innerHTML = '<div style="padding:40px;color:#f2f0ea;font-family:sans-serif">未找到项目数据，请检查 projects.js。</div>';
    return;
  }

  var INITIAL_HASH = window.location.hash || '';
  var IT = window.LSInteract || null; // 本地互动层需在 buildStage() 前就绪，供收藏标记同步使用
  var HEART_SVG = '<svg viewBox="0 0 24 24" width="17" height="17" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linejoin="round"><path d="M12 20.4s-7.6-4.7-9.4-9.3C1.2 7.4 3.4 4.2 7 4.2c2.2 0 3.8 1.2 5 2.9 1.2-1.7 2.8-2.9 5-2.9 3.6 0 5.8 3.2 4.4 6.9-1.8 4.6-9.4 9.3-9.4 9.3z"/></svg>';
  var lastTiltKey = '';
  var reduceMotion = !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);

  /* ---------------------------------------------------------
     Helpers
     --------------------------------------------------------- */
  function $(sel, root) { return (root || document).querySelector(sel); }
  function $$(sel, root) { return Array.prototype.slice.call((root || document).querySelectorAll(sel)); }
  function clamp(v, min, max) { return Math.min(max, Math.max(min, v)); }
  function mod(a, n) { return ((a % n) + n) % n; }
  function pad2(n) { return n < 10 ? '0' + n : String(n); }
  function toggleClass(list, index, cls) {
    for (var k = 0; k < list.length; k++) list[k].classList.toggle(cls, k === index);
  }

  /* ---------------------------------------------------------
     站点信息 / 关于
     --------------------------------------------------------- */
  /* 站名与标识由各页公共页头 / 页脚维护，这里只在页面里存在旧占位节点时才写入 */
  if (SITE.brandMark && $('#brandMark')) {
    var brandMarkEl = $('#brandMark');
    if (/\.(svg|png|jpe?g|webp)$/i.test(SITE.brandMark)) {
      brandMarkEl.innerHTML = '<img src="' + SITE.brandMark + '" alt="">';
    } else {
      brandMarkEl.textContent = SITE.brandMark;
    }
  }
  if (SITE.brandName && $('#brandName')) $('#brandName').textContent = SITE.brandName;
  if (SITE.brandSub && $('#brandSub')) $('#brandSub').textContent = SITE.brandSub;
  if ($('#tbTotal')) $('#tbTotal').textContent = pad2(N);
  if ($('#dTotal')) $('#dTotal').textContent = pad2(N);

  /* ---------------------------------------------------------
     Build DOM
     --------------------------------------------------------- */
  var C = {
    el: $('#theater'), bgs: $('#cBgs'), ghosts: $('#cGhosts'), slides: $('#cSlides'),
    stage: $('#cStage'), deck: $('#cDeck'), film: $('#cFilm'),
    active: 0, cards: [], bgEls: [], ghostEls: [], slideEls: [], thumbEls: [],
    tiltX: 0, tiltY: 0, wheelLock: 0,
    dragging: false, moved: false, startX: 0, startY: 0, lastDragEnd: -999
  };

  function buildStage() {
    C.bgs.innerHTML = PROJECTS.map(function (p, i) {
      return '<div class="c-bg' + (i === 0 ? ' is-active' : '') + '" data-i="' + i + '" style="background-image:url(\'' + escHtml(p.cover) + '\')"></div>';
    }).join('');

    C.ghosts.innerHTML = PROJECTS.map(function (p, i) {
      return '<span' + (i === 0 ? ' class="is-active"' : '') + ' data-i="' + i + '">' + escHtml(p.index || pad2(i + 1)) + '</span>';
    }).join('');

    C.slides.innerHTML = PROJECTS.map(function (p, i) {
      return '<div class="c-slide' + (i === 0 ? ' is-active' : '') + '" data-i="' + i + '">' +
        '<div class="c-eyebrow"><span class="c-num">' + escHtml(p.index || pad2(i + 1)) + '</span><span class="c-line"></span>' +
          '<span>' + escHtml(p.category) + '</span><span>· ' + escHtml(p.year) + '</span></div>' +
        '<h1 class="c-title">' + escHtml(p.title) + '</h1>' +
        '<div class="c-en">' + escHtml(p.en) + '</div>' +
        '<p class="c-sum">' + escHtml(p.summary) + '</p>' +
        '<div class="c-tags">' + (p.tags || []).map(function (t) { return '<span class="tag">' + escHtml(t) + '</span>'; }).join('') + '</div>' +
        '<div class="c-cta">' +
          '<button class="btn-primary" type="button" data-open="' + i + '">进入项目档案 <span class="btn-arrow">↗</span></button>' +
          '<span class="c-dur">' + escHtml(p.role) + ' · ' + escHtml(p.duration) + '</span>' +
          (p.community ? '<span class="c-origin">访客投稿 · ' + escHtml(p.author || '匿名') + '</span>' : '') +
        '</div>' +
      '</div>';
    }).join('');

    C.deck.innerHTML = PROJECTS.map(function (p, i) {
      var idx = p.index || pad2(i + 1);
      return '<div class="c-card" data-i="' + i + '">' +
        '<div class="c-card-reflect" aria-hidden="true"><i style="background-image:url(\'' + escHtml(p.cover) + '\')"></i></div>' +
        '<div class="c-card-tilt">' +
          '<div class="c-card-slice s2" aria-hidden="true"></div>' +
          '<div class="c-card-slice s1" aria-hidden="true"></div>' +
          '<div class="c-card-face">' +
            '<img src="' + escHtml(p.cover) + '" alt="' + escHtml(p.title) + ' 项目封面" draggable="false">' +
            '<div class="c-card-glare" aria-hidden="true"></div>' +
            '<div class="c-card-plaque">' +
              '<div class="c-plaque-left"><span>' + (p.community ? 'COMMUNITY · ' + escHtml(p.author || '匿名') : 'PROJECT ' + escHtml(idx)) + '</span><b>' + escHtml(p.title) + '</b></div>' +
              '<div class="c-plaque-arrow">↗</div>' +
            '</div>' +
          '</div>' +
          '<div class="c-card-badge" aria-hidden="true"><span>' + escHtml(idx) + '</span><i>' + (p.community ? 'Guest' : 'Exhibit') + '</i></div>' +
        '</div>' +
      '</div>';
    }).join('');

    C.film.innerHTML = PROJECTS.map(function (p, i) {
      return '<button class="c-thumb' + (i === 0 ? ' is-active' : '') + '" type="button" data-i="' + i + '" aria-label="切换到项目 ' + escHtml(p.index || pad2(i + 1)) + ' ' + escHtml(p.title) + '">' +
        '<img src="' + escHtml(p.cover) + '" alt="" draggable="false">' +
        '<span class="c-thumb-fav" aria-hidden="true">♥</span>' +
        '<span class="c-thumb-text"><i>' + escHtml(p.index || pad2(i + 1)) + '</i><b>' + escHtml(p.title) + '</b></span>' +
      '</button>';
    }).join('');

    C.cards = $$('.c-card', C.deck);
    C.bgEls = $$('.c-bg', C.bgs);
    C.ghostEls = $$('span', C.ghosts);
    C.slideEls = $$('.c-slide', C.slides);
    C.thumbEls = $$('.c-thumb', C.film);
    syncFavMarks_safe();
  }

  /* 预加载封面，避免切换时闪白 */
  function preloadCovers() {
    PROJECTS.forEach(function (p) { var im = new Image(); im.src = p.cover; });
  }

  buildStage();
  preloadCovers();

  /* ---------------------------------------------------------
     动态背景：节点网络 + 沿链路流动的光点 + 层叠波纹扩散
     --------------------------------------------------------- */
  var Net = {
    el: $('#cNet'), ctx: null, w: 0, h: 0, dpr: 1,
    nodes: [], packets: [], ripples: [],
    accent: [79, 216, 255], target: [79, 216, 255],
    acc: 0, ambientAt: 0
  };
  Net.ctx = (Net.el && Net.el.getContext) ? Net.el.getContext('2d') : null;
  var NET_B = '164,107,255';

  function parseRgb(str) {
    var m = String(str || '').match(/(\d+)\s*,\s*(\d+)\s*,\s*(\d+)/);
    return m ? [parseInt(m[1], 10), parseInt(m[2], 10), parseInt(m[3], 10)] : [79, 216, 255];
  }

  function newPacket() {
    var nodes = Net.nodes;
    if (nodes.length < 2) return null;
    for (var tries = 0; tries < 28; tries++) {
      var a = Math.floor(Math.random() * nodes.length);
      var b = Math.floor(Math.random() * nodes.length);
      if (a === b) continue;
      var dx = nodes[a].x - nodes[b].x, dy = nodes[a].y - nodes[b].y;
      var d = Math.sqrt(dx * dx + dy * dy);
      if (d > 70 && d < 280) return { a: a, b: b, t: Math.random() * .4, speed: .28 + Math.random() * .42 };
    }
    return { a: 0, b: 1 % Math.max(1, nodes.length - 1), t: 0, speed: .34 };
  }

  function buildNet() {
    var count = Math.round(clamp((Net.w * Net.h) / 30000, 18, 56));
    var nodes = [];
    for (var i = 0; i < count; i++) {
      nodes.push({
        x: Math.random() * Net.w, y: Math.random() * Net.h,
        vx: (Math.random() - .5) * 6, vy: (Math.random() - .5) * 6,
        r: 1 + Math.random() * 1.7,
        ph: Math.random() * 6.2832, sp: .5 + Math.random() * 1.1
      });
    }
    Net.nodes = nodes;
    Net.packets = [];
    for (var k = 0; k < 5; k++) Net.packets.push(newPacket());
  }

  function resizeNet() {
    if (!Net.ctx) return;
    var rect = Net.el.getBoundingClientRect();
    var w = Math.max(1, rect.width), h = Math.max(1, rect.height);
    var dpr = Math.min(2, window.devicePixelRatio || 1);
    Net.w = w; Net.h = h; Net.dpr = dpr;
    Net.el.width = Math.round(w * dpr);
    Net.el.height = Math.round(h * dpr);
    Net.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    buildNet();
  }

  // 以展台中心为源点扩散的层叠波纹
  function netPulse(n, strength) {
    if (!Net.ctx || !Net.w) return;
    strength = strength || 1;
    var sr = C.stage.getBoundingClientRect();
    var cr = Net.el.getBoundingClientRect();
    var fx = sr.left - cr.left + sr.width * .5;
    var fy = sr.top - cr.top + sr.height * .52;
    var max = Math.max(Net.w, Net.h) * .62 * strength;
    for (var i = 0; i < n; i++) {
      Net.ripples.push({ x: fx, y: fy, age: 0, delay: i * .3, life: 2.6, max: max });
    }
    if (Net.ripples.length > 18) Net.ripples.splice(0, Net.ripples.length - 18);
  }

  function drawNet(dt) {
    if (!Net.ctx || !Net.w) return;
    var ctx = Net.ctx, w = Net.w, h = Net.h;
    ctx.clearRect(0, 0, w, h);

    var A = Net.accent, T = Net.target, c;
    var kc = 1 - Math.exp(-dt * 3);
    for (c = 0; c < 3; c++) A[c] += (T[c] - A[c]) * kc;
    var aStr = Math.round(A[0]) + ',' + Math.round(A[1]) + ',' + Math.round(A[2]);

    var nodes = Net.nodes, i, j, n;
    for (i = 0; i < nodes.length; i++) {
      n = nodes[i];
      n.x += n.vx * dt; n.y += n.vy * dt;
      if (n.x < -40) n.x = w + 40; else if (n.x > w + 40) n.x = -40;
      if (n.y < -40) n.y = h + 40; else if (n.y > h + 40) n.y = -40;
    }

    // 节点连线
    var maxD = clamp(Math.min(w, h) * .2, 130, 210);
    var maxD2 = maxD * maxD;
    ctx.lineWidth = 1;
    for (i = 0; i < nodes.length; i++) {
      for (j = i + 1; j < nodes.length; j++) {
        var dx = nodes[i].x - nodes[j].x, dy = nodes[i].y - nodes[j].y;
        var d2 = dx * dx + dy * dy;
        if (d2 > maxD2) continue;
        var t = 1 - Math.sqrt(d2) / maxD;
        ctx.strokeStyle = 'rgba(' + (j % 3 === 0 ? NET_B : aStr) + ',' + (t * .18).toFixed(3) + ')';
        ctx.beginPath(); ctx.moveTo(nodes[i].x, nodes[i].y); ctx.lineTo(nodes[j].x, nodes[j].y); ctx.stroke();
      }
    }

    // 节点
    var tsec = performance.now() / 1000;
    for (i = 0; i < nodes.length; i++) {
      n = nodes[i];
      var tw = .55 + .45 * Math.sin(tsec * n.sp + n.ph);
      ctx.fillStyle = 'rgba(' + aStr + ',' + (.3 + .45 * tw).toFixed(3) + ')';
      ctx.beginPath(); ctx.arc(n.x, n.y, n.r, 0, 6.2832); ctx.fill();
      if (n.r > 2.1) {
        ctx.fillStyle = 'rgba(' + aStr + ',.07)';
        ctx.beginPath(); ctx.arc(n.x, n.y, n.r * 5, 0, 6.2832); ctx.fill();
      }
    }

    // 沿链路流动的数据光点
    for (i = 0; i < Net.packets.length; i++) {
      var pk = Net.packets[i];
      if (!pk) { Net.packets[i] = newPacket(); continue; }
      pk.t += dt * pk.speed;
      if (pk.t >= 1) { Net.packets[i] = newPacket(); continue; }
      var na = nodes[pk.a], nb = nodes[pk.b];
      if (!na || !nb || na === nb) { Net.packets[i] = newPacket(); continue; }
      var px = na.x + (nb.x - na.x) * pk.t, py = na.y + (nb.y - na.y) * pk.t;
      var tt = Math.max(0, pk.t - .18);
      var tx = na.x + (nb.x - na.x) * tt, ty = na.y + (nb.y - na.y) * tt;
      var g = ctx.createLinearGradient(tx, ty, px, py);
      g.addColorStop(0, 'rgba(' + aStr + ',0)');
      g.addColorStop(1, 'rgba(' + aStr + ',.8)');
      ctx.strokeStyle = g; ctx.lineWidth = 1.5;
      ctx.beginPath(); ctx.moveTo(tx, ty); ctx.lineTo(px, py); ctx.stroke();
      ctx.fillStyle = 'rgba(235,248,255,.92)';
      ctx.beginPath(); ctx.arc(px, py, 1.7, 0, 6.2832); ctx.fill();
      ctx.fillStyle = 'rgba(' + aStr + ',.15)';
      ctx.beginPath(); ctx.arc(px, py, 8, 0, 6.2832); ctx.fill();
    }

    // 层叠波纹：光晕由内向外逐层衰减
    var rip = Net.ripples;
    for (i = rip.length - 1; i >= 0; i--) {
      var r = rip[i];
      if (r.delay > 0) { r.delay -= dt; continue; }
      r.age += dt;
      if (r.age >= r.life) { rip.splice(i, 1); continue; }
      var p = r.age / r.life;
      var ease = 1 - Math.pow(1 - p, 3);
      var radius = 24 + r.max * ease;
      var alpha = Math.pow(1 - p, 2.1) * .42;
      ctx.lineWidth = 1.25;
      ctx.strokeStyle = 'rgba(' + aStr + ',' + alpha.toFixed(3) + ')';
      ctx.beginPath(); ctx.arc(r.x, r.y, radius, 0, 6.2832); ctx.stroke();
      ctx.strokeStyle = 'rgba(' + NET_B + ',' + (alpha * .5).toFixed(3) + ')';
      ctx.beginPath(); ctx.arc(r.x, r.y, radius + 5, 0, 6.2832); ctx.stroke();
    }
  }

  if (Net.ctx) {
    resizeNet();
    window.addEventListener('resize', resizeNet);
    setTimeout(resizeNet, 60);
  }

  /* ---------------------------------------------------------
     Stage 切换
     --------------------------------------------------------- */
  var hashLock = false;

  function writeHash() {
    if (hashLock || !window.history || !history.replaceState) return;
    // 主页视图下不把展厅序号写进地址栏；关闭教程/发布弹层时把地址还原为干净的主页
    if (document.body.classList.contains('is-home')) {
      if (window.location.hash) {
        try { history.replaceState(null, '', window.location.pathname + window.location.search); } catch (e) {}
      }
      return;
    }
    var h = '#' + pad2(C.active + 1) + (dOpen ? '-archive' : '');
    try { history.replaceState(null, '', h); } catch (e) {}
  }

  function cSelect(i, opts) {
    opts = opts || {};
    i = mod(i, N);
    if (!opts.force && i === C.active) return;
    var prev = C.active;
    C.active = i;
    var p = PROJECTS[i];
    lastTiltKey = '';

    C.el.style.setProperty('--accent', p.accent);
    C.el.style.setProperty('--accent-rgb', p.rgb);
    if (Net.ctx) {
      Net.target = parseRgb(p.rgb);
      netPulse(3, 1);
    }
    toggleClass(C.bgEls, i, 'is-active');
    toggleClass(C.ghostEls, i, 'is-active');
    toggleClass(C.slideEls, i, 'is-active');
    toggleClass(C.thumbEls, i, 'is-active');

    // 旧卡片的倾斜归零
    if (C.cards[prev] && prev !== i) {
      var oldTilt = $('.c-card-tilt', C.cards[prev]);
      if (oldTilt) oldTilt.style.transform = '';
    }

    for (var k = 0; k < C.cards.length; k++) {
      var el = C.cards[k];
      var off = k - i;
      if (off > N / 2) off -= N;
      if (off < -N / 2) off += N;

      var tx = 0, ty = 0, tz = 0, ry = 0, scale = 1, op = 1, z = 5, pe = 'none';
      var cb = 1, cs = 1, cblur = 0;
      if (off === 0) {
        tx = 0; ty = 0; tz = 0; ry = 0; scale = 1; op = 1; z = 30; pe = 'auto';
      } else if (off === 1) {
        tx = 128; ty = 12; tz = -300; ry = -22; scale = 0.9; op = 0.52;
        cb = .58; cs = .85; cblur = .4; z = 20; pe = 'auto';
      } else if (off === -1) {
        tx = -128; ty = 12; tz = -300; ry = 22; scale = 0.9; op = 0.52;
        cb = .58; cs = .85; cblur = .4; z = 20; pe = 'auto';
      } else {
        tx = off > 0 ? 170 : -170; ty = 0; tz = -560; ry = 0; scale = 0.78; op = 0;
        cb = .45; cblur = 6; z = 5; pe = 'none';
      }

      el.style.transform = 'translate(-50%, -50%) translate3d(' + tx + 'px,' + ty + 'px,' + tz + 'px) rotateY(' + ry + 'deg) scale(' + scale + ')';
      el.style.opacity = op.toFixed(3);
      el.style.zIndex = String(z);
      el.style.pointerEvents = pe;
      el.style.setProperty('--card-b', String(cb));
      el.style.setProperty('--card-s', String(cs));
      el.style.setProperty('--card-blur', cblur + 'px');
      el.classList.toggle('is-active', k === i);
      el.setAttribute('aria-hidden', k === i ? 'false' : 'true');

      var tilt = $('.c-card-tilt', el);
      if (tilt && k !== i) {
        tilt.style.transform = '';
        tilt.style.setProperty('--gx', '34%');
        tilt.style.setProperty('--gy', '24%');
      }
    }

    $('#tbIndex').textContent = pad2(i + 1);
    if (C.thumbEls[i] && C.thumbEls[i].scrollIntoView) {
      // 移动端胶片横向滚动到当前项（仅横向，不影影响页面）
      var film = C.film;
      var t = C.thumbEls[i];
      if (film.scrollWidth > film.clientWidth + 4) {
        var left = t.offsetLeft - film.clientWidth / 2 + t.offsetWidth / 2;
        film.scrollTo({ left: Math.max(0, left), behavior: opts.instant ? 'auto' : 'smooth' });
      }
    }
    writeHash();
  }

  /* ---------- 滚轮 ---------- */
  C.el.addEventListener('wheel', function (e) {
    if (dOpen || aboutOpen) return;
    e.preventDefault();
    var now = performance.now();
    if (now < C.wheelLock) return;
    var raw = Math.abs(e.deltaX) > Math.abs(e.deltaY) ? e.deltaX : e.deltaY;
    if (e.deltaMode === 1) raw *= 18;
    if (Math.abs(raw) < 4) return;
    C.wheelLock = now + 720;
    cSelect(C.active + (raw > 0 ? 1 : -1));
  }, { passive: false });

  /* ---------- 拖拽 / 滑动 ---------- */
  function dragIgnored(target) {
    return !!(target.closest && target.closest('button, a, .c-bottom, .c-film'));
  }

  C.el.addEventListener('pointerdown', function (e) {
    if (dOpen || aboutOpen) return;
    if (e.button !== 0 && e.pointerType === 'mouse') return;
    if (dragIgnored(e.target)) return;
    C.dragging = false;
    C.moved = false;
    C.startX = e.clientX;
    C.startY = e.clientY;
    C.pointerActive = true;
    C.downTouch = e.pointerType === 'touch';
    C.lastMoveT = performance.now();
    C.lastMoveX = e.clientX;
    C.vx = 0;
  });

  window.addEventListener('pointermove', function (e) {
    if (!C.pointerActive) return;
    var dx = e.clientX - C.startX;
    var dy = e.clientY - C.startY;
    if (!C.moved) {
      if (Math.abs(dx) < 8) return;
      if (Math.abs(dy) > Math.abs(dx) * 1.1) { C.pointerActive = false; return; }
      C.moved = true;
      C.dragging = true;
      C.stage.classList.add('is-dragging');
      C.lastMoveT = performance.now();
      C.lastMoveX = e.clientX;
    }
    // 估算横向甩动速度（px/ms），用于松手后的惯性翻页
    var now = performance.now();
    var dt = now - C.lastMoveT;
    if (dt > 0) {
      var inst = (e.clientX - C.lastMoveX) / dt;
      C.vx = C.vx * 0.55 + inst * 0.45;
    }
    C.lastMoveT = now;
    C.lastMoveX = e.clientX;
    var shift = clamp(dx * 0.42, -180, 180);
    C.stage.style.setProperty('--drag-x', shift.toFixed(1) + 'px');
    C.stage.style.setProperty('--drag-ry', (-dx * 0.028).toFixed(2) + 'deg');
  });

  function resetDrag() {
    C.dragging = false;
    C.stage.classList.remove('is-dragging');
    C.stage.style.removeProperty('--drag-x');
    C.stage.style.removeProperty('--drag-ry');
  }

  window.addEventListener('pointerup', function (e) {
    if (!C.pointerActive) return;
    var dx = e.clientX - C.startX;
    var moved = C.moved;
    var vx = C.vx || 0;
    var touch = C.downTouch && e.pointerType === 'touch';
    C.pointerActive = false;
    if (C.dragging) {
      resetDrag();
      C.lastDragEnd = performance.now();
      var flick = Math.abs(vx) > 0.45 && Math.abs(dx) > 16;
      if (Math.abs(dx) > 56 || flick) {
        var dir = (flick && Math.abs(vx) > Math.abs(dx) * 0.25 ? vx : dx) < 0 ? 1 : -1;
        cSelect(C.active + dir);
      }
    } else if (moved) {
      C.lastDragEnd = performance.now();
    } else if (touch && !dragIgnored(e.target) && !(e.target.closest && e.target.closest('.c-card.is-active'))) {
      // 触屏轻点左右两侧边缘也能翻页
      var rect = C.el.getBoundingClientRect();
      var rx = (e.clientX - rect.left) / rect.width;
      if (rx < 0.17) { C.lastDragEnd = performance.now(); cSelect(C.active - 1); }
      else if (rx > 0.83) { C.lastDragEnd = performance.now(); cSelect(C.active + 1); }
    }
  });
  window.addEventListener('pointercancel', function () {
    C.pointerActive = false;
    C.vx = 0;
    if (C.dragging) resetDrag();
  });

  /* ---------- 首次进入：3 秒手势引导（每个浏览器只提示一次） ---------- */
  (function initGestureHint() {
    var hintEl = $('#cHint');
    var hintText = $('#cHintText');
    if (!hintEl) return;
    var coarse = !!(window.matchMedia && window.matchMedia('(pointer: coarse)').matches);
    if (hintText) hintText.textContent = coarse ? '左右滑动切换展品 · 轻点两侧边缘也可以' : '滚轮 / 拖动 / ← → 切换展品';
    var seen = false;
    try { seen = window.localStorage.getItem('linkseep.hint.v1') === '1'; } catch (e) {}
    if (seen) return;
    var hide = function () { hintEl.classList.remove('is-show'); };
    setTimeout(function () { if (!dOpen) hintEl.classList.add('is-show'); }, 800);
    setTimeout(hide, 4600);
    ['pointerdown', 'wheel', 'keydown'].forEach(function (type) {
      window.addEventListener(type, hide, { passive: true });
    });
    try { window.localStorage.setItem('linkseep.hint.v1', '1'); } catch (e) {}
  })();

  /* ---------- 卡片点击 ---------- */
  C.deck.addEventListener('click', function (e) {
    if (performance.now() - C.lastDragEnd < 220) return;
    var card = e.target.closest('.c-card');
    if (!card) return;
    var i = parseInt(card.getAttribute('data-i'), 10);
    if (i === C.active) openDossier(i);
    else cSelect(i);
  });

  /* ---------- 胶片 / 翻页 ---------- */
  C.film.addEventListener('click', function (e) {
    var btn = e.target.closest('.c-thumb');
    if (!btn) return;
    cSelect(parseInt(btn.getAttribute('data-i'), 10));
  });
  $('#cPrev').addEventListener('click', function () { cSelect(C.active - 1); });
  $('#cNext').addEventListener('click', function () { cSelect(C.active + 1); });

  /* ---------------------------------------------------------
     Dossier — 项目档案页
     --------------------------------------------------------- */
  var D = {
    el: $('#dossier'), scroll: $('#dossierScroll'), content: $('#dossierContent'),
    topTitle: $('#dTopTitle'), counter: $('#dCounter'), index: 0
  };
  var dOpen = false;
  var aboutOpen = false;
  var toastTimer = null;
  var toastEl = $('#toast');

  function showToast(msg) {
    toastEl.textContent = msg;
    toastEl.classList.add('is-show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { toastEl.classList.remove('is-show'); }, 3600);
  }

  /* 档案页 2.5D：滚动分层入场 + 封面随鼠标倾斜 */
  var revealObs = null;

  function setupReveal() {
    if (revealObs) { revealObs.disconnect(); revealObs = null; }
    if (reduceMotion || !('IntersectionObserver' in window)) return;
    var els = $$('[data-reveal]', D.content);
    els.forEach(function (el, k) {
      el.classList.add('d-reveal');
      el.style.setProperty('--d', ((k % 3) * 0.07).toFixed(2) + 's');
    });
    revealObs = new IntersectionObserver(function (entries) {
      for (var m = 0; m < entries.length; m++) {
        if (entries[m].isIntersecting) {
          entries[m].target.classList.add('is-in');
          revealObs.unobserve(entries[m].target);
        }
      }
    }, { root: D.scroll, rootMargin: '0px 0px -6% 0px', threshold: 0.08 });
    els.forEach(function (el) { revealObs.observe(el); });
  }

  function resetCoverTilt() {
    var cover = $('.d-cover', D.content);
    if (!cover) return;
    cover.classList.remove('is-tilting');
    var frame = $('.d-cover-frame', cover);
    if (frame) frame.style.transform = '';
  }

  D.content.addEventListener('pointermove', function (e) {
    if (reduceMotion || !dOpen) return;
    if (e.pointerType && e.pointerType !== 'mouse') return;
    var cover = $('.d-cover', D.content);
    if (!cover) return;
    var hero = cover.closest('.d-hero');
    var frame = $('.d-cover-frame', cover);
    if (!hero || !frame) return;
    var hr = hero.getBoundingClientRect();
    var fr = frame.getBoundingClientRect();
    var near = e.clientX >= hr.left && e.clientX <= hr.right && e.clientY >= hr.top && e.clientY <= hr.bottom;
    if (!near) { cover.classList.remove('is-tilting'); frame.style.transform = ''; return; }
    var x = clamp((e.clientX - fr.left) / fr.width, 0, 1);
    var y = clamp((e.clientY - fr.top) / fr.height, 0, 1);
    cover.classList.add('is-tilting');
    frame.style.transform = 'rotateX(' + ((0.5 - y) * 10).toFixed(2) + 'deg) rotateY(' + ((x - 0.5) * 14).toFixed(2) + 'deg) translateZ(0)';
    cover.style.setProperty('--gx', (x * 100).toFixed(1) + '%');
    cover.style.setProperty('--gy', (y * 100).toFixed(1) + '%');
  });
  D.content.addEventListener('pointerleave', resetCoverTilt);
  D.scroll.addEventListener('scroll', resetCoverTilt, { passive: true });

  function demoHref(p) {
    var u = (p.demo && p.demo.url) || '';
    if (/^https?:\/\//i.test(u)) return u;
    /* 站内多元项目 Demo / 手机 App（相对路径，仅允许 demos/ 与 apps/ 下的 html） */
    if (/^(?:demos|apps)\/[a-z0-9][a-z0-9._\/-]*\.html?(?:[?#].*)?$/i.test(u)) return u;
    return '';
  }
  function videoHref(p) {
    var u = (p.video && p.video.url) || '';
    return /^https?:\/\//i.test(u) ? u : '';
  }
  /* 站内演示短片：只允许 assets/ 下的 webm / mp4，避免任意路径被写进视频源 */
  function videoSrc(p) {
    var v = p.video || {};
    var ok = /^assets\/[a-z0-9_-]+\.(webm|mp4)$/i;
    return { webm: ok.test(v.src || '') ? v.src : '', mp4: ok.test(v.srcMp4 || '') ? v.srcMp4 : '' };
  }
  function repoHref(p) {
    var u = p.repo || '';
    return /^https?:\/\/[^\s/]+\.[^\s]+/i.test(u) ? u : '';
  }

  /* ---------- 互动：喜欢 / 收藏 / 浏览（本机互动层 + 本周热度榜） ---------- */
  function isLiked(id) { return !!(IT && IT.liked(id)); }
  function isFaved(id) { return !!(IT && IT.faved(id)); }
  function likeCount(id) {
    if (window.LSSocial) return window.LSSocial.stats(id).likes.total;
    return (IT && IT.likeCount(id)) || 0;
  }
  function viewCount(id) {
    if (RK) { try { return RK.stats(id).views; } catch (e) {} }
    return (IT && IT.views(id)) || 0;
  }
  var viewedSession = {};
  function bumpViewOnce(p) {
    if (!p || !p.id || viewedSession[p.id]) return;
    viewedSession[p.id] = true;
    if (IT) IT.bumpView(p.id);
    if (RK) { try { RK.record(p.id, 'view', { silent: true }); } catch (e) {} }
  }
  function syncFavMarks() {
    PROJECTS.forEach(function (p, i) {
      var el = C.thumbEls[i];
      if (el) el.classList.toggle('is-fav', isFaved(p.id));
    });
  }
  function syncFavMarks_safe() { try { syncFavMarks(); } catch (e) {} }

  /* 封面 / 档案页视频的浮层关闭时清理 */
  var videoObs = null;
  function disconnectVideoObs() {
    if (videoObs) { try { videoObs.disconnect(); } catch (e) {} videoObs = null; }
  }

  /* 键盘焦点限制在弹层内（供投稿 / 教程弹层复用） */
  var FOCUSABLE = 'a[href],button:not([disabled]),input:not([disabled]):not([type="hidden"]),select:not([disabled]),textarea:not([disabled]),[tabindex]:not([tabindex="-1"])';
  function trapFocus(container, e) {
    if (!container || e.key !== 'Tab') return;
    var els = $$(FOCUSABLE, container).filter(function (el) {
      return el.getClientRects().length > 0 && !el.hidden && el.getAttribute('aria-hidden') !== 'true';
    });
    if (!els.length) { e.preventDefault(); return; }
    var first = els[0], last = els[els.length - 1];
    var active = document.activeElement;
    if (e.shiftKey) {
      if (active === first || !container.contains(active)) { e.preventDefault(); last.focus(); }
    } else if (active === last) {
      e.preventDefault(); first.focus();
    }
  }
  window.LSFocus = { trap: trapFocus };

  function renderDossier(i) {
    D.index = mod(i, N);
    var p = PROJECTS[D.index];
    var nextP = PROJECTS[(D.index + 1) % N];
    var pIndex = p.index || pad2(D.index + 1);
    var pTitle = escHtml(p.title);
    var pCover = escHtml(p.cover);
    var hasVideo = !!(p.video && p.video.title);
    var hasDemoLink = !!demoHref(p);
    var vsrc = videoSrc(p);
    var hasInlineVideo = !!(vsrc.webm || vsrc.mp4);
    var hasExtVideo = !hasInlineVideo && !!videoHref(p);
    var shots = (Array.isArray(p.shots) ? p.shots : []).map(function (s) { return escHtml(s); });
    var gallery = [pCover].concat(shots);
    var liked = isLiked(p.id);
    var faved = isFaved(p.id);
    var repo = repoHref(p);
    var dlList = RK ? RK.downloadsOf(p) : [];
    var dlFirst = null;
    for (var dk = 0; dk < dlList.length; dk++) if (dlList[dk].download) { dlFirst = dlList[dk]; break; }
    var weekRank = D.index + 1;
    var techList = (Array.isArray(p.tech) ? p.tech : []).filter(Boolean);
    D.el.style.setProperty('--accent', p.accent);
    D.el.style.setProperty('--accent-rgb', p.rgb);
    D.topTitle.textContent = p.title;
    D.counter.textContent = pIndex;

    var demoVisual;
    if (p.demo.device === 'phone') {
      demoVisual = '<div class="d-phone-wrap"><div class="d-phone"><div class="d-phone-screen" style="background-image:url(\'' + pCover + '\')">' +
        '<span class="d-phone-notch"></span><div class="d-phone-text"><b>' + pTitle + '</b><span>' + escHtml(p.demo.phoneLine || '') + '</span></div>' +
        '</div></div></div>';
    } else {
      demoVisual = '<div class="d-browser">' +
        '<div class="d-browser-bar"><span class="dots"><i></i><i></i><i></i></span><span class="d-url">' + (p.demo.builtin ? 'LS SANDBOX · 实时交互' : escHtml(p.demo.url || '项目预览')) + '</span><span class="d-live">' + (hasDemoLink ? 'LINK' : 'LIVE') + '</span></div>' +
        '<div class="d-browser-view" style="background-image:url(\'' + pCover + '\')">' +
          '<div class="d-browser-overlay"><span>' + escHtml(pIndex) + ' / ' + escHtml(p.category) + '</span><b class="d-browser-title">' + pTitle + '</b><p>' + escHtml(p.demo.desc) + '</p>' +
          '<button type="button" data-action="demo">' + (hasDemoLink ? '打开在线 Demo ↗' : '进入体验 ↗') + '</button></div>' +
        '</div></div>';
    }

    var videoBlock;
    if (hasInlineVideo) {
      videoBlock =
        '<div class="d-video-card" data-reveal>' +
          '<div class="d-video-view is-live">' +
            '<video class="d-video-el" id="dVideo" muted loop playsinline controls preload="metadata" poster="' + pCover + '" aria-label="' + escHtml(p.video.title) + '">' +
              (vsrc.webm ? '<source src="' + escHtml(vsrc.webm) + '" type="video/webm">' : '') +
              (vsrc.mp4 ? '<source src="' + escHtml(vsrc.mp4) + '" type="video/mp4">' : '') +
            '</video>' +
          '</div>' +
          '<div class="d-media-cap"><div><b>' + escHtml(p.video.title) + '</b><span>' + escHtml(p.video.note || '') + (p.video.duration ? ' · ' + escHtml(p.video.duration) : '') + '</span></div>' +
          '<button class="d-mini-arrow" type="button" data-action="video" aria-label="播放或暂停短片" aria-pressed="false">▶</button></div>' +
        '</div>';
    } else if (hasVideo) {
      videoBlock = '<div class="d-video-card" data-reveal>' +
          '<button class="d-video-view" type="button" data-action="video" style="background-image:url(\'' + pCover + '\')" aria-label="播放过程视频">' +
            '<span class="d-play"><svg viewBox="0 0 14 16" aria-hidden="true"><path d="M0 0 L14 8 L0 16 Z" fill="#0b0c10"/></svg></span>' +
            '<span class="d-duration">' + escHtml(p.video.duration || '') + '</span>' +
          '</button>' +
          '<div class="d-media-cap"><div><b>' + escHtml(p.video.title) + '</b><span>' + escHtml(p.video.note || '') + '</span></div>' +
          '<button class="d-mini-arrow" type="button" data-action="video" aria-label="播放过程视频">▶</button></div>' +
        '</div>';
    } else {
      videoBlock = '';
    }

    D.content.innerHTML =
      '<div class="d-hero">' +
        '<div class="d-cover">' +
          '<span class="d-cover-plate" aria-hidden="true"></span>' +
          '<div class="d-cover-frame"><img id="dCoverImg" src="' + pCover + '" alt="' + pTitle + ' 项目封面" draggable="false"><span class="d-cover-glare" aria-hidden="true"></span></div>' +
          (shots.length
            ? '<div class="d-shots" role="group" aria-label="作品图集">' +
                gallery.map(function (src, k) {
                  return '<button class="d-shot' + (k === 0 ? ' is-active' : '') + '" type="button" data-shot="' + k + '" aria-label="查看第 ' + (k + 1) + ' 张图" aria-pressed="' + (k === 0 ? 'true' : 'false') + '">' +
                    '<img src="' + src + '" alt="" draggable="false"></button>';
                }).join('') +
              '</div>'
            : '') +
          '<div class="d-cover-cap"><span>Project ' + escHtml(pIndex) + ' / ' + pad2(N) + (shots.length ? ' · 图集 ' + gallery.length + ' 张' : '') + '</span><span>' + escHtml(p.category) + '</span></div>' +
        '</div>' +
        '<div class="d-intro">' +
          '<div class="d-kicker"><b>项目档案</b>' + (p.community ? '<em class="d-guest">访客投稿</em>' : '') + '<em class="d-rank">本周第 ' + weekRank + ' 名</em><i></i><span>' + escHtml(p.category) + '</span><span>·</span><span>' + escHtml(p.year) + '</span></div>' +
          '<h1 class="d-title">' + pTitle + '</h1>' +
          '<div class="d-en">' + escHtml(p.en) + '</div>' +
          '<p class="d-summary">' + escHtml(p.summary) + '</p>' +
          '<dl class="d-meta">' +
            (p.community
              ? '<div><dt>作者</dt><dd>' + escHtml(p.author || '匿名创作者') + (p.authorRole ? ' · ' + escHtml(p.authorRole) : '') + '</dd></div>'
              : '') +
            '<div><dt>角色</dt><dd>' + escHtml(p.role) + '</dd></div>' +
            '<div><dt>年份</dt><dd>' + escHtml(p.year) + '</dd></div>' +
            '<div><dt>周期</dt><dd>' + escHtml(p.duration) + '</dd></div>' +
            (p.status ? '<div><dt>状态</dt><dd>' + escHtml(p.status) + '</dd></div>' : '') +
            (p.team ? '<div><dt>团队</dt><dd>' + escHtml(p.team) + '</dd></div>' : '') +
            '<div><dt>关键词</dt><dd>' + (p.tags || []).map(escHtml).join(' / ') + '</dd></div>' +
            (techList.length ? '<div><dt>技术栈</dt><dd>' + techList.map(escHtml).join(' · ') + '</dd></div>' : '') +
          '</dl>' +
          '<div class="d-cta">' +
            '<button class="btn-primary" type="button" data-action="demo">' + escHtml(p.demo.cta) + ' <span class="btn-arrow">↗</span></button>' +
            (dlFirst
              ? '<a class="btn-ghost d-dl-link" href="' + escHtml(dlFirst.href) + '" data-action="download" data-rk-id="' + escHtml(p.id) + '"' + (dlFirst.server ? ' data-rk-server="1"' : ' download') + '>下载作品文件 <span aria-hidden="true">↓</span></a>'
              : '') +
            (p.code ? '<button class="btn-ghost" type="button" data-action="remix">复刻改编</button>' : '') +
            (hasVideo
              ? '<button class="btn-ghost" type="button" data-action="video"><span class="play-mark"><svg viewBox="0 0 8 10" aria-hidden="true"><path d="M0 0 L8 5 L0 10 Z" fill="currentColor"/></svg></span>' + (hasInlineVideo ? '观看过程短片' : '观看过程视频') + ' · ' + escHtml(p.video.duration || '') + '</button>'
              : '') +
            (repo ? '<a class="btn-ghost d-repo-link" href="' + escHtml(repo) + '" target="_blank" rel="noopener">代码仓库 ↗</a>' : '') +
          '</div>' +
          '<div class="d-engage">' +
            '<button class="d-eng-btn' + (liked ? ' is-on' : '') + '" type="button" data-action="like" aria-pressed="' + (liked ? 'true' : 'false') + '">' +
              '<span class="d-eng-ico" aria-hidden="true">♥</span><b>' + (liked ? '已喜欢' : '喜欢') + '</b><i>' + likeCount(p.id) + '</i>' +
            '</button>' +
            '<button class="d-eng-btn d-fav-btn' + (faved ? ' is-on' : '') + '" type="button" data-action="fav" aria-pressed="' + (faved ? 'true' : 'false') + '">' +
              '<span class="d-eng-ico" aria-hidden="true">' + HEART_SVG + '</span><b>' + (faved ? '已收藏' : '收藏') + '</b>' +
            '</button>' +
            '<span class="d-eng-views">本周浏览 <b>' + viewCount(p.id) + '</b> 次 · 喜欢 / 收藏 / 下载 / 浏览计入本周热度，每周一 00:00 重新排名</span>' +
            (window.LSSocial ? (function () {
              var st = window.LSSocial.stats(p.id);
              var href = 'work.html#' + encodeURIComponent(p.id);
              return '<a class="d-eng-rate" href="' + href + '"><span aria-hidden="true">★</span> <b>' + (st.count ? st.avg.toFixed(1) : '—') + '</b><span>' + (st.count ? '（' + st.count + ' 人评分）' : '（暂无评分）') + '</span></a>' +
                '<a class="d-eng-more" href="' + href + '">去评分 · 看评论（' + st.comments + '）→</a>';
            })() : '') +
          '</div>' +
        '</div>' +
      '</div>' +

      '<section class="d-section">' +
        '<div class="d-sec-head" data-reveal><span class="d-sec-num">01</span><h2>背景</h2><span class="d-sec-en">Context</span></div>' +
        '<div class="d-sec-body"><p class="d-lead" data-reveal>' + escHtml(p.background) + '</p></div>' +
      '</section>' +

      '<section class="d-section">' +
        '<div class="d-sec-head" data-reveal><span class="d-sec-num">02</span><h2>过程</h2><span class="d-sec-en">Process</span></div>' +
        '<div class="d-sec-body"><div class="d-process">' +
          p.process.map(function (s, k) {
            return '<div class="d-step" data-reveal><span class="d-step-num">' + pad2(k + 1) + '</span><h3>' + escHtml(s.name) + '</h3><p>' + escHtml(s.desc) + '</p></div>';
          }).join('') +
        '</div></div>' +
      '</section>' +

      '<section class="d-section">' +
        '<div class="d-sec-head" data-reveal><span class="d-sec-num">03</span><h2>结果</h2><span class="d-sec-en">Outcome</span></div>' +
        '<div class="d-sec-body"><div class="d-stats" data-reveal>' +
          p.results.map(function (r) {
            return '<div class="d-stat"><b>' + escHtml(r.value) + '</b><span>' + escHtml(r.label) + '</span></div>';
          }).join('') +
        '</div><p class="d-outcome" data-reveal>' + escHtml(p.outcome) + '</p></div>' +
      '</section>' +

      '<section class="d-section">' +
        '<div class="d-sec-head" data-reveal><span class="d-sec-num">04</span><h2>Demo 与视频</h2><span class="d-sec-en">Live &amp; Film</span></div>' +
        '<div class="d-sec-body"><div class="d-media' + (hasVideo ? ' is-carousel' : ' is-single') + '" data-carousel>' +
          '<div class="d-media-track" id="dMediaTrack" tabindex="0" role="group" aria-roledescription="轮播" aria-label="Demo 与视频：可左右滑动查看全部内容">' +
            '<div class="d-media-slide" role="group" aria-roledescription="幻灯片" aria-label="第 1 张，共 ' + (hasVideo ? '2' : '1') + ' 张：Demo 预览">' +
              '<div class="d-demo-card" data-reveal>' + demoVisual +
                '<div class="d-media-cap"><div><b>' + escHtml(p.demo.title) + '</b><span>' + escHtml(p.demo.note) + '</span></div>' +
                '<button class="d-mini-arrow" type="button" data-action="demo" aria-label="打开在线 Demo">↗</button></div>' +
              '</div>' +
            '</div>' +
            (hasVideo
              ? '<div class="d-media-slide" role="group" aria-roledescription="幻灯片" aria-label="第 2 张，共 2 张：过程视频">' + videoBlock + '</div>'
              : '') +
          '</div>' +
          (hasVideo
            ? '<div class="d-media-ctrl">' +
                '<button class="d-media-btn" type="button" data-media-prev aria-label="上一项：Demo 预览" disabled><span aria-hidden="true">←</span></button>' +
                '<div class="d-media-dots" role="group" aria-label="切换 Demo 与视频">' +
                  '<button class="d-media-dot is-active" type="button" data-media-dot="0" aria-label="查看 Demo 预览" aria-current="true"></button>' +
                  '<button class="d-media-dot" type="button" data-media-dot="1" aria-label="查看过程视频" aria-current="false"></button>' +
                '</div>' +
                '<span class="d-media-count" aria-live="polite" aria-atomic="true"><b id="dMediaNow">01</b> / 02</span>' +
                '<span class="d-media-tip" aria-hidden="true">按住拖动 / 左右滑动</span>' +
                '<button class="d-media-btn" type="button" data-media-next aria-label="下一项：过程视频"><span aria-hidden="true">→</span></button>' +
              '</div>'
            : '') +
        '</div></div>' +
      '</section>' +

      '<footer class="d-footer" data-reveal>' +
        '<button class="d-next" type="button" data-next="' + ((D.index + 1) % N) + '">' +
          '<span>下一个项目</span><b><i>' + escHtml(nextP.index || pad2((D.index + 1) % N + 1)) + '</i>' + escHtml(nextP.title) + '<em>→</em></b>' +
        '</button>' +
        '<button class="d-backlink" type="button" data-close-dossier>回到展厅</button>' +
      '</footer>';
    setupReveal();
    setupDossierVideo();
    setupMediaCarousel();
  }

  /* 内嵌短片：滚到可见时自动静音播放，离开视口暂停（减少动效偏好时不自动播放） */
  function setupDossierVideo() {
    disconnectVideoObs();
    var v = $('#dVideo', D.content);
    if (!v) return;
    var btn = $('[data-action="video"]', D.content);
    var syncBtn = function () {
      if (!btn) return;
      btn.setAttribute('aria-pressed', v.paused ? 'false' : 'true');
      btn.textContent = v.paused ? '▶' : '❚❚';
    };
    v.addEventListener('play', syncBtn);
    v.addEventListener('pause', syncBtn);
    syncBtn();
    if (reduceMotion || !('IntersectionObserver' in window)) return;
    videoObs = new IntersectionObserver(function (entries) {
      for (var m = 0; m < entries.length; m++) {
        var en = entries[m];
        if (!dOpen || D.index < 0) continue;
        if (en.isIntersecting) {
          var pr = v.play();
          if (pr && pr.catch) pr.catch(function () {});
        } else {
          try { v.pause(); } catch (e) {}
        }
      }
    }, { root: D.scroll, threshold: 0.35 });
    videoObs.observe(v);
  }

  /* 04 · Demo 与视频：横向滑动轮播（箭头 / 圆点 / 鼠标拖动 / 触屏滑动 / 方向键） */
  var carouselObs = null;
  function disconnectCarousel() {
    if (carouselObs) { try { carouselObs.disconnect(); } catch (e) {} carouselObs = null; }
  }
  function setupMediaCarousel() {
    disconnectCarousel();
    var wrap = $('[data-carousel]', D.content);
    var track = $('#dMediaTrack', D.content);
    if (!wrap || !track) return;
    var slides = $$('.d-media-slide', track);
    var count = slides.length;
    if (count < 2) { track.scrollLeft = 0; return; }
    var dots = $$('.d-media-dot', wrap);
    var prevBtn = $('[data-media-prev]', wrap);
    var nextBtn = $('[data-media-next]', wrap);
    var nowEl = $('#dMediaNow', wrap);
    var wantIdx = -1;
    var goal = -1;
    var rafId = 0;

    function step() {
      var s = slides[1].offsetLeft - slides[0].offsetLeft;
      return s > 0 ? s : (track.clientWidth || 1);
    }
    function idxFromScroll() {
      return clamp(Math.round((track.scrollLeft || 0) / step()), 0, count - 1);
    }
    function paint(idx) {
      if (idx === wantIdx) return;
      wantIdx = idx;
      dots.forEach(function (d, k) {
        var on = k === idx;
        d.classList.toggle('is-active', on);
        if (on) d.setAttribute('aria-current', 'true'); else d.removeAttribute('aria-current');
      });
      if (prevBtn) prevBtn.disabled = idx <= 0;
      if (nextBtn) nextBtn.disabled = idx >= count - 1;
      if (nowEl) nowEl.textContent = pad2(idx + 1);
    }
    function goTo(i, instant) {
      i = clamp(i, 0, count - 1);
      var left = i * step();
      paint(i);
      if (instant || reduceMotion) {
        goal = -1;
        try { track.scrollTo({ left: left, behavior: 'auto' }); } catch (e) { track.scrollLeft = left; }
        return;
      }
      goal = left;
      try { track.scrollTo({ left: left, behavior: 'smooth' }); } catch (e) { track.scrollLeft = left; }
    }
    function onScroll() {
      rafId = 0;
      if (goal >= 0) {
        // 平滑滚动途中保持目标态，避免圆点与计数来回闪
        if (Math.abs(track.scrollLeft - goal) > 2) return;
        goal = -1;
      }
      paint(idxFromScroll());
    }
    track.addEventListener('scroll', function () {
      if (!rafId) rafId = requestAnimationFrame(onScroll);
    }, { passive: true });

    wrap.addEventListener('click', function (e) {
      var b = e.target.closest('[data-media-prev],[data-media-next],[data-media-dot]');
      if (!b || b.disabled) return;
      if (b.hasAttribute('data-media-prev')) goTo(wantIdx - 1);
      else if (b.hasAttribute('data-media-next')) goTo(wantIdx + 1);
      else goTo(parseInt(b.getAttribute('data-media-dot'), 10) || 0);
    });

    /* 方向键：焦点在轮播区域上时逐张切换，且不触发展厅的“上一件 / 下一件” */
    track.addEventListener('keydown', function (e) {
      if (e.target !== track) return;
      var k = e.key;
      if (k === 'ArrowRight') { e.preventDefault(); e.stopPropagation(); goTo(wantIdx + 1); }
      else if (k === 'ArrowLeft') { e.preventDefault(); e.stopPropagation(); goTo(wantIdx - 1); }
      else if (k === 'Home') { e.preventDefault(); e.stopPropagation(); goTo(0); }
      else if (k === 'End') { e.preventDefault(); e.stopPropagation(); goTo(count - 1); }
    });

    /* 鼠标按住拖动（触屏走原生横向滑动） */
    var drag = null;
    track.addEventListener('pointerdown', function (e) {
      if (e.pointerType === 'touch') return;
      if (e.button !== 0) return;
      if (e.target.closest('video, button, a, input, select, textarea, label')) return;
      drag = { x: e.clientX, left: track.scrollLeft, idx: idxFromScroll(), moved: false, id: e.pointerId };
      goal = -1;
    });
    track.addEventListener('pointermove', function (e) {
      if (!drag || e.pointerId !== drag.id) return;
      var dx = e.clientX - drag.x;
      if (!drag.moved) {
        if (Math.abs(dx) < 6) return;
        drag.moved = true;
        track.classList.add('is-dragging');
        try { track.setPointerCapture(drag.id); } catch (err) {}
      }
      e.preventDefault();
      track.scrollLeft = drag.left - dx;
    });
    function endDrag(e) {
      if (!drag || (e && e.pointerId !== undefined && e.pointerId !== drag.id)) return;
      var moved = drag.moved;
      var pid = drag.id;
      var fromIdx = drag.idx;
      drag = null;
      if (!moved) return;
      track.classList.remove('is-dragging');
      if (track.releasePointerCapture) { try { track.releasePointerCapture(pid); } catch (err) {} }
      // 拖动超过单张宽度的 16% 就翻到相邻一张，否则回弹到原位
      var dist = track.scrollLeft - fromIdx * step();
      var target = fromIdx;
      if (Math.abs(dist) > step() * 0.16) target = fromIdx + (dist > 0 ? 1 : -1);
      goTo(target);
      // 拖动结束后吞掉紧随其后的 click，避免误触卡片里的按钮 / 链接
      var kill = function (ev) { ev.preventDefault(); ev.stopPropagation(); };
      track.addEventListener('click', kill, true);
      setTimeout(function () { track.removeEventListener('click', kill, true); }, 40);
    }
    track.addEventListener('pointerup', endDrag);
    track.addEventListener('pointercancel', endDrag);
    track.addEventListener('dragstart', function (e) { e.preventDefault(); });

    paint(0);
    if ('ResizeObserver' in window) {
      carouselObs = new ResizeObserver(function () {
        if (!dOpen) return;
        if (wantIdx > 0 || track.scrollLeft > 0) goTo(wantIdx, true);
        else track.scrollLeft = 0;
      });
      carouselObs.observe(track);
    }
  }

  function openDossier(i, opts) {
    opts = opts || {};
    if (opts.forceView !== false) bumpViewOnce(PROJECTS[mod(i, N)]);
    renderDossier(i);
    if (!opts.keepScroll) D.scroll.scrollTop = 0;
    D.el.classList.add('is-open');
    D.el.setAttribute('aria-hidden', 'false');
    dOpen = true;
    C.tiltX = 0; C.tiltY = 0;
    writeHash();
    if (D.el.focus) { try { D.el.focus({ preventScroll: true }); } catch (e) {} }
  }

  function closeDossier() {
    if (!dOpen) return;
    disconnectVideoObs();
    disconnectCarousel();
    var v = $('#dVideo', D.content);
    if (v) { try { v.pause(); } catch (e) {} }
    D.el.classList.remove('is-open');
    D.el.setAttribute('aria-hidden', 'true');
    dOpen = false;
    writeHash();
  }

  function switchDossier(i) {
    i = mod(i, N);
    bumpViewOnce(PROJECTS[i]);
    renderDossier(i);
    D.scroll.scrollTop = 0;
    // 展厅同步切到当前档案，关闭后落在同一个项目上
    if (i !== C.active) {
      hashLock = true;
      cSelect(i, { force: true, instant: true });
      hashLock = false;
    }
    writeHash();
  }

  $('#dossierClose').addEventListener('click', closeDossier);

  D.content.addEventListener('click', function (e) {
    var p = PROJECTS[D.index];
    var shotBtn = e.target.closest('[data-shot]');
    if (shotBtn) {
      var gallery = [p.cover].concat(Array.isArray(p.shots) ? p.shots : []);
      var si = parseInt(shotBtn.getAttribute('data-shot'), 10);
      var big = $('#dCoverImg', D.content);
      if (big && gallery[si] && gallery[si] !== big.getAttribute('src')) {
        big.classList.add('is-swapping');
        big.setAttribute('src', gallery[si]);
        setTimeout(function () { big.classList.remove('is-swapping'); }, 240);
        shotBtn.parentNode.querySelectorAll('.d-shot').forEach(function (b) {
          var on = b === shotBtn;
          b.classList.toggle('is-active', on);
          b.setAttribute('aria-pressed', on ? 'true' : 'false');
        });
      }
      return;
    }
    var actionEl = e.target.closest('[data-action]');
    if (actionEl) {
      var action = actionEl.getAttribute('data-action');
      if (action === 'demo') {
        var dHref = demoHref(p);
        if (dHref) {
          window.open(dHref, '_blank', 'noopener');
          return;
        }
        if (p.code && window.LSWorkLabs && window.LSWorkLabs.openDemo(p)) return;
        if (p.filePkg && window.LSProjectFiles) {
          window.LSProjectFiles.getPackage(p.filePkg.id).then(function (rec) {
            if (rec) window.LSProjectFiles.openModal(p.title, rec);
            else showToast('当前浏览器没有找到这件作品的上传文件包');
          });
          return;
        }
        showToast(p.community
          ? '作者暂未提供在线 Demo 链接，可以在展厅里查看这件作品的完整档案。'
          : '这件作品暂未提供在线 Demo，可以先看看作品档案了解创作过程。');
      } else if (action === 'remix') {
        if (window.LSWorkLabs) window.LSWorkLabs.remix(p);
      } else if (action === 'video') {
        var v = $('#dVideo', D.content);
        if (v) {
          if (v.paused) {
            try { v.scrollIntoView({ block: 'center', behavior: reduceMotion ? 'auto' : 'smooth' }); } catch (err) {}
            var pr = v.play();
            if (pr && pr.catch) pr.catch(function () {});
            showToast('正在播放《' + p.title + '》过程短片 · 点击播放器可暂停或拖动');
          } else {
            v.pause();
          }
          return;
        }
        var vHref = videoHref(p);
        if (vHref) {
          window.open(vHref, '_blank', 'noopener');
          return;
        }
        showToast(p.community
          ? '作者暂未提供视频链接，可以先看看展品封面与项目档案。'
          : '当前为示例内容：正式版这里会播放《' + p.title + '》的「' + p.video.title + '」（' + p.video.duration + '），可嵌入视频或外链。');
      } else if (action === 'download') {
        if (RK && p && p.id && !actionEl.hasAttribute('data-rk-server')) {
          try { RK.record(p.id, 'download', { silent: true }); } catch (err) {}
        }
        return;
      } else if (action === 'like' || action === 'fav') {
        if (!IT) return;
        var on;
        if (action === 'like') {
          on = IT.toggleLike(p.id);
          if (RK) { try { RK.record(p.id, on ? 'like' : 'unlike', { silent: true }); } catch (err) {} }
          actionEl.classList.toggle('is-on', on);
          actionEl.setAttribute('aria-pressed', on ? 'true' : 'false');
          var lb = $('b', actionEl), li = $('i', actionEl);
          if (lb) lb.textContent = on ? '已喜欢' : '喜欢';
          if (li) li.textContent = String(likeCount(p.id));
          showToast(on ? '已喜欢「' + p.title + '」· 本周热度 +3' : '已取消喜欢');
        } else {
          on = IT.toggleFav(p.id);
          if (RK) { try { RK.record(p.id, on ? 'fav' : 'unfav', { silent: true }); } catch (err) {} }
          actionEl.classList.toggle('is-on', on);
          actionEl.setAttribute('aria-pressed', on ? 'true' : 'false');
          var fi = $('.d-eng-ico', actionEl), fb = $('b', actionEl);
          if (fi) fi.innerHTML = HEART_SVG;
          if (fb) fb.textContent = on ? '已收藏' : '收藏';
          syncFavMarks_safe();
          showToast(on ? '已收藏「' + p.title + '」· 本周热度 +4' : '已取消收藏');
        }
      }
      return;
    }
    var nextBtn = e.target.closest('[data-next]');
    if (nextBtn) { switchDossier(parseInt(nextBtn.getAttribute('data-next'), 10)); return; }
    if (e.target.closest('[data-close-dossier]')) closeDossier();
  });

  /* 关于已拆成独立页面 about.html；这里保留空实现以兼容旧引用 */
  function closeAbout() {}

  /* 展厅内的「进入项目档案」按钮 */
  document.addEventListener('click', function (e) {
    var openBtn = e.target.closest('[data-open]');
    if (openBtn) {
      openDossier(parseInt(openBtn.getAttribute('data-open'), 10));
    }
  });

  /* ---------------------------------------------------------
     Search — 全局项目搜索
     --------------------------------------------------------- */
  var IDX = [];

  var PY = window.LSPinyin || null;

  function buildIndex() {
    IDX = PROJECTS.map(function (p, i) {
      var proc = (p.process || []).map(function (s) { return (s.name || '') + ' ' + (s.desc || ''); }).join(' ');
      var res = (p.results || []).map(function (r) { return (r.value || '') + ' ' + (r.label || ''); }).join(' ');
      var demo = [p.demo && p.demo.title, p.demo && p.demo.url, p.demo && p.demo.desc, p.demo && p.demo.label].join(' ');
      var fields = [
        { w: 12, text: p.title || '' },
        { w: 10, text: p.en || '' },
        { w: 8, text: (p.tags || []).join(' ') },
        { w: 7, text: p.category || '' },
        { w: 4, text: p.year || '' },
        { w: 3, text: (p.role || '') + ' ' + (p.author || '') + ' ' + (p.authorRole || '') },
        { w: 3, text: (p.tech || []).join(' ') },
        { w: 4, text: p.summary || '' },
        { w: 2, text: (p.background || '') + ' ' + (p.outcome || '') },
        { w: 2, text: proc },
        { w: 1, text: res },
        { w: 1, text: demo }
      ];
      fields.forEach(function (f) { f.text = String(f.text).toLowerCase(); });
      /* 拼音：全拼去空格 + 首字母去空格，用于匹配「chaoxi」「cxzh」「blzw」这类输入 */
      var pyBase = [p.title, (p.tags || []).join(' '), p.category, p.author, p.summary, (p.tech || []).join(' '), p.role, p.en].join(' ');
      var pyFull = PY ? PY.full(pyBase) : '';
      var pyInit = PY ? PY.initials(pyBase) : '';
      return {
        i: i, p: p, fields: fields,
        all: fields.map(function (f) { return f.text; }).join(' \n '),
        pyFullCol: pyFull.replace(/\s+/g, ''),
        pyInitCol: pyInit.replace(/\s+/g, '')
      };
    });
  }

  buildIndex();

  function escHtml(s) {
    return String(s).replace(/[&<>"']/g, function (c) {
      return ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c];
    });
  }
  function escRe(s) { return String(s).replace(/[.*+?^${}()|[\]\\]/g, '\\$&'); }

  function hl(text, terms) {
    var out = escHtml(text);
    if (!terms || !terms.length) return out;
    var pats = terms.slice().sort(function (a, b) { return b.length - a.length; }).map(function (t) { return escRe(escHtml(t)); });
    try {
      return out.replace(new RegExp('(' + pats.join('|') + ')', 'gi'), '<mark>$1</mark>');
    } catch (e) { return out; }
  }

  function runSearch(q) {
    q = String(q || '').trim().toLowerCase();
    if (!q) return PROJECTS.map(function (_, i) { return { i: i, score: 0, terms: [] }; });
    var terms = q.split(/\s+/).filter(Boolean);
    var out = [];
    IDX.forEach(function (item) {
      var score = 0, ok = true, t, f, term;
      for (t = 0; t < terms.length; t++) {
        term = terms[t];
        var collapsed = term.replace(/\s+/g, '');
        var inText = item.all.indexOf(term) !== -1;
        /* 拼音匹配：至少 2 个字符，避免单字母命中一大片 */
        var inPy = !inText && collapsed.length >= 2 && (
          item.pyFullCol.indexOf(collapsed) !== -1 || item.pyInitCol.indexOf(collapsed) !== -1
        );
        if (!inText && !inPy) { ok = false; break; }
        if (inText) {
          for (f = 0; f < item.fields.length; f++) {
            var fld = item.fields[f];
            var pos = fld.text.indexOf(term);
            if (pos === -1) continue;
            var cnt = 0, at = pos;
            while (at !== -1 && cnt < 4) { cnt++; at = fld.text.indexOf(term, at + term.length); }
            score += fld.w * (1 + (cnt - 1) * 0.35);
            if (pos === 0 || /[\s·/,:：\-]/.test(fld.text.charAt(pos - 1))) score += fld.w * 0.35;
          }
        } else if (inPy) {
          score += 5;
        }
      }
      if (ok) out.push({ i: item.i, score: score, terms: terms });
    });
    out.sort(function (a, b) { return b.score - a.score || a.i - b.i; });
    return out;
  }

  /* ---------- 最近搜索（本地保存，最多 6 条） ---------- */
  var RECENT_KEY = 'linkseep.search.recent.v1';
  function readRecent() {
    try {
      var arr = JSON.parse(window.localStorage.getItem(RECENT_KEY) || '[]');
      return Array.isArray(arr) ? arr.filter(function (x) { return typeof x === 'string' && x.length <= 60; }).slice(0, 6) : [];
    } catch (e) { return []; }
  }
  function writeRecent(arr) {
    try { window.localStorage.setItem(RECENT_KEY, JSON.stringify(arr.slice(0, 6))); } catch (e) {}
  }
  function pushRecent(q) {
    q = String(q || '').trim();
    if (!q) return;
    var arr = readRecent().filter(function (x) { return x !== q; });
    arr.unshift(q);
    writeRecent(arr);
  }

  function makeSnippet(p, terms) {
    var pool = [
      p.summary || '',
      p.background || '',
      (p.process || []).map(function (s) { return s.name + '：' + s.desc; }).join(' '),
      p.outcome || ''
    ].filter(Boolean);
    for (var t = 0; t < terms.length; t++) {
      for (var k = 0; k < pool.length; k++) {
        var s = pool[k];
        var idx = s.toLowerCase().indexOf(terms[t]);
        if (idx === -1) continue;
        var start = Math.max(0, idx - 20);
        var end = Math.min(s.length, idx + terms[t].length + 34);
        return (start > 0 ? '…' : '') + s.slice(start, end) + (end < s.length ? '…' : '');
      }
    }
    var sum = p.summary || '';
    return sum.length > 62 ? sum.slice(0, 62) + '…' : sum;
  }

  var S = {
    el: $('#searchModal'), input: $('#searchInput'), clear: $('#searchClear'),
    results: $('#searchResults'), meta: $('#searchMeta'),
    open: false, list: [], active: 0, q: '', lastFocus: null, favOnly: false
  };

  function setSActive(idx) {
    if (!S.list.length) return;
    S.active = (idx + S.list.length) % S.list.length;
    var items = $$('.sr-item', S.results);
    for (var i = 0; i < items.length; i++) {
      var on = i === S.active;
      items[i].classList.toggle('is-active', on);
      items[i].setAttribute('aria-selected', on ? 'true' : 'false');
      if (on) {
        S.input.setAttribute('aria-activedescendant', items[i].id);
        if (items[i].scrollIntoView) items[i].scrollIntoView({ block: 'nearest' });
      }
    }
  }

  function renderSearch(q) {
    S.q = q || '';
    var res = runSearch(S.q);
    if (S.favOnly) res = res.filter(function (r) { return isFaved(PROJECTS[r.i].id); });
    S.list = res;
    S.active = 0;
    var hasQ = !!S.q.trim();
    var qs = escHtml(S.q.trim());
    S.clear.classList.toggle('is-show', S.q.length > 0);
    var favTotal = PROJECTS.filter(function (p) { return isFaved(p.id); }).length;
    var favToggle = '<button class="sr-fav-toggle' + (S.favOnly ? ' is-on' : '') + '" type="button" data-fav-only aria-pressed="' + (S.favOnly ? 'true' : 'false') + '">' +
      (S.favOnly ? '♥ 只看收藏 · ' + favTotal : '♡ 只看收藏' + (favTotal ? ' · ' + favTotal : '')) + '</button>' +
      (S.favOnly ? '<a class="sr-fav-go" href="gallery-more.html?fav=1">打开我的收藏页 →</a>' : '');

    if (!hasQ) {
      S.meta.innerHTML = (S.favOnly ? '我的收藏 <i>·</i> 共 ' + res.length + ' 个 <span>在项目档案里点「收藏」即可加入</span>' : '全部项目 <i>·</i> 共 ' + N + ' 个 <span>可检索标题、标签、年份、技术，也支持拼音与首字母</span>') + favToggle;
    } else if (res.length) {
      S.meta.innerHTML = '找到 <b>' + res.length + '</b> 个' + (S.favOnly ? '收藏的' : '') + '相关项目 <span>“' + qs + '”</span>' + favToggle;
    } else {
      S.meta.innerHTML = '没有匹配 <span>“' + qs + '”</span>' + (S.favOnly ? '的收藏项目' : '的项目') + favToggle;
    }

    if (!res.length) {
      var counts = {};
      PROJECTS.forEach(function (p) {
        (p.tags || []).forEach(function (t) { counts[t] = (counts[t] || 0) + 1; });
        String(p.category || '').split(/[\s·/]+/).forEach(function (t) { if (t.length > 1) counts[t] = (counts[t] || 0) + 1; });
      });
      var hot = Object.keys(counts).sort(function (a, b) { return counts[b] - counts[a]; }).slice(0, 6);
      S.results.innerHTML =
        '<div class="sr-empty">' +
          '<b>' + (S.favOnly && !hasQ ? '还没有收藏任何作品' : (hasQ ? '没有找到相关项目' : '还没有项目')) + '</b>' +
          '<p>' + (S.favOnly && !hasQ ? '进入任意项目档案，点一下「收藏」就会出现在这里。' : '换个关键词试试，或者从这些方向开始：') + '</p>' +
          '<div class="sr-sugg">' + (S.favOnly && !hasQ ? '<button type="button" data-fav-only>查看全部项目</button>' : '') + hot.map(function (t) { return '<button type="button" data-q="' + escHtml(t) + '">' + escHtml(t) + '</button>'; }).join('') + '</div>' +
        '</div>';
      S.input.removeAttribute('aria-activedescendant');
      return;
    }

    var recentHtml = '';
    if (!hasQ && !S.favOnly) {
      var recents = readRecent();
      if (recents.length) {
        recentHtml = '<div class="sr-recent" role="group" aria-label="最近搜索">' +
          '<span class="sr-recent-label">最近搜索</span>' +
          recents.map(function (t) { return '<button type="button" data-q="' + escHtml(t) + '">' + escHtml(t) + '</button>'; }).join('') +
          '<button type="button" class="sr-recent-clear" data-recent-clear>清除记录</button>' +
        '</div>';
      }
    }

    S.results.innerHTML = recentHtml + res.map(function (r, idx) {
      var p = PROJECTS[r.i];
      var idxTxt = p.index || pad2(r.i + 1);
      var snippet = makeSnippet(p, r.terms);
      var hitTag = function (t) {
        return r.terms.some(function (term) { return t.toLowerCase().indexOf(term) !== -1; });
      };
      return '<div class="sr-item' + (idx === 0 ? ' is-active' : '') + '" role="option" id="sr-opt-' + idx + '" data-idx="' + idx + '" aria-selected="' + (idx === 0 ? 'true' : 'false') + '">' +
        '<span class="sr-thumb"><img src="' + escHtml(p.cover) + '" alt="" draggable="false"><i>' + idxTxt + '</i></span>' +
        '<span class="sr-main">' +
          '<span class="sr-top"><b>' + hl(p.title, r.terms) + '</b><em>' + hl(p.en, r.terms) + '</em></span>' +
          '<span class="sr-sub">' + hl(p.category, r.terms) + ' <i>·</i> ' + hl(p.year, r.terms) + ' <i>·</i> ' + hl(p.role, r.terms) + '</span>' +
          (hasQ ? '<span class="sr-snip">' + hl(snippet, r.terms) + '</span>' : '') +
          '<span class="sr-tags">' + (p.tags || []).map(function (t) {
            return '<span class="sr-tag' + (hasQ && hitTag(t) ? ' is-hit' : '') + '">' + hl(t, r.terms) + '</span>';
          }).join('') + '</span>' +
        '</span>' +
        '<span class="sr-archive" role="button" data-archive="' + r.i + '" aria-label="打开「' + escHtml(p.title) + '」项目档案">档案 <i>↗</i></span>' +
      '</div>';
    }).join('');
    setSActive(0);
  }

  function openSearch(initial) {
    if (S.open) { S.input.focus(); return; }
    S.lastFocus = document.activeElement;
    S.open = true;
    var p = PROJECTS[C.active];
    if (p) {
      S.el.style.setProperty('--accent', p.accent);
      S.el.style.setProperty('--accent-rgb', p.rgb);
    }
    S.el.classList.add('is-open');
    S.el.setAttribute('aria-hidden', 'false');
    S.input.value = typeof initial === 'string' ? initial : '';
    renderSearch(S.input.value);
    var focusIt = function () {
      if (!S.open) return;
      try { S.input.focus({ preventScroll: true }); } catch (e) { S.input.focus(); }
      var v = S.input.value;
      if (v && S.input.setSelectionRange) { try { S.input.setSelectionRange(v.length, v.length); } catch (e) {} }
    };
    setTimeout(focusIt, 60);
    if (window.requestAnimationFrame) requestAnimationFrame(focusIt);
  }

  function closeSearch(keepFocus) {
    if (!S.open) return;
    S.open = false;
    S.el.classList.remove('is-open');
    S.el.setAttribute('aria-hidden', 'true');
    try { S.input.blur(); } catch (e) {}
    if (!keepFocus && S.lastFocus && S.lastFocus.focus && document.contains(S.lastFocus)) {
      try { S.lastFocus.focus({ preventScroll: true }); } catch (e) {}
    }
    S.lastFocus = null;
  }

  function openFromSearch(i, archive) {
    i = mod(i, N);
    if (S.q.trim()) pushRecent(S.q);
    closeSearch(true);
    // 从主页搜索定位时，先离开主页再进入展厅
    if (window.LSHome && window.LSHome.leave) window.LSHome.leave();
    if (aboutOpen) closeAbout();
    if (dOpen) { switchDossier(i); return; }
    cSelect(i, { force: true });
    if (archive) openDossier(i);
    else showToast('已定位到「' + PROJECTS[i].title + '」，点击展品可进入项目档案');
  }

  var searchTrigger = $('#searchTrigger');
  if (searchTrigger) searchTrigger.addEventListener('click', function () { openSearch(); });

  /* 搜索框里的快捷键提示按平台显示 */
  (function () {
    var kbd = $('#searchKbd');
    if (!kbd) return;
    var mac = /Mac|iPhone|iPad/i.test(navigator.platform || navigator.userAgent || '');
    kbd.textContent = mac ? '⌘K' : 'Ctrl K';
  })();

  S.input.addEventListener('input', function () { renderSearch(S.input.value); });

  S.clear.addEventListener('click', function () {
    S.input.value = '';
    renderSearch('');
    S.input.focus();
  });

  S.input.addEventListener('keydown', function (e) {
    if (e.isComposing) return;
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      if (S.list.length) setSActive(S.active + 1);
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      if (S.list.length) setSActive(S.active - 1);
    } else if (e.key === 'Enter') {
      e.preventDefault();
      if (S.list.length) openFromSearch(S.list[S.active].i, e.shiftKey);
    } else if (e.key === 'Escape') {
      e.preventDefault();
      e.stopPropagation();
      closeSearch();
    } else if (e.key === 'Tab') {
      e.preventDefault();
    }
  });

  S.el.addEventListener('click', function (e) {
    if (e.target.closest('[data-search-close]')) { closeSearch(); return; }
    if (e.target.closest('[data-fav-only]')) {
      S.favOnly = !S.favOnly;
      renderSearch(S.input.value);
      S.input.focus();
      return;
    }
    if (e.target.closest('[data-recent-clear]')) {
      writeRecent([]);
      renderSearch(S.input.value);
      S.input.focus();
      return;
    }
    var sug = e.target.closest('[data-q]');
    if (sug) {
      S.input.value = sug.getAttribute('data-q');
      renderSearch(S.input.value);
      S.input.focus();
      return;
    }
    var arc = e.target.closest('[data-archive]');
    if (arc) { openFromSearch(parseInt(arc.getAttribute('data-archive'), 10), true); return; }
    var item = e.target.closest('.sr-item');
    if (item) {
      var idx = parseInt(item.getAttribute('data-idx'), 10);
      if (!isNaN(idx) && S.list[idx]) openFromSearch(S.list[idx].i, false);
    }
  });

  S.results.addEventListener('mousemove', function (e) {
    var item = e.target.closest('.sr-item');
    if (!item) return;
    var idx = parseInt(item.getAttribute('data-idx'), 10);
    if (!isNaN(idx) && idx !== S.active) setSActive(idx);
  });

  /* ---------------------------------------------------------
     Dynamic projects — 访客发布的作品可实时加入 / 移出展厅
     --------------------------------------------------------- */
  function refresh(nextIndex, focusId) {
    N = PROJECTS.length;
    if (!N) return;
    PROJECTS.forEach(function (p, i) { p.index = pad2(i + 1); });
    buildStage();
    buildIndex();
    if ($('#tbTotal')) $('#tbTotal').textContent = pad2(N);
    if ($('#dTotal')) $('#dTotal').textContent = pad2(N);
    var target = clamp(C.active, 0, N - 1);
    var focusAt = -1;
    if (focusId) {
      for (var a = 0; a < PROJECTS.length; a++) if (PROJECTS[a].id === focusId) { focusAt = a; break; }
    }
    if (focusAt >= 0) target = focusAt;
    else if (typeof nextIndex === 'number') target = clamp(nextIndex, 0, N - 1);
    hashLock = true;
    cSelect(target, { force: true, instant: true });
    hashLock = false;
    if (dOpen) {
      D.index = focusAt >= 0 ? focusAt : clamp(typeof nextIndex === 'number' ? nextIndex : D.index, 0, N - 1);
      renderDossier(D.index);
    }
    writeHash();
    try { window.dispatchEvent(new CustomEvent('ls:projects-changed')); } catch (e) {}
  }

  /* 本周热度榜变化：重新取前 10 名并尽量停留在当前作品上 */
  function reloadExhibition() {
    if (!RK) return;
    var list;
    try { list = RK.exhibition(); } catch (e) { return; }
    if (!Array.isArray(list) || !list.length) return;
    var curId = PROJECTS[C.active] ? PROJECTS[C.active].id : '';
    var dId = dOpen && PROJECTS[D.index] ? PROJECTS[D.index].id : '';
    var sigOf = function (arr) { return arr.map(function (p) { return p.id; }).join('|'); };
    var oldSig = sigOf(PROJECTS);
    var newSig = sigOf(list);
    if (newSig === oldSig) return;
    PROJECTS = stampIndexes(list);
    var keepId = dId || curId;
    refresh(0, keepId);
  }

  window.LSApp = {
    getProjects: function () { return PROJECTS.slice(); },
    currentIndex: function () { return C.active; },
    indexOfId: function (id) {
      for (var i = 0; i < PROJECTS.length; i++) if (PROJECTS[i].id === id) return i;
      return -1;
    },
    addProject: function (p) {
      PROJECTS.push(p);
      refresh(PROJECTS.length - 1);
      return PROJECTS.length - 1;
    },
    removeProject: function (id) {
      var k = -1;
      for (var i = 0; i < PROJECTS.length; i++) if (PROJECTS[i].id === id) { k = i; break; }
      if (k < 0) return false;
      PROJECTS.splice(k, 1);
      refresh(Math.min(C.active, PROJECTS.length - 1));
      return true;
    },
    refresh: refresh,
    select: function (i) { cSelect(i); },
    openArchive: function (i) { openDossier(i); },
    toast: showToast,
    syncHash: writeHash,
    openSearch: function (q) { openSearch(q); },
    openAbout: function () {},
    escapeHtml: escHtml
  };

  /* ---------------------------------------------------------
     Global events
     --------------------------------------------------------- */
  var mouse = { x: 0, y: 0 };

  window.addEventListener('mousemove', function (e) {
    mouse.x = clamp((e.clientX / window.innerWidth - 0.5) * 2, -1, 1);
    mouse.y = clamp((e.clientY / window.innerHeight - 0.5) * 2, -1, 1);
  });
  document.documentElement.addEventListener('mouseleave', function () {
    mouse.x = 0; mouse.y = 0;
  });

  window.addEventListener('keydown', function (e) {
    // 投稿 / 教程等全屏弹层打开时，把键盘交给它们自己处理
    if (document.body.classList.contains('ls-overlay')) return;
    // 焦点锁在打开的弹层内（Tab / Shift+Tab 循环）
    if (e.key === 'Tab' && !S.open) {
      if (dOpen) { trapFocus(D.el, e); return; }
    }
    var tag = e.target && e.target.tagName ? e.target.tagName.toLowerCase() : '';
    var typing = tag === 'input' || tag === 'textarea' || tag === 'select' || !!(e.target && e.target.isContentEditable);

    // Ctrl / Cmd + K 随时开关搜索
    if ((e.ctrlKey || e.metaKey) && (e.key === 'k' || e.key === 'K')) {
      e.preventDefault();
      if (S.open) closeSearch(); else openSearch();
      return;
    }
    if (S.open) {
      if (e.key === 'Escape') { e.preventDefault(); closeSearch(); }
      return;
    }
    // 「/」唤起搜索
    if (e.key === '/' && !typing && !e.ctrlKey && !e.metaKey && !e.altKey) {
      e.preventDefault();
      openSearch();
      return;
    }

    if (e.key === 'Escape') {
      if (aboutOpen) { closeAbout(); e.preventDefault(); return; }
      if (dOpen) { closeDossier(); e.preventDefault(); }
      return;
    }
    if (aboutOpen) return;
    if (dOpen) {
      if (e.key === 'ArrowRight') { switchDossier(D.index + 1); e.preventDefault(); }
      else if (e.key === 'ArrowLeft') { switchDossier(D.index - 1); e.preventDefault(); }
      return;
    }
    if (typing) return;
    // 主页只保留搜索快捷键与弹层按键，其余交给主页自己处理
    if (document.body.classList.contains('is-home')) return;
    if (e.key === 'ArrowRight') { cSelect(C.active + 1); e.preventDefault(); return; }
    if (e.key === 'ArrowLeft') { cSelect(C.active - 1); e.preventDefault(); return; }
    if (e.key === 'Home') { cSelect(0); e.preventDefault(); return; }
    if (e.key === 'End') { cSelect(N - 1); e.preventDefault(); return; }
    if (/^[1-9]$/.test(e.key)) {
      var n = parseInt(e.key, 10) - 1;
      if (n < N) { cSelect(n); e.preventDefault(); }
    }
  });

  /* 地址栏 hash 同步（手动改地址或前进后退时生效） */
  function applyHash() {
    var m = /^#(\d{1,2})(-archive)?$/.exec(window.location.hash || '');
    if (!m) return;
    var idx = clamp(parseInt(m[1], 10) - 1, 0, N - 1);
    hashLock = true;
    cSelect(idx, { force: C.active !== idx });
    if (m[2]) openDossier(idx); else closeDossier();
    hashLock = false;
  }
  window.addEventListener('hashchange', applyHash);

  /* ---------------------------------------------------------
     Tilt loop
     --------------------------------------------------------- */
  var lastT = performance.now();
  var lastSceneKey = '';

  function tick(now) {
    var dt = Math.min(0.05, (now - lastT) / 1000);
    if (dt < 0) dt = 0.016;
    lastT = now;

    var k = 1 - Math.exp(-dt * 3.8);
    C.tiltX += (mouse.x - C.tiltX) * k;
    C.tiltY += (mouse.y - C.tiltY) * k;

    if (!reduceMotion) {
      var sceneKey = C.tiltX.toFixed(3) + ',' + C.tiltY.toFixed(3);
      if (sceneKey !== lastSceneKey) {
        lastSceneKey = sceneKey;
        C.el.style.setProperty('--px', C.tiltX.toFixed(3));
        C.el.style.setProperty('--py', C.tiltY.toFixed(3));
        C.el.style.setProperty('--tx', (C.tiltX * 2.6).toFixed(2));
        C.el.style.setProperty('--ty', (-C.tiltY * 1.8).toFixed(2));
      }
    }

    if (!reduceMotion && !C.dragging && !dOpen && !aboutOpen) {
      var activeCard = C.cards[C.active];
      if (activeCard) {
        var tilt = $('.c-card-tilt', activeCard);
        if (tilt) {
          var rx = (-C.tiltY * 3.8).toFixed(2);
          var ry = (C.tiltX * 5.4).toFixed(2);
          var key = rx + ',' + ry;
          if (key !== lastTiltKey) {
            lastTiltKey = key;
            tilt.style.transform = 'rotateX(' + rx + 'deg) rotateY(' + ry + 'deg)';
            tilt.style.setProperty('--gx', (40 + C.tiltX * 26).toFixed(1) + '%');
            tilt.style.setProperty('--gy', (24 + C.tiltY * 20).toFixed(1) + '%');
          }
        }
      }
    }

    if (!reduceMotion) {
      Net.acc += dt;
      if (Net.acc >= 1 / 40) {
        drawNet(Net.acc);
        Net.acc = 0;
      }
      if (!dOpen && !aboutOpen && now > Net.ambientAt) {
        Net.ambientAt = now + 5600;
        netPulse(1, .8);
      }
    }
    requestAnimationFrame(tick);
  }

  /* ---------------------------------------------------------
     Init
     --------------------------------------------------------- */
  var initIdx = 0, initArchive = false;
  var hm = /^#(\d{1,2})(-archive)?$/.exec(window.location.hash || '');
  if (hm) {
    initIdx = clamp(parseInt(hm[1], 10) - 1, 0, N - 1);
    initArchive = !!hm[2];
  }
  window.addEventListener('ls-auth-change', function () {
    syncFavMarks_safe();
    if (dOpen) { renderDossier(D.index); syncFavMarks_safe(); }
  });
  window.addEventListener('ls-fav-change', function () { syncFavMarks_safe(); });
  window.addEventListener('ls-ranking-change', function (e) {
    var scope = e && e.detail ? String(e.detail.scope || '') : '';
    if (scope.indexOf('record:') === 0) return;
    if (scope === 'ls:projects-changed' || scope === 'ls-auth-change') return;
    reloadExhibition();
  });

  cSelect(initIdx, { force: true, instant: true });
  hashLock = false;
  if (initArchive) openDossier(initIdx);
  Net.ambientAt = performance.now() + 2600;
  requestAnimationFrame(tick);
})();
