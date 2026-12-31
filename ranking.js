/* =========================================================
   LinkSeep · 全站作品目录与本周热度榜（window.LSRanking）
   ---------------------------------------------------------
   数据来源（统一目录）：
     · 团队作品   window.EXHIBITION.projects 中非 community 的作品（projects.js）
     · 多元项目   window.LS_PROJECT_MATRIX.projects（projects-more.js：Vue / React / Python / Dify / 手机 App）
     · 用户作品   window.EXHIBITION.projects 中 community 的作品（本机投稿 + 云端 /api/works 同步）
   统计维度：本周浏览 views / 点赞 likes / 收藏 favs / 下载 downloads
   热度分：收藏 × 4 + 点赞 × 3 + 下载 × 5 + 浏览 × 1（与服务端 server/lib/stats.js 一致）
   排序规则：每周一 00:00（UTC+8）清零重排；同分依次比较下载、浏览、点赞、收藏，最后按目录顺序
     · 前 10 名进入沉浸式展厅（gallery.html）；全部作品在项目页（projects.html）展示
   运行模式：
     · 云端模式（http/https 同源存在 /api/stats）：读写服务端周榜，跨设备共享
     · 本地模式（file:// 或纯静态托管）：读写 localStorage['linkseep.rank.v1']，同样按周清零
   ========================================================= */
