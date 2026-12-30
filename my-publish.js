/* =========================================================
   LinkSeep Team · 我的发布（my-publish.html 独立作品数据中心）
   ---------------------------------------------------------
   · 展示当前浏览器发布的全部作品及其后台数据：
     浏览量、点赞量、收藏量、评论数、平均评分、是否平台精选、
     上架/下架状态（含下架原因）、发布时间 / 最近修改时间
   · 保留原有作品管理：查看档案、编辑信息与代码/文件、删除、
     导出 JSON、导入 JSON；上传文件包的作品支持在线运行与下载 ZIP
   ========================================================= */
(function () {
  'use strict';

  var COM = window.LSCommunity;
  var S = window.LSSocial;
  if (!COM) return;

  function $(sel, root) { return (root || document).querySelector(sel); }
  function pad2(n) { return n < 10 ? '0' + n : String(n); }
  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c];
    });
  }
  function toast(msg) { if (window.LSToast) window.LSToast(msg); }
  function fmtDate(iso) {
    var d = new Date(iso);
    if (isNaN(d.getTime())) return '';
    return d.getFullYear() + '-' + pad2(d.getMonth() + 1) + '-' + pad2(d.getDate());
  }
  function fmtTime(iso) {
    var d = new Date(iso);
    if (isNaN(d.getTime())) return '';
    return fmtDate(iso) + ' ' + pad2(d.getHours()) + ':' + pad2(d.getMinutes());
  }

  var state = { q: '', filter: 'all', sort: 'new', confirmDeleteId: '' };
  var listEl = $('#pmMineList');
  var overviewEl = $('#mpOverview');

  function metricsFor(p) {
    var id = p.id;
    var st = S ? S.stats(id) : null;
    var mod = S ? S.moderation(id) : { hidden: false, featured: false, reason: '' };
    return {
      views: st ? (st.views || 0) : (window.LSInteract ? LSInteract.views(id) : 0),
      likes: st ? st.likes.total : 0,
      favs: st ? st.favs.total : 0,
      comments: st ? st.comments : 0,
      commentsAll: st ? st.commentsAll : 0,
      avg: st ? st.avg : 0,
      ratingCount: st ? st.count : 0,
      featured: !!mod.featured,
      hidden: !!mod.hidden,
      reason: mod.reason || ''
    };
  }

  function renderOverview() {
    if (!overviewEl) return;
    var list = COM.list;
    var views = 0, likes = 0, favs = 0, featured = 0, hidden = 0, comments = 0, rSum = 0, rCnt = 0;
    list.forEach(function (p) {
      var m = metricsFor(p);
      views += m.views; likes += m.likes; favs += m.favs;
      if (m.featured) featured++;
      if (m.hidden) hidden++;
      comments += m.comments;
      if (m.ratingCount) { rSum += m.avg * m.ratingCount; rCnt += m.ratingCount; }
    });
    var avg = rCnt ? (rSum / rCnt).toFixed(1) : '—';
    overviewEl.innerHTML =
      '<div class="mp-ov-card"><span>已发布作品</span><b data-mp-ov="works">' + list.length + '</b><small>' + (hidden ? (hidden + ' 件已下架 · ') : '') + (list.length - hidden) + ' 件展出中</small></div>' +
      '<div class="mp-ov-card"><span>累计浏览量</span><b data-mp-ov="views">' + views + '</b><small>本机档案页与展厅访问</small></div>' +
      '<div class="mp-ov-card"><span>累计点赞量</span><b data-mp-ov="likes">' + likes + '</b><small>所有本机账号汇总</small></div>' +
      '<div class="mp-ov-card"><span>累计收藏量</span><b data-mp-ov="favs">' + favs + '</b><small>所有本机账号汇总</small></div>' +
      '<div class="mp-ov-card"><span>评论与平均评分</span><b data-mp-ov="rating">' + avg + '<i class="mp-ov-unit"> 分</i></b><small>' + comments + ' 条可见评论</small></div>' +
      '<div class="mp-ov-card is-gold"><span>获平台精选</span><b data-mp-ov="featured">' + featured + '</b><small>' + (featured ? '已被管理员推荐为精选作品' : '管理员在后台可设为精选') + '</small></div>';
  }

  function filteredList() {
    var q = String(state.q || '').trim().toLowerCase();
    var list = COM.list.slice().reverse().map(function (p) { return { p: p, m: metricsFor(p) }; });
    list = list.filter(function (item) {
      var p = item.p, m = item.m;
      if (state.filter === 'featured' && !m.featured) return false;
      if (state.filter === 'hidden' && !m.hidden) return false;
      if (state.filter === 'live' && m.hidden) return false;
      if (state.filter === 'file' && !p.filePkg && !(p.cloudDemo && p.cloudDemo.url)) return false;
      if (q) {
        var hay = (p.title + ' ' + p.category + ' ' + p.author + ' ' + (p.summary || '') + ' ' + (p.tags || []).join(' ')).toLowerCase();
        if (hay.indexOf(q) < 0) return false;
      }
      return true;
    });
    list.sort(function (a, b) {
      if (state.sort === 'views') return b.m.views - a.m.views;
      if (state.sort === 'favs') return b.m.favs - a.m.favs || b.m.likes - a.m.likes;
      if (state.sort === 'likes') return b.m.likes - a.m.likes || b.m.favs - a.m.favs;
      if (state.sort === 'rating') return b.m.avg - a.m.avg || b.m.ratingCount - a.m.ratingCount;
      return String(b.p.createdAt || '').localeCompare(String(a.p.createdAt || ''));
    });
    return list;
  }

  function cardHtml(item) {
    var p = item.p, m = item.m;
    var id = String(p.id);
    var href = 'work.html#' + encodeURIComponent(id);
    var confirming = state.confirmDeleteId === id;
    var hasCloud = !!(p.cloudDemo && /^https?:\/\//i.test(p.cloudDemo.url || ''));
    var kind = hasCloud ? '云端托管项目' : (p.filePkg ? '上传项目文件' : (p.code ? '在线源代码' : '图文展示'));
    var statusBadge = m.hidden
      ? '<span class="mp-badge is-off">已下架</span>'
      : (m.featured ? '<span class="mp-badge is-gold">平台精选作品</span>' : '<span class="mp-badge is-live">正常展出</span>');
    var featuredText = m.featured ? '是 · 已推荐' : '否';
    var rateText = m.ratingCount ? (m.avg.toFixed(1) + '<small> / 5（' + m.ratingCount + ' 人）</small>') : '—<small>（暂无评分）</small>';
    var canRun = !!(hasCloud || p.filePkg || (p.code && (p.code.html || p.code.css || p.code.js)));
    return '<article class="pm-mine-card mp-card' + (m.hidden ? ' is-off' : '') + '" data-id="' + esc(id) + '" data-featured="' + (m.featured ? '1' : '0') + '" data-hidden="' + (m.hidden ? '1' : '0') + '">' +
      '<div class="mp-card-top">' +
        '<a class="mp-card-cover" href="' + href + '" aria-label="查看《' + esc(p.title || '未命名作品') + '》作品档案"><img src="' + esc(p.cover) + '" alt="" loading="lazy" draggable="false"></a>' +
        '<div class="mp-card-info">' +
          '<div class="mp-badges">' + statusBadge + '<span class="mp-badge">' + esc(kind) + '</span><span class="mp-badge is-plain">' + esc(p.category || '个人项目') + '</span></div>' +
          '<h3 class="mp-card-title"><a href="' + href + '">' + esc(p.title) + '</a></h3>' +
          '<p class="pm-mine-meta">编号 ' + esc(id) + ' · ' + esc(p.year || '') + ' · ' + esc(p.author || '') + ' · 发布于 ' + fmtDate(p.createdAt) +
            (p.code ? ' · <i class="pm-mine-code">含源代码</i>' : (hasCloud ? ' · <i class="pm-mine-code">云端托管 · 全站访客可在线运行</i>' : (p.filePkg ? ' · <i class="pm-mine-code">含上传项目文件</i>' : ' · 未填源代码'))) +
            (p.updatedAt ? ' · 修改于 ' + fmtDate(p.updatedAt) : '') + '</p>' +
          '<p class="mp-sum">' + esc(p.summary || '（未填写项目摘要）') + '</p>' +
          (m.hidden && m.reason ? '<p class="mp-off-reason">下架原因：' + esc(m.reason) + '</p>' : '') +
        '</div>' +
      '</div>' +
      '<dl class="mp-stats" aria-label="' + esc(p.title) + ' 的后台数据">' +
        '<div class="mp-stat"><dt>浏览量</dt><dd data-mp-m="views">' + m.views + '</dd></div>' +
        '<div class="mp-stat"><dt>点赞量</dt><dd data-mp-m="likes">' + m.likes + '</dd></div>' +
        '<div class="mp-stat"><dt>收藏量</dt><dd data-mp-m="favs">' + m.favs + '</dd></div>' +
        '<div class="mp-stat"><dt>评论数</dt><dd data-mp-m="comments">' + m.comments + '</dd></div>' +
        '<div class="mp-stat is-rate"><dt>平均评分</dt><dd data-mp-m="rating">' + rateText + '</dd></div>' +
        '<div class="mp-stat' + (m.featured ? ' is-gold' : '') + '"><dt>平台精选</dt><dd data-mp-m="featured">' + featuredText + '</dd></div>' +
      '</dl>' +
      '<div class="pm-mine-actions">' +
        '<a class="pm-mini" href="' + href + '">查看档案</a>' +
        '<a class="pm-mini pm-mini-edit" data-pm-edit="' + esc(id) + '" href="publish.html#edit=' + encodeURIComponent(id) + '">' + (p.code ? '改信息 / 改代码' : ((hasCloud || p.filePkg) ? '编辑 / 换文件' : '编辑')) + '</a>' +
        (canRun ? '<button class="pm-mini" type="button" data-mp-preview="' + esc(id) + '">在线运行</button>' : '') +
        (hasCloud ? '<a class="pm-mini" href="' + esc(p.cloudDemo.url) + '" target="_blank" rel="noopener noreferrer">新窗口打开 ↗</a>' : '') +
        (p.filePkg ? '<button class="pm-mini" type="button" data-mp-dlzip="' + esc(id) + '">下载 ZIP</button>' : '') +
        (confirming
          ? '<span class="pm-confirm-text">确定删除？（不可恢复）</span><button class="pm-mini pm-mini-danger" type="button" data-pm-del-yes="' + esc(id) + '">确认删除</button><button class="pm-mini" type="button" data-pm-del-no>取消</button>'
          : '<button class="pm-mini pm-mini-danger" type="button" data-pm-del="' + esc(id) + '">删除</button>') +
      '</div>' +
    '</article>';
  }

  function render() {
    renderOverview();
    if (listEl) {
      var list = COM.list;
      var countEl = $('#pmMineCount');
      if (countEl) countEl.textContent = String(list.length);
      var filterCount = $('#mpFilterCount');
      var shown = filteredList();
      if (filterCount) filterCount.textContent = shown.length === list.length ? '' : ('当前筛选显示 ' + shown.length + ' 件');

      if (!list.length) {
        listEl.innerHTML =
          '<div class="pm-empty">' +
            '<span class="pm-empty-ico" aria-hidden="true">◇</span>' +
            '<b>还没有发布作品</b>' +
            '<p>直接上传项目文件，再填上封面、项目摘要和项目背景，就能在这里查看作品的后台数据。</p>' +
            '<a class="pm-btn-primary" href="publish.html">去发布第一件作品 <span aria-hidden="true">→</span></a>' +
          '</div>';
      } else if (!shown.length) {
        listEl.innerHTML =
          '<div class="pm-empty">' +
            '<span class="pm-empty-ico" aria-hidden="true">◇</span>' +
            '<b>没有符合当前筛选的作品</b>' +
            '<p>换个关键词或切换筛选条件看看。</p>' +
            '<button class="pm-btn-primary" type="button" id="mpClearFilter">清空筛选</button>' +
          '</div>';
      } else {
        listEl.innerHTML = shown.map(cardHtml).join('');
      }
    }
  }

  function findById(id) {
    for (var i = 0; i < COM.list.length; i++) if (COM.list[i].id === id) return COM.list[i];
    return null;
  }

  function runPreview(p) {
    if (p.cloudDemo && /^https?:\/\//i.test(p.cloudDemo.url || '')) {
      window.open(p.cloudDemo.url, '_blank', 'noopener');
      toast('已在新标签页打开云端托管 Demo');
      return;
    }
    if (p.filePkg && window.LSProjectFiles) {
      window.LSProjectFiles.getPackage(p.filePkg.id).then(function (rec) {
        if (rec) window.LSProjectFiles.openModal(p.title, rec);
        else toast('当前浏览器没有找到这件作品的上传文件包');
      });
      return;
    }
    if (window.LSWorkLabs && window.LSWorkLabs.openDemo(p)) return;
    toast('这件作品还没有可在线运行的文件或代码');
  }

  function exportJSON() {
    if (!COM.list.length) { toast('还没有可导出的作品'); return; }
    try {
      var blob = new Blob([COM.exportJSON()], { type: 'application/json' });
      var url = URL.createObjectURL(blob);
      var a = document.createElement('a');
      a.href = url;
      a.download = 'linkseep-works-' + new Date().toISOString().slice(0, 10) + '.json';
      document.body.appendChild(a);
      a.click();
      setTimeout(function () { URL.revokeObjectURL(url); a.remove(); }, 500);
      toast('已导出 ' + COM.list.length + ' 个作品的 JSON 备份（上传的原始文件包可单独下载 ZIP）');
    } catch (e) { toast('导出失败：' + (e.message || '浏览器不支持下载')); }
  }

  function importFile(file) {
    if (!file) return;
    var reader = new FileReader();
    reader.onload = function () {
      try {
        var res = COM.importJSON(String(reader.result || ''));
        render();
        toast(res.added.length ? '已导入 ' + res.added.length + ' 个作品' + (res.skipped ? '（跳过 ' + res.skipped + ' 条重复或无效记录）' : '') : '没有导入新的作品');
      } catch (err) { toast('导入失败：' + (err.message || '文件格式不正确')); }
      var fi = $('#pmImportFile');
      if (fi) fi.value = '';
    };
    reader.onerror = function () { toast('读取文件失败'); };
    reader.readAsText(file);
  }

  document.addEventListener('click', function (e) {
    var t = e.target;
    if (!t || !t.closest) return;
    if (t.closest('#mpRefresh')) { render(); toast('已刷新最新后台数据'); return; }
    if (t.closest('#mpClearFilter')) {
      state.q = ''; state.filter = 'all';
      var si = $('#mpSearch'), sf = $('#mpStatusFilter');
      if (si) si.value = '';
      if (sf) sf.value = 'all';
      render();
      return;
    }
    if (t.closest('#pmExport')) { exportJSON(); return; }
    if (t.closest('#pmImportBtn')) { var fi = $('#pmImportFile'); if (fi) fi.click(); return; }

    var pv = t.closest('[data-mp-preview]');
    if (pv) {
      var p1 = findById(pv.getAttribute('data-mp-preview'));
      if (p1) runPreview(p1);
      return;
    }
    var dz = t.closest('[data-mp-dlzip]');
    if (dz) {
      var p2 = findById(dz.getAttribute('data-mp-dlzip'));
      if (p2 && p2.filePkg && window.LSProjectFiles) {
        window.LSProjectFiles.getPackage(p2.filePkg.id).then(function (rec) {
          if (rec) { window.LSProjectFiles.downloadZip(rec, p2.title); toast('已开始下载项目 ZIP'); }
          else toast('当前浏览器没有找到可下载的文件包');
        });
      }
      return;
    }
    var delBtn = t.closest('[data-pm-del]');
    if (delBtn) {
      state.confirmDeleteId = delBtn.getAttribute('data-pm-del');
      render();
      return;
    }
    if (t.closest('[data-pm-del-no]')) {
      state.confirmDeleteId = '';
      render();
      return;
    }
    var delYes = t.closest('[data-pm-del-yes]');
    if (delYes) {
      var did = delYes.getAttribute('data-pm-del-yes');
      var prev = findById(did);
      var removed = COM.remove(did);
      if (removed) {
        if (S && S.forgetWork) S.forgetWork(did);
        if (removed.filePkg && removed.filePkg.id && window.LSProjectFiles) {
          var otherUse = COM.list.some(function (x) { return x && x.filePkg && x.filePkg.id === removed.filePkg.id; });
          if (!otherUse) window.LSProjectFiles.deletePackage(removed.filePkg.id);
        }
      }
      state.confirmDeleteId = '';
      render();
      if (removed) toast('已删除「' + removed.title + '」，展厅与搜索已同步更新');
      else toast('没有找到要删除的作品');
      void prev;
      return;
    }
  });

  var searchIn = $('#mpSearch');
  if (searchIn) searchIn.addEventListener('input', function () { state.q = this.value; render(); });
  var filterSel = $('#mpStatusFilter');
  if (filterSel) filterSel.addEventListener('change', function () { state.filter = this.value; render(); });
  var sortSel = $('#mpSort');
  if (sortSel) sortSel.addEventListener('change', function () { state.sort = this.value; render(); });

  var importIn = $('#pmImportFile');
  if (importIn) importIn.addEventListener('change', function () {
    if (importIn.files && importIn.files[0]) importFile(importIn.files[0]);
  });

  document.addEventListener('keydown', function (e) {
    if (e.key === 'Escape' && state.confirmDeleteId) { state.confirmDeleteId = ''; render(); }
  });

  var timer = null;
  function debounceRender() { clearTimeout(timer); timer = setTimeout(render, 80); }
  window.addEventListener('ls-fav-change', debounceRender);
  window.addEventListener('ls-like-change', debounceRender);
  window.addEventListener('ls-auth-change', debounceRender);
  window.addEventListener('storage', function (e) {
    if (!e.key || e.key === COM.KEY || e.key.indexOf('linkseep.social') === 0 || e.key.indexOf('linkseep.interact') === 0 || e.key.indexOf('linkseep.admin') === 0) debounceRender();
  });

  render();
  window.LSMyPublish = { render: render, metricsFor: metricsFor };
})();
