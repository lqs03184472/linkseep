/* =========================================================
   LinkSeep Team · 项目档案页（work.html#<项目 id>，也兼容 ?id=）
   ---------------------------------------------------------
   · 从地址栏 #<id>（或 ?id=）读取项目编号，在 window.EXHIBITION.projects 中查找作品
     （community.js 会在启动时把访客本地投稿合并进来）
   · 渲染：封面、元信息、背景、过程、结果、图集、短片、链接、上下一个项目
   · 所有用户可见字段都先转义再写入页面
   ========================================================= */
(function () {
  'use strict';

  var app = document.getElementById('workApp');
  if (!app) return;
  var viewedInPage = {};

  var DATA = window.EXHIBITION || {};
  var S = window.LSSocial || null;
  /* 管理员在后台隐藏（下架）的作品不再出现在档案页与上下篇里 */
  var PROJECTS = (Array.isArray(DATA.projects) ? DATA.projects : []).filter(function (p) {
    return p && !(S && S.isHidden(p.id));
  });

  function $(sel, root) { return (root || document).querySelector(sel); }
  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c];
    });
  }
  function pad2(n) { return n < 10 ? '0' + n : String(n); }
  function safeImg(src) {
    if (typeof src !== 'string') return 'assets/work-01.webp';
    if (/^assets\/[a-z0-9_.-]+\.(webp|jpe?g|png)$/i.test(src)) return src;
    if (/^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/i.test(src)) return src;
    return 'assets/work-01.webp';
  }
  function httpUrl(u) {
    return typeof u === 'string' && /^https?:\/\/[^\s]+$/i.test(u) ? u : '';
  }
  function notFound(id) {
    app.innerHTML =
      '<div class="work-loading">' +
        '<h1>没有找到这个项目</h1>' +
        '<p>链接里的项目编号' + (id ? '「' + esc(id) + '」' : '') + '不存在，可能已被作者删除，或者链接不完整。</p>' +
        '<p><a class="btn btn-primary" href="gallery.html">返回展厅 <span aria-hidden="true">→</span></a></p>' +
      '</div>';
  }

  function currentId() {
    var v = '';
    try { v = decodeURIComponent((window.location.hash || '').replace(/^#/, '')); } catch (e) { v = ''; }
    if (!v) { try { v = new URLSearchParams(window.location.search).get('id') || ''; } catch (e) {} }
    return v;
  }

  function toast(msg) { if (window.LSToast) window.LSToast(msg); }
  var HEART_SVG = '<svg viewBox="0 0 24 24" width="17" height="17" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linejoin="round"><path d="M12 20.4s-7.6-4.7-9.4-9.3C1.2 7.4 3.4 4.2 7 4.2c2.2 0 3.8 1.2 5 2.9 1.2-1.7 2.8-2.9 5-2.9 3.6 0 5.8 3.2 4.4 6.9-1.8 4.6-9.4 9.3-9.4 9.3z"/></svg>';

  /* ---------- 评分 / 收藏 / 点赞 / 评论（本地社交层 LSSocial） ---------- */
  function fmtFull(iso) {
    var t = Date.parse(iso);
    if (!isFinite(t)) return '';
    var d = new Date(t);
    return d.getFullYear() + '-' + pad2(d.getMonth() + 1) + '-' + pad2(d.getDate()) + ' ' + pad2(d.getHours()) + ':' + pad2(d.getMinutes());
  }
  function fmtRel(iso) {
    var t = Date.parse(iso);
    if (!isFinite(t)) return '';
    var m = Math.floor(Math.max(0, Date.now() - t) / 60000);
    if (m < 1) return '刚刚';
    if (m < 60) return m + ' 分钟前';
    var h = Math.floor(m / 60);
    if (h < 24) return h + ' 小时前';
    var d = Math.floor(h / 24);
    if (d < 7) return d + ' 天前';
    var dt = new Date(t);
    return dt.getFullYear() + '-' + pad2(dt.getMonth() + 1) + '-' + pad2(dt.getDate());
  }
  function starsHtml(avg) {
    var on = Math.round(avg || 0), out = '';
    for (var i = 1; i <= 5; i++) out += '<i' + (i <= on ? ' class="is-on"' : '') + '>★</i>';
    return out;
  }
  function avgLabel(st) {
    return st.count ? '平均评分 ' + st.avg.toFixed(1) + ' 分，共 ' + st.count + ' 人评分' : '暂无评分';
  }
  function engageHtml(p) {
    var st = S.stats(p.id);
    return '<section class="work-engage" aria-labelledby="ws-engage">' +
      '<h2 id="ws-engage" class="we-title">评分与互动</h2>' +
      '<div class="we-card">' +
        '<div class="we-top">' +
          '<p class="we-avg"><b id="wAvg">' + (st.count ? st.avg.toFixed(1) : '—') + '</b><span class="we-avg-max">/ 5</span>' +
            '<span class="we-stars" id="wAvgStars" role="img" aria-label="' + esc(avgLabel(st)) + '">' + starsHtml(st.avg) + '</span></p>' +
          '<p class="we-count" id="wRateCount">' + (st.count ? st.count + ' 人评分' : '暂无评分') + '</p>' +
        '</div>' +
        '<ul class="we-dist" id="wDist" aria-label="评分分布">' +
          [5, 4, 3, 2, 1].map(function (v) {
            return '<li><span class="we-dist-k">' + v + ' 星</span>' +
              '<span class="we-bar" aria-hidden="true"><i data-wbar="' + v + '"></i></span>' +
              '<span class="we-dist-n" data-wdist="' + v + '">' + st.dist[5 - v] + '</span></li>';
          }).join('') +
        '</ul>' +
        '<fieldset class="we-mine">' +
          '<legend>我的评分<span class="we-mine-now" id="wMineNow">' + (st.mine ? '：' + st.mine + ' 分' : '（点星星打分，1 到 5 分）') + '</span></legend>' +
          '<div class="we-stars-input" id="wStars">' +
            [1, 2, 3, 4, 5].map(function (v) {
              return '<input class="we-star-in" type="radio" name="wRate" id="wRate' + v + '" value="' + v + '" data-w-rate="' + v + '"' + (st.mine === v ? ' checked' : '') + '>' +
                '<label class="we-star' + (st.mine >= v ? ' is-on' : '') + '" for="wRate' + v + '" data-w-star="' + v + '"><span aria-hidden="true">★</span><span class="sr-only">' + v + ' 分</span></label>';
            }).join('') +
          '</div>' +
        '</fieldset>' +
        '<div class="we-acts">' +
          '<button type="button" class="we-btn we-fav' + (st.favs.mine ? ' is-on' : '') + '" data-w-fav aria-pressed="' + (st.favs.mine ? 'true' : 'false') + '"><span class="we-btn-ico heart-ico" aria-hidden="true">' + HEART_SVG + '</span><b>' + (st.favs.mine ? '已收藏' : '收藏') + '</b><i id="wFavCount">' + st.favs.total + '</i></button>' +
          '<button type="button" class="we-btn we-like' + (st.likes.mine ? ' is-on' : '') + '" data-w-like aria-pressed="' + (st.likes.mine ? 'true' : 'false') + '"><span class="we-btn-ico" aria-hidden="true">♥</span><b>' + (st.likes.mine ? '已点赞' : '点赞') + '</b><i id="wLikeCount">' + st.likes.total + '</i></button>' +
          '<button type="button" class="we-btn we-jump" data-w-talk-jump><b>评论</b><i id="wCmtJump">' + st.comments + '</i></button>' +
        '</div>' +
      '</div>' +
    '</section>';
  }
  function talkHtml(p, no) {
    var n = S.comments(p.id).length;
    return '<section class="work-section work-talk" id="ws-talk" aria-labelledby="ws-talk-title">' +
      '<h2 id="ws-talk-title"><span class="sec-num" aria-hidden="true">' + esc(no) + '</span>讨论 <span class="talk-n" id="wCmtTotal">' + n + ' 条</span></h2>' +
      '<p class="talk-note">评论区保存在当前浏览器（本地版），管理员可在后台隐藏或删除评论。请友善交流。</p>' +
      '<form class="talk-form" id="wCmtForm" novalidate>' +
        '<div class="talk-fields">' +
          '<div class="talk-field talk-field-name">' +
            '<label for="wCmtName">昵称</label>' +
            '<input id="wCmtName" name="wCmtName" type="text" maxlength="' + S.MAX_NAME + '" autocomplete="nickname" placeholder="怎么称呼你" value="' + esc(S.myName()) + '" aria-describedby="wCmtErr">' +
          '</div>' +
          '<div class="talk-field talk-field-text">' +
            '<label for="wCmtText">评论内容</label>' +
            '<textarea id="wCmtText" name="wCmtText" rows="3" maxlength="' + S.MAX_TEXT + '" placeholder="说说你对这件作品的看法，或提一个具体的问题…" aria-describedby="wCmtErr wCmtCount"></textarea>' +
          '</div>' +
        '</div>' +
        '<div class="talk-foot">' +
          '<span class="talk-count" id="wCmtCount">0 / ' + S.MAX_TEXT + '</span>' +
          '<p class="talk-err" id="wCmtErr" role="alert"></p>' +
          '<button type="submit" class="btn btn-primary btn-sm" id="wCmtSubmit">发表评论</button>' +
        '</div>' +
      '</form>' +
      '<div class="talk-bar">' +
        '<div class="talk-sort" role="group" aria-label="评论排序">' +
          '<button type="button" class="talk-sort-btn is-active" data-w-sort="new" aria-pressed="true">最新</button>' +
          '<button type="button" class="talk-sort-btn" data-w-sort="hot" aria-pressed="false">最热</button>' +
        '</div>' +
        '<span class="talk-tip">「点赞」是给评论点赞；自己发表的评论可以删除</span>' +
      '</div>' +
      '<ol class="talk-list" id="wCmtList"></ol>' +
      '<p class="talk-empty" id="wCmtEmpty" hidden>还没有评论，来写第一条吧。</p>' +
    '</section>';
  }
  function talkItemHtml(p, c) {
    var isAuthor = !!(p.community && p.author && c.name === p.author);
    return '<li class="talk-item" data-cid="' + esc(c.id) + '">' +
      '<span class="talk-av" aria-hidden="true">' + esc(String(c.name || '访').slice(0, 1)) + '</span>' +
      '<div class="talk-body">' +
        '<p class="talk-head"><b class="talk-name">' + esc(c.name) + '</b>' +
          (isAuthor ? '<span class="talk-badge is-author">作者</span>' : '') +
          (c.mine ? '<span class="talk-badge is-me">我的</span>' : '') +
          '<time class="talk-time" datetime="' + esc(c.at) + '" title="' + esc(fmtFull(c.at)) + '">' + esc(fmtRel(c.at)) + '</time>' +
        '</p>' +
        '<p class="talk-text">' + esc(c.text) + '</p>' +
        '<div class="talk-acts">' +
          '<button type="button" class="talk-like' + (c.liked ? ' is-on' : '') + '" data-w-cmt-like="' + esc(c.id) + '" aria-pressed="' + (c.liked ? 'true' : 'false') + '" aria-label="' + esc('♥ ' + c.likes + ' 赞，点赞 ' + c.name + ' 的评论') + '">' +
            '<span aria-hidden="true">♥</span> <span class="talk-like-n">' + c.likes + '</span></button>' +
          (c.mine && !c.seed ? '<button type="button" class="talk-del" data-w-cmt-del="' + esc(c.id) + '">删除</button>' : '') +
        '</div>' +
      '</div>' +
    '</li>';
  }
  var talkSort = 'new';
  function syncSortButtons() {
    var bs = document.querySelectorAll('[data-w-sort]');
    for (var i = 0; i < bs.length; i++) {
      var on = bs[i].getAttribute('data-w-sort') === talkSort;
      bs[i].classList.toggle('is-active', on);
      bs[i].setAttribute('aria-pressed', on ? 'true' : 'false');
    }
  }
  function renderTalk(p) {
    var listEl = document.getElementById('wCmtList');
    if (!listEl || !S) return;
    var items = S.comments(p.id, talkSort);
    listEl.innerHTML = items.map(function (c) { return talkItemHtml(p, c); }).join('');
    listEl.hidden = !items.length;
    var empty = document.getElementById('wCmtEmpty');
    if (empty) empty.hidden = items.length > 0;
    var tot = document.getElementById('wCmtTotal');
    if (tot) tot.textContent = items.length + ' 条';
    var jump = document.getElementById('wCmtJump');
    if (jump) jump.textContent = String(items.length);
    syncSortButtons();
  }
  function paintEngage(p) {
    if (!S) return;
    var st = S.stats(p.id);
    var avg = document.getElementById('wAvg');
    if (avg) avg.textContent = st.count ? st.avg.toFixed(1) : '—';
    var avgStars = document.getElementById('wAvgStars');
    if (avgStars) { avgStars.setAttribute('aria-label', avgLabel(st)); avgStars.innerHTML = starsHtml(st.avg); }
    var cnt = document.getElementById('wRateCount');
    if (cnt) cnt.textContent = st.count ? st.count + ' 人评分' : '暂无评分';
    [5, 4, 3, 2, 1].forEach(function (v) {
      var bar = document.querySelector('[data-wbar="' + v + '"]');
      var num = document.querySelector('[data-wdist="' + v + '"]');
      var c = st.dist[5 - v];
      if (bar) bar.style.width = (st.count ? Math.round((c / st.count) * 100) : 0) + '%';
      if (num) num.textContent = String(c);
    });
    var mineNow = document.getElementById('wMineNow');
    if (mineNow) mineNow.textContent = st.mine ? '：' + st.mine + ' 分' : '（点星星打分，1 到 5 分）';
    var stars = document.querySelectorAll('[data-w-star]');
    for (var i = 0; i < stars.length; i++) {
      stars[i].classList.toggle('is-on', Number(stars[i].getAttribute('data-w-star')) <= st.mine);
    }
    var favBtn = document.querySelector('[data-w-fav]');
    if (favBtn) {
      favBtn.classList.toggle('is-on', st.favs.mine);
      favBtn.setAttribute('aria-pressed', st.favs.mine ? 'true' : 'false');
      var fi = favBtn.querySelector('.we-btn-ico'); if (fi) fi.innerHTML = HEART_SVG;
      var fb = favBtn.querySelector('b'); if (fb) fb.textContent = st.favs.mine ? '已收藏' : '收藏';
    }
    var fn = document.getElementById('wFavCount'); if (fn) fn.textContent = String(st.favs.total);
    var likeBtn = document.querySelector('[data-w-like]');
    if (likeBtn) {
      likeBtn.classList.toggle('is-on', st.likes.mine);
      likeBtn.setAttribute('aria-pressed', st.likes.mine ? 'true' : 'false');
      var lb = likeBtn.querySelector('b'); if (lb) lb.textContent = st.likes.mine ? '已点赞' : '点赞';
    }
    var ln = document.getElementById('wLikeCount'); if (ln) ln.textContent = String(st.likes.total);
    var jn = document.getElementById('wCmtJump'); if (jn) jn.textContent = String(st.comments);
  }

  function render(scrollTop) {
  var id = currentId();
  var idx = -1;
  for (var i = 0; i < PROJECTS.length; i++) if (PROJECTS[i] && PROJECTS[i].id === id) { idx = i; break; }
  if (idx < 0) {
    var down = (Array.isArray(DATA.projects) ? DATA.projects : []).some(function (x) { return x && x.id === id; });
    if (down) {
      var downReason = '';
      try { if (S && S.moderation) downReason = S.moderation(id).reason || ''; } catch (e) {}
      app.innerHTML =
        '<div class="work-loading">' +
          '<h1>这个作品已下架</h1>' +
          '<p>它已被管理员隐藏，暂时不在展厅与项目档案中展示。可以回到展厅看看其他作品。</p>' +
          (downReason ? '<p class="work-off-reason">下架原因：' + esc(downReason) + '</p>' : '') +
          '<p><a class="btn btn-primary" href="gallery.html">返回展厅 <span aria-hidden="true">→</span></a></p>' +
        '</div>';
      document.title = '作品已下架 · LinkSeep Team';
      var cDown = document.getElementById('workCrumb');
      if (cDown) cDown.textContent = '作品已下架';
      if (scrollTop) window.scrollTo(0, 0);
      return;
    }
    notFound(id);
    document.title = '没有找到这个项目 · LinkSeep Team';
    var c = document.getElementById('workCrumb');
    if (c) c.textContent = '未找到项目';
    if (scrollTop) window.scrollTo(0, 0);
    return;
  }

  var p = PROJECTS[idx];
  /* 档案页浏览计数：同一页面会话内每件作品只计 1 次，避免反复切换 hash 刷高 */
  try {
    if (window.LSInteract && LSInteract.bumpView && !viewedInPage[p.id]) {
      viewedInPage[p.id] = true;
      LSInteract.bumpView(p.id);
    }
  } catch (eView) {}
  try {
    if (window.LSRanking && !viewedInPage[p.id + ':rk']) {
      viewedInPage[p.id + ':rk'] = true;
      window.LSRanking.record(p.id, 'view', { silent: true });
    }
  } catch (eView2) {}
  try { if (window.LSRecent) window.LSRecent.add({ id: p.id, title: p.title, cover: p.cover }); } catch (eRec) {}
  var total = PROJECTS.length;
  var num = pad2(idx + 1);
  var accent = /^#[0-9a-f]{3,8}$/i.test(p.accent || '') ? p.accent : '#4fd8ff';
  var rgb = /^\d{1,3},\d{1,3},\d{1,3}$/.test(p.rgb || '') ? p.rgb : '79,216,255';
  var prev = PROJECTS[(idx - 1 + total) % total];
  var next = PROJECTS[(idx + 1) % total];
  /* 章节编号按实际渲染出的章节顺次递增，避免缺少某一节时编号跳号 */
  var secNo = 0;
  function nextNo() { secNo += 1; return pad2(secNo); }

  document.title = p.title + ' · 项目档案 · LinkSeep Team';
  var crumb = document.getElementById('workCrumb');
  if (crumb) crumb.textContent = p.title || '项目档案';
  var metaDesc = document.querySelector('meta[name="description"]');
  if (metaDesc && p.summary) metaDesc.setAttribute('content', p.summary);

  var cover = safeImg(p.cover);
  var shots = (Array.isArray(p.shots) ? p.shots : []).filter(function (s) { return typeof s === 'string' && s !== p.cover; }).slice(0, 6);
  var tech = (Array.isArray(p.tech) ? p.tech : []).filter(Boolean);
  var tags = (Array.isArray(p.tags) ? p.tags : []).filter(Boolean);
  var process = Array.isArray(p.process) ? p.process.filter(function (s) { return s && (s.name || s.desc); }) : [];
  var results = Array.isArray(p.results) ? p.results.filter(function (r) { return r && (r.value || r.label); }) : [];
  var video = p.video || {};
  var demo = p.demo || {};
  var demoUrl = httpUrl(demo.url);
  var repoUrl = httpUrl(p.repo);
  var videoUrl = httpUrl(video.url);
  var workDl = null;
  try {
    if (window.LSRanking && typeof window.LSRanking.downloadsOf === 'function') {
      var workDlList = window.LSRanking.downloadsOf(p) || [];
      for (var wdi = 0; wdi < workDlList.length; wdi++) {
        if (workDlList[wdi] && workDlList[wdi].download) { workDl = workDlList[wdi]; break; }
      }
    }
  } catch (eDl) { workDl = null; }
  var vWebm = /^assets\/[a-z0-9_-]+\.webm$/i.test(video.src || '') ? video.src : '';
  var vMp4 = /^assets\/[a-z0-9_-]+\.(mp4|webm)$/i.test(video.srcMp4 || '') ? video.srcMp4 : '';
  /* 访客作品可携带源代码 {html, css, js}，空值不渲染对应标签 */
  var code = p.code && typeof p.code === 'object' ? p.code : null;
  var codeLangs = [];
  if (code && typeof code.html === 'string' && code.html) codeLangs.push({ id: 'html', label: 'HTML', text: code.html });
  if (code && typeof code.css === 'string' && code.css) codeLangs.push({ id: 'css', label: 'CSS', text: code.css });
  if (code && typeof code.js === 'string' && code.js) codeLangs.push({ id: 'js', label: 'JS', text: code.js });
  var filePkg = p.filePkg && p.filePkg.id ? p.filePkg : null;
  /* 云端托管项目（路线 B）：直接以独立预览地址加载，不占用访客本地内存 */
  var cloudDemo = (p.cloudDemo && typeof p.cloudDemo.url === 'string' && /^https?:\/\//i.test(p.cloudDemo.url)) ? p.cloudDemo : null;
  var hasLive = codeLangs.length > 0 || !!filePkg || !!cloudDemo;

  var metaRows = [];
  if (p.community) metaRows.push('<div><dt>作者</dt><dd>' + esc(p.author || '匿名创作者') + (p.authorRole ? ' · ' + esc(p.authorRole) : '') + '</dd></div>');
  if (p.role) metaRows.push('<div><dt>角色</dt><dd>' + esc(p.role) + '</dd></div>');
  if (p.year) metaRows.push('<div><dt>年份</dt><dd>' + esc(p.year) + '</dd></div>');
  if (p.duration) metaRows.push('<div><dt>周期</dt><dd>' + esc(p.duration) + '</dd></div>');
  if (p.team) metaRows.push('<div><dt>团队</dt><dd>' + esc(p.team) + '</dd></div>');
  if (p.status) metaRows.push('<div><dt>状态</dt><dd>' + esc(p.status) + '</dd></div>');
  if (tags.length) metaRows.push('<div><dt>关键词</dt><dd>' + tags.map(esc).join(' / ') + '</dd></div>');
  if (tech.length) metaRows.push('<div><dt>技术栈</dt><dd>' + tech.map(esc).join(' · ') + '</dd></div>');
  if (p.remixFrom && p.remixFrom.title) metaRows.push('<div><dt>作品来源</dt><dd>' + (p.remixFrom.id ? '<a href="work.html#' + encodeURIComponent(p.remixFrom.id) + '">改编自《' + esc(p.remixFrom.title) + '》</a>' : '改编自《' + esc(p.remixFrom.title) + '》') + '</dd></div>');

  var html = '';

  /* 头部 */
  html += '<div class="work-hero" style="--c:' + accent + ';--crgb:' + rgb + '">' +
    '<div class="work-cover-lg"><img src="' + esc(cover) + '" alt="《' + esc(p.title) + '》项目封面" width="960" height="1200"></div>' +
    '<div>' +
      '<p class="work-kicker"><span>Project ' + num + ' / ' + pad2(total) + '</span><span>' + esc(p.category || '') + '</span>' + (S && S.isFeatured(p.id) ? '<em>精选</em>' : '') + (p.community ? '<em>访客投稿</em>' : '') + '</p>' +
      '<h1 class="work-title">' + esc(p.title) + '</h1>' +
      (p.en ? '<p class="work-en" lang="en">' + esc(p.en) + '</p>' : '') +
      '<p class="work-summary">' + esc(p.summary || '') + '</p>' +
      '<dl class="work-meta-list">' + metaRows.join('') + '</dl>' +
      '<div class="btn-row">' +
        (demoUrl ? '<a class="btn btn-primary" href="' + esc(demoUrl) + '" target="_blank" rel="noopener noreferrer">打开在线 Demo <span aria-hidden="true">↗</span><span class="sr-only">（在新标签页中打开）</span></a>' : '') +
        (!demoUrl && hasLive ? '<button type="button" class="btn btn-primary" data-wc-open-live>立即在线体验 Demo <span aria-hidden="true">↓</span></button>' : '') +
        (workDl ? '<a class="btn btn-ghost work-dl-btn" href="' + esc(workDl.href) + '" data-work-dl="' + esc(p.id) + '"' + (workDl.server ? ' data-work-dl-server="1"' : ' download') + '>下载作品文件 <span aria-hidden="true">↓</span></a>' : '') +
        (repoUrl ? '<a class="btn btn-ghost" href="' + esc(repoUrl) + '" target="_blank" rel="noopener noreferrer">代码仓库 <span aria-hidden="true">↗</span><span class="sr-only">（在新标签页中打开）</span></a>' : '') +
        (codeLangs.length ? '<button type="button" class="btn btn-ghost" data-wc-jump>查看源代码</button>' : '') +
        (codeLangs.length ? '<button type="button" class="btn btn-ghost" data-wc-remix>复刻改编</button>' : '') +
        (p.community ? '<a class="btn btn-ghost" href="publish.html#edit=' + encodeURIComponent(p.id) + '">编辑这个作品</a>' : '') +
        '<button type="button" class="btn btn-ghost" data-wc-share>分享作品</button>' +
        '<a class="btn btn-ghost" href="gallery.html#' + num + '">在展厅中查看</a>' +
      '</div>' +
      (p.community ? '<p class="note" style="margin-top:18px">这是访客在本地版发布的投稿，作品信息与运行文件都可以在<a href="publish.html#edit=' + encodeURIComponent(p.id) + '">发布页编辑模式</a>里修改，作者也可前往<a href="my-publish.html">我的发布</a>查看完整作品数据。</p>' : '') +
    '</div>' +
  '</div>';
  if (hasLive) {
    html += '<section class="work-live" id="workLivePanel" aria-label="在线互动 Demo 预览">' +
      '<div class="work-live-head">' +
        '<div><h2>在线互动 Demo</h2><p>' + (cloudDemo ? '云端托管运行 · 独立在线地址，所有访客均可访问' + (cloudDemo.entry && cloudDemo.entry !== 'index.html' ? ' · 入口 <b>' + esc(cloudDemo.entry) + '</b>' : '') + (cloudDemo.count ? ' · 共 ' + cloudDemo.count + ' 个文件' : '') : (filePkg ? '作者上传的项目文件实时运行 · 入口 <b>' + esc(filePkg.entry) + '</b> · 共 ' + (filePkg.count || '') + ' 个文件' : '实时沙箱运行 · 点击画面里的按钮、滑杆直接体验')) + '</p></div>' +
        '<div class="work-live-tools">' +
          '<div class="work-live-dev" role="group" aria-label="预览宽度">' +
            '<button type="button" data-wl-device="desktop" class="is-on" aria-pressed="true">桌面</button>' +
            '<button type="button" data-wl-device="phone" aria-pressed="false">手机</button>' +
          '</div>' +
          '<button type="button" class="btn-sm" data-wl-reload>重新运行</button>' +
          '<button type="button" class="btn-sm" data-wl-modal>弹窗体验</button>' +
          (cloudDemo ? '<a class="btn btn-ghost btn-sm" href="' + esc(cloudDemo.url) + '" target="_blank" rel="noopener noreferrer">新窗口打开 <span aria-hidden="true">↗</span><span class="sr-only">（在新标签页中打开托管 Demo）</span></a>' : '') +
          (filePkg ? '<button type="button" class="btn btn-ghost btn-sm" data-wl-download>下载项目 ZIP</button>' : '') +
          (codeLangs.length ? '<button type="button" class="btn btn-primary btn-sm" data-wc-remix>一键复刻改编 →</button>' : '') +
        '</div>' +
      '</div>' +
      '<div class="work-live-stage" id="workLiveStage">' +
        '<iframe id="workLiveFrame" title="《' + esc(p.title) + '》在线互动 Demo" sandbox="allow-scripts" referrerpolicy="no-referrer" data-live-pid="' + esc(p.id) + '"></iframe>' +
      '</div>' +
      '<p class="work-live-tip">提示：' + (cloudDemo ? 'Demo 托管在独立预览地址，通过隔离沙箱 iframe 加载，不会读取你的本地数据；支持路由、代码分包与按需加载资源。' : '代码在隔离沙箱内运行，不会读取你的本地数据。' + (codeLangs.length ? '点「一键复刻改编」会把完整源码载入代码演练场，改完可以直接发布到展厅。' : '支持纯 HTML/CSS/JS 静态网页或构建后的 dist 产物直接运行。')) + '</p>' +
      (filePkg ? '<details class="work-file-tree"><summary>查看上传的项目文件清单</summary><ul id="workFileTreeList"><li>正在读取文件列表…</li></ul></details>' : '') +
    '</section>';
  }

  /* 评分与互动（本地社交层就绪时渲染） */
  if (S) {
    html += engageHtml(p);
    talkSort = 'new';
  }

  /* 背景 */
  if (p.background) {
    html += '<section class="work-section" aria-labelledby="ws-bg"><h2 id="ws-bg"><span class="sec-num" aria-hidden="true">' + nextNo() + '</span>背景</h2><p>' + esc(p.background) + '</p></section>';
  }

  /* 过程 */
  if (process.length) {
    html += '<section class="work-section" aria-labelledby="ws-process"><h2 id="ws-process"><span class="sec-num" aria-hidden="true">' + nextNo() + '</span>过程</h2>' +
      '<div class="work-process">' + process.map(function (s, k) {
        return '<article class="work-step"><span class="work-step-num" aria-hidden="true">' + pad2(k + 1) + '</span><h3>' + esc(s.name || '') + '</h3><p>' + esc(s.desc || '') + '</p></article>';
      }).join('') + '</div></section>';
  }

  /* 结果 */
  if (results.length || p.outcome) {
    html += '<section class="work-section" aria-labelledby="ws-result"><h2 id="ws-result"><span class="sec-num" aria-hidden="true">' + nextNo() + '</span>结果</h2>';
    if (results.length) {
      html += '<div class="work-stats">' + results.map(function (r) {
        return '<div class="work-stat"><b>' + esc(r.value || '') + '</b><span>' + esc(r.label || '') + '</span></div>';
      }).join('') + '</div>';
    }
    if (p.outcome) html += '<p>' + esc(p.outcome) + '</p>';
    html += '</section>';
  }

  /* 图集 */
  if (shots.length) {
    html += '<section class="work-section" aria-labelledby="ws-shots"><h2 id="ws-shots"><span class="sec-num" aria-hidden="true">' + nextNo() + '</span>图集</h2>' +
      '<div class="work-shots">' + shots.map(function (s, k) {
        return '<figure><img src="' + esc(safeImg(s)) + '" alt="《' + esc(p.title) + '》过程配图 ' + (k + 1) + '" loading="lazy" decoding="async" width="640" height="480"><figcaption>过程配图 ' + (k + 1) + '</figcaption></figure>';
      }).join('') + '</div></section>';
  }

  /* 短片 */
  var videoBlock = '';
  if (vWebm || vMp4) {
    videoBlock = '<div class="work-video"><video controls muted loop playsinline preload="metadata" poster="' + esc(cover) + '" aria-label="' + esc(video.title || (p.title + ' 过程短片')) + '">' +
      (vWebm ? '<source src="' + esc(vWebm) + '" type="video/webm">' : '') +
      (vMp4 ? '<source src="' + esc(vMp4) + '" type="video/' + (/\.webm$/i.test(vMp4) ? 'webm' : 'mp4') + '">' : '') +
      '你的浏览器不支持内嵌视频播放。</video></div>';
  } else if (videoUrl) {
    videoBlock = '<p><a class="btn btn-ghost" href="' + esc(videoUrl) + '" target="_blank" rel="noopener noreferrer">观看过程短片 <span aria-hidden="true">↗</span><span class="sr-only">（在新标签页中打开）</span></a></p>';
  }
  if (videoBlock) {
    html += '<section class="work-section" aria-labelledby="ws-video"><h2 id="ws-video"><span class="sec-num" aria-hidden="true">' + nextNo() + '</span>短片</h2>' +
      (video.title ? '<p>' + esc(video.title) + (video.duration ? ' · ' + esc(video.duration) : '') + '</p>' : '') + videoBlock + '</section>';
  }

  /* 源代码（访客作品填写了 HTML / CSS / JS 时才出现） */
  if (codeLangs.length) {
    var codeTabs = codeLangs.map(function (c, k) {
      return '<button type="button" class="wc-tab' + (k === 0 ? ' is-active' : '') + '" role="tab" id="wcTab-' + c.id + '"' +
        ' aria-selected="' + (k === 0 ? 'true' : 'false') + '" aria-controls="wcPanel-' + c.id + '" data-wc-tab="' + c.id + '"' +
        (k === 0 ? '' : ' tabindex="-1"') + '>' + esc(c.label) + '</button>';
    }).join('');
    var codePanels = codeLangs.map(function (c, k) {
      return '<div class="wc-panel" id="wcPanel-' + c.id + '" role="tabpanel" aria-labelledby="wcTab-' + c.id + '" data-wc-panel="' + c.id + '"' + (k === 0 ? '' : ' hidden') + '>' +
        '<figure class="codeblock">' +
          '<figcaption><span class="cb-lang">' + esc(c.id) + '</span>' +
          '<span class="cb-tools"><button type="button" class="copy-btn cb-run" data-wc-play>在演练场打开</button>' +
          '<button type="button" class="copy-btn" data-copy>复制代码</button></span></figcaption>' +
          '<pre tabindex="0"><code>' + esc(c.text) + '</code></pre>' +
        '</figure></div>';
    }).join('');
    html += '<section class="work-section work-code" aria-labelledby="ws-code">' +
      '<h2 id="ws-code"><span class="sec-num" aria-hidden="true">' + nextNo() + '</span>源代码</h2>' +
      '<p class="work-code-note">' + ((p.demo && p.demo.builtin) ? '下面是这件作品内置互动 Demo 的完整源代码（HTML / CSS / JS），可以按文件查看、复制，或一键复刻成你自己的版本。' : '这是作者随作品一起发布在本地浏览器里的源代码。可以按文件切换查看、复制，或点「在演练场打开」直接运行并继续修改。') +
      (p.community ? '你是作者？<a href="publish.html#edit=' + encodeURIComponent(p.id) + '">回到发布页修改源代码</a>，改完这里会同步更新。' : '') + '</p>' +
      '<div class="wc-tabs" role="tablist" aria-label="源代码文件">' + codeTabs + '</div>' +
      codePanels +
    '</section>';
  }

  /* 讨论（评论区） */
  if (S) {
    html += talkHtml(p, nextNo());
  }

  /* 相关作品推荐（独立于章节编号，不参与 .work-section 计数） */
  html += relatedHtml(p);

  /* 翻页 */
  html += '<nav class="pager" aria-label="相邻项目">' +
    '<a class="pager-prev" href="work.html#' + encodeURIComponent(prev.id) + '"><span class="pager-dir">← 上一个项目</span><b>' + esc(prev.title) + '</b></a>' +
    '<a class="pager-next" href="work.html#' + encodeURIComponent(next.id) + '"><span class="pager-dir">下一个项目 →</span><b>' + esc(next.title) + '</b></a>' +
  '</nav>' +
  '<p class="work-back"><a class="btn btn-ghost" href="gallery.html#' + num + '"><span aria-hidden="true">←</span> 回到沉浸式展厅</a></p>';

  app.innerHTML = html;
  if (hasLive) mountLiveSrcdoc(p);
  if (S) { paintEngage(p); renderTalk(p); }
  if (scrollTop) window.scrollTo(0, 0);
  }

  /* 同一页面内切换相邻项目（work.html#a → work.html#b）只触发 hashchange，需要重新渲染 */
  window.addEventListener('hashchange', function () {
    var d = document.getElementById('workLabDialog');
    if (d && d.open) { try { d.close(); } catch (e) {} }
    render(true);
  });

  function catTypeOf(p) { return String(p.category || '未分类').split(/[·•／/]/)[0].trim(); }
  function relatedHtml(p) {
    var tags = Array.isArray(p.tags) ? p.tags : [];
    var tech = Array.isArray(p.tech) ? p.tech : [];
    var type = catTypeOf(p);
    var scored = PROJECTS.map(function (x, i) {
      if (!x || x.id === p.id) return null;
      var score = 0;
      if (catTypeOf(x) === type) score += 6;
      var xt = Array.isArray(x.tags) ? x.tags : [], xc = Array.isArray(x.tech) ? x.tech : [];
      tags.forEach(function (t) { if (xt.indexOf(t) >= 0) score += 3; });
      tech.forEach(function (t) { if (xc.indexOf(t) >= 0) score += 2; });
      if (S && S.isFeatured && S.isFeatured(x.id)) score += 1;
      return { p: x, score: score, order: i };
    }).filter(Boolean);
    scored.sort(function (a, b) { return (b.score - a.score) || (a.order - b.order); });
    var pick = scored.slice(0, 4);
    if (!pick.length) return '';
    return '<section class="work-related" aria-labelledby="workRelatedTitle">' +
      '<div class="work-related-head"><h2 id="workRelatedTitle">相关作品推荐</h2><a class="textlink" href="gallery-more.html">浏览全部作品 <span aria-hidden="true">→</span></a></div>' +
      '<ul class="work-related-grid">' + pick.map(function (it) {
        var x = it.p;
        var who = x.community ? (x.author || '创作者') : 'LinkSeep Team';
        return '<li class="work-related-card"><a href="work.html#' + encodeURIComponent(x.id) + '">' +
          '<img src="' + esc(safeImg(x.cover)) + '" alt="" width="320" height="400" loading="lazy" decoding="async">' +
          '<div class="work-related-body"><b>' + esc(x.title || '未命名作品') + '</b><span>' + esc(catTypeOf(x)) + ' · ' + esc(who) + '</span></div>' +
        '</a></li>';
      }).join('') + '</ul>' +
    '</section>';
  }

  function shareWork(p) {
    if (!p) return;
    var base = (/^https?:$/.test(location.protocol)) ? (location.origin + location.pathname) : 'https://linkseep-cloud.onrender.com/work.html';
    var url = base + '#' + encodeURIComponent(p.id);
    var text = '推荐你看这个作品《' + (p.title || '') + '》' + (p.summary ? '：' + String(p.summary).slice(0, 60) : '');
    function legacy() {
      try {
        var ta = document.createElement('textarea');
        ta.value = text + '\n' + url;
        ta.setAttribute('readonly', '');
        ta.style.position = 'fixed'; ta.style.left = '-9999px';
        document.body.appendChild(ta); ta.select();
        var ok = document.execCommand('copy');
        document.body.removeChild(ta);
        return ok;
      } catch (e) { return false; }
    }
    function done(ok) {
      if (ok) {
        if (window.LSActivity && LSActivity.log) LSActivity.log('share', 'work:' + p.id);
        toast('作品分享链接已复制，可直接发给朋友');
      } else {
        toast('复制失败，可手动复制浏览器地址栏链接分享');
      }
    }
    if (navigator.clipboard && navigator.clipboard.writeText) {
      Promise.race([
        navigator.clipboard.writeText(text + '\n' + url).then(function () { return true; }, function () { return false; }),
        new Promise(function (r) { setTimeout(function () { r(false); }, 1200); })
      ]).then(function (ok) { done(ok ? true : legacy()); });
    } else done(legacy());
  }

  function missingPkgHtml(title) {
    return '<!doctype html><html lang="zh-CN"><head><meta charset="utf-8"></head><body style="margin:0;padding:32px;font-family:system-ui,\'Microsoft YaHei\',sans-serif;background:#0d1526;color:#dbe7ff;line-height:1.8">' +
      '<h2 style="margin:0 0 10px;font-size:19px;color:#7fe2ff">' + esc(title || '上传的项目文件') + '</h2>' +
      '<p style="margin:0;color:#aebdd8">当前浏览器本地没有找到这件作品的项目文件包。上传的文件只保存在上传时所用的浏览器中，不会自动同步到其他浏览器或设备；你可以查看下方项目介绍，或联系作者获取原始文件。</p></body></html>';
  }
  function mountLiveSrcdoc(p) {
    var f = document.getElementById('workLiveFrame');
    if (!f || !p) return;
    f.setAttribute('data-live-pid', p.id);
    /* 路线 B：云端托管项目直接用 iframe src 加载独立预览地址（跨设备可用，零本地内存） */
    if (p.cloudDemo && typeof p.cloudDemo.url === 'string' && /^https?:\/\//i.test(p.cloudDemo.url)) {
      f.removeAttribute('srcdoc');
      if (f.getAttribute('src') !== p.cloudDemo.url) f.src = p.cloudDemo.url;
      return;
    }
    f.removeAttribute('src');
    if (p.filePkg && p.filePkg.id) {
      if (!window.LSProjectFiles) { f.srcdoc = missingPkgHtml(p.title); return; }
      f.srcdoc = '<!doctype html><html lang="zh-CN"><body style="margin:0;padding:28px;font-family:sans-serif;background:#0d1526;color:#9fb3d8">正在加载上传的项目文件…</body></html>';
      window.LSProjectFiles.getPackage(p.filePkg.id).then(function (rec) {
        var curF = document.getElementById('workLiveFrame');
        if (!curF || curF.getAttribute('data-live-pid') !== p.id) return;
        if (!rec) { curF.srcdoc = missingPkgHtml(p.title); return; }
        curF.srcdoc = window.LSProjectFiles.buildSrcdoc(rec);
        var ul = document.getElementById('workFileTreeList');
        if (ul) ul.innerHTML = rec.files.map(function (x) { return '<li><code>' + esc(x.path) + '</code><span>' + esc(window.LSProjectFiles.formatSize(x.size)) + '</span></li>'; }).join('');
      });
      return;
    }
    if (p.code && window.LSWorkLabs) f.srcdoc = window.LSWorkLabs.buildSrcdoc(p.code);
  }

  /* 源代码：标签切换（含方向键）、在演练场打开、跳到源代码章节 */
  var WC_ORDER = ['html', 'css', 'js'];
  function switchWcTab(lang, focus) {
    if (WC_ORDER.indexOf(lang) < 0) return;
    var tabs = app.querySelectorAll('[data-wc-tab]');
    for (var i = 0; i < tabs.length; i++) {
      var t = tabs[i];
      var on = t.getAttribute('data-wc-tab') === lang;
      t.classList.toggle('is-active', on);
      t.setAttribute('aria-selected', on ? 'true' : 'false');
      t.tabIndex = on ? 0 : -1;
      if (on && focus) { try { t.focus(); } catch (e) {} }
    }
    var panels = app.querySelectorAll('[data-wc-panel]');
    for (var j = 0; j < panels.length; j++) {
      panels[j].hidden = panels[j].getAttribute('data-wc-panel') !== lang;
    }
  }
  function currentProject() {
    var id = currentId();
    for (var i = 0; i < PROJECTS.length; i++) if (PROJECTS[i] && PROJECTS[i].id === id) return PROJECTS[i];
    return null;
  }
  function openCodeInPlayground() {
    var p = currentProject();
    if (!p || !p.code) return;
    if (!window.LSPlayCode) { window.location.href = 'playground.html'; return; }
    window.location.href = 'playground.html#p=' + window.LSPlayCode.encode({
      html: p.code.html || '', css: p.code.css || '', js: p.code.js || ''
    });
  }
  app.addEventListener('click', function (e) {
    var t = e.target.closest ? e.target : null;
    var openLive = t && t.closest('[data-wc-open-live]');
    if (openLive) {
      var liveSec = document.getElementById('workLivePanel');
      if (liveSec) { try { liveSec.scrollIntoView({ behavior: 'smooth', block: 'start' }); } catch (err) { liveSec.scrollIntoView(); } }
      return;
    }
    var devBtn = t && t.closest('[data-wl-device]');
    if (devBtn) {
      var stage = document.getElementById('workLiveStage');
      var phone = devBtn.getAttribute('data-wl-device') === 'phone';
      if (stage) stage.classList.toggle('is-phone', phone);
      Array.prototype.forEach.call(app.querySelectorAll('[data-wl-device]'), function (b) {
        var on = (b.getAttribute('data-wl-device') === 'phone') === phone;
        b.classList.toggle('is-on', on);
        b.setAttribute('aria-pressed', on ? 'true' : 'false');
      });
      return;
    }
    if (t && t.closest('[data-wl-reload]')) { mountLiveSrcdoc(currentProject()); toast('已重新运行当前 Demo'); return; }
    if (t && t.closest('[data-wl-modal]')) {
      var curP = currentProject();
      if (curP && curP.cloudDemo && /^https?:\/\//i.test(curP.cloudDemo.url || '')) {
        window.open(curP.cloudDemo.url, '_blank', 'noopener');
        toast('已在新标签页打开云端托管 Demo');
      } else if (curP && curP.filePkg && window.LSProjectFiles) {
        window.LSProjectFiles.getPackage(curP.filePkg.id).then(function (rec) {
          if (rec) window.LSProjectFiles.openModal(curP.title, rec);
          else toast('当前浏览器没有找到这件作品的上传文件包');
        });
      } else if (window.LSWorkLabs) window.LSWorkLabs.openDemo(curP);
      return;
    }
    if (t && t.closest('[data-wl-download]')) {
      var dlP = currentProject();
      if (dlP && dlP.filePkg && window.LSProjectFiles) {
        window.LSProjectFiles.getPackage(dlP.filePkg.id).then(function (rec) {
          if (rec) { window.LSProjectFiles.downloadZip(rec, dlP.title); toast('已开始下载项目文件 ZIP'); }
          else toast('当前浏览器没有找到可下载的文件包');
        });
      }
      return;
    }
    var workDlBtn = t && t.closest('[data-work-dl]');
    if (workDlBtn) {
      if (window.LSRanking && !workDlBtn.hasAttribute('data-work-dl-server')) {
        try { window.LSRanking.record(workDlBtn.getAttribute('data-work-dl'), 'download', { silent: true }); } catch (eDl2) {}
      }
      return;
    }
    if (t && t.closest('[data-wc-remix]')) { if (window.LSWorkLabs) window.LSWorkLabs.remix(currentProject()); return; }
    if (t && t.closest('[data-wc-share]')) { shareWork(currentProject()); return; }
    var tab = e.target.closest ? e.target.closest('[data-wc-tab]') : null;
    if (tab) { switchWcTab(tab.getAttribute('data-wc-tab'), false); return; }
    if (e.target.closest && e.target.closest('[data-wc-play]')) { openCodeInPlayground(); return; }
    if (e.target.closest && e.target.closest('[data-wc-jump]')) {
      var sec = document.getElementById('ws-code');
      if (sec && sec.scrollIntoView) { try { sec.scrollIntoView({ behavior: 'smooth', block: 'start' }); } catch (err) { sec.scrollIntoView(); } }
    }
  });
  app.addEventListener('keydown', function (e) {
    var tab = e.target.closest ? e.target.closest('[data-wc-tab]') : null;
    if (!tab) return;
    var tabs = app.querySelectorAll('[data-wc-tab]');
    var avail = [];
    for (var i = 0; i < tabs.length; i++) avail.push(tabs[i].getAttribute('data-wc-tab'));
    var cur = avail.indexOf(tab.getAttribute('data-wc-tab'));
    if (cur < 0) return;
    var n = -1;
    if (e.key === 'ArrowRight' || e.key === 'ArrowDown') n = (cur + 1) % avail.length;
    else if (e.key === 'ArrowLeft' || e.key === 'ArrowUp') n = (cur - 1 + avail.length) % avail.length;
    else if (e.key === 'Home') n = 0;
    else if (e.key === 'End') n = avail.length - 1;
    if (n < 0) return;
    e.preventDefault();
    switchWcTab(avail[n], true);
  });

  /* 评分 / 收藏 / 点赞 / 评论：统一委托到 #workApp */
  app.addEventListener('click', function (e) {
    if (!S || !e.target.closest) return;
    var p = currentProject();
    if (!p) return;
    var t = e.target;
    var fav = t.closest('[data-w-fav]');
    if (fav) {
      var onFav = S.toggleFav(p.id);
      paintEngage(p);
      toast(onFav ? '已收藏《' + p.title + '》，可到「更多作品」页右侧「我的收藏」查看' : '已取消收藏');
      return;
    }
    var like = t.closest('[data-w-like]');
    if (like) {
      var onLike = S.toggleLike(p.id);
      paintEngage(p);
      toast(onLike ? '已给《' + p.title + '》点赞' : '已取消点赞');
      return;
    }
    var jump = t.closest('[data-w-talk-jump]');
    if (jump) {
      var talk = document.getElementById('ws-talk');
      if (talk && talk.scrollIntoView) {
        try { talk.scrollIntoView({ behavior: 'smooth', block: 'start' }); } catch (e1) { talk.scrollIntoView(); }
      }
      var ta = document.getElementById('wCmtText');
      if (ta) { try { ta.focus({ preventScroll: true }); } catch (e2) {} }
      return;
    }
    var sortBtn = t.closest('[data-w-sort]');
    if (sortBtn) {
      talkSort = sortBtn.getAttribute('data-w-sort') === 'hot' ? 'hot' : 'new';
      renderTalk(p);
      return;
    }
    var cmtLike = t.closest('[data-w-cmt-like]');
    if (cmtLike) {
      S.toggleCommentLike(p.id, cmtLike.getAttribute('data-w-cmt-like'));
      renderTalk(p);
      return;
    }
    var cmtDel = t.closest('[data-w-cmt-del]');
    if (cmtDel) {
      if (!window.confirm('删除你发表的这条评论？删除后无法恢复。')) return;
      S.removeOwnComment(p.id, cmtDel.getAttribute('data-w-cmt-del'));
      renderTalk(p); paintEngage(p);
      toast('评论已删除');
      return;
    }
  });
  app.addEventListener('change', function (e) {
    if (!S || !e.target || !e.target.matches) return;
    if (!e.target.matches('[data-w-rate]')) return;
    var p = currentProject();
    if (!p) return;
    var v = Number(e.target.value);
    var res = S.rate(p.id, v);
    if (!res.ok) return;
    paintEngage(p);
    toast('已给《' + p.title + '》打 ' + v + ' 分');
  });
  app.addEventListener('submit', function (e) {
    if (!S || !e.target || !e.target.closest) return;
    var form = e.target.closest('#wCmtForm');
    if (!form) return;
    e.preventDefault();
    var p = currentProject();
    if (!p) return;
    var nameEl = document.getElementById('wCmtName');
    var textEl = document.getElementById('wCmtText');
    var errEl = document.getElementById('wCmtErr');
    var res = S.addComment(p.id, { name: nameEl ? nameEl.value : '', text: textEl ? textEl.value : '' });
    if (!res.ok) {
      if (errEl) errEl.textContent = res.error;
      if (res.field === 'name' && nameEl) { try { nameEl.focus(); } catch (e1) {} }
      else if (textEl) { try { textEl.focus(); } catch (e2) {} }
      return;
    }
    if (errEl) errEl.textContent = '';
    if (nameEl) nameEl.value = S.myName();
    if (textEl) textEl.value = '';
    var count = document.getElementById('wCmtCount');
    if (count) count.textContent = '0 / ' + S.MAX_TEXT;
    talkSort = 'new';
    renderTalk(p); paintEngage(p);
    toast('评论已发布');
  });
  app.addEventListener('input', function (e) {
    if (!S || !e.target || e.target.id !== 'wCmtText') return;
    var count = document.getElementById('wCmtCount');
    if (count) count.textContent = e.target.value.length + ' / ' + S.MAX_TEXT;
    var errEl = document.getElementById('wCmtErr');
    if (errEl && errEl.textContent) errEl.textContent = '';
  });

  window.addEventListener('ls-fav-change', function () { var p = currentProject(); if (S && p) paintEngage(p); });
  window.addEventListener('ls-like-change', function () { var p = currentProject(); if (S && p) paintEngage(p); });
  window.addEventListener('ls-auth-change', function () {
    var p = currentProject();
    if (S && p) {
      paintEngage(p);
      var nameEl = document.getElementById('wCmtName');
      if (nameEl) nameEl.value = S.myName();
    }
  });

  /* 云端作品元数据异步到达后刷新项目列表；若当前链接指向刚同步到的云端作品（或首屏还没渲染出档案），立即重绘 */
  window.addEventListener('ls-cloud-works', function () {
    var all = (Array.isArray(DATA.projects) ? DATA.projects : []).filter(function (p) {
      return p && !(S && S.isHidden(p.id));
    });
    PROJECTS.length = 0;
    Array.prototype.push.apply(PROJECTS, all);
    var id = currentId();
    var hasCurrent = PROJECTS.some(function (p) { return p && p.id === id; });
    var alreadyRendered = !!app.querySelector('.work-hero');
    if (!alreadyRendered && hasCurrent) render(false);
  });

  render(false);
})();