(function () {
  'use strict';

  var WEIGHTS = { favs: 4, likes: 3, downloads: 5, views: 1 };
  var TOP_N = 10;
  var VKEY = 'linkseep.visitor.v1';
  var LKEY = 'linkseep.rank.v1';
  var TZ_OFFSET = 8 * 3600 * 1000;

  var EXHIBITION_SIZE = TOP_N;
  var STATS = {};           /* id -> { views, likes, favs, downloads, score } */
  var MODE = 'local';
  var SERVER_WEEK = null;
  var SERVER_ARCHIVE = [];
  var lastWeekKey = '';
  var refreshPromise = null;
  var started = false;

  /* ---------- 小工具 ---------- */
  function pad2(n) { return n < 10 ? '0' + n : String(n); }
  function lsGet(k) { try { return window.localStorage.getItem(k) || ''; } catch (e) { return ''; } }
  function lsSet(k, v) { try { window.localStorage.setItem(k, v); } catch (e) {} }
  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c];
    });
  }
  function isoWeekKeyOf(ms) {
    var loc = new Date(ms + TZ_OFFSET);
    var locDow = loc.getUTCDay();
    var locSinceMon = locDow === 0 ? 6 : locDow - 1;
    var d = new Date(Date.UTC(loc.getUTCFullYear(), loc.getUTCMonth(), loc.getUTCDate() - locSinceMon));
    var thu = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate() + 3));
    var isoYear = thu.getUTCFullYear();
    var jan4 = new Date(Date.UTC(isoYear, 0, 4));
    var jan4Day = (jan4.getUTCDay() + 6) % 7;
    var week1Mon = Date.UTC(isoYear, 0, 4 - jan4Day);
    var week = Math.round((Date.UTC(thu.getUTCFullYear(), thu.getUTCMonth(), thu.getUTCDate()) - week1Mon) / (7 * 86400000)) + 1;
    return isoYear + '-W' + pad2(week);
  }
  function weekInfo(date) {
    var now = date ? new Date(date).getTime() : Date.now();
    var local = new Date(now + TZ_OFFSET);
    var day = local.getUTCDay();
    var sinceMon = day === 0 ? 6 : day - 1;
    var mondayUtcMidnight = Date.UTC(local.getUTCFullYear(), local.getUTCMonth(), local.getUTCDate() - sinceMon);
    var startMs = mondayUtcMidnight - TZ_OFFSET;
    var endMs = startMs + 7 * 86400000;
    return { key: isoWeekKeyOf(startMs), start: startMs, end: endMs, nextAt: endMs };
  }
  function fmtDay(ms) {
    var d = new Date(ms + TZ_OFFSET);
    return (d.getUTCMonth() + 1) + '月' + d.getUTCDate() + '日';
  }
  function zero() { return { views: 0, likes: 0, favs: 0, downloads: 0, score: 0 }; }
  function scoreOf(s) {
    return (s.favs || 0) * WEIGHTS.favs + (s.likes || 0) * WEIGHTS.likes + (s.downloads || 0) * WEIGHTS.downloads + (s.views || 0) * WEIGHTS.views;
  }
  function normalizeCounts(raw) {
    var o = zero();
    if (!raw || typeof raw !== 'object') return o;
    o.views = Math.max(0, Math.floor(Number(raw.views) || 0));
    o.likes = Math.max(0, Math.floor(Number(raw.likes) || 0));
    o.favs = Math.max(0, Math.floor(Number(raw.favs) || 0));
    o.downloads = Math.max(0, Math.floor(Number(raw.downloads) || 0));
    o.score = scoreOf(o);
    return o;
  }
  function visitorId() {
    var v = lsGet(VKEY);
    if (!/^[a-z0-9_-]{8,40}$/i.test(v)) {
      v = 'v' + Date.now().toString(36) + Math.random().toString(36).slice(2, 10);
      lsSet(VKEY, v);
    }
    return v;
  }
  function apiBase() {
    try {
      if (window.LSCloud && typeof window.LSCloud.cfg === 'function') return String(window.LSCloud.cfg().apiBase || '').replace(/\/+$/, '');
    } catch (e) {}
    return '';
  }
  function canRemote() {
    if (typeof window.fetch !== 'function') return false;
    if (typeof window.location === 'undefined' || !/^https?:$/i.test(window.location.protocol)) return false;
    return true;
  }
  function fire(scope) {
    try {
      window.dispatchEvent(new CustomEvent('ls-ranking-change', { detail: { scope: scope || 'all', week: week().key, mode: MODE } }));
    } catch (e) {
      try {
        var ev = document.createEvent('CustomEvent');
        ev.initCustomEvent('ls-ranking-change', false, false, { scope: scope || 'all' });
        window.dispatchEvent(ev);
      } catch (e2) {}
    }
  }

  /* ---------- 统一目录 ---------- */
  var CAT_LABEL = {};
  function matrixCats() {
    var M = window.LS_PROJECT_MATRIX || {};
    var map = {};
    (M.categories || []).forEach(function (c) { if (c && c.id) map[c.id] = c.name || c.id; });
    CAT_LABEL = map;
    return map;
  }

  function copyFields(src) {
    var out = {};
    for (var k in src) if (Object.prototype.hasOwnProperty.call(src, k)) out[k] = src[k];
    return out;
  }

  function teamItem(p, order, kind) {
    var it = copyFields(p);
    it.rankKind = kind || 'team';
    it.order = order;
    it.cat = it.rankKind;
    it.origin = it.rankKind;
    it.kindLabel = it.rankKind === 'team' ? '团队作品' : '用户投稿';
    if (it.rankKind === 'team') {
      it.author = it.author || 'LinkSeep Team';
      it.originLabel = 'LinkSeep Team · 团队作品';
    } else {
      it.originLabel = '用户投稿 · ' + (p.author || '匿名创作者');
    }
    if (!Array.isArray(it.process)) it.process = [];
    if (!Array.isArray(it.results)) it.results = [];
    if (!it.demo || typeof it.demo !== 'object') it.demo = { label: '在线体验', cta: '查看作品', desc: '', url: '' };
    else it.demo = copyFields(it.demo);
    if (!it.demo.cta) it.demo.cta = it.demo.label || '查看作品';
    return it;
  }

  function matrixItem(p, order) {
    var cats = matrixCats();
    var catName = cats[p.cat] || '多元项目';
    var demo = p.demo || {};
    var kindText = { live: '真实应用', preview: '静态预览', mock: '交互演示' }[demo.kind] || '在线体验';
    var tags = [p.badge].concat(p.stack || []).filter(Boolean).slice(0, 5);
    var it = {
      id: p.id,
      rankKind: 'project',
      origin: 'project',
      kindLabel: '多元项目',
      order: order,
      cat: p.cat || '',
      category: catName,
      badge: p.badge || catName,
      title: p.title || '',
      en: p.en || '',
      year: p.year || '',
      role: p.role || '',
      duration: p.duration || '',
      tags: tags.length ? tags : ['项目'],
      accent: p.accent || '#7fe2ff',
      rgb: p.rgb || '127,226,255',
      cover: p.cover || ('assets/projects/' + p.id + '.webp'),
      summary: p.summary || '',
      background: p.background || '',
      outcome: p.outcome || '',
      features: p.features || [],
      stack: p.stack || [],
      steps: p.steps || [],
      process: (p.steps || []).map(function (s) { return { name: s.name || '', desc: s.desc || '' }; }),
      results: p.results || [],
      tech: p.stack || [],
      team: 'LinkSeep Team',
      status: p.badge || catName,
      author: 'LinkSeep Team',
      originLabel: 'LinkSeep Team · 多元项目',
      community: false,
      demo: {
        label: demo.label || '在线体验',
        cta: demo.label || '在线体验',
        device: demo.phone ? 'phone' : 'browser',
        url: demo.url || '',
        title: (demo.label || '在线体验') + ' · ' + (p.title || ''),
        desc: demo.desc || '',
        note: kindText,
        kind: demo.kind || 'live',
        phone: !!demo.phone,
        builtin: false
      },
      downloads: (p.downloads || []).slice(),
      project: p,
      createdAt: ''
    };
    return it;
  }

  function buildCatalog() {
    var out = [];
    var byId = {};
    var order = 0;
    var ex = (window.EXHIBITION && Array.isArray(window.EXHIBITION.projects)) ? window.EXHIBITION.projects : [];
    var hiddenOf = function (id) {
      try { return !!(window.LSSocial && typeof window.LSSocial.isHidden === 'function' && window.LSSocial.isHidden(id)); } catch (e) { return false; }
    };
    function push(it) {
      if (!it || !it.id || byId[it.id]) return;
      if (hiddenOf(it.id)) return;
      byId[it.id] = true;
      out.push(it);
    }
    /* 1) 团队作品（项目档案页里的 5 件） */
    ex.forEach(function (p) { if (p && p.id && !p.community) push(teamItem(p, order++, 'team')); });
    /* 2) 多元项目（Vue / React / Next / Python / Dify / 手机 App） */
    var M = window.LS_PROJECT_MATRIX || {};
    (M.projects || []).forEach(function (p) { if (p && p.id) push(matrixItem(p, order++)); });
    /* 3) 用户投稿（本机发布 + 云端同步的云端作品，新发布的在前） */
    var guests = ex.filter(function (p) { return p && p.id && p.community; });
    guests.sort(function (a, b) {
      var ta = String(a.createdAt || ''), tb = String(b.createdAt || '');
      if (ta !== tb) return tb.localeCompare(ta);
      return String(a.id).localeCompare(String(b.id));
    });
    guests.forEach(function (p) { push(teamItem(p, order++, 'guest')); });
    return out;
  }

  function ensureStats(id) {
    if (!STATS[id]) STATS[id] = zero();
    return STATS[id];
  }
  function attach(it) {
    var s = ensureStats(it.id);
    it.stats = s;
    it.score = s.score;
    return it;
  }
  function comparator(a, b) {
    var sa = a.stats, sb = b.stats;
    if (sb.score !== sa.score) return sb.score - sa.score;
    if (sb.downloads !== sa.downloads) return sb.downloads - sa.downloads;
    if (sb.views !== sa.views) return sb.views - sa.views;
    if (sb.likes !== sa.likes) return sb.likes - sa.likes;
    if (sb.favs !== sa.favs) return sb.favs - sa.favs;
    return a.order - b.order;
  }

  function catalog() {
    return buildCatalog().map(attach);
  }
  function itemById(id) {
    id = String(id || '');
    var list = buildCatalog();
    for (var i = 0; i < list.length; i++) if (list[i].id === id) return attach(list[i]);
    return null;
  }
  function rank(list) {
    var arr = (list || catalog()).map(function (it) { return it.stats ? it : attach(it); });
    arr.sort(comparator);
    for (var i = 0; i < arr.length; i++) arr[i].rank = i + 1;
    return arr;
  }
  function top(n) {
    return rank().slice(0, Math.max(0, n || TOP_N));
  }
  function exhibition() {
    return top(EXHIBITION_SIZE);
  }

  /* ---------- 本地周桶（离线模式 / 首次加载前的即时数据） ---------- */
  function readLocal() {
    var week = weekInfo().key;
    var raw = null;
    try { raw = JSON.parse(lsGet(LKEY) || 'null'); } catch (e) { raw = null; }
    if (!raw || typeof raw !== 'object' || raw.week !== week || !raw.items || typeof raw.items !== 'object') {
      return { v: 1, week: week, items: {} };
    }
    return raw;
  }
  function writeLocal(doc) {
    lsSet(LKEY, JSON.stringify(doc));
  }
  function loadLocalIntoStats() {
    var doc = readLocal();
    Object.keys(doc.items).forEach(function (id) {
      STATS[id] = normalizeCounts(doc.items[id]);
    });
  }
  function saveLocalItem(id, s) {
    var doc = readLocal();
    doc.items[id] = { views: s.views, likes: s.likes, favs: s.favs, downloads: s.downloads };
    writeLocal(doc);
  }

  /* ---------- 统计读取 / 刷新 ---------- */
  function week() {
    var info = weekInfo();
    return {
      key: SERVER_WEEK && SERVER_WEEK.key ? SERVER_WEEK.key : info.key,
      start: SERVER_WEEK && SERVER_WEEK.start ? new Date(SERVER_WEEK.start).getTime() : info.start,
      end: SERVER_WEEK && SERVER_WEEK.end ? new Date(SERVER_WEEK.end).getTime() : info.end,
      nextAt: SERVER_WEEK && SERVER_WEEK.nextAt ? SERVER_WEEK.nextAt : info.nextAt,
      label: info.key,
      range: fmtDay(SERVER_WEEK && SERVER_WEEK.start ? new Date(SERVER_WEEK.start).getTime() : info.start) + ' – ' + fmtDay((SERVER_WEEK && SERVER_WEEK.end ? new Date(SERVER_WEEK.end).getTime() : info.end) - 1),
      mode: MODE,
      weights: WEIGHTS,
      archive: MODE === 'remote' ? SERVER_ARCHIVE : []
    };
  }

  function applyRemoteDoc(d) {
    MODE = 'remote';
    SERVER_WEEK = { key: d.week, start: d.start, end: d.end, nextAt: d.nextAt };
    SERVER_ARCHIVE = Array.isArray(d.archive) ? d.archive : [];
    var items = d.items && typeof d.items === 'object' ? d.items : {};
    STATS = {};
    Object.keys(items).forEach(function (id) { STATS[id] = normalizeCounts(items[id]); });
    lastWeekKey = d.week || weekInfo().key;
  }
  function applyLocal() {
    MODE = 'local';
    SERVER_WEEK = null;
    SERVER_ARCHIVE = [];
    STATS = {};
    loadLocalIntoStats();
  }

  function refresh(force) {
    if (refreshPromise && !force) return refreshPromise;
    if (!canRemote()) {
      applyLocal();
      refreshPromise = Promise.resolve({ mode: MODE, week: week() });
      fire('refresh');
      return refreshPromise;
    }
    var url = apiBase() + '/api/stats';
    refreshPromise = fetch(url, { headers: { Accept: 'application/json' }, cache: 'no-store' })
      .then(function (r) { return r.ok ? r.json() : null; })
      .then(function (d) {
        if (d && d.ok && d.week) applyRemoteDoc(d);
        else applyLocal();
        fire('refresh');
        return { mode: MODE, week: week() };
      })
      .catch(function () {
        applyLocal();
        fire('refresh');
        return { mode: MODE, week: week() };
      });
    return refreshPromise;
  }

  /* ---------- 记录一次行为 ---------- */
  function applyDelta(s, type) {
    if (type === 'view') s.views++;
    else if (type === 'download') s.downloads++;
    else if (type === 'like') s.likes++;
    else if (type === 'unlike') s.likes = Math.max(0, s.likes - 1);
    else if (type === 'fav') s.favs++;
    else if (type === 'unfav') s.favs = Math.max(0, s.favs - 1);
    s.score = scoreOf(s);
    return s;
  }

  function record(id, type, opts) {
    opts = opts || {};
    id = String(id || '');
    if (!id) return Promise.resolve(null);
    if (!/^(view|like|unlike|fav|unfav|download)$/.test(type)) return Promise.resolve(null);
    var s = ensureStats(id);
    applyDelta(s, type);
    /* 本地模式：直接写入本周本地桶；在线模式：先乐观更新，再同步到服务端 */
    if (MODE !== 'remote') saveLocalItem(id, s);
    if (opts.silent !== true) fire('record:' + id);
    if (MODE === 'remote' && canRemote()) {
      return fetch(apiBase() + '/api/stats', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
        body: JSON.stringify({ id: id, type: type, visitor: visitorId() })
      }).then(function (r) { return r.ok ? r.json() : null; }).then(function (d) {
        if (d && d.ok && d.item) {
          STATS[id] = normalizeCounts(d.item);
          if (opts.silent !== true) fire('record-sync:' + id);
        }
        return d || { ok: true, local: true, item: s };
      }).catch(function () { return { ok: false, local: true, item: s }; });
    }
    return Promise.resolve({ ok: true, local: true, item: s });
  }

  /* ---------- 点赞 / 收藏（与本地互动层 LSInteract 同步） ---------- */
  function IT() { return window.LSInteract || null; }
  function liked(id) {
    var it = IT();
    return !!(it && typeof it.liked === 'function' && it.liked(id));
  }
  function faved(id) {
    var it = IT();
    return !!(it && typeof it.faved === 'function' && it.faved(id));
  }
  function toggleLike(id) {
    var it = IT();
    var on;
    if (it && typeof it.toggleLike === 'function') on = !!it.toggleLike(id);
    else on = !liked(id);
    record(id, on ? 'like' : 'unlike');
    return on;
  }
  function toggleFav(id) {
    var it = IT();
    var on;
    if (it && typeof it.toggleFav === 'function') on = !!it.toggleFav(id);
    else on = !faved(id);
    record(id, on ? 'fav' : 'unfav');
    return on;
  }

  /* ---------- 下载入口 ---------- */
  function dlType(href, download) {
    var s = String(download || href || '');
    if (/\.zip($|[?#])/i.test(s)) return 'ZIP';
    if (/\.ya?ml($|[?#])/i.test(s)) return 'YML';
    if (/\.html?($|[?#])/i.test(s)) return 'HTML';
    return '文件';
  }
  function downloadsOf(id) {
    var it = typeof id === 'object' && id ? id : itemById(id);
    if (!it) return [];
    var kind = it.rankKind || (it.community ? 'guest' : (it.project ? 'project' : (it.downloads ? 'project' : 'team')));
    var out = [];
    if (kind === 'project') {
      (it.downloads || []).forEach(function (d) {
        if (!d || !d.href) return;
        var isFile = !!(d.download || /^downloads\//.test(d.href));
        out.push({
          label: d.label || '下载文件',
          href: d.href,
          note: d.note || '',
          download: isFile || !!d.download,
          type: dlType(d.href, d.download),
          tracked: isFile
        });
      });
      return out;
    }
    if (kind === 'guest') {
      var hasCloud = !!(it.cloudDemo && it.cloudDemo.id);
      var code = it.code || {};
      var hasCode = !!(code.html || code.css || code.js);
      if ((hasCloud || hasCode) && canRemote()) {
        var v = '?v=' + encodeURIComponent(visitorId());
        var base = apiBase() + '/api/works/' + encodeURIComponent(it.id) + '/download';
        if (hasCloud) {
          out.push({ label: '下载作品文件包（ZIP）', href: base + v, note: '含全部上传文件 · 解压即可运行', download: true, type: 'ZIP', tracked: true, server: true });
        } else {
          out.push({ label: '下载源代码包（ZIP）', href: base + v, note: 'HTML / CSS / JS 打包，含使用说明', download: true, type: 'ZIP', tracked: true, server: true });
          out.push({ label: '下载单文件网页（HTML）', href: base + '?format=html&v=' + encodeURIComponent(visitorId()), note: '双击即可在浏览器打开', download: true, type: 'HTML', tracked: true, server: true });
        }
      }
      var demoUrl = (it.demo && it.demo.url) || '';
      if (/^https?:\/\//i.test(demoUrl)) {
        out.push({ label: '打开作者在线 Demo', href: demoUrl, note: '外部链接', download: false, type: '链接', tracked: false });
      }
      return out;
    }
    return out;
  }
  function downloadUrl(id) {
    var list = downloadsOf(id);
    for (var i = 0; i < list.length; i++) if (list[i].download) return list[i].href;
    return '';
  }

  /* ---------- 初始引导 ---------- */
  function start() {
    if (started) return;
    started = true;
    if (!canRemote()) {
      applyLocal();
      fire('refresh');
    } else {
      refresh();
    }
  }

  window.LSRanking = {
    WEIGHTS: WEIGHTS,
    TOP_N: TOP_N,
    weekInfo: weekInfo,
    catalog: catalog,
    item: itemById,
    rank: rank,
    top: top,
    exhibition: exhibition,
    stats: function (id) {
      var s = ensureStats(String(id || ''));
      return { views: s.views, likes: s.likes, favs: s.favs, downloads: s.downloads, score: s.score };
    },
    week: week,
    mode: function () { return MODE; },
    isRemote: function () { return MODE === 'remote'; },
    refresh: refresh,
    record: record,
    liked: liked,
    faved: faved,
    toggleLike: toggleLike,
    toggleFav: toggleFav,
    downloadsOf: downloadsOf,
    downloadUrl: downloadUrl,
    visitorId: visitorId,
    apiBase: apiBase,
    ready: function () {
      start();
      return refreshPromise || Promise.resolve({ mode: MODE, week: week() });
    }
  };

  /* 数据源变化时自动刷新目录：云端作品同步、本机发布变化、后台显隐变化 */
  ['ls-cloud-works', 'ls:projects-changed', 'ls-auth-change', 'ls-admin-change'].forEach(function (ev) {
    window.addEventListener(ev, function () { fire(ev); });
  });

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', start);
  } else {
    start();
  }
})();
