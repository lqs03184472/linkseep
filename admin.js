/* =========================================================
   LinkSeep Team · 管理后台（admin.html 专用脚本，本地管理模式）
   ---------------------------------------------------------
   · 口令保护：首次默认口令 linkseep-admin，登录后可在「设置」修改
     （口令以哈希保存在 localStorage['linkseep.admin.v1']，会话 2 小时）
   · 作品管理：查看全部团队作品与访客投稿的评分 / 点赞 / 收藏 / 评论，
     可设为精选、隐藏下架 / 恢复展示，或删除访客投稿
   · 客户管理：从作品作者、评论昵称、本机访客与手动登记汇总客户档案，
     可设为 VIP、写备注、禁用 / 恢复（禁用后不可发布作品与评论）
   · 评论管理：跨作品查看全部评论，可隐藏 / 恢复或删除
   · 操作日志 & 设置：记录管理动作，修改口令，导出管理配置 JSON
   · 管理状态写入 linkseep.admin.v1，前台页面通过 LSSocial 读取生效
   ========================================================= */
(function () {
  'use strict';

  var root = document.getElementById('admApp');
  if (!root) return;

  var S = window.LSSocial || null;
  var COM = window.LSCommunity || null;
  var DATA = window.EXHIBITION || {};
  var ADMIN_KEY = 'linkseep.admin.v1';
  var SESS_KEY = 'linkseep.admin.sess';
  var DEFAULT_PASS = 'linkseep-admin';
  var PASS_MIN = 6;
  var SESS_MS = 2 * 60 * 60 * 1000;
  var LOG_MAX = 80;
  var TABS = ['works', 'customers', 'comments', 'overview', 'users', 'log', 'settings'];
  var LOCK_KEY = 'linkseep.admin.lock';
  var MAX_FAILS = 5;
  var LOCK_MS = 60 * 1000;

  function $(id) { return document.getElementById(id); }
  function esc(v) {
    return String(v == null ? '' : v).replace(/[&<>"']/g, function (c) {
      return ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c];
    });
  }
  function pad2(n) { return n < 10 ? '0' + n : String(n); }
  function toast(msg) { if (window.LSToast) window.LSToast(msg); }
  function trimTo(v, max) { return String(v == null ? '' : v).replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, '').replace(/\s+/g, ' ').trim().slice(0, max); }
  function hash(s) {
    s = 'ls-admin:' + String(s == null ? '' : s);
    var h = 0x811c9dc5;
    for (var i = 0; i < s.length; i++) {
      h ^= s.charCodeAt(i);
      h = (h + ((h << 1) + (h << 4) + (h << 7) + (h << 8) + (h << 24))) >>> 0;
    }
    return ('0000000' + h.toString(16)).slice(-8) + '-' + s.length;
  }
  function fmtTime(iso) {
    var t = Date.parse(iso);
    if (!isFinite(t)) return '—';
    var d = new Date(t);
    return d.getFullYear() + '-' + pad2(d.getMonth() + 1) + '-' + pad2(d.getDate()) + ' ' + pad2(d.getHours()) + ':' + pad2(d.getMinutes());
  }
  function fmtShort(iso) {
    var t = Date.parse(iso);
    if (!isFinite(t)) return '—';
    var d = new Date(t);
    return pad2(d.getMonth() + 1) + '-' + pad2(d.getDate()) + ' ' + pad2(d.getHours()) + ':' + pad2(d.getMinutes());
  }
  function stamp() {
    var d = new Date();
    return d.getFullYear() + pad2(d.getMonth() + 1) + pad2(d.getDate()) + '-' + pad2(d.getHours()) + pad2(d.getMinutes());
  }

  /* ---------- 管理状态 ---------- */
  var st = { v: 1, pass: hash(DEFAULT_PASS), works: {}, customers: {}, log: [], updatedAt: '' };

  function loadState() {
    var raw = null;
    try { raw = JSON.parse(window.localStorage.getItem(ADMIN_KEY) || 'null'); } catch (e) { raw = null; }
    if (!raw || typeof raw !== 'object') return;
    if (typeof raw.pass === 'string' && raw.pass) st.pass = raw.pass;
    if (raw.works && typeof raw.works === 'object') {
      Object.keys(raw.works).forEach(function (id) {
        var w = raw.works[id];
        if (!w || typeof w !== 'object') return;
        st.works[id] = {
          hidden: !!w.hidden, featured: !!w.featured,
          reason: trimTo(w.reason || '', 60),
          hiddenAt: typeof w.hiddenAt === 'string' ? w.hiddenAt : ''
        };
      });
    }
    if (raw.customers && typeof raw.customers === 'object') {
      Object.keys(raw.customers).forEach(function (k) {
        var c = raw.customers[k];
        if (!c || typeof c !== 'object') return;
        st.customers[k] = {
          name: trimTo(c.name || k, 16),
          blocked: !!c.blocked,
          label: trimTo(c.label, 12),
          note: trimTo(c.note, 60),
          added: !!c.added,
          at: typeof c.at === 'string' ? c.at : ''
        };
      });
    }
    if (Array.isArray(raw.log)) {
      st.log = raw.log.filter(function (x) { return x && typeof x.text === 'string'; }).slice(0, LOG_MAX).map(function (x) {
        return { at: typeof x.at === 'string' ? x.at : '', text: trimTo(x.text, 120) };
      });
    }
    if (typeof raw.updatedAt === 'string') st.updatedAt = raw.updatedAt;
  }

  function saveState() {
    st.updatedAt = new Date().toISOString();
    try { window.localStorage.setItem(ADMIN_KEY, JSON.stringify(st)); return true; }
    catch (e) { toast('保存管理数据失败：浏览器本地存储不可用或已满'); return false; }
  }

  function addLog(text) {
    st.log.unshift({ at: new Date().toISOString(), text: trimTo(text, 120) });
    if (st.log.length > LOG_MAX) st.log.length = LOG_MAX;
  }

  function authed() {
    try {
      var s = JSON.parse(window.localStorage.getItem(SESS_KEY) || 'null');
      return !!(s && Number(s.until) > Date.now());
    } catch (e) { return false; }
  }
  function setSession() {
    try { window.localStorage.setItem(SESS_KEY, JSON.stringify({ until: Date.now() + SESS_MS })); } catch (e) {}
  }
  function clearSession() {
    try { window.localStorage.removeItem(SESS_KEY); } catch (e) {}
  }

  /* ---------- 数据整理 ---------- */
  function worksData() {
    var team = (Array.isArray(DATA.projects) ? DATA.projects : []).filter(function (p) { return p && !p.community; });
    var mine = COM && Array.isArray(COM.list) ? COM.list.slice() : [];
    return team.concat(mine);
  }
  function modOf(id) {
    if (S) return S.moderation(id);
    var w = st.works[id] || {};
    return { hidden: !!w.hidden, featured: !!w.featured, reason: w.reason || '' };
  }
  function curReason() {
    var el = $('admWorkReason');
    return (el && el.value) ? el.value : '内容不符合社区规范';
  }
  function allC() { return S ? S.allComments() : []; }
  function matchWork(p, q) {
    if (!q) return true;
    return [p.title, p.author || '', p.id, p.category || ''].join(' ').toLowerCase().indexOf(q) >= 0;
  }

  function roster() {
    var map = {};
    function ensure(name, key) {
      var k = String(key || name || '').trim().toLowerCase();
      if (!k) return null;
      if (!map[k]) {
        map[k] = { key: k, name: trimTo(name || key, 16), roles: {}, works: 0, comments: 0, blocked: false, label: '', note: '', lastAt: '', added: false, at: '' };
      }
      return map[k];
    }
    Object.keys(st.customers).forEach(function (k) {
      var c = st.customers[k];
      if (!c) return;
      var r = ensure(c.name || k, k);
      if (!r) return;
      r.name = c.name || r.name;
      r.blocked = !!c.blocked;
      r.label = c.label || '';
      r.note = c.note || '';
      r.added = !!c.added;
      r.at = c.at || '';
      if (c.at && String(c.at) > String(r.lastAt)) r.lastAt = c.at;
    });
    if (S) {
      var me = S.myName();
      if (me) {
        var r0 = ensure(me, me);
        if (r0) r0.roles.local = true;
      }
    }
    worksData().forEach(function (p) {
      if (!p.community || !p.author) return;
      var r = ensure(p.author, p.author);
      if (!r) return;
      r.roles.creator = true;
      r.works += 1;
      var t = p.updatedAt || p.createdAt || '';
      if (String(t) > String(r.lastAt)) r.lastAt = t;
    });
    if (S) {
      allC().forEach(function (c) {
        var r = ensure(c.name, c.name);
        if (!r) return;
        r.roles.commenter = true;
        r.comments += 1;
        if (String(c.at) > String(r.lastAt)) r.lastAt = c.at;
      });
    }
    if (window.LSAuth && window.LSAuth.listUsers) {
      window.LSAuth.listUsers().forEach(function (u) {
        var r = ensure(u.name || u.username, u.name || u.username);
        if (!r) return;
        r.roles.account = true;
        if (u.blocked) r.blocked = true;
        if (String(u.lastLoginAt || u.createdAt || '') > String(r.lastAt)) r.lastAt = u.lastLoginAt || u.createdAt || '';
      });
    }
    return Object.keys(map).map(function (k) { return map[k]; }).sort(function (a, b) {
      var av = (a.blocked ? 4 : 0) + (a.label === 'VIP' ? 2 : 0) + (a.added ? 1 : 0);
      var bv = (b.blocked ? 4 : 0) + (b.label === 'VIP' ? 2 : 0) + (b.added ? 1 : 0);
      if (bv !== av) return bv - av;
      return (b.works * 10 + b.comments) - (a.works * 10 + a.comments) || a.name.localeCompare(b.name, 'zh-Hans-CN');
    });
  }

  /* ---------- 视图状态 ---------- */
  var W = { q: '', f: 'all' };
  var C = { q: '', f: 'all' };
  var curTab = 'works';

  /* ---------- 顶部概览 ---------- */
  function paintStats() {
    var works = worksData();
    var hidden = 0;
    works.forEach(function (p) { if (modOf(p.id).hidden) hidden += 1; });
    var teamN = works.filter(function (p) { return !p.community; }).length;
    var guestN = works.length - teamN;
    var cust = roster();
    var blockedN = cust.filter(function (c) { return c.blocked; }).length;
    var cmts = allC();
    var hiddenC = cmts.filter(function (c) { return c.hidden; }).length;
    var rSum = 0, rCnt = 0, likes = 0, favs = 0;
    works.forEach(function (p) {
      if (!S) return;
      var s = S.stats(p.id);
      rSum += s.avg * s.count;
      rCnt += s.count;
      likes += s.likes.total;
      favs += s.favs.total;
    });
    var set = function (id, v) { var el = $(id); if (el) el.textContent = String(v); };
    set('admStWorks', works.length);
    set('admStWorksSub', '团队 ' + teamN + ' · 访客 ' + guestN + ' · 已隐藏 ' + hidden);
    set('admStCust', cust.length);
    set('admStCustSub', '已禁用 ' + blockedN);
    set('admStAvg', rCnt ? (Math.round((rSum / rCnt) * 10) / 10).toFixed(1) : '—');
    set('admStAvgSub', '共 ' + rCnt + ' 人评分');
    set('admStCmt', cmts.length);
    set('admStCmtSub', '已隐藏 ' + hiddenC);
    set('admStFav', favs);
    set('admStLike', likes);
  }

  /* ---------- 作品管理 ---------- */
  function renderWorks() {
    var list = $('admWorkList');
    if (!list) return;
    var all = worksData();
    var rows = all.filter(function (p) {
      var mod = modOf(p.id);
      if (W.f === 'team' && p.community) return false;
      if (W.f === 'guest' && !p.community) return false;
      if (W.f === 'featured' && !mod.featured) return false;
      if (W.f === 'hidden' && !mod.hidden) return false;
      if (W.f === 'online' && mod.hidden) return false;
      return matchWork(p, W.q);
    });
    var cnt = $('admWorkCount');
    if (cnt) cnt.textContent = '显示 ' + rows.length + ' / 共 ' + all.length + ' 件';
    if (!rows.length) {
      list.innerHTML = '<li class="adm-empty">没有符合条件的作品。试试清空搜索词，或把筛选切回「全部作品」。</li>';
      return;
    }
    list.innerHTML = rows.map(function (p) {
      var s = S ? S.stats(p.id) : null;
      var mod = modOf(p.id);
      var id = esc(p.id);
      var avg = s ? (s.count ? s.avg.toFixed(1) + ' 分（' + s.count + '）' : '暂无评分') : '—';
      return '<li class="adm-row' + (mod.hidden ? ' is-off' : '') + '" data-adm-work-row="' + id + '">' +
        '<div class="adm-row-head">' +
          '<p class="adm-row-title"><a href="work.html#' + encodeURIComponent(p.id) + '">' + esc(p.title || '未命名作品') + '</a></p>' +
          '<p class="adm-tags">' +
            (p.community ? '<span class="adm-tag is-guest">访客投稿</span>' : '<span class="adm-tag">团队作品</span>') +
            (mod.featured ? '<span class="adm-tag is-feature">已精选</span>' : '') +
            (mod.hidden ? '<span class="adm-tag is-off">已隐藏 · 前台不可见</span>' : '') +
          '</p>' +
        '</div>' +
        '<p class="adm-row-meta">编号 ' + id + ' · ' + (p.community ? '作者 ' + esc(p.author || '匿名创作者') : '团队自研') + ' · 分类 ' + esc(p.category || '—') + '</p>' +
        (mod.hidden && mod.reason ? '<p class="adm-row-reason">下架原因：' + esc(mod.reason) + '</p>' : '') +
        '<dl class="adm-nums">' +
          '<div><dt>评分</dt><dd>' + avg + '</dd></div>' +
          '<div><dt>点赞</dt><dd>' + (s ? s.likes.total : 0) + '</dd></div>' +
          '<div><dt>收藏</dt><dd>' + (s ? s.favs.total : 0) + '</dd></div>' +
          '<div><dt>评论</dt><dd>' + (s ? s.commentsAll : 0) + '</dd></div>' +
        '</dl>' +
        '<div class="adm-row-act">' +
          '<button type="button" class="adm-btn' + (mod.featured ? ' is-on' : '') + '" data-adm-work="feature" data-id="' + id + '" aria-pressed="' + (mod.featured ? 'true' : 'false') + '">' + (mod.featured ? '取消精选' : '设为精选') + '</button>' +
          '<button type="button" class="adm-btn' + (mod.hidden ? ' is-on' : '') + '" data-adm-work="hide" data-id="' + id + '" aria-pressed="' + (mod.hidden ? 'true' : 'false') + '">' + (mod.hidden ? '恢复展示' : '隐藏下架') + '</button>' +
          (p.community ? '<button type="button" class="adm-btn is-danger" data-adm-work="del" data-id="' + id + '">删除作品</button>' : '') +
        '</div>' +
      '</li>';
    }).join('');
  }

  /* ---------- 客户管理 ---------- */
  function renderCustomers() {
    var list = $('admCustList');
    if (!list) return;
    var all = roster();
    var key = C.q;
    var rows = all.filter(function (r) {
      if (C.f === 'blocked' && !r.blocked) return false;
      if (C.f === 'vip' && r.label !== 'VIP') return false;
      if (C.f === 'creator' && !r.roles.creator) return false;
      if (C.f === 'commenter' && !r.roles.commenter) return false;
      if (key && [r.name, r.label, r.note].join(' ').toLowerCase().indexOf(key) < 0) return false;
      return true;
    });
    var cnt = $('admCustCount');
    if (cnt) cnt.textContent = '显示 ' + rows.length + ' / 共 ' + all.length + ' 位';
    if (!rows.length) {
      list.innerHTML = '<li class="adm-empty">没有符合条件的客户。可以点上方「登记客户」手动新增，或清空搜索条件。</li>';
      return;
    }
    list.innerHTML = rows.map(function (r) {
      var roles = [];
      if (r.roles.account) roles.push('注册账号');
      if (r.roles.creator) roles.push('创作者');
      if (r.roles.commenter) roles.push('评论用户');
      if (r.roles.local) roles.push('本机访客');
      if (r.added) roles.push('手动登记');
      if (!roles.length) roles.push('客户');
      return '<li class="adm-row adm-cust' + (r.blocked ? ' is-off' : '') + '" data-adm-cust-row="' + esc(r.key) + '">' +
        '<span class="adm-av" aria-hidden="true">' + esc(String(r.name || '客').slice(0, 1)) + '</span>' +
        '<div class="adm-cust-main">' +
          '<p class="adm-row-title"><b>' + esc(r.name) + '</b>' +
            '<span class="adm-tags">' +
              roles.map(function (x) { return '<span class="adm-tag">' + x + '</span>'; }).join('') +
              (r.label === 'VIP' ? '<span class="adm-tag is-feature">VIP</span>' : '') +
              (r.blocked ? '<span class="adm-tag is-off">已禁用</span>' : '') +
            '</span>' +
          '</p>' +
          '<p class="adm-row-meta">作品 ' + r.works + ' 件 · 评论 ' + r.comments + ' 条 · 最近活跃 ' + (r.lastAt ? fmtTime(r.lastAt) : '—') + '</p>' +
          '<p class="adm-row-note">' + (r.note ? '备注：' + esc(r.note) : '备注：暂无') + '</p>' +
        '</div>' +
        '<div class="adm-row-act">' +
          '<button type="button" class="adm-btn' + (r.label === 'VIP' ? ' is-on' : '') + '" data-adm-cust="vip" data-key="' + esc(r.key) + '" aria-pressed="' + (r.label === 'VIP' ? 'true' : 'false') + '">' + (r.label === 'VIP' ? '取消 VIP' : '设为 VIP') + '</button>' +
          '<button type="button" class="adm-btn" data-adm-cust="note" data-key="' + esc(r.key) + '">编辑备注</button>' +
          '<button type="button" class="adm-btn' + (r.blocked ? ' is-on' : ' is-danger') + '" data-adm-cust="block" data-key="' + esc(r.key) + '" aria-pressed="' + (r.blocked ? 'true' : 'false') + '">' + (r.blocked ? '解除禁用' : '禁用客户') + '</button>' +
        '</div>' +
      '</li>';
    }).join('');
  }

  /* ---------- 评论管理 ---------- */
  function renderComments() {
    var list = $('admCmtList');
    if (!list) return;
    var all = allC();
    var rows = all.filter(function (c) {
      if (C.f === 'visible' && c.hidden) return false;
      if (C.f === 'hidden' && !c.hidden) return false;
      if (C.f === 'local' && !c.mine) return false;
      if (C.f === 'seed' && !c.seed) return false;
      return true;
    });
    var cnt = $('admCmtCount');
    if (cnt) cnt.textContent = '显示 ' + rows.length + ' / 共 ' + all.length + ' 条';
    if (!rows.length) {
      list.innerHTML = '<li class="adm-empty">还没有符合条件的评论。用户在作品档案页发表评论后会出现在这里。</li>';
      return;
    }
    list.innerHTML = rows.map(function (c) {
      var wid = esc(c.workId);
      var cid = esc(c.id);
      return '<li class="adm-row adm-cmt' + (c.hidden ? ' is-off' : '') + '" data-adm-cmt-row="' + cid + '">' +
        '<div class="adm-row-head">' +
          '<p class="adm-row-title"><b>' + esc(c.name) + '</b>' +
            '<span class="adm-tags">' +
              (c.mine ? '<span class="adm-tag">本机发表</span>' : '') +
              (c.seed ? '<span class="adm-tag">预置评论</span>' : '') +
              (c.hidden ? '<span class="adm-tag is-off">已隐藏</span>' : '') +
            '</span>' +
          '</p>' +
          '<p class="adm-row-meta">评论于《<a href="work.html#' + encodeURIComponent(c.workId) + '">' + esc(c.workTitle) + '</a>》· ' + fmtTime(c.at) + ' · 赞 ' + c.likes + '</p>' +
        '</div>' +
        '<p class="adm-cmt-text">' + esc(c.text) + '</p>' +
        '<div class="adm-row-act">' +
          '<button type="button" class="adm-btn' + (c.hidden ? ' is-on' : '') + '" data-adm-cmt="hide" data-w="' + wid + '" data-c="' + cid + '" aria-pressed="' + (c.hidden ? 'true' : 'false') + '">' + (c.hidden ? '恢复展示' : '隐藏评论') + '</button>' +
          '<button type="button" class="adm-btn is-danger" data-adm-cmt="del" data-w="' + wid + '" data-c="' + cid + '">删除评论</button>' +
        '</div>' +
      '</li>';
    }).join('');
  }

  /* ---------- 操作日志 ---------- */
  function renderLog() {
    var list = $('admLogList');
    if (!list) return;
    if (!st.log.length) {
      list.innerHTML = '<li class="adm-empty">暂无操作记录。登录、精选、隐藏、禁用客户、删除评论等动作都会记录在这里。</li>';
      return;
    }
    list.innerHTML = st.log.map(function (x) {
      return '<li><time datetime="' + esc(x.at) + '">' + esc(fmtShort(x.at)) + '</time><span>' + esc(x.text) + '</span></li>';
    }).join('');
  }

  function fmtDateShort(iso) {
    var t = Date.parse(iso);
    if (!isFinite(t)) return '—';
    return fmtTime(iso);
  }
  function todayKey() {
    var d = new Date();
    return d.getFullYear() + '-' + pad2(d.getMonth() + 1) + '-' + pad2(d.getDate());
  }

  /* ---------- 网站总览 ---------- */
  function renderOverview() {
    var box = $('admOvCards');
    if (!box) return;
    var users = (window.LSAuth && window.LSAuth.listUsers) ? window.LSAuth.listUsers() : [];
    var today = todayKey();
    var newToday = users.filter(function (u) { return String(u.createdAt || '').slice(0, 10) === today; }).length;
    var works = worksData();
    var online = 0, hidden = 0, guestN = 0;
    works.forEach(function (p) {
      if (modOf(p.id).hidden) hidden += 1; else online += 1;
      if (p.community) guestN += 1;
    });
    var viewsSum = 0;
    try { if (window.LSInteract && window.LSInteract.data) { var v = window.LSInteract.data().views || {}; Object.keys(v).forEach(function (k) { viewsSum += Number(v[k]) || 0; }); } } catch (e) {}
    var cmts = allC();
    var card = function (label, val, sub) {
      return '<div class="adm-ov-card"><span>' + label + '</span><b>' + val + '</b><small>' + sub + '</small></div>';
    };
    box.innerHTML =
      card('注册用户', users.length, '今日新增 ' + newToday + ' 个 · 本机注册') +
      card('作品上架情况', online + ' / ' + works.length, '已下架 ' + hidden + ' 件 · 访客投稿 ' + guestN + ' 件') +
      card('累计评论', cmts.length, '展示中 ' + cmts.filter(function (c) { return !c.hidden; }).length + ' 条') +
      card('本机浏览量', viewsSum, '当前浏览器累计打开档案次数');

    var list = $('admOvWorks');
    if (list) {
      var sorted = works.slice().sort(function (a, b) {
        var at = String(a.createdAt || a.year || ''), bt = String(b.createdAt || b.year || '');
        if (at !== bt) return bt.localeCompare(at);
        return (a.community ? 0 : 1) - (b.community ? 0 : 1);
      });
      var guestRows = sorted.filter(function (p) { return p.community; });
      var teamRows = sorted.filter(function (p) { return !p.community; }).slice(0, 3);
      var pick = guestRows.concat(teamRows).slice(0, 10);
      list.innerHTML = pick.length ? pick.map(function (p) {
        var mod = modOf(p.id);
        var s = S ? S.stats(p.id) : null;
        return '<li class="adm-row adm-ov-work' + (mod.hidden ? ' is-off' : '') + '" data-ov-row="' + esc(p.id) + '">' +
          '<div class="adm-ov-work-main">' +
            '<p class="adm-row-title"><a href="work.html#' + encodeURIComponent(p.id) + '">' + esc(p.title || '未命名作品') + '</a>' +
              '<span class="adm-tag ' + (mod.hidden ? 'is-off' : 'is-ok') + '">' + (mod.hidden ? '已下架' : '展示中') + '</span>' +
              (p.community ? '<span class="adm-tag is-guest">访客投稿</span>' : '<span class="adm-tag">团队作品</span>') +
            '</p>' +
            '<p class="adm-row-meta">作者 ' + esc(p.community ? (p.author || '匿名') : 'LinkSeep Team') + ' · 发布 ' + fmtDateShort(p.createdAt || '') + ' · 评分 ' + (s && s.count ? s.avg.toFixed(1) : '—') + ' · 评论 ' + (s ? s.commentsAll : 0) + '</p>' +
            (mod.hidden && mod.reason ? '<p class="adm-row-reason">下架原因：' + esc(mod.reason) + '</p>' : '') +
          '</div>' +
          '<div class="adm-row-act">' +
            '<button type="button" class="btn ' + (mod.hidden ? 'btn-ghost' : 'btn-primary') + ' btn-sm" data-ov-hide="' + esc(p.id) + '">' + (mod.hidden ? '恢复上架' : '下架此作品') + '</button>' +
          '</div>' +
        '</li>';
      }).join('') : '<li class="adm-empty">暂无作品。</li>';
    }

    var topEl = $('admOvTop');
    if (topEl) {
      var ranked = works.map(function (p) {
        var st = S ? S.stats(p.id) : null;
        var heat = st ? st.likes.total + st.favs.total + st.comments * 3 + st.count * 2 : 0;
        return { p: p, st: st, heat: heat };
      }).sort(function (a, b) { return b.heat - a.heat; }).slice(0, 5);
      topEl.innerHTML = ranked.map(function (r, i) {
        return '<li><span class="adm-ov-rk">' + (i + 1) + '</span><a href="work.html#' + encodeURIComponent(r.p.id) + '">' + esc(r.p.title) + '</a><span class="adm-ov-heat">热度 ' + r.heat + '</span></li>';
      }).join('');
    }
    var logEl = $('admOvLog');
    if (logEl) {
      logEl.innerHTML = st.log.slice(0, 5).map(function (x) {
        return '<li><time datetime="' + esc(x.at) + '">' + esc(fmtShort(x.at)) + '</time><span>' + esc(x.text) + '</span></li>';
      }).join('') || '<li><span>暂无操作记录</span></li>';
    }
  }

  /* ---------- 注册用户管理 ---------- */
  var U = { q: '', f: 'all' };
  function renderUsers() {
    var list = $('admUserList');
    if (!list) return;
    var users = (window.LSAuth && window.LSAuth.listUsers) ? window.LSAuth.listUsers() : [];
    var rows = users.filter(function (u) {
      if (U.f === 'active' && u.blocked) return false;
      if (U.f === 'blocked' && !u.blocked) return false;
      if (U.q && (u.username + ' ' + u.name + ' ' + (u.email || '')).toLowerCase().indexOf(U.q) < 0) return false;
      return true;
    });
    var cnt = $('admUserCount');
    if (cnt) cnt.textContent = '显示 ' + rows.length + ' / 共 ' + users.length + ' 个注册账号';
    if (!rows.length) {
      list.innerHTML = '<li class="adm-empty">' + (users.length ? '没有符合条件的注册账号。' : '还没有用户注册账号。用户可以在任意页面右上角点击「登录 / 注册」创建账号。') + '</li>';
      return;
    }
    list.innerHTML = rows.map(function (u) {
      return '<li class="adm-row adm-cust' + (u.blocked ? ' is-off' : '') + '" data-adm-user-row="' + esc(u.key) + '">' +
        '<span class="adm-av" aria-hidden="true">' + esc(String(u.name || u.username).slice(0, 1)) + '</span>' +
        '<div class="adm-cust-main">' +
          '<p class="adm-row-title"><b>' + esc(u.name) + '</b><span class="adm-tags"><span class="adm-tag is-ok">注册用户</span>' +
            (u.blocked ? '<span class="adm-tag is-off">账号已禁用</span>' : '<span class="adm-tag">正常</span>') + '</span></p>' +
          '<p class="adm-row-meta">用户名 @' + esc(u.username) + (u.email ? ' · 邮箱 ' + esc(u.email) : ' · 未绑定邮箱') + ' · 注册于 ' + fmtDateShort(u.createdAt) + ' · 最近登录 ' + fmtDateShort(u.lastLoginAt) + '</p>' +
        '</div>' +
        '<div class="adm-row-act">' +
          '<button type="button" class="adm-btn ' + (u.blocked ? 'is-on' : 'is-danger') + '" data-adm-user="block" data-key="' + esc(u.key) + '" aria-pressed="' + (u.blocked ? 'true' : 'false') + '">' + (u.blocked ? '解除禁用账号' : '禁用账号') + '</button>' +
        '</div>' +
      '</li>';
    }).join('');
  }

  function renderAll() {
    paintStats();
    renderWorks();
    renderCustomers();
    renderComments();
    renderOverview();
    renderUsers();
    renderLog();
  }

  /* ---------- 标签页 ---------- */
  function switchTab(name, focus) {
    if (TABS.indexOf(name) < 0) name = 'works';
    curTab = name;
    TABS.forEach(function (t) {
      var b = $('admTab-' + t);
      var p = $('admPanel-' + t);
      var on = t === name;
      if (b) {
        b.classList.toggle('is-active', on);
        b.setAttribute('aria-selected', on ? 'true' : 'false');
        b.tabIndex = on ? 0 : -1;
        if (on && focus) { try { b.focus(); } catch (e) {} }
      }
      if (p) p.hidden = !on;
    });
  }

  /* ---------- 登录 / 退出 ---------- */
  var gate = $('admGate'), app = $('admApp'), gateMsg = $('admGateMsg'), hint = $('admGateHint'), passIn = $('admPass');

  function showGate(msg) {
    if (gate) gate.hidden = false;
    if (app) app.hidden = true;
    if (gateMsg) gateMsg.textContent = msg || '';
    if (hint) hint.hidden = st.pass !== hash(DEFAULT_PASS);
    if (passIn) passIn.value = '';
  }
  function paintSessLeft() {
    var el = $('admSessLeft');
    if (!el) return;
    var ms = SESS_MS;
    try { var s = JSON.parse(window.localStorage.getItem(SESS_KEY) || 'null'); if (s && s.until) ms = Math.max(0, s.until - Date.now()); } catch (e) {}
    var m = Math.ceil(ms / 60000);
    el.textContent = m >= 60 ? ('会话剩余 ' + Math.floor(m / 60) + ' 小时 ' + (m % 60) + ' 分') : ('会话剩余 ' + Math.max(1, m) + ' 分钟');
  }
  function showApp() {
    if (gate) gate.hidden = true;
    if (app) app.hidden = false;
    renderAll();
    paintSessLeft();
    switchTab(curTab, false);
  }
  setInterval(paintSessLeft, 30000);

  function lockState() {
    try {
      var l = JSON.parse(window.sessionStorage.getItem(LOCK_KEY) || 'null');
      return l && typeof l === 'object' ? l : { n: 0, until: 0 };
    } catch (e) { return { n: 0, until: 0 }; }
  }
  function saveLock(l) {
    try {
      if (!l || (!l.n && !l.until)) window.sessionStorage.removeItem(LOCK_KEY);
      else window.sessionStorage.setItem(LOCK_KEY, JSON.stringify(l));
    } catch (e) {}
  }
  var eyeBtn = $('admPassToggle');
  if (eyeBtn) {
    eyeBtn.addEventListener('click', function () {
      var show = passIn && passIn.type === 'password';
      if (passIn) passIn.type = show ? 'text' : 'password';
      eyeBtn.textContent = show ? '隐藏' : '显示';
      eyeBtn.setAttribute('aria-pressed', show ? 'true' : 'false');
      if (passIn) passIn.focus();
    });
  }

  var loginForm = $('admLoginForm');
  if (loginForm) {
    loginForm.addEventListener('submit', function (e) {
      e.preventDefault();
      var l = lockState();
      if (l.until && l.until > Date.now()) {
        if (gateMsg) gateMsg.textContent = '口令不正确，尝试次数过多，请 ' + Math.ceil((l.until - Date.now()) / 1000) + ' 秒后再试。';
        return;
      }
      var v = passIn ? passIn.value : '';
      if (!v) { if (gateMsg) gateMsg.textContent = '请输入管理口令。'; if (passIn) passIn.focus(); return; }
      if (hash(v) !== st.pass) {
        var n = (l.until && l.until > Date.now() ? 0 : (Number(l.n) || 0)) + 1;
        if (n >= MAX_FAILS) {
          saveLock({ n: 0, until: Date.now() + LOCK_MS });
          if (gateMsg) gateMsg.textContent = '口令不正确，已连续输错 ' + MAX_FAILS + ' 次，后台已临时锁定 60 秒。';
        } else {
          saveLock({ n: n, until: 0 });
          if (gateMsg) gateMsg.textContent = '口令不正确，请重新输入（再错 ' + (MAX_FAILS - n) + ' 次将锁定 1 分钟）。';
        }
        if (passIn) { passIn.select(); passIn.focus(); }
        return;
      }
      saveLock(null);
      setSession();
      addLog('管理员登录后台');
      saveState();
      if (gateMsg) gateMsg.textContent = '';
      if (passIn) passIn.value = '';
      showApp();
      toast('已进入管理后台');
    });
  }
  var lockBtn = $('admLock');
  if (lockBtn) {
    lockBtn.addEventListener('click', function () {
      clearSession();
      addLog('管理员退出登录');
      saveState();
      window.location.reload();
    });
  }

  /* ---------- 标签点击与键盘 ---------- */
  var tablist = $('admTabs');
  if (tablist) {
    tablist.addEventListener('click', function (e) {
      var b = e.target.closest ? e.target.closest('[data-adm-tab]') : null;
      if (b) switchTab(b.getAttribute('data-adm-tab'), false);
    });
    tablist.addEventListener('keydown', function (e) {
      var b = e.target.closest ? e.target.closest('[data-adm-tab]') : null;
      if (!b) return;
      var idx = TABS.indexOf(b.getAttribute('data-adm-tab'));
      var n = -1;
      if (e.key === 'ArrowRight' || e.key === 'ArrowDown') n = (idx + 1) % TABS.length;
      else if (e.key === 'ArrowLeft' || e.key === 'ArrowUp') n = (idx - 1 + TABS.length) % TABS.length;
      else if (e.key === 'Home') n = 0;
      else if (e.key === 'End') n = TABS.length - 1;
      if (n < 0) return;
      e.preventDefault();
      switchTab(TABS[n], true);
    });
  }

  /* ---------- 筛选控件 ---------- */
  var ws = $('admWorkSearch');
  if (ws) ws.addEventListener('input', function () { W.q = ws.value.trim().toLowerCase(); renderWorks(); });
  var wf = $('admWorkFilter');
  if (wf) wf.addEventListener('change', function () { W.f = wf.value || 'all'; renderWorks(); });
  var cs = $('admCustSearch');
  if (cs) cs.addEventListener('input', function () { C.q = cs.value.trim().toLowerCase(); renderCustomers(); });
  var cf = $('admCustFilter');
  if (cf) cf.addEventListener('change', function () { C.f = cf.value || 'all'; renderCustomers(); });
  var mf = $('admCmtFilter');
  if (mf) mf.addEventListener('change', function () { C.f = mf.value || 'all'; renderComments(); });

  /* ---------- 客户记录工具 ---------- */
  function custRec(key, name) {
    if (!st.customers[key]) {
      st.customers[key] = { name: trimTo(name || key, 16), blocked: false, label: '', note: '', added: false, at: '' };
    }
    return st.customers[key];
  }

  /* ---------- 作品动作 ---------- */
  var workList = $('admWorkList');
  if (workList) {
    workList.addEventListener('click', function (e) {
      var btn = e.target.closest ? e.target.closest('[data-adm-work]') : null;
      if (!btn) return;
      var act = btn.getAttribute('data-adm-work');
      var id = btn.getAttribute('data-id');
      var p = S ? S.findWork(id) : null;
      if (!p) { toast('没有找到这件作品，可能已被删除'); return; }
      if (act === 'feature' || act === 'hide') {
        var cur = st.works[id] || (st.works[id] = { hidden: false, featured: false, reason: '', hiddenAt: '' });
        if (act === 'feature') {
          cur.featured = !cur.featured;
          addLog((cur.featured ? '设为精选：《' : '取消精选：《') + p.title + '》');
          saveState(); renderAll();
          toast(cur.featured ? '已设为精选：《' + p.title + '》' : '已取消精选');
        } else {
          applyHide(id, !cur.hidden, curReason());
        }
        return;
      }
      if (act === 'del') {
        if (!window.confirm('删除访客作品《' + p.title + '》？\n\n删除后作品信息、源代码与它的评分 / 评论都会一并移除，无法恢复。')) return;
        if (COM) COM.remove(id);
        if (S) S.forgetWork(id);
        delete st.works[id];
        addLog('删除访客作品《' + p.title + '》');
        saveState(); renderAll();
        toast('已删除访客作品《' + p.title + '》');
      }
    });
  }

  function applyHide(id, hide, reason) {
    var p = S ? S.findWork(id) : null;
    if (!p) return;
    var cur = st.works[id] || (st.works[id] = { hidden: false, featured: false, reason: '', hiddenAt: '' });
    cur.hidden = !!hide;
    cur.reason = hide ? trimTo(reason || curReason(), 60) : '';
    cur.hiddenAt = hide ? new Date().toISOString() : '';
    addLog((hide ? '隐藏下架：《' : '恢复展示：《') + p.title + '》' + (hide && cur.reason ? '（原因：' + cur.reason + '）' : ''));
    saveState();
    renderAll();
    toast(hide ? '已下架《' + p.title + '》，前台展厅与档案页不再显示' : '已恢复展示《' + p.title + '》');
  }

  /* ---------- 总览与注册用户动作 ---------- */
  var ovWorks = $('admOvWorks');
  if (ovWorks) {
    ovWorks.addEventListener('click', function (e) {
      var b = e.target && e.target.closest ? e.target.closest('button[data-ov-hide]') : null;
      if (!b) return;
      var id = b.getAttribute('data-ov-hide');
      applyHide(id, !(modOf(id).hidden), curReason());
    });
  }
  var gotoWorks = document.querySelector('[data-adm-goto-works]');
  if (gotoWorks) gotoWorks.addEventListener('click', function () { switchTab('works', true); });

  var us = $('admUserSearch');
  if (us) us.addEventListener('input', function () { U.q = us.value.trim().toLowerCase(); renderUsers(); });
  var uf = $('admUserFilter');
  if (uf) uf.addEventListener('change', function () { U.f = uf.value || 'all'; renderUsers(); });
  var userList = $('admUserList');
  if (userList) {
    userList.addEventListener('click', function (e) {
      var b = e.target && e.target.closest ? e.target.closest('button[data-adm-user="block"]') : null;
      if (!b) return;
      var key = b.getAttribute('data-key');
      var users = (window.LSAuth && window.LSAuth.listUsers) ? window.LSAuth.listUsers() : [];
      var target = null;
      for (var i = 0; i < users.length; i++) if (users[i].key === key) { target = users[i]; break; }
      if (!target) { toast('账号不存在'); return; }
      var nextBlocked = !target.blocked;
      if (nextBlocked && !window.confirm('禁用注册账号「' + target.name + ' (@' + target.username + ')」？\n\n禁用后该账号立即退出且无法登录，也无法使用该昵称匿名评论或发布作品。')) return;
      if (window.LSAuth && window.LSAuth.setBlocked) window.LSAuth.setBlocked(target.key, nextBlocked);
      custRec(target.key, target.name).blocked = nextBlocked;
      custRec(keyOfLocal(target.name), target.name).blocked = nextBlocked;
      addLog((nextBlocked ? '禁用注册账号：' : '解除注册账号禁用：') + target.name + ' (@' + target.username + ')');
      saveState();
      renderAll();
      toast(nextBlocked ? '已禁用账号「' + target.name + '」' : '已解除「' + target.name + '」的账号禁用');
    });
  }
  function keyOfLocal(n) { return String(n || '').trim().toLowerCase(); }

  /* ---------- 客户动作 ---------- */
  var custList = $('admCustList');
  if (custList) {
    custList.addEventListener('click', function (e) {
      var btn = e.target.closest ? e.target.closest('[data-adm-cust]') : null;
      if (!btn) return;
      var act = btn.getAttribute('data-adm-cust');
      var key = btn.getAttribute('data-key');
      var all = roster();
      var r = null;
      for (var i = 0; i < all.length; i++) if (all[i].key === key) { r = all[i]; break; }
      if (!r) return;
      var rec = custRec(key, r.name);
      if (act === 'vip') {
        rec.label = rec.label === 'VIP' ? '' : 'VIP';
        addLog((rec.label === 'VIP' ? '设为 VIP：' : '取消 VIP：') + r.name);
        saveState(); renderAll();
        toast(rec.label === 'VIP' ? '已将「' + r.name + '」设为 VIP' : '已取消「' + r.name + '」的 VIP');
        return;
      }
      if (act === 'note') {
        var v = window.prompt('给客户「' + r.name + '」写一条备注（最多 60 字）', rec.note || '');
        if (v === null) return;
        rec.note = trimTo(v, 60);
        addLog('更新客户备注：' + r.name);
        saveState(); renderAll();
        toast('已保存「' + r.name + '」的备注');
        return;
      }
      if (act === 'block') {
        if (!rec.blocked) {
          if (!window.confirm('禁用客户「' + r.name + '」？\n\n禁用后该昵称将无法在作品档案页发表评论，也不能在发布页发布或修改作品（本机生效，可随时解除）。')) return;
        }
        rec.blocked = !rec.blocked;
        addLog((rec.blocked ? '禁用客户：' : '解除禁用：') + r.name);
        saveState(); renderAll();
        toast(rec.blocked ? '已禁用「' + r.name + '」' : '已解除「' + r.name + '」的禁用');
      }
    });
  }
  var addCust = $('admAddCust');
  if (addCust) {
    addCust.addEventListener('click', function () {
      var v = window.prompt('新增客户：填写客户名称（最多 16 个字）', '');
      if (v === null) return;
      var name = trimTo(v, 16);
      if (!name) { toast('客户名称不能为空'); return; }
      var key = name.toLowerCase();
      if (st.customers[key] && st.customers[key].added) { toast('客户「' + name + '」已在档案中'); return; }
      var rec = custRec(key, name);
      rec.name = name;
      rec.added = true;
      rec.at = new Date().toISOString();
      addLog('登记客户：' + name);
      saveState(); renderAll();
      toast('已登记客户「' + name + '」');
    });
  }

  /* ---------- 评论动作 ---------- */
  var cmtList = $('admCmtList');
  if (cmtList) {
    cmtList.addEventListener('click', function (e) {
      var btn = e.target.closest ? e.target.closest('[data-adm-cmt]') : null;
      if (!btn || !S) return;
      var act = btn.getAttribute('data-adm-cmt');
      var wid = btn.getAttribute('data-w');
      var cid = btn.getAttribute('data-c');
      var arr = S.commentsAll(wid);
      var c = null;
      for (var i = 0; i < arr.length; i++) if (arr[i].id === cid) { c = arr[i]; break; }
      if (!c) { toast('没有找到这条评论，可能已被删除'); return; }
      if (act === 'hide') {
        var nextHidden = !c.hidden;
        S.setCommentHidden(wid, cid, nextHidden);
        addLog((nextHidden ? '隐藏评论：' : '恢复评论：') + c.name + ' · ' + c.text.slice(0, 18));
        saveState(); renderAll();
        toast(nextHidden ? '已隐藏这条评论，前台不再显示' : '已恢复显示这条评论');
        return;
      }
      if (act === 'del') {
        if (!window.confirm('删除「' + c.name + '」的这条评论？\n\n「' + c.text.slice(0, 48) + (c.text.length > 48 ? '…' : '') + '」\n\n删除后无法恢复。')) return;
        S.removeComment(wid, cid);
        addLog('删除评论：' + c.name + ' · ' + c.text.slice(0, 18));
        saveState(); renderAll();
        toast('评论已删除');
      }
    });
  }

  /* ---------- 日志与设置 ---------- */
  var logClear = $('admLogClear');
  if (logClear) {
    logClear.addEventListener('click', function () {
      if (!st.log.length) { toast('操作日志已经是空的'); return; }
      if (!window.confirm('清空全部管理操作日志？清空后无法恢复。')) return;
      st.log = [];
      addLog('清空操作日志');
      saveState(); renderLog();
      toast('操作日志已清空');
    });
  }

  var passForm = $('admPassForm');
  if (passForm) {
    passForm.addEventListener('submit', function (e) {
      e.preventDefault();
      var oldEl = $('admOld'), n1 = $('admNew'), n2 = $('admNew2'), msg = $('admSetMsg');
      var say = function (t, ok) {
        if (!msg) return;
        msg.textContent = t;
        msg.classList.toggle('is-ok', !!ok);
        msg.classList.toggle('is-err', !ok);
      };
      var oldV = oldEl ? oldEl.value : '', a = n1 ? n1.value : '', b = n2 ? n2.value : '';
      if (hash(oldV) !== st.pass) { say('当前口令不正确，请重新输入。', false); if (oldEl) oldEl.focus(); return; }
      if (a.length < PASS_MIN) { say('新口令至少需要 ' + PASS_MIN + ' 位字符。', false); if (n1) n1.focus(); return; }
      if (a.length > 64) { say('新口令最多 64 位字符。', false); return; }
      if (a !== b) { say('两次输入的新口令不一致，请重新确认。', false); if (n2) { n2.focus(); n2.select(); } return; }
      if (a === oldV) { say('新口令不能与当前口令相同。', false); return; }
      st.pass = hash(a);
      addLog('修改管理口令');
      saveState();
      if (oldEl) oldEl.value = '';
      if (n1) n1.value = '';
      if (n2) n2.value = '';
      if (hint) hint.hidden = true;
      say('新口令已保存。下次登录请使用新口令（本机演示口令，请勿复用重要密码）。', true);
      toast('管理口令已更新');
    });
  }

  var exportBtn = $('admExport');
  if (exportBtn) {
    exportBtn.addEventListener('click', function () {
      var payload = {
        app: 'LinkSeep',
        kind: 'admin-config',
        v: 1,
        exportedAt: new Date().toISOString(),
        works: st.works,
        customers: st.customers,
        log: st.log
      };
      var name = 'linkseep-admin-config-' + stamp() + '.json';
      try {
        var blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
        var url = URL.createObjectURL(blob);
        var a = document.createElement('a');
        a.href = url; a.download = name;
        document.body.appendChild(a); a.click(); a.remove();
        setTimeout(function () { try { URL.revokeObjectURL(url); } catch (e) {} }, 1200);
        addLog('导出管理配置');
        saveState();
        toast('已导出管理配置：' + name);
      } catch (e) { toast('导出失败：' + (e && e.message ? e.message : '浏览器不支持')); }
    });
  }

  /* ---------- 启动 ---------- */
  loadState();
  if (authed()) showApp();
  else showGate('');

  window.LSAdmin = {
    DEFAULT_PASS: DEFAULT_PASS,
    hash: hash,
    state: function () { return st; },
    authed: authed,
    roster: roster,
    works: worksData
  };
})();
