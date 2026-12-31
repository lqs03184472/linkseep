/* =========================================================
   LinkSeep Team · 展厅分页（热门作品 gallery-hot.html / 更多作品 gallery-more.html）
   ---------------------------------------------------------
   · 数据来自 projects.js（团队作品）+ community.js（访客投稿）
   · 通过 LSSocial 读取评分 / 点赞 / 收藏 / 评论数量与下架、精选状态
   · 热门作品：按综合热度排序的榜单（gallery-hot.html）
   · 更多作品：网格 + 按功能与类型搜索 / 筛选（gallery-more.html）
   ========================================================= */
(function () {
  'use strict';

  var hotRoot = document.getElementById('galleryHot');
  var moreRoot = document.getElementById('galleryMore');
  if (!hotRoot && !moreRoot) return;

  var S = window.LSSocial || null;
  var DATA = window.EXHIBITION || {};
  var RAW = Array.isArray(DATA.projects) ? DATA.projects : [];

  /* ---------- 小工具 ---------- */
  function $(sel, root) { return (root || document).querySelector(sel); }
  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }
  function pad2(n) { return n < 10 ? '0' + n : String(n); }
  function norm(s) { return String(s == null ? '' : s).toLowerCase().replace(/\s+/g, ' ').trim(); }
  function uniq(list) {
    var out = [], seen = {};
    list.forEach(function (x) {
      var v = String(x == null ? '' : x).trim();
      if (v && !seen[v]) { seen[v] = 1; out.push(v); }
    });
    return out;
  }
  function splitCategory(p) {
    var raw = String(p.category || '').trim() || '未分类';
    var parts = raw.split(/\s*[·•／/]\s*/).filter(Boolean);
    return { full: raw, type: parts[0] || '未分类', sub: parts.slice(1).join(' · ') };
  }
  function typeOf(p) { return splitCategory(p).type; }
  function funcsOf(p) {
    return uniq((Array.isArray(p.tags) ? p.tags : []).filter(Boolean));
  }
  function techOf(p) {
    return uniq((Array.isArray(p.tech) ? p.tech : []).filter(Boolean));
  }
  function authorOf(p) { return p.community ? (p.author || '匿名创作者') : 'LinkSeep Team'; }
  function authorNote(p) {
    if (p.community) return ((p.authorRole || p.role || '独立创作') + ' · 访客投稿');
    return ((p.team || '团队作品') + ' · 团队作品');
  }
  function coverOf(p) { return p.cover || 'assets/work-01.webp'; }
  function accentOf(p) { return p.accent || '#4fd8ff'; }
  function rgbOf(p) { return p.rgb || '79,216,255'; }
  function hrefOf(p) { return 'work.html#' + encodeURIComponent(p.id); }
  function summaryOf(p) { return String(p.summary || p.background || '').trim(); }
  function isFeatured(p) { return !!(S && S.isFeatured && S.isFeatured(p.id)); }
  function avgText(st) { return st.count ? st.avg.toFixed(1) : '—'; }
  var HEART_SVG = '<svg viewBox="0 0 24 24" width="19" height="19" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linejoin="round"><path d="M12 20.4s-7.6-4.7-9.4-9.3C1.2 7.4 3.4 4.2 7 4.2c2.2 0 3.8 1.2 5 2.9 1.2-1.7 2.8-2.9 5-2.9 3.6 0 5.8 3.2 4.4 6.9-1.8 4.6-9.4 9.3-9.4 9.3z"/></svg>';
  function isFavId(id) {
    try { return !!(window.LSInteract && window.LSInteract.faved(id)); } catch (e) { return false; }
  }
  function toastMsg(msg) { if (window.LSToast) window.LSToast(msg); }

  function statsOf(p) {
    if (S && S.stats) {
      var st = S.stats(p.id);
      return {
        avg: Number(st.avg) || 0,
        count: Number(st.count) || 0,
        likes: (st.likes && Number(st.likes.total)) || 0,
        favs: (st.favs && Number(st.favs.total)) || 0,
        comments: Number(st.comments) || 0
      };
    }
    return { avg: 0, count: 0, likes: 0, favs: 0, comments: 0 };
  }

  /* 综合热度：点赞 ×3 + 收藏 ×4 + 评论 ×5 + 评分人数 ×2 + 平均分 ×10 */
  function heatOf(st) {
    return Math.round(st.likes * 3 + st.favs * 4 + st.comments * 5 + st.count * 2 + st.avg * 10);
  }

  /* 下架（隐藏）的作品不进入任何列表 */
  var WORKS = RAW.filter(function (p) {
    if (!p || !p.id) return false;
    if (S && S.isHidden && S.isHidden(p.id)) return false;
    return true;
  });

  function chipsHtml(list, cls) {
    return '<ul class="gx-chiplist' + (cls ? ' ' + cls : '') + '">' +
      list.map(function (t) { return '<li>' + esc(t) + '</li>'; }).join('') +
    '</ul>';
  }

  function authorHtml(p) {
    return '<p class="gx-author">' +
      '<span class="gx-author-k">作者</span>' +
      '<b>' + esc(authorOf(p)) + '</b>' +
      '<span class="gx-author-note">' + esc(authorNote(p)) + '</span>' +
    '</p>';
  }

  /* =========================================================
     热门作品
     ========================================================= */
  function initHot() {
    var listEl = $('#gxHotList');
    var loading = $('#gxHotLoading');
    var rows = WORKS.map(function (p) {
      var st = statsOf(p);
      return { p: p, st: st, heat: heatOf(st), order: RAW.indexOf(p) };
    });
    rows.sort(function (a, b) {
      return (b.heat - a.heat) || (a.order - b.order) || String(a.p.title).localeCompare(String(b.p.title));
    });
    var max = rows.reduce(function (m, r) { return Math.max(m, r.heat); }, 0);

    if (loading && loading.parentNode) loading.parentNode.removeChild(loading);

    var countEl = $('#gxHotCount');
    var maxEl = $('#gxHotMax');
    var topEl = $('#gxHotTop');
    if (countEl) countEl.textContent = pad2(rows.length);
    if (maxEl) maxEl.textContent = rows.length ? String(max) : '—';
    if (topEl) topEl.textContent = rows.length ? String(rows[0].p.title || '未命名作品') : '—';

    if (!rows.length) {
      if (listEl) listEl.innerHTML = '<li class="gx-rank-empty">展厅里暂时没有可展示的作品。</li>';
      return;
    }

    if (listEl) {
      listEl.innerHTML = rows.map(function (row, i) {
        var p = row.p, st = row.st;
        var cat = splitCategory(p);
        var funcs = funcsOf(p);
        var tech = techOf(p);
        var sum = summaryOf(p);
        var href = hrefOf(p);
        var pct = max > 0 ? Math.max(row.heat > 0 ? 6 : 0, Math.round(row.heat / max * 100)) : 0;
        var feat = isFeatured(p);
        return '<li class="gx-rank-item' + (i < 3 ? ' is-top' : '') + '" data-work-id="' + esc(p.id) + '" data-rank="' + (i + 1) + '" data-heat="' + row.heat + '" data-type="' + esc(cat.type) + '" style="--c:' + esc(accentOf(p)) + ';--crgb:' + esc(rgbOf(p)) + '">' +
          '<div class="gx-rank-no" aria-hidden="true"><span>' + pad2(i + 1) + '</span><small>' + (i === 0 ? 'TOP' : 'RANK') + '</small></div>' +
          '<a class="gx-rank-cover" href="' + href + '" tabindex="-1" aria-hidden="true">' +
            '<img src="' + esc(coverOf(p)) + '" alt="" width="168" height="210" loading="' + (i < 2 ? 'eager' : 'lazy') + '" decoding="async">' +
          '</a>' +
          '<div class="gx-rank-main">' +
            '<div class="gx-rank-kicker">' +
              '<span class="gx-type">' + esc(cat.type) + '</span>' +
              (cat.sub ? '<span class="gx-sub">' + esc(cat.sub) + '</span>' : '') +
              '<span class="gx-year">' + esc(p.year || '—') + '</span>' +
              (feat ? '<span class="gx-feat">精选</span>' : '') +
              (p.community ? '<span class="gx-guest">访客投稿</span>' : '') +
            '</div>' +
            '<h2 class="gx-rank-title"><a href="' + href + '">' + esc(p.title || '未命名作品') + '</a>' +
              (p.en ? '<span class="gx-rank-en" lang="en">' + esc(p.en) + '</span>' : '') +
            '</h2>' +
            authorHtml(p) +
            (sum ? '<p class="gx-rank-sum">' + esc(sum) + '</p>' : '') +
            (funcs.length ? '<div class="gx-chiprow"><span class="gx-chip-k">功能</span>' + chipsHtml(funcs) + '</div>' : '') +
            (tech.length ? '<div class="gx-chiprow"><span class="gx-chip-k">技术</span>' + chipsHtml(tech, 'gx-chiplist-tech') + '</div>' : '') +
          '</div>' +
          '<div class="gx-rank-side">' +
            '<div class="gx-heat-wrap">' +
              '<p class="gx-heat"><b>' + row.heat + '</b><span>热度</span></p>' +
              '<div class="gx-heat-bar" aria-hidden="true"><i style="width:' + pct + '%"></i></div>' +
            '</div>' +
            '<dl class="gx-metrics">' +
              '<div><dt>评分</dt><dd><span class="gx-star" aria-hidden="true">★</span> ' + avgText(st) + ' <small>（' + (st.count ? st.count + ' 人' : '暂无') + '）</small></dd></div>' +
              '<div><dt>点赞</dt><dd>' + st.likes + '</dd></div>' +
              '<div><dt>收藏</dt><dd>' + st.favs + '</dd></div>' +
              '<div><dt>评论</dt><dd>' + st.comments + '</dd></div>' +
            '</dl>' +
            '<a class="gx-go" href="' + href + '">查看档案<span class="sr-only">：' + esc(p.title || '未命名作品') + '</span><span aria-hidden="true"> →</span></a>' +
          '</div>' +
        '</li>';
      }).join('');
    }
    document.documentElement.setAttribute('data-gx-hot', 'ready');
  }

  /* =========================================================
     更多作品
     ========================================================= */
  function initMore() {
    var els = {
      form: $('#gxSearchForm'),
      input: $('#gxSearch'),
      clear: $('#gxClear'),
      typeChips: $('#gxTypeChips'),
      funcChips: $('#gxFuncChips'),
      grid: $('#gxGrid'),
      status: $('#gxStatus'),
      reset: $('#gxReset'),
      empty: $('#gxEmpty'),
      emptyDesc: $('#gxEmptyDesc'),
      emptyReset: $('#gxEmptyReset'),
      favTabN: $('#gxFavTabN'),
      favSide: $('#gxFavSide'),
      favSideCount: $('#gxFavSideCount'),
      favSideWho: $('#gxFavSideWho'),
      favSideList: $('#gxFavSideList'),
      favSideEmpty: $('#gxFavSideEmpty'),
      favOpenView: $('#gxFavOpenView')
    };
    if (!els.grid || !els.status) return;

    var ALL = '__all';
    var state = {
      q: (queryParam('q') || '').trim(),
      type: queryParam('type') || ALL,
      func: queryParam('func') || ALL,
      view: queryParam('fav') === '1' ? 'fav' : 'all'
    };

    function typePool() {
      var map = {}, order = [];
      WORKS.forEach(function (p) {
        var t = typeOf(p);
        if (!map[t]) { map[t] = 0; order.push(t); }
        map[t]++;
      });
      return order.map(function (t) { return { name: t, n: map[t] }; });
    }
    function funcPool() {
      var map = {}, order = [];
      WORKS.forEach(function (p) {
        funcsOf(p).forEach(function (f) {
          if (!map[f]) { map[f] = 0; order.push(f); }
          map[f]++;
        });
      });
      return order.map(function (f) { return { name: f, n: map[f] }; });
    }

    var types = typePool();
    var funcs = funcPool();
    if (state.type !== ALL && !types.some(function (t) { return t.name === state.type; })) state.type = ALL;
    if (state.func !== ALL && !funcs.some(function (f) { return f.name === state.func; })) state.func = ALL;

    /* 概览数字 */
    var totalEl = $('#gxTotal'), typeEl = $('#gxTypeCount'), funcEl = $('#gxFuncCount'), guestEl = $('#gxGuestCount');
    if (totalEl) totalEl.textContent = pad2(WORKS.length);
    if (typeEl) typeEl.textContent = String(types.length);
    if (funcEl) funcEl.textContent = String(funcs.length);
    if (guestEl) guestEl.textContent = String(WORKS.filter(function (p) { return !!p.community; }).length);

    function chipHtml(attr, value, label, n, on) {
      return '<button type="button" class="gx-chip-btn' + (on ? ' is-on' : '') + '" ' + attr + '="' + esc(value) + '" aria-pressed="' + (on ? 'true' : 'false') + '">' +
        esc(label) + ' <span class="gx-chip-n">' + n + '</span>' +
      '</button>';
    }
    function renderChips() {
      if (els.typeChips) {
        els.typeChips.innerHTML = chipHtml('data-gx-type', ALL, '全部', WORKS.length, state.type === ALL) +
          types.map(function (t) { return chipHtml('data-gx-type', t.name, t.name, t.n, state.type === t.name); }).join('');
      }
      if (els.funcChips) {
        els.funcChips.innerHTML = chipHtml('data-gx-func', ALL, '全部', WORKS.length, state.func === ALL) +
          funcs.map(function (f) { return chipHtml('data-gx-func', f.name, f.name, f.n, state.func === f.name); }).join('');
      }
    }
    function syncChips() {
      Array.prototype.forEach.call(document.querySelectorAll('.gx-chip-btn[data-gx-type]'), function (b) {
        var on = b.getAttribute('data-gx-type') === state.type;
        b.classList.toggle('is-on', on);
        b.setAttribute('aria-pressed', on ? 'true' : 'false');
      });
      Array.prototype.forEach.call(document.querySelectorAll('.gx-chip-btn[data-gx-func]'), function (b) {
        var on = b.getAttribute('data-gx-func') === state.func;
        b.classList.toggle('is-on', on);
        b.setAttribute('aria-pressed', on ? 'true' : 'false');
      });
    }

    function hayOf(p) {
      var cat = splitCategory(p);
      return norm([
        p.title, p.en, authorOf(p), p.author, p.authorRole, p.team, p.role,
        cat.full, cat.type, cat.sub, p.year, p.status, summaryOf(p),
        funcsOf(p).join(' '), techOf(p).join(' '),
        (p.demo && p.demo.label) || ''
      ].join(' '));
    }
    var HAY = {};
    WORKS.forEach(function (p) { HAY[p.id] = hayOf(p); });

    function favList() { return WORKS.filter(function (p) { return isFavId(p.id); }); }

    function filtered() {
      var tokens = norm(state.q).split(' ').filter(Boolean);
      var pool = state.view === 'fav' ? favList() : WORKS;
      return pool.filter(function (p) {
        if (state.type !== ALL && typeOf(p) !== state.type) return false;
        if (state.func !== ALL && funcsOf(p).indexOf(state.func) < 0) return false;
        if (!tokens.length) return true;
        var hay = HAY[p.id] || '';
        for (var i = 0; i < tokens.length; i++) if (hay.indexOf(tokens[i]) < 0) return false;
        return true;
      });
    }

    function cardHtml(p, i) {
      var st = statsOf(p);
      var cat = splitCategory(p);
      var fns = funcsOf(p);
      var tech = techOf(p);
      var sum = summaryOf(p);
      var href = hrefOf(p);
      var feat = isFeatured(p);
      var badges = '';
      if (feat || p.community) {
        badges = '<span class="gx-card-badges">' +
          (p.community ? '<span class="gx-badge">访客投稿</span>' : '') +
          (feat ? '<span class="gx-badge is-feat">精选</span>' : '') +
        '</span>';
      }
      var favOn = isFavId(p.id);
      return '<li class="gx-card" data-work-id="' + esc(p.id) + '" data-type="' + esc(cat.type) + '" data-funcs="' + esc(fns.join('|')) + '" style="--c:' + esc(accentOf(p)) + ';--crgb:' + esc(rgbOf(p)) + '">' +
        '<a class="gx-card-cover" href="' + href + '" tabindex="-1" aria-hidden="true">' +
          '<img src="' + esc(coverOf(p)) + '" alt="" width="480" height="600" loading="' + (i < 3 ? 'eager' : 'lazy') + '" decoding="async">' +
          badges +
        '</a>' +
        '<button type="button" class="gx-card-fav' + (favOn ? ' is-on' : '') + '" data-gx-fav="' + esc(p.id) + '" aria-pressed="' + (favOn ? 'true' : 'false') + '" title="' + (favOn ? '取消收藏' : '加入我的收藏') + '">' + HEART_SVG + '<span class="sr-only">' + (favOn ? '取消收藏：' : '收藏：') + esc(p.title || '未命名作品') + '</span></button>' +
        '<div class="gx-card-body">' +
          '<h2 class="gx-card-title"><a href="' + href + '">' + esc(p.title || '未命名作品') + '</a>' +
            (p.en ? '<span class="gx-card-en" lang="en">' + esc(p.en) + '</span>' : '') +
          '</h2>' +
          authorHtml(p) +
          (sum ? '<p class="gx-card-sum">' + esc(sum) + '</p>' : '') +
          '<div class="gx-chiprow"><span class="gx-chip-k">类型</span>' + chipsHtml([cat.full]) + '</div>' +
          (fns.length ? '<div class="gx-chiprow"><span class="gx-chip-k">功能</span>' + chipsHtml(fns) + '</div>' : '') +
          (tech.length ? '<div class="gx-chiprow"><span class="gx-chip-k">技术</span>' + chipsHtml(tech, 'gx-chiplist-tech') + '</div>' : '') +
          '<div class="gx-card-foot">' +
            '<p class="gx-card-stats">' +
              '<span class="gx-stat-rate"><span class="gx-star" aria-hidden="true">★</span> ' + avgText(st) + ' <small>' + (st.count ? st.count + ' 人' : '暂无评分') + '</small></span>' +
              '<span>点赞 <b>' + st.likes + '</b></span>' +
              '<span>收藏 <b>' + st.favs + '</b></span>' +
              '<span>评论 <b>' + st.comments + '</b></span>' +
            '</p>' +
            '<a class="gx-card-go" href="' + href + '">查看档案<span class="sr-only">：' + esc(p.title || '未命名作品') + '</span><span aria-hidden="true"> →</span></a>' +
          '</div>' +
          (p.code ? '<div class="gx-remix-row"><button type="button" class="gx-remix-btn" data-gx-remix="' + esc(p.id) + '">复刻这份代码 ↗</button></div>' : '') +
        '</div>' +
      '</li>';
    }

    function renderFavSide(favs) {
      favs = favs || favList();
      var cur = window.LSAuth && window.LSAuth.current ? window.LSAuth.current() : null;
      if (els.favSideCount) els.favSideCount.textContent = String(favs.length);
      if (els.favSideWho) {
        els.favSideWho.innerHTML = cur
          ? '当前账号：<b>' + esc(cur.name) + '</b> · 收藏独立保存'
          : '当前为游客模式 · <button type="button" class="gx-fav-login" data-auth-open>登录账号</button> 可分开保存收藏';
      }
      if (els.favSideEmpty) els.favSideEmpty.hidden = !!favs.length;
      if (els.favSideList) {
        els.favSideList.hidden = !favs.length;
        els.favSideList.innerHTML = favs.map(function (p) {
          return '<li class="gx-favitem">' +
            '<a class="gx-favitem-cover" href="' + hrefOf(p) + '" tabindex="-1" aria-hidden="true"><img src="' + esc(coverOf(p)) + '" alt="" width="84" height="105" loading="lazy"></a>' +
            '<div class="gx-favitem-main">' +
              '<a class="gx-favitem-title" href="' + hrefOf(p) + '">' + esc(p.title || '未命名作品') + '</a>' +
              '<span class="gx-favitem-meta">' + esc(typeOf(p)) + ' · ' + esc(authorOf(p)) + '</span>' +
            '</div>' +
            '<button type="button" class="gx-favitem-del" data-fav-remove="' + esc(p.id) + '" title="取消收藏"><span aria-hidden="true">♥</span><span class="sr-only">取消收藏：' + esc(p.title || '') + '</span></button>' +
          '</li>';
        }).join('');
      }
    }

    function syncUrl() {
      try {
        var u = new URL(window.location.href);
        if (state.view === 'fav') u.searchParams.set('fav', '1');
        else u.searchParams.delete('fav');
        /* 即时打字不改动地址栏 q，避免每次击键污染 URL；清空关键词时移除旧 q */
        if (!state.q) u.searchParams.delete('q');
        if (state.type !== ALL) u.searchParams.set('type', state.type); else u.searchParams.delete('type');
        if (state.func !== ALL) u.searchParams.set('func', state.func); else u.searchParams.delete('func');
        window.history.replaceState(null, '', u.href);
      } catch (e) {}
    }

    /* 筛选条件生成完整分享链接（含关键词与类型/功能），支持复制发给朋友直达同样结果 */
    function copyFilterLink() {
      var u;
      try {
        u = new URL(window.location.href);
        if (state.q) u.searchParams.set('q', state.q); else u.searchParams.delete('q');
        if (state.type !== ALL) u.searchParams.set('type', state.type); else u.searchParams.delete('type');
        if (state.func !== ALL) u.searchParams.set('func', state.func); else u.searchParams.delete('func');
        if (state.view === 'fav') u.searchParams.set('fav', '1'); else u.searchParams.delete('fav');
      } catch (e) { u = null; }
      var url = u ? u.href : window.location.href;
      if (u && window.location.protocol === 'file:') {
        url = 'https://linkseep-cloud.onrender.com/gallery-more.html' + (u.search || '');
      }
      var done = function (ok) {
        if (ok) {
          if (window.LSActivity && LSActivity.log) LSActivity.log('share', 'filter');
          toastMsg('当前筛选链接已复制，打开即自动恢复相同条件');
        } else toastMsg('自动复制未成功，可直接复制浏览器地址栏链接');
      };
      if (navigator.clipboard && navigator.clipboard.writeText) {
        Promise.race([
          navigator.clipboard.writeText(url).then(function () { return true; }, function () { return false; }),
          new Promise(function (res) { setTimeout(function () { res(false); }, 1000); })
        ]).then(function (ok) { done(ok || legacyCopyUrl(url)); });
      } else done(legacyCopyUrl(url));
    }
    function legacyCopyUrl(text) {
      try {
        var ta = document.createElement('textarea');
        ta.value = text; ta.setAttribute('readonly', '');
        ta.style.position = 'fixed'; ta.style.left = '-9999px';
        document.body.appendChild(ta); ta.select();
        var ok = document.execCommand('copy');
        document.body.removeChild(ta);
        return ok;
      } catch (e) { return false; }
    }

    /* 最近浏览足迹（无记录时整块隐藏） */
    function safeCover(src) {
      src = String(src || '');
      return /^(assets\/[a-z0-9_.-]+\.(webp|png|jpe?g|svg)|data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+)$/i.test(src) ? src : 'assets/work-01.webp';
    }
    function renderRecent() {
      var box = document.getElementById('gxRecentBox');
      var listEl = document.getElementById('gxRecentList');
      if (!box || !listEl || !window.LSRecent) return;
      var items = window.LSRecent.list().slice(0, 8);
      box.hidden = !items.length;
      if (!items.length) { listEl.innerHTML = ''; return; }
      listEl.innerHTML = items.map(function (it) {
        return '<li class="gx-recent-item"><a href="work.html#' + encodeURIComponent(it.id) + '">' +
          '<img src="' + esc(safeCover(it.cover)) + '" alt="" width="42" height="52" loading="lazy">' +
          '<div><b>' + esc(it.title) + '</b><span>最近看过</span></div></a></li>';
      }).join('');
    }

    /* 自定义收藏夹分组（折叠面板内独立选择器，不影响默认收藏列表结构） */
    var fsSelected = null, fsArmedDel = false;
    function renderFavSets() {
      var body = document.getElementById('gxFavSetsBody');
      if (!body || !window.LSFavSets) return;
      var prevNameEl = document.getElementById('gxFsName');
      var prevRenameEl = document.getElementById('gxFsRenameInput');
      var prevNameVal = prevNameEl ? prevNameEl.value : null;
      var prevRenameVal = prevRenameEl ? prevRenameEl.value : null;
      var focusKey = null, focusType = '';
      var ae = document.activeElement;
      if (ae && body.contains(ae)) {
        if (ae.id === 'gxFsName' || ae.id === 'gxFsRenameInput') { focusKey = ae.id; focusType = 'id'; }
        else if (ae.getAttribute && ae.getAttribute('data-fs-check')) { focusKey = ae.getAttribute('data-fs-check'); focusType = 'check'; }
        else if (ae.getAttribute && ae.getAttribute('data-fs-select')) { focusKey = ae.getAttribute('data-fs-select'); focusType = 'select'; }
      }
      var sets = window.LSFavSets.list();
      if (fsSelected && !sets.some(function (s) { return s.id === fsSelected; })) { fsSelected = null; fsArmedDel = false; }
      var favs = favList(), favIds = {};
      favs.forEach(function (p) { favIds[p.id] = p; });
      var html =
        '<label class="sr-only" for="gxFsName">新收藏夹名称</label>' +
        '<div class="gx-fs-row"><input id="gxFsName" type="text" maxlength="20" placeholder="例如：视觉灵感、工具效率">' +
        '<button type="button" class="btn btn-ghost btn-sm" data-fs-create>新建</button></div>' +
        (sets.length
          ? '<div class="gx-fs-chips" role="group" aria-label="选择要管理的收藏夹">' + sets.map(function (s) {
              return '<button type="button" class="gx-fs-chip' + (s.id === fsSelected ? ' is-on' : '') + '" data-fs-select="' + esc(s.id) + '" aria-pressed="' + (s.id === fsSelected ? 'true' : 'false') + '">' + esc(s.name) + '（' + window.LSFavSets.idsIn(s.id).filter(function (id) { return favIds[id]; }).length + '）</button>';
            }).join('') + '</div>'
          : '<p class="gx-fs-note">还没有自定义夹。新建一个（如「前端灵感」），把右侧红心收藏的作品分门别类放好。</p>');
      if (fsSelected) {
        var cur = sets.filter(function (s) { return s.id === fsSelected; })[0];
        var inSet = window.LSFavSets.setsOf && window.LSFavSets.idsIn(fsSelected).filter(function (id) { return favIds[id]; });
        html += '<label class="sr-only" for="gxFsRenameInput">当前收藏夹新名称</label>' +
          '<div class="gx-fs-row"><input id="gxFsRenameInput" type="text" maxlength="20" value="' + esc(cur ? cur.name : '') + '">' +
          '<button type="button" class="btn btn-ghost btn-sm" data-fs-rename>改名</button></div>' +
          (inSet.length ? '<p class="gx-fs-note">本夹作品：' + inSet.map(function (id) { return esc(favIds[id].title || id); }).join('、') + '</p>' : '<p class="gx-fs-note">本夹暂时为空，在下方勾选作品加入此夹：</p>') +
          (favs.length
            ? '<div class="gx-fs-list">' + favs.map(function (p) {
                var checked = window.LSFavSets.setsOf(p.id).indexOf(fsSelected) >= 0;
                return '<div class="gx-fs-item"><label><input type="checkbox" data-fs-check="' + esc(p.id) + '"' + (checked ? ' checked' : '') + '><span class="gx-fs-item-title">' + esc(p.title || p.id) + '</span></label></div>';
              }).join('') + '</div>'
            : '<p class="gx-fs-note">先点卡片右上角爱心收藏几件作品，再来这里分组。</p>') +
          '<div class="gx-fs-del-row"><button type="button" class="btn btn-ghost btn-sm" data-fs-del>' + (fsArmedDel ? '确认删除此夹？（作品仍保留在红心收藏）' : '删除这个收藏夹') + '</button></div>';
      } else if (sets.length) {
        html += '<p class="gx-fs-note">点上方胶囊进入某个收藏夹，勾选作品或重命名 / 删除。删除收藏夹不会取消作品的红心收藏。</p>';
      }
      html += '<p class="gx-fs-note" id="gxFsStatus" role="status" aria-live="polite"></p>';
      body.innerHTML = html;
      var nameEl = document.getElementById('gxFsName');
      if (nameEl && prevNameVal !== null) nameEl.value = prevNameVal;
      var renEl = document.getElementById('gxFsRenameInput');
      if (renEl && prevRenameVal !== null) renEl.value = prevRenameVal;
      if (focusKey) {
        var target = focusType === 'id' ? document.getElementById(focusKey)
          : body.querySelector(focusType === 'check' ? '[data-fs-check="' + focusKey + '"]' : '[data-fs-select="' + focusKey + '"]');
        if (target && target.focus) { try { target.focus({ preventScroll: true }); } catch (e) { target.focus(); } }
      }
    }
    function fsStatus(msg) { var el = document.getElementById('gxFsStatus'); if (el) el.textContent = msg || ''; }

    function apply() {
      var list = filtered();
      var isFavView = state.view === 'fav';
      var favs = favList();
      var active = !!state.q || state.type !== ALL || state.func !== ALL;
      if (els.clear) els.clear.hidden = !state.q;
      if (els.reset) els.reset.hidden = !active || !WORKS.length || isFavView;
      var vbs = document.querySelectorAll('[data-gx-view]');
      for (var vi = 0; vi < vbs.length; vi++) {
        var von = vbs[vi].getAttribute('data-gx-view') === state.view;
        vbs[vi].classList.toggle('is-on', von);
        vbs[vi].setAttribute('aria-pressed', von ? 'true' : 'false');
      }
      if (els.favTabN) els.favTabN.textContent = String(favs.length);
      els.grid.innerHTML = list.map(cardHtml).join('');
      els.grid.hidden = !list.length;
      if (els.empty) {
        els.empty.hidden = !!list.length;
        var et = $('#gxEmptyTitle');
        if (et) {
          et.textContent = isFavView
            ? (favs.length ? '收藏里没有符合筛选条件的作品' : '我的收藏还是空的')
            : (WORKS.length ? '没有找到匹配的作品' : '展厅里暂时没有可展示的作品');
        }
        if (els.emptyDesc) {
          els.emptyDesc.textContent = isFavView
            ? (favs.length ? '换个关键词或类型筛选试试，也可以直接查看全部收藏。' : '在右侧或作品卡片右上角点一下爱心，就能把好作品收进「我的收藏」。')
            : '试试换一个功能或类型关键词，或者清空当前搜索与筛选条件，查看全部作品。';
        }
        if (els.emptyReset) {
          els.emptyReset.hidden = !WORKS.length && !isFavView;
          els.emptyReset.textContent = isFavView ? '查看全部作品' : '清空筛选条件';
        }
      }

      var msg;
      if (isFavView) {
        if (!favs.length) msg = '我的收藏：还没有收藏任何作品（下方全部作品点爱心即可加入）';
        else if (!list.length) msg = '我的收藏：没有找到匹配的收藏（共收藏 ' + favs.length + ' 件）';
        else msg = '我的收藏：共 ' + list.length + ' 件作品' + (active ? '（筛选自 ' + favs.length + ' 件收藏）' : '');
      } else if (!WORKS.length) msg = '展厅里暂时没有可展示的作品';
      else if (!active) msg = '共 ' + WORKS.length + ' 件作品';
      else if (!list.length) msg = '没有找到匹配的作品（共 ' + WORKS.length + ' 件）';
      else msg = '找到 ' + list.length + ' 件作品（共 ' + WORKS.length + ' 件）';
      els.status.textContent = msg;
      renderFavSide(favs);
      renderFavSets();
      renderRecent();
      syncUrl();
      document.documentElement.setAttribute('data-gx-more', 'ready');
    }

    function setView(v, scroll) {
      state.view = v === 'fav' ? 'fav' : 'all';
      syncUrl();
      apply();
      if (scroll) {
        var main = document.getElementById('galleryMore');
        if (main && main.scrollIntoView) { try { main.scrollIntoView({ behavior: 'smooth', block: 'start' }); } catch (e) {} }
      }
    }

    function resetAll() {
      state.q = ''; state.type = ALL; state.func = ALL;
      if (els.input) els.input.value = '';
      syncChips();
      apply();
    }

    /* 支持 gallery-more.html?q=关键词 直达（无脚本提交表单时的回退路径） */
    function queryParam(name) {
      var m = new RegExp('[?&]' + name + '=([^&#]*)').exec(window.location.search || '');
      if (!m) return '';
      try { return decodeURIComponent(m[1].replace(/\+/g, ' ')); } catch (e) { return m[1]; }
    }
    var initQ = queryParam('q').trim();
    if (initQ && els.input) {
      state.q = initQ;
      els.input.value = initQ;
    }

    renderChips();
    apply();

    if (els.form) {
      els.form.addEventListener('submit', function (e) {
        e.preventDefault();
        state.q = els.input ? els.input.value.trim() : '';
        apply();
      });
    }
    if (els.input) {
      els.input.addEventListener('input', function () {
        state.q = els.input.value.trim();
        apply();
      });
      els.input.addEventListener('keydown', function (e) {
        if (e.key === 'Escape' && els.input.value) {
          e.preventDefault();
          els.input.value = '';
          state.q = '';
          apply();
        }
      });
    }
    if (els.clear) {
      els.clear.addEventListener('click', function () {
        if (els.input) { els.input.value = ''; }
        state.q = '';
        apply();
        if (els.input) els.input.focus();
      });
    }
    if (els.typeChips) {
      els.typeChips.addEventListener('click', function (e) {
        var b = e.target && e.target.closest ? e.target.closest('button[data-gx-type]') : null;
        if (!b) return;
        state.type = b.getAttribute('data-gx-type') || ALL;
        syncChips();
        apply();
      });
    }
    if (els.funcChips) {
      els.funcChips.addEventListener('click', function (e) {
        var b = e.target && e.target.closest ? e.target.closest('button[data-gx-func]') : null;
        if (!b) return;
        state.func = b.getAttribute('data-gx-func') || ALL;
        syncChips();
        apply();
      });
    }
    if (els.reset) els.reset.addEventListener('click', function () { resetAll(); });
    if (els.emptyReset) els.emptyReset.addEventListener('click', function () {
      if (state.view === 'fav') { setView('all', false); resetAll(); }
      else { resetAll(); if (els.input) els.input.focus(); }
    });

    var viewSwitch = $('.gx-view-switch');
    if (viewSwitch) viewSwitch.addEventListener('click', function (e) {
      var b = e.target && e.target.closest ? e.target.closest('button[data-gx-view]') : null;
      if (b) setView(b.getAttribute('data-gx-view'), false);
    });
    if (els.favOpenView) els.favOpenView.addEventListener('click', function () { setView('fav', true); });

    if (els.grid) els.grid.addEventListener('click', function (e) {
      var fb = e.target && e.target.closest ? e.target.closest('button[data-gx-fav]') : null;
      if (fb) {
        e.preventDefault();
        var fid = fb.getAttribute('data-gx-fav');
        if (window.LSInteract) window.LSInteract.toggleFav(fid);
        apply();
        return;
      }
      var b = e.target && e.target.closest ? e.target.closest('button[data-gx-remix]') : null;
      if (!b || !window.LSWorkLabs) return;
      e.preventDefault();
      var id = b.getAttribute('data-gx-remix');
      var found = null;
      for (var i = 0; i < WORKS.length; i++) if (WORKS[i] && String(WORKS[i].id) === id) found = WORKS[i];
      if (found) window.LSWorkLabs.remix(found);
    });

    if (els.favSide) els.favSide.addEventListener('click', function (e) {
      var rb = e.target && e.target.closest ? e.target.closest('button[data-fav-remove]') : null;
      if (!rb || !window.LSInteract) return;
      e.preventDefault();
      var rid = rb.getAttribute('data-fav-remove');
      window.LSInteract.toggleFav(rid);
      toastMsg('已取消收藏（还可点卡片上的爱心重新收藏）');
      apply();
    });

    var shareBtn = document.getElementById('gxShareFilter');
    if (shareBtn) shareBtn.addEventListener('click', function () { copyFilterLink(); });
    var recentClear = document.getElementById('gxRecentClear');
    if (recentClear) recentClear.addEventListener('click', function () {
      if (window.LSRecent) window.LSRecent.clear();
      renderRecent();
      toastMsg('最近浏览记录已清空');
    });
    var fsBody = document.getElementById('gxFavSetsBody');
    if (fsBody) {
      fsBody.addEventListener('click', function (e) {
        if (!window.LSFavSets || !e.target.closest) return;
        var t = e.target;
        if (t.closest('[data-fs-create]')) {
          var inp = document.getElementById('gxFsName');
          var r = window.LSFavSets.create(inp ? inp.value : '');
          if (!r.ok) { fsStatus(r.error); return; }
          fsSelected = r.set.id; fsArmedDel = false;
          renderFavSets();
          fsStatus('已新建「' + r.set.name + '」，在下方勾选作品即可放入。');
          var chk = document.querySelector('[data-fs-check]');
          if (chk) { try { chk.focus({ preventScroll: true }); } catch (e1) {} }
          return;
        }
        var sel = t.closest('[data-fs-select]');
        if (sel) {
          var sid = sel.getAttribute('data-fs-select');
          fsSelected = (fsSelected === sid ? null : sid);
          fsArmedDel = false;
          renderFavSets();
          return;
        }
        if (t.closest('[data-fs-rename]')) {
          var ri = document.getElementById('gxFsRenameInput');
          var rr = window.LSFavSets.rename(fsSelected, ri ? ri.value : '');
          if (!rr.ok) { fsStatus(rr.error); return; }
          renderFavSets();
          fsStatus('收藏夹名称已更新。');
          return;
        }
        if (t.closest('[data-fs-del]')) {
          if (!fsArmedDel) {
            fsArmedDel = true;
            renderFavSets();
            fsStatus('再次点击上方按钮确认删除；作品仍会保留在红心收藏里。');
            setTimeout(function () { if (fsArmedDel) { fsArmedDel = false; renderFavSets(); } }, 5000);
            return;
          }
          window.LSFavSets.remove(fsSelected);
          fsSelected = null; fsArmedDel = false;
          renderFavSets();
          fsStatus('收藏夹已删除，作品的红心收藏保持不变。');
        }
      });
      fsBody.addEventListener('change', function (e) {
        var cb = e.target && e.target.closest ? e.target.closest('[data-fs-check]') : null;
        if (!cb || !window.LSFavSets) return;
        var wid = cb.getAttribute('data-fs-check');
        var on = window.LSFavSets.toggle(fsSelected, wid);
        fsStatus(on ? '已把这件作品加入当前收藏夹。' : '已把这件作品从当前收藏夹移出（红心收藏仍在）。');
      });
      window.addEventListener('ls-favsets-change', function () { renderFavSets(); });
    }

    window.addEventListener('ls-recent-change', renderRecent);
    window.addEventListener('ls-fav-change', function () { apply(); });
    window.addEventListener('ls-auth-change', function () { apply(); });
    window.addEventListener('storage', function (e) {
      if (!e.key || e.key === 'linkseep.interact.v1' || e.key.indexOf('linkseep.auth.') === 0) apply();
      else if (e.key === 'linkseep.recent.v1') renderRecent();
      else if (e.key === 'linkseep.favsets.v1') renderFavSets();
    });
    window.addEventListener('popstate', function () {
      var v = queryParam('fav') === '1' ? 'fav' : 'all';
      var q = queryParam('q') || '';
      var ty = queryParam('type') || ALL, fu = queryParam('func') || ALL;
      if (ty !== ALL && !types.some(function (t) { return t.name === ty; })) ty = ALL;
      if (fu !== ALL && !funcs.some(function (f) { return f.name === fu; })) fu = ALL;
      state.view = v; state.q = q; state.type = ty; state.func = fu;
      if (els.input) els.input.value = q;
      syncChips();
      apply();
    });
  }

  if (hotRoot) initHot();
  if (moreRoot) initMore();
})();
