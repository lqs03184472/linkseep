/* =========================================================
   LinkSeep · 项目矩阵页交互（projects.html）
   ---------------------------------------------------------
   数据来源：window.LS_PROJECT_MATRIX（projects-more.js）
   功能：
     · 方向筛选（全部 / 前端框架 / Python / Dify 工作流 / 移动应用）
     · 项目详情弹层（背景、功能、步骤、结果、技术栈、在线体验、下载）
     · 深链：#<项目 id> 直接打开对应项目详情
   ========================================================= */
(function () {
  'use strict';

  var DATA = window.LS_PROJECT_MATRIX;
  if (!DATA || !Array.isArray(DATA.projects) || !DATA.projects.length) return;

  var projects = DATA.projects;
  var cats = Array.isArray(DATA.categories) ? DATA.categories : [];
  var byId = {};
  projects.forEach(function (p) { if (p && p.id) byId[p.id] = p; });

  var CAT_NOTE = {
    all: '全部项目：' + projects.length + ' 个，覆盖前端框架、Python、Dify 工作流与可安装到手机的应用。',
    frontend: '前端框架项目：Vue 3、React 18 与 Next.js 15，每个都附带可运行的在线 Demo 或静态预览与可下载源码包。',
    python: 'Python 项目：FastAPI 业务接口与 pandas 数据自动化，源码包内含可运行代码、示例数据与说明文档。',
    dify: 'Dify 工作流项目：知识库客服与内容合规审核，提供可在 Dify 控制台导入的 DSL 文件（.yml）。',
    mobile: '移动应用：可直接在手机浏览器打开、添加到主屏幕离线使用的 PWA，也支持下载单文件 HTML 或完整 ZIP。'
  };

  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c];
    });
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

  /* ---------- 一、方向筛选 ---------- */
  var chips = Array.prototype.slice.call(document.querySelectorAll('[data-pm-cat]'));
  var cardLis = Array.prototype.slice.call(document.querySelectorAll('[data-pm-card]'));
  var countEl = document.getElementById('pmCount');
  var noteEl = document.getElementById('pmFilterNote');
  var currentCat = 'all';

  function applyCat(cat, focus) {
    if (cat !== 'all' && !cats.some(function (c) { return c.id === cat; })) cat = 'all';
    currentCat = cat;
    var shown = 0;
    cardLis.forEach(function (li) {
      var on = cat === 'all' || li.getAttribute('data-cat') === cat;
      if (on) { li.removeAttribute('hidden'); shown++; } else { li.setAttribute('hidden', ''); }
    });
    chips.forEach(function (b) {
      var on = b.getAttribute('data-pm-cat') === cat;
      b.setAttribute('aria-pressed', on ? 'true' : 'false');
      if (on && focus) { try { b.focus(); } catch (e) {} }
    });
    if (countEl) countEl.textContent = cat === 'all' ? ('共 ' + projects.length + ' 个项目') : ('显示 ' + shown + ' / ' + projects.length + ' 个项目');
    if (noteEl) noteEl.textContent = CAT_NOTE[cat] || CAT_NOTE.all;
    try {
      var url = location.pathname + location.search + (cat === 'all' ? '' : '#cat-' + cat);
      if (history.replaceState) history.replaceState(null, '', url);
    } catch (e) {}
  }

  chips.forEach(function (b) {
    b.addEventListener('click', function () {
      applyCat(b.getAttribute('data-pm-cat') || 'all');
    });
  });

  /* ---------- 二、详情弹层 ---------- */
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
    return true;
  }

  function closeDetail() {
    if (!dlg) return;
    if (typeof dlg.close === 'function') dlg.close();
    else { dlg.removeAttribute('open'); document.documentElement.classList.remove('pm-dialog-open'); }
    if (lastTrigger && typeof lastTrigger.focus === 'function') { try { lastTrigger.focus(); } catch (e) {} }
  }

  document.addEventListener('click', function (e) {
    var op = e.target.closest ? e.target.closest('[data-pm-open]') : null;
    if (!op) return;
    var id = op.getAttribute('data-pm-open');
    if (openDetail(id, op)) e.preventDefault();
  });

  document.addEventListener('keydown', function (e) {
    if (e.key === 'Escape' && dlg && dlg.hasAttribute('open')) { /* dialog 原生处理 */ }
  });

  /* ---------- 三、初始化：支持 #<项目 id> 与 #cat-<方向> ---------- */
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

  initFromHash();

  /* 供测试与调试使用 */
  window.LSProjectsPage = {
    open: openDetail,
    close: closeDetail,
    filter: applyCat,
    current: function () { return currentCat; },
    dialog: function () { return dlg; }
  };
})();
