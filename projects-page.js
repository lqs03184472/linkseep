/* =========================================================
   LinkSeep · 全部项目与作品页交互（projects.html）
   ---------------------------------------------------------
   数据来源：
     · window.LS_PROJECT_MATRIX（projects-more.js）→ 15 个多元项目（服务端已渲染卡片）
     · window.LSRanking（ranking.js）→ 团队作品 / 用户投稿 / 本周热度榜 / 互动统计
   功能：
     · 方向筛选（全部 / 前端框架 / Python / Dify 工作流 / 移动应用）
     · 来源筛选（全部作品 / 多元项目 / 团队作品 / 用户投稿）与排序（本周热度 / 最新 / 下载 / 浏览 / 点赞）
     · 本周热度榜前 10 名（每周重排，前 10 进入展厅展厅展览）
     · 项目详情弹层（背景、功能、步骤、结果、技术栈、在线体验、下载）
     · 点赞 / 收藏 / 下载计入本周热度；用户上传的作品可直接下载
     · 深链：#<项目 id> / #cat-<方向>
   ========================================================= */
(function () {
  'use strict';

  var DATA = window.LS_PROJECT_MATRIX;
  if (!DATA || !Array.isArray(DATA.projects) || !DATA.projects.length) return;

  var projects = DATA.projects;
  var cats = Array.isArray(DATA.categories) ? DATA.categories : [];
  var byId = {};
  projects.forEach(function (p) { if (p && p.id) byId[p.id] = p; });

  var RK = window.LSRanking || null;

  var CAT_NOTE = {
    all: '全部作品：包含 ' + projects.length + ' 个多元项目、团队精选作品与访客投稿，按本周热度实时排序。',
    frontend: '前端框架项目：Vue 3、React 18、Next.js 15 与 Astro，每个都附带可运行的在线 Demo 或静态预览与可下载源码包。',
    python: 'Python 项目：FastAPI 业务接口、pandas 销售报表与表格体检，源码包内含可运行代码、示例数据与说明文档。',
    dify: 'Dify 工作流项目：知识库客服、内容合规审核与会议纪要助手，提供可在 Dify 控制台导入的 DSL 文件（.yml）。',
    mobile: '移动应用：可直接在手机浏览器打开、添加到主屏幕离线使用的 PWA，也支持下载单文件 HTML 或完整 ZIP。'
  };

  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c];
    });
  }
  function pad2(n) { return n < 10 ? '0' + n : String(n); }
  function toast(msg) {
    try {
      if (typeof window.LSToast === 'function') window.LSToast(msg);
      else if (window.LSApp && typeof window.LSApp.toast === 'function') window.LSApp.toast(msg);
    } catch (e) {}
  }
  function catName(id) {
    for (var i = 0; i < cats.length; i++) if (cats[i].id === id) return cats[i].name;
    return '项目';
  }
  function fileType(href, download) {
    var s = String(download || href || '');
    if (/\.zip($|[?#])/i.test(s)) return 'ZIP';
    if (/\.ya?ml($|[?#])/i.test(s)) return 'YML';
    if (/\.html($|[?#])/i.test(s)) return 'HTML';
    return '链接';
  }
  function fileName(href) {
    var s = String(href || '').split(/[?#]/)[0];
    var parts = s.split('/');
    return parts[parts.length - 1] || s;
  }

  /* ---------- 状态：方向、来源、排序 ---------- */
  var grid = document.getElementById('pmGrid');
  var chips = Array.prototype.slice.call(document.querySelectorAll('[data-pm-cat]'));
  var srcBtns = Array.prototype.slice.call(document.querySelectorAll('[data-pm-src]'));
  var sortSel = document.getElementById('pmSort');
  var countEl = document.getElementById('pmCount');
  var noteEl = document.getElementById('pmFilterNote');
  var state = { cat: 'all', src: 'all', sort: 'hot' };
  var rankIndex = {};   /* id -> 排名（1 起） */
  var itemMap = {};     /* id -> LSRanking item（含 stats/order） */
  var lastUnitSig = '';

  function refreshMaps() {
    rankIndex = {};
    itemMap = {};
    if (!RK) return;
    var list = RK.rank();
    for (var i = 0; i < list.length; i++) {
      rankIndex[list[i].id] = i + 1;
      itemMap[list[i].id] = list[i];
    }
  }

  /* ---------- 一、方向 / 来源筛选与排序 ---------- */
  function applyCat(cat, focus) {
    if (cat !== 'all' && !cats.some(function (c) { return c.id === cat; })) cat = 'all';
    state.cat = cat;
    state.src = 'all';
    paintView(focus);
  }
  function applySrc(src, focus) {
    if (['all', 'matrix', 'team', 'guest'].indexOf(src) < 0) src = 'all';
    state.src = src;
    state.cat = 'all';
    paintView(focus);
  }
  function applySort(mode) {
    if (['hot', 'new', 'downloads', 'views', 'likes'].indexOf(mode) < 0) mode = 'hot';
    state.sort = mode;
    paintView(false);
  }

  function itemOf(li) {
    var isMatrix = li.hasAttribute('data-pm-card');
    var id = isMatrix ? li.getAttribute('data-pm-card') : li.getAttribute('data-pm-unit');
    var it = itemMap[id] || null;
    if (!it && RK) it = RK.item(id);
    return it;
  }
  function timeOf(it) {
    var t = Date.parse((it && it.createdAt) || '');
    return isFinite(t) ? t : 0;
  }
  function sortLis(lis) {
    var mode = state.sort;
    lis.sort(function (a, b) {
      var ia = itemOf(a), ib = itemOf(b);
      var ka = a.getAttribute('data-pm-card') || a.getAttribute('data-pm-unit');
      var kb = b.getAttribute('data-pm-card') || b.getAttribute('data-pm-unit');
      if (mode === 'hot') {
        var ra = rankIndex[ka] || 999, rb = rankIndex[kb] || 999;
        if (ra !== rb) return ra - rb;
        var oa = ia ? ia.order : 500 + parseInt(a.getAttribute('data-seed') || '0', 10);
        var ob = ib ? ib.order : 500 + parseInt(b.getAttribute('data-seed') || '0', 10);
        return oa - ob;
      }
      if (mode === 'new') {
        var ga = ia && ia.rankKind === 'guest' ? 1 : 0, gb = ib && ib.rankKind === 'guest' ? 1 : 0;
        if (ga !== gb) return gb - ga;
        if (ga && gb) {
          var ta = timeOf(ia), tb = timeOf(ib);
          if (ta !== tb) return tb - ta;
        }
        return (ia ? ia.order : 999) - (ib ? ib.order : 999);
      }
      var stat = mode === 'downloads' ? 'downloads' : (mode === 'views' ? 'views' : 'likes');
      var va = (ia && ia.stats ? ia.stats[stat] : 0) || 0;
      var vb = (ib && ib.stats ? ib.stats[stat] : 0) || 0;
      if (vb !== va) return vb - va;
      var oa2 = ia ? ia.order : 999, ob2 = ib ? ib.order : 999;
      if (oa2 !== ob2) return oa2 - ob2;
      return rankIndex[ka] && rankIndex[kb] ? rankIndex[ka] - rankIndex[kb] : 0;
    });
    lis.forEach(function (li) { grid.appendChild(li); });
  }

  function paintView(focus) {
    if (!grid) return;
    refreshMaps();
    var lis = Array.prototype.slice.call(grid.children);
    sortLis(lis);
    var shownMatrix = 0, shownUnits = 0;
    var totalUnits = 0;
    lis.forEach(function (li) {
      var isMatrix = li.hasAttribute('data-pm-card');
      var kind = li.getAttribute('data-kind') || '';
      var show;
      if (!isMatrix) totalUnits++;
      if (state.cat !== 'all') show = isMatrix && li.getAttribute('data-cat') === state.cat;
      else if (state.src !== 'all') show = isMatrix ? (state.src === 'matrix') : (kind === state.src);
      else show = true;
      if (show) { li.removeAttribute('hidden'); if (isMatrix) shownMatrix++; else shownUnits++; }
      else li.setAttribute('hidden', '');
    });
    chips.forEach(function (b) {
      var on = b.getAttribute('data-pm-cat') === state.cat && state.src === 'all';
      b.setAttribute('aria-pressed', on ? 'true' : 'false');
      b.classList.toggle('is-on', on);
      if (on && focus) { try { b.focus(); } catch (e) {} }
    });
    srcBtns.forEach(function (b) {
      var on = b.getAttribute('data-pm-src') === state.src && state.cat === 'all';
      b.setAttribute('aria-pressed', on ? 'true' : 'false');
      b.classList.toggle('is-on', on);
      if (on && focus) { try { b.focus(); } catch (e) {} }
    });
    if (countEl) {
      if (state.cat !== 'all') countEl.textContent = '显示 ' + shownMatrix + ' / ' + projects.length + ' 个项目';
      else if (state.src === 'guest') countEl.textContent = '显示 ' + shownUnits + ' 件用户投稿';
      else if (state.src === 'team') countEl.textContent = '显示 ' + shownUnits + ' 件团队作品';
      else if (state.src === 'matrix') countEl.textContent = '显示 ' + shownMatrix + ' / ' + projects.length + ' 个多元项目';
      else countEl.textContent = '共 ' + (shownMatrix + shownUnits) + ' 个项目与作品（' + projects.length + ' 个多元项目 + ' + totalUnits + ' 件作品）';
    }
    if (noteEl) {
      if (state.cat !== 'all') noteEl.textContent = CAT_NOTE[state.cat] || CAT_NOTE.all;
      else if (state.src === 'guest') noteEl.textContent = '用户投稿：访客发布的作品，可在线体验或直接下载作者上传的文件包；每周热度前 10 名同样有机会进入展厅。';
      else if (state.src === 'team') noteEl.textContent = '团队作品：LinkSeep Team 的精选作品，可进入项目档案查看背景、过程、结果与过程短片。';
      else if (state.src === 'matrix') noteEl.textContent = CAT_NOTE.all;
      else noteEl.textContent = CAT_NOTE.all;
    }
    try {
      var url = location.pathname + location.search + (state.cat !== 'all' ? '#cat-' + state.cat : '');
      if (history.replaceState && state.cat !== 'all') history.replaceState(null, '', url);
    } catch (e) {}
  }

  chips.forEach(function (b) {
    b.addEventListener('click', function () { applyCat(b.getAttribute('data-pm-cat') || 'all'); });
  });
  srcBtns.forEach(function (b) {
    b.addEventListener('click', function () { applySrc(b.getAttribute('data-pm-src') || 'all'); });
  });
  if (sortSel) {
    sortSel.addEventListener('change', function () { applySort(sortSel.value); });
  }

  /* ---------- 二、用户投稿 / 团队作品卡片（动态渲染） ---------- */
  function engHtml(id) {
    return '<div class="pm-eng" data-pm-eng="' + esc(id) + '" role="group" aria-label="本周互动数据">' +
      '<span class="pm-eng-stat"><em>浏览</em><b data-pm-stat="views">0</b></span>' +
      '<span class="pm-eng-stat"><em>喜欢</em><b data-pm-stat="likes">0</b></span>' +
      '<span class="pm-eng-stat"><em>收藏</em><b data-pm-stat="favs">0</b></span>' +
      '<span class="pm-eng-stat"><em>下载</em><b data-pm-stat="downloads">0</b></span>' +
    '</div>' +
    '<div class="pm-react">' +
      '<button type="button" class="pm-react-btn" data-pm-like="' + esc(id) + '" aria-pressed="false" aria-label="喜欢 ' + esc(id) + '"><span aria-hidden="true">♥</span><b>喜欢</b></button>' +
      '<button type="button" class="pm-react-btn pm-react-fav" data-pm-fav="' + esc(id) + '" aria-pressed="false" aria-label="收藏 ' + esc(id) + '"><span aria-hidden="true">☆</span><b>收藏</b></button>' +
    '</div>';
  }

  function unitCardHtml(it) {
    var isTeam = it.rankKind === 'team';
    var profile = 'work.html#' + encodeURIComponent(it.id);
    var demo = it.demo || {};
    var demoUrl = /^(https?:\/\/|demos\/|apps\/)/i.test(demo.url || '') ? demo.url : '';
    var primaryHref = (it.rankKind === 'guest' && demoUrl) ? demoUrl : profile;
    var primaryLabel = (it.rankKind === 'guest' && demoUrl) ? (demo.label || '在线体验') : '查看档案';
    var dls = RK ? RK.downloadsOf(it) : [];
    var primaryDl = null;
    for (var i = 0; i < dls.length; i++) if (dls[i].download) { primaryDl = dls[i]; break; }
    var cover = it.cover || 'assets/work-01.webp';
    var badge = isTeam ? '团队作品' : '用户投稿';
    var kicker = isTeam ? (it.category || '团队作品') : (it.category || '个人项目');
    var author = isTeam ? 'LinkSeep Team' : (it.author || '匿名创作者');
    var tags = (it.tags || []).slice(0, 4).map(function (t) { return '<li>' + esc(t) + '</li>'; }).join('');
    var primaryTarget = /^https?:/i.test(primaryHref) || /\.html?($|[?#])/i.test(primaryHref) ? ' target="_blank" rel="noopener"' : '';
    return '<li data-pm-unit="' + esc(it.id) + '" data-kind="' + esc(it.rankKind) + '" data-src="' + esc(it.rankKind) + '" data-order="' + esc(it.order) + '">' +
      '<article class="pm-card pm-unit" data-pm-unit-card="' + esc(it.id) + '" style="--c:' + esc(it.accent || '#7fe2ff') + ';--crgb:' + esc(it.rgb || '127,226,255') + '">' +
        '<a class="pm-u-cover" href="' + esc(primaryHref) + '"' + primaryTarget + ' aria-label="' + esc(primaryLabel + '：' + it.title) + '">' +
          '<img src="' + esc(cover) + '" alt="" width="720" height="960" loading="lazy" decoding="async">' +
          '<span class="pm-cover-tag"><i aria-hidden="true"></i>' + esc(badge) + '</span>' +
          '<span class="pm-cover-kind">' + esc(isTeam ? 'Exhibit' : 'Guest') + '</span>' +
        '</a>' +
        '<div class="pm-body">' +
          '<p class="pm-kicker"><span class="pm-cat">' + esc(kicker) + '</span><span>' + esc(it.year || '') + '</span><span aria-hidden="true">·</span><span data-pm-unit-rank="' + esc(it.id) + '">' + (isTeam ? '团队作品' : '用户投稿') + '</span></p>' +
          '<h3><a href="' + profile + '" data-pm-unit-link="' + esc(it.id) + '">' + esc(it.title) + '</a></h3>' +
          '<p class="pm-en" lang="en">' + esc(it.en || '') + '</p>' +
          '<p class="pm-sum">' + esc(it.summary || '暂无摘要') + '</p>' +
          (tags ? '<ul class="pm-stack" aria-label="标签">' + tags + '</ul>' : '') +
          '<p class="pm-unit-by">作者 · ' + esc(author) + '</p>' +
          engHtml(it.id) +
          '<div class="pm-actions">' +
            '<a class="pm-btn pm-btn-main" href="' + esc(primaryHref) + '"' + primaryTarget + '>' + esc(primaryLabel) + '</a>' +
            (primaryDl
              ? '<a class="pm-btn pm-btn-dl" href="' + esc(primaryDl.href) + '"' + (primaryDl.download ? ' download' : ' target="_blank" rel="noopener"') + ' data-pm-download="' + esc(it.id) + '"' + (primaryDl.server ? ' data-pm-dl-server="1"' : '') + '>' + esc(primaryDl.label.replace(/（.*?）/g, '')) + '</a>'
              : '') +
            (it.rankKind === 'guest' ? '<a class="pm-btn" href="' + profile + '">作品档案</a>' : '') +
          '</div>' +
        '</div>' +
      '</article>' +
    '</li>';
  }

  function rebuildUnits() {
    if (!grid || !RK) return;
    var list = RK.catalog();
    var units = list.filter(function (it) { return it.rankKind === 'team' || it.rankKind === 'guest'; });
    var sig = units.map(function (u) { return u.id + '|' + u.rankKind + '|' + (u.updatedAt || u.createdAt || ''); }).join(',');
    if (sig === lastUnitSig) return;
    lastUnitSig = sig;
    Array.prototype.slice.call(grid.querySelectorAll('[data-pm-unit]')).forEach(function (li) { li.remove(); });
    if (!units.length) return;
    var html = units.map(unitCardHtml).join('');
    var frag = document.createElement('div');
    frag.innerHTML = html;
    while (frag.firstChild) grid.appendChild(frag.firstChild);
  }

  /* ---------- 三、本周热度榜（前 10 名进入展厅） ---------- */
  var weekTick = 0;
  function paintWeekMeta() {
    var lbl = document.getElementById('pmWeekLabel');
    var nxt = document.getElementById('pmWeekNext');
    if (!RK) return;
    var w = RK.week();
    var modeText = w.mode === 'remote' ? '云端实时统计' : '本机统计（未连接云端时仅记录当前浏览器）';
    if (lbl) lbl.textContent = '第 ' + w.key.replace(/^\d{4}-W/, '') + ' 周 · ' + w.range + ' · ' + modeText;
    if (nxt) {
      var diff = Math.max(0, (w.nextAt || Date.now()) - Date.now());
      var days = Math.floor(diff / 86400000);
      var hours = Math.floor((diff % 86400000) / 3600000);
      var mins = Math.floor((diff % 3600000) / 60000);
      nxt.textContent = diff > 0
        ? '距下次重排还有 ' + (days > 0 ? days + ' 天 ' : '') + hours + ' 小时 ' + mins + ' 分（每周一 00:00 重新排序）'
        : '即将按新一周重新排序…';
    }
  }

  function renderWeekly() {
    var ol = document.getElementById('pmRankList');
    if (!ol || !RK) return;
    var list = RK.exhibition();
    var total = RK.catalog().length;
    var allN = document.getElementById('pmAllTotal');
    var srcAllN = document.getElementById('pmSrcAllN');
    var guestN = document.getElementById('pmGuestN');
    if (allN) allN.textContent = String(total);
    if (srcAllN) srcAllN.textContent = String(total);
    if (guestN) guestN.textContent = String(RK.catalog().filter(function (i) { return i.rankKind === 'guest'; }).length);
    paintWeekMeta();
    if (!list.length) {
      ol.innerHTML = '<li class="pm-rank-loading">本周还没有可展览的作品。</li>';
      return;
    }
    ol.innerHTML = list.map(function (it, i) {
      var rank = i + 1;
      var st = it.stats || RK.stats(it.id);
      var href = it.rankKind === 'project' ? ('projects.html#' + encodeURIComponent(it.id)) : ('work.html#' + encodeURIComponent(it.id));
      var openAttr = it.rankKind === 'project' ? ' data-pm-open="' + esc(it.id) + '"' : '';
      var badge = it.rankKind === 'project' ? '多元项目' : (it.rankKind === 'team' ? '团队作品' : '用户投稿');
      var archiveHref = 'gallery.html#' + pad2(rank) + '-archive';
      var dl = RK.downloadsOf(it).filter(function (d) { return d.download; })[0] || null;
      return '<li class="pm-rank-item' + (rank <= 3 ? ' is-top' : '') + '" data-pm-rank="' + rank + '" data-rank-id="' + esc(it.id) + '" style="--c:' + esc(it.accent || '#7fe2ff') + ';--crgb:' + esc(it.rgb || '127,226,255') + '">' +
        '<span class="pm-rank-no" aria-hidden="true">' + pad2(rank) + '</span>' +
        '<a class="pm-rank-cover" href="' + esc(archiveHref) + '" aria-label="在展厅查看第 ' + rank + ' 名 ' + esc(it.title) + '"><img src="' + esc(it.cover || 'assets/work-01.webp') + '" alt="" width="64" height="84" loading="lazy" decoding="async"></a>' +
        '<div class="pm-rank-main">' +
          '<p class="pm-rank-kicker"><span class="pm-rank-kind">' + esc(badge) + '</span><span>' + esc(it.category || '') + '</span><span aria-hidden="true">·</span><span>' + esc(it.year || '') + '</span>' + (rank <= 10 ? '<span class="pm-rank-live">本周在展</span>' : '') + '</p>' +
          '<h3 class="pm-rank-title"><a href="' + href + '"' + openAttr + '>' + esc(it.title) + '</a></h3>' +
          '<p class="pm-rank-stats">' +
            '<span>浏览 <b>' + st.views + '</b></span>' +
            '<span>喜欢 <b>' + st.likes + '</b></span>' +
            '<span>收藏 <b>' + st.favs + '</b></span>' +
            '<span>下载 <b>' + st.downloads + '</b></span>' +
          '</p>' +
        '</div>' +
        '<div class="pm-rank-side">' +
          '<p class="pm-rank-score"><span>热度值</span><b>' + (st.score != null ? st.score : 0) + '</b></p>' +
          '<div class="pm-rank-actions">' +
            '<a class="pm-rank-btn" href="' + esc(archiveHref) + '">展厅档案</a>' +
            (dl ? '<a class="pm-rank-btn" href="' + esc(dl.href) + '"' + (dl.server ? ' data-pm-dl-server="1"' : ' download') + ' data-pm-download="' + esc(it.id) + '">下载</a>' : '') +
          '</div>' +
        '</div>' +
      '</li>';
    }).join('');
  }

  /* ---------- 四、互动数据绘制（卡片 / 弹层 / 周榜 / 按钮状态） ---------- */
  function paintEngagement() {
    if (!RK) return;
    var boxes = document.querySelectorAll('[data-pm-eng]');
    Array.prototype.forEach.call(boxes, function (box) {
      var id = box.getAttribute('data-pm-eng');
      var st = RK.stats(id);
      var map = { views: st.views, likes: st.likes, favs: st.favs, downloads: st.downloads };
      Array.prototype.forEach.call(box.querySelectorAll('[data-pm-stat]'), function (el) {
        var k = el.getAttribute('data-pm-stat');
        if (k in map) el.textContent = String(map[k]);
      });
    });
    Array.prototype.forEach.call(document.querySelectorAll('[data-pm-like]'), function (b) {
      var id = b.getAttribute('data-pm-like');
      var on = RK.liked(id);
      b.classList.toggle('is-on', on);
      b.setAttribute('aria-pressed', on ? 'true' : 'false');
      var lb = b.querySelector('b');
      if (lb) lb.textContent = on ? '已喜欢' : '喜欢';
    });
    Array.prototype.forEach.call(document.querySelectorAll('[data-pm-fav]'), function (b) {
      var id = b.getAttribute('data-pm-fav');
      var on = RK.faved(id);
      b.classList.toggle('is-on', on);
      b.setAttribute('aria-pressed', on ? 'true' : 'false');
      var lb = b.querySelector('b');
      if (lb) lb.textContent = on ? '已收藏' : '收藏';
    });
    Array.prototype.forEach.call(document.querySelectorAll('[data-pm-unit-rank]'), function (el) {
      var id = el.getAttribute('data-pm-unit-rank');
      var r = rankIndex[id];
      el.textContent = r && r <= 10 ? ('本周 #' + r + ' · 在展') : (r ? ('本周 #' + r) : '作品');
    });
  }

  var syncTimer = 0;
  function syncAll() {
    if (syncTimer) { clearTimeout(syncTimer); syncTimer = 0; }
    rebuildUnits();
    refreshMaps();
    renderWeekly();
    paintView(false);
    paintEngagement();
    if (dlg && dlg.hasAttribute('open')) paintEngagement();
  }
  function scheduleSync() {
    if (syncTimer) return;
    syncTimer = setTimeout(function () { syncTimer = 0; syncAll(); }, 40);
  }

  /* ---------- 五、详情弹层（多元项目） ---------- */
  var dlg = null;
  var lastTrigger = null;

  function buildDownloads(p) {
    var list = Array.isArray(p.downloads) ? p.downloads : [];
    if (!list.length) return '';
    return '<ul class="pm-d-downloads">' + list.map(function (d) {
      if (!d || !d.href) return '';
      var isDl = d.download || /^downloads\//.test(d.href);
      var attrs = ' href="' + esc(d.href) + '" data-pm-dl="' + esc(p.id) + '"';
      if (d.download) attrs += ' download="' + esc(d.download) + '"';
      else if (isDl) attrs += ' download';
      if (!isDl) attrs += ' target="_blank" rel="noopener"';
      return '<li>' +
        '<a class="pm-d-dl-link"' + attrs + '>' +
          '<span>' + esc(d.label || '下载') + '</span>' +
          '<em>' + (d.download ? 'HTML' : isDl ? fileType(d.href, '') : '打开') + '</em>' +
        '</a>' +
        (d.note ? '<p class="pm-d-dl-note">' + esc(d.note) + '</p>' : '') +
      '</li>';
    }).join('') + '</ul>';
  }

  function detailHtml(p) {
    var feats = (p.features || []).map(function (f) { return '<li>' + esc(f) + '</li>'; }).join('');
    var steps = (p.steps || []).map(function (s, i) {
      return '<li><b>' + String(i + 1).padStart(2, '0') + ' · ' + esc(s.name) + '</b><span>' + esc(s.desc) + '</span></li>';
    }).join('');
    var results = (p.results || []).map(function (r) {
      return '<li><b>' + esc(r.value) + '</b><span>' + esc(r.label) + '</span></li>';
    }).join('');
    var stack = (p.stack || []).map(function (s) { return '<li>' + esc(s) + '</li>'; }).join('');
    var demo = p.demo || {};
    var kindLabel = demo.kind === 'preview' ? '静态预览' : demo.kind === 'mock' ? '交互演示' : '真实应用';
    var frame = demo.url
      ? '<div class="pm-frame-wrap' + (demo.phone ? ' is-phone' : '') + '">' +
          '<iframe id="pmFrame" src="' + esc(demo.url) + '" title="在线体验：' + esc(p.title) + '" loading="lazy" referrerpolicy="no-referrer"></iframe>' +
        '</div>'
      : '<p class="pm-frame-fallback">这个项目暂时没有在线 Demo，可下载源码在本地运行。</p>';

    return '<div class="pm-dialog-inner">' +
      '<div class="pm-dialog-head">' +
        '<img class="pm-d-cover" src="' + esc(p.cover || '') + '" alt="" width="72" height="96" loading="lazy" decoding="async">' +
        '<div class="pm-d-headtext">' +
          '<h2 id="pmDialogTitle">' + esc(p.title) + '</h2>' +
          '<p class="pm-d-en" lang="en">' + esc(p.en || '') + '</p>' +
          '<ul class="pm-d-meta">' +
            '<li class="pm-d-badge">' + esc(p.badge || catName(p.cat)) + '</li>' +
            '<li>' + esc(catName(p.cat)) + '</li>' +
            '<li>' + esc(p.year || '') + '</li>' +
            (p.role ? '<li>' + esc(p.role) + '</li>' : '') +
            (p.duration ? '<li>周期 ' + esc(p.duration) + '</li>' : '') +
          '</ul>' +
        '</div>' +
        '<button type="button" class="pm-iconbtn" data-pm-close aria-label="关闭项目详情">✕</button>' +
      '</div>' +
      '<div class="pm-dialog-body">' +
        '<div class="pm-d-main">' +
          '<section class="pm-d-block"><h3>项目摘要</h3><p>' + esc(p.summary || '') + '</p></section>' +
          '<div class="pm-d-engbar">' +
            '<span class="pm-d-eng" data-pm-eng="' + esc(p.id) + '">本周热度：浏览 <b data-pm-stat="views">0</b> · 喜欢 <b data-pm-stat="likes">0</b> · 收藏 <b data-pm-stat="favs">0</b> · 下载 <b data-pm-stat="downloads">0</b></span>' +
            '<span class="pm-d-engbtns">' +
              '<button type="button" class="pm-react-btn" data-pm-like="' + esc(p.id) + '" aria-pressed="false"><span aria-hidden="true">♥</span><b>喜欢</b></button>' +
              '<button type="button" class="pm-react-btn pm-react-fav" data-pm-fav="' + esc(p.id) + '" aria-pressed="false"><span aria-hidden="true">☆</span><b>收藏</b></button>' +
            '</span>' +
          '</div>' +
          (p.background ? '<section class="pm-d-block"><h3>项目背景</h3><p>' + esc(p.background) + '</p></section>' : '') +
          (feats ? '<section class="pm-d-block"><h3>核心功能</h3><ul class="pm-d-feats">' + feats + '</ul></section>' : '') +
          (steps ? '<section class="pm-d-block"><h3>实现步骤</h3><ol class="pm-d-steps">' + steps + '</ol></section>' : '') +
          (results ? '<section class="pm-d-block"><h3>结果数据</h3><ul class="pm-d-results">' + results + '</ul></section>' : '') +
          (stack ? '<section class="pm-d-block"><h3>技术栈</h3><ul class="pm-d-stack">' + stack + '</ul></section>' : '') +
          (p.outcome ? '<p class="pm-d-outcome">' + esc(p.outcome) + '</p>' : '') +
        '</div>' +
        '<aside class="pm-d-side">' +
          '<section class="pm-preview">' +
            '<div class="pm-preview-bar"><span class="pm-dot" aria-hidden="true"></span><span>' + kindLabel + ' · ' + esc(demo.label || '在线体验') + '</span>' +
              (demo.url ? '<a href="' + esc(demo.url) + '" target="_blank" rel="noopener">新窗口打开 ↗</a>' : '') +
            '</div>' +
            frame +
            (demo.desc ? '<p class="pm-d-desc">' + esc(demo.desc) + '</p>' : '') +
          '</section>' +
          (buildDownloads(p) ? '<section><h3 class="pm-d-sub">下载与源码</h3>' + buildDownloads(p) + '</section>' : '') +
        '</aside>' +
      '</div>' +
    '</div>';
  }

  function ensureDialog() {
    if (dlg) return dlg;
    dlg = document.createElement('dialog');
    dlg.className = 'pm-dialog';
    dlg.setAttribute('aria-labelledby', 'pmDialogTitle');
    dlg.addEventListener('click', function (e) {
      if (e.target === dlg || (e.target.closest && e.target.closest('[data-pm-close]'))) closeDetail();
    });
    dlg.addEventListener('close', function () {
      document.documentElement.classList.remove('pm-dialog-open');
      try {
        if (history.replaceState) history.replaceState(null, '', location.pathname + location.search);
      } catch (e) {}
    });
    document.body.appendChild(dlg);
    return dlg;
  }

  function openDetail(id, trigger) {
    var p = byId[id];
    if (!p) return false;
    lastTrigger = trigger || null;
    var d = ensureDialog();
    d.style.setProperty('--c', p.accent || '#7fe2ff');
    d.style.setProperty('--crgb', p.rgb || '127,226,255');
    d.innerHTML = detailHtml(p);
    d.setAttribute('data-pm-detail', p.id);
    document.documentElement.classList.add('pm-dialog-open');
    try {
      if (history.replaceState) history.replaceState(null, '', '#' + encodeURIComponent(p.id));
    } catch (e) {}
    if (typeof d.showModal === 'function') d.showModal(); else d.setAttribute('open', '');
    paintEngagement();
    return true;
  }

  function closeDetail() {
    if (!dlg) return;
    if (typeof dlg.close === 'function') dlg.close();
    else { dlg.removeAttribute('open'); document.documentElement.classList.remove('pm-dialog-open'); }
    if (lastTrigger && typeof lastTrigger.focus === 'function') { try { lastTrigger.focus(); } catch (e) {} }
  }

  /* ---------- 六、事件委托：详情 / 点赞 / 收藏 / 下载 ---------- */
  document.addEventListener('click', function (e) {
    if (!e.target || !e.target.closest) return;
    var likeBtn = e.target.closest('[data-pm-like]');
    if (likeBtn) {
      e.preventDefault();
      if (!RK) return;
      var lid = likeBtn.getAttribute('data-pm-like');
      var on = RK.toggleLike(lid);
      paintEngagement();
      toast(on ? '已喜欢，本周热度 +3' : '已取消喜欢');
      return;
    }
    var favBtn = e.target.closest('[data-pm-fav]');
    if (favBtn) {
      e.preventDefault();
      if (!RK) return;
      var fid = favBtn.getAttribute('data-pm-fav');
      var onf = RK.toggleFav(fid);
      paintEngagement();
      toast(onf ? '已收藏，本周热度 +4' : '已取消收藏');
      return;
    }
    var dlEl = e.target.closest('[data-pm-download], [data-pm-card-dl]');
    if (dlEl) {
      if (RK && !dlEl.hasAttribute('data-pm-dl-server')) {
        var did = dlEl.getAttribute('data-pm-download') || dlEl.getAttribute('data-pm-card-dl');
        if (did) RK.record(did, 'download', { silent: true }).then(function () { scheduleSync(); });
        setTimeout(function () { if (RK) { try { RK.refresh(); } catch (err) {} } }, 900);
      }
      return;
    }
    var op = e.target.closest('[data-pm-open]');
    if (op) {
      var id = op.getAttribute('data-pm-open');
      if (openDetail(id, op)) e.preventDefault();
    }
  });

  /* ---------- 七、初始化：深链 #<项目 id> / #cat-<方向> ---------- */
  function initFromHash() {
    var h = '';
    try { h = decodeURIComponent((location.hash || '').replace(/^#/, '')); } catch (e) { h = (location.hash || '').replace(/^#/, ''); }
    if (!h) { applyCat('all'); return; }
    if (h.indexOf('cat-') === 0) { applyCat(h.slice(4)); return; }
    if (byId[h]) { applyCat(byId[h].cat || 'all'); openDetail(h, null); return; }
    applyCat('all');
  }
  window.addEventListener('hashchange', function () {
    var h = '';
    try { h = decodeURIComponent((location.hash || '').replace(/^#/, '')); } catch (e) {}
    if (h && byId[h]) { if (!dlg || !dlg.hasAttribute('open')) openDetail(h, null); }
    else if (h && h.indexOf('cat-') === 0) applyCat(h.slice(4));
  });

  window.addEventListener('ls-ranking-change', function (e) {
    var scope = e && e.detail ? e.detail.scope : '';
    if (scope && scope.indexOf('record:') === 0) { paintEngagement(); scheduleSync(); return; }
    if (scope && scope.indexOf('record-sync:') === 0) { paintEngagement(); scheduleSync(); return; }
    scheduleSync();
  });

  syncAll();
  initFromHash();
  if (RK && typeof RK.refresh === 'function') {
    try { RK.refresh(); } catch (e) {}
  }
  weekTick = setInterval(paintWeekMeta, 60000);
  if (weekTick && weekTick.unref) weekTick.unref();

  /* 供测试与调试使用 */
  window.LSProjectsPage = {
    open: openDetail,
    close: closeDetail,
    filter: applyCat,
    source: applySrc,
    sort: applySort,
    weekly: function () { return RK ? RK.exhibition() : []; },
    sync: syncAll,
    current: function () { return state.cat; },
    state: function () { return { cat: state.cat, src: state.src, sort: state.sort }; },
    dialog: function () { return dlg; }
  };
})();
