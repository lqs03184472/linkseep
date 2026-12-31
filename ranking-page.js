/* =========================================================
   LinkSeep · 本周热度榜页（gallery-hot.html）
   ---------------------------------------------------------
   · 数据来自 ranking.js → window.LSRanking（与项目页、展厅共用同一份周榜）
   · 展示全部参与排名的作品、本周周期、下次重排倒计时与往期归档
   · 前 10 名标注「本周在展」并给出直达展厅档案的链接
   ========================================================= */
(function () {
  'use strict';

  var root = document.getElementById('galleryHot');
  if (!root) return;
  var RK = window.LSRanking || null;
  if (!RK) return;

  function $(s, r) { return (r || document).querySelector(s); }
  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c];
    });
  }
  function pad2(n) { return n < 10 ? '0' + n : String(n); }

  function hrefOf(it) {
    if (it.rankKind === 'project') return 'projects.html#' + encodeURIComponent(it.id);
    return 'work.html#' + encodeURIComponent(it.id);
  }
  function kindLabel(it) {
    if (it.rankKind === 'project') return '多元项目';
    if (it.rankKind === 'team') return '团队作品';
    return '用户投稿';
  }
  function authorOf(it) {
    if (it.rankKind === 'project') return 'LinkSeep Team · 多元项目';
    if (it.rankKind === 'team') return 'LinkSeep Team · 团队作品';
    return '用户投稿 · ' + (it.author || '匿名创作者');
  }

  function render() {
    var week = RK.week();
    var list = RK.rank();
    var top = RK.exhibition();
    var topIds = {};
    top.forEach(function (it, i) { topIds[it.id] = i + 1; });

    var countEl = $('#gxHotCount'), maxEl = $('#gxHotMax'), topEl = $('#gxHotTop'), metaEl = $('#gxWeekMeta');
    var max = list.reduce(function (m, it) { return Math.max(m, (it.stats && it.stats.score) || 0); }, 0);
    if (countEl) countEl.textContent = pad2(list.length);
    if (maxEl) maxEl.textContent = String(max);
    if (topEl) topEl.textContent = list.length ? String(list[0].title || list[0].id) : '—';
    if (metaEl) {
      var diff = Math.max(0, (week.nextAt || Date.now()) - Date.now());
      var days = Math.floor(diff / 86400000);
      var hours = Math.floor((diff % 86400000) / 3600000);
      var mins = Math.floor((diff % 3600000) / 60000);
      var num = String(week.key || '').replace(/^\d{4}-W/, '');
      metaEl.textContent = '第 ' + num + ' 周 · ' + (week.range || '') + ' · ' +
        (week.mode === 'remote' ? '云端实时统计，跨设备共享' : '本机统计（未连接云端时仅记录当前浏览器）') +
        (diff > 0 ? ' · 距下次重排还有 ' + (days > 0 ? days + ' 天 ' : '') + hours + ' 小时 ' + mins + ' 分' : ' · 即将重新排序');
    }

    var loading = $('#gxHotLoading');
    if (loading && loading.parentNode) loading.parentNode.removeChild(loading);
    var listEl = $('#gxHotList');
    if (!list.length) {
      if (listEl) listEl.innerHTML = '<li class="gx-rank-empty">还没有可展示的作品。</li>';
      renderArchive(week);
      return;
    }
    if (listEl) {
      listEl.innerHTML = list.map(function (it, i) {
        var rank = i + 1;
        var st = it.stats || RK.stats(it.id);
        var pct = max > 0 ? Math.max(st.score > 0 ? 6 : 0, Math.round(st.score / max * 100)) : 0;
        var href = hrefOf(it);
        var topRank = topIds[it.id];
        var archiveHref = topRank ? 'gallery.html#' + pad2(topRank) + '-archive' : '';
        var tags = (it.tags || []).slice(0, 5).map(function (t) { return '<li>' + esc(t) + '</li>'; }).join('');
        return '<li class="gx-rank-item' + (rank <= 3 ? ' is-top' : '') + '" data-work-id="' + esc(it.id) + '" data-rank="' + rank + '" data-heat="' + st.score + '" data-score="' + st.score + '" data-kind="' + esc(it.rankKind) + '" style="--c:' + esc(it.accent || '#7fe2ff') + ';--crgb:' + esc(it.rgb || '127,226,255') + '">' +
          '<div class="gx-rank-no" aria-hidden="true"><span>' + pad2(rank) + '</span><small>' + (rank === 1 ? 'TOP' : (topRank ? 'LIVE' : 'RANK')) + '</small></div>' +
          '<a class="gx-rank-cover" href="' + esc(href) + '" tabindex="-1" aria-hidden="true">' +
            '<img src="' + esc(it.cover || 'assets/work-01.webp') + '" alt="" width="168" height="210" loading="' + (rank <= 2 ? 'eager' : 'lazy') + '" decoding="async">' +
          '</a>' +
          '<div class="gx-rank-main">' +
            '<div class="gx-rank-kicker">' +
              '<span class="gx-type">' + esc(kindLabel(it)) + '</span>' +
              '<span class="gx-sub">' + esc(it.category || '项目') + '</span>' +
              '<span class="gx-year">' + esc(it.year || '—') + '</span>' +
              (topRank ? '<span class="gx-live">本周在展 · 第 ' + topRank + ' 名</span>' : '') +
            '</div>' +
            '<h2 class="gx-rank-title"><a href="' + esc(href) + '">' + esc(it.title || '未命名作品') + '</a>' +
              (it.en ? '<span class="gx-rank-en" lang="en">' + esc(it.en) + '</span>' : '') +
            '</h2>' +
            '<p class="gx-author"><span class="gx-author-k">作者</span><b>' + esc(it.author || 'LinkSeep Team') + '</b><span class="gx-author-note">' + esc(authorOf(it)) + '</span></p>' +
            (it.summary ? '<p class="gx-rank-sum">' + esc(it.summary) + '</p>' : '') +
            (tags ? '<div class="gx-chiprow"><span class="gx-chip-k">标签</span><ul class="gx-chiplist">' + tags + '</ul></div>' : '') +
          '</div>' +
          '<div class="gx-rank-side">' +
            '<div class="gx-heat-wrap">' +
              '<p class="gx-heat"><b>' + st.score + '</b><span>热度</span></p>' +
              '<div class="gx-heat-bar" aria-hidden="true"><i style="width:' + pct + '%"></i></div>' +
            '</div>' +
            '<dl class="gx-metrics">' +
              '<div><dt>浏览</dt><dd>' + st.views + '</dd></div>' +
              '<div><dt>喜欢</dt><dd>' + st.likes + '</dd></div>' +
              '<div><dt>收藏</dt><dd>' + st.favs + '</dd></div>' +
              '<div><dt>下载</dt><dd>' + st.downloads + '</dd></div>' +
            '</dl>' +
            '<div class="gx-rank-acts">' +
              '<a class="gx-go" href="' + esc(href) + '">查看档案<span class="sr-only">：' + esc(it.title || '未命名作品') + '</span><span aria-hidden="true"> →</span></a>' +
              (archiveHref ? '<a class="gx-go2" href="' + esc(archiveHref) + '">展厅档案</a>' : '') +
            '</div>' +
          '</div>' +
        '</li>';
      }).join('');
    }
    document.documentElement.setAttribute('data-gx-hot', 'ready');
    renderArchive(week);
  }

  function renderArchive(week) {
    var ol = $('#gxArchiveList');
    if (!ol) return;
    var arch = (week && week.archive) || [];
    if (!arch.length) {
      ol.innerHTML = '<li class="gx-arch-empty">还没有往期归档。' +
        (week && week.mode === 'remote'
          ? '下一周一开始时，本周榜单会自动归档到这里。'
          : '当前为本机模式（未连接云端），往期归档在连接云端后可用。') +
        '</li>';
      return;
    }
    var map = {};
    RK.catalog().forEach(function (it) { map[it.id] = it; });
    ol.innerHTML = arch.map(function (a) {
      var ranked = Array.isArray(a.ranked) ? a.ranked : [];
      var items = ranked.slice(0, 10).map(function (r, i) {
        var it = map[r.id];
        var title = it ? (it.title || it.id) : r.id;
        var href = it ? hrefOf(it) : '';
        var cell = href ? '<a href="' + esc(href) + '">' + esc(title) + '</a>' : '<span>' + esc(title) + '</span>';
        return '<li><i>' + pad2(i + 1) + '</i>' + cell + '<b>' + (r.score || 0) + '</b></li>';
      }).join('');
      var range = '';
      if (a.start && a.end) {
        var s = new Date(a.start);
        var e = new Date(new Date(a.end).getTime() - 86400000);
        range = (s.getMonth() + 1) + '月' + s.getDate() + '日 – ' + (e.getMonth() + 1) + '月' + e.getDate() + '日';
      }
      return '<li class="gx-arch-week" data-week="' + esc(a.week || '') + '">' +
        '<div class="gx-arch-head"><b>' + esc(a.week || '往期') + '</b><span>' + esc(range) + '</span><em>TOP ' + ranked.length + '</em></div>' +
        (items ? '<ol class="gx-arch-rank">' + items + '</ol>' : '<p class="gx-arch-empty">该周没有记录。</p>') +
      '</li>';
    }).join('');
  }

  window.LSRankingPage = { render: render };
  window.addEventListener('ls-ranking-change', function (e) {
    var scope = e && e.detail ? String(e.detail.scope || '') : '';
    if (scope.indexOf('record:') === 0) return;
    render();
  });
  render();
  if (typeof RK.refresh === 'function') { try { RK.refresh(); } catch (e) {} }
})();
