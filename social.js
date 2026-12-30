/* =========================================================
   LinkSeep Team · 作品评分 / 收藏 / 点赞 / 评论 数据层（本地版）
   ---------------------------------------------------------
   · 评分：1–5 分（整数），每件作品默认带一组「已有评分」基数，
     本机用户打分后自动并入平均值与星级分布，可随时改分
   · 收藏 / 作品点赞：沿用 linkseep.interact.v1 的本机状态，
     在基数上 +1 统计总数
   · 评论：每件作品可发表评论（昵称 + 正文，≤ 300 字）、
     给评论点赞、删除自己的评论；团队作品预置若干条评论
   · 所有数据保存在 localStorage['linkseep.social.v1']，
     并读取 linkseep.admin.v1 里的下架 / 客户禁用状态
   ========================================================= */
(function () {
  'use strict';

  var KEY = 'linkseep.social.v1';
  var ADMIN_KEY = 'linkseep.admin.v1';
  var MAX_COMMENTS = 200;
  var MAX_TEXT = 300;
  var MAX_NAME = 16;
  var SORTS = { new: 1, hot: 1 };

  /* 团队作品的初始互动基数：rating = [5星, 4星, 3星, 2星, 1星] 的人数 */
  var BASE = {
    tide: { rating: [102, 18, 4, 1, 1], likes: 186, favs: 74 },
    flora: { rating: [84, 12, 3, 1, 0], likes: 143, favs: 58 },
    route: { rating: [58, 16, 4, 2, 1], likes: 97, favs: 41 },
    grove: { rating: [41, 9, 3, 1, 1], likes: 76, favs: 30 },
    garden: { rating: [67, 11, 2, 0, 0], likes: 118, favs: 47 }
  };

  /* 团队作品的预置评论（首次读取时并入状态，管理员可隐藏或删除） */
  var SEED = {
    tide: [
      { id: 's-tide-1', name: '林小满', text: '被试听页面的潮声留住了。十二幅画的节奏很稳，第三幅开始光线慢慢变冷，那种「舍不得快进」的感觉真的有。', at: '2026-12-28T21:14:00+08:00', likes: 14 },
      { id: 's-tide-2', name: '周予安', text: '想问下提示词是怎么固定风格锚点的？我自己生成的时候同一片海总是忽明忽暗。', at: '2026-12-27T09:40:00+08:00', likes: 6 },
      { id: 's-tide-3', name: '阿澈', text: '滚动叙事和 Canvas 视差配合得很克制，手机上也不卡。', at: '2026-12-25T18:05:00+08:00', likes: 2 }
    ],
    flora: [
      { id: 's-flora-1', name: '苏木', text: '从一张植物标本到互动图鉴，过程写得很清楚，准备照着做一个校园植物版。', at: '2026-12-26T14:20:00+08:00', likes: 9 },
      { id: 's-flora-2', name: '小鹿', text: '「观察笔记」那一段的交互提示做得好温柔，收藏了。', at: '2026-12-24T20:02:00+08:00', likes: 4 }
    ],
    route: [
      { id: 's-route-1', name: '陈屿', text: '路线规划的逻辑拆得很细，尤其是拥堵路段的重算。', at: '2026-12-23T11:30:00+08:00', likes: 5 },
      { id: 's-route-2', name: '阿禾', text: '配色很舒服，地图上的呼吸光点一眼就认出来了。', at: '2026-12-22T17:48:00+08:00', likes: 1 }
    ],
    grove: [
      { id: 's-grove-1', name: '木子', text: '声音花园这个想法太妙了，点开不同的树会有不同的环境音。', at: '2026-12-21T19:10:00+08:00', likes: 3 }
    ],
    garden: [
      { id: 's-garden-1', name: '迟夏', text: '数据花园把每天的记录变成会生长的植物，坚持记录突然有了画面。', at: '2026-12-20T08:55:00+08:00', likes: 7 },
      { id: 's-garden-2', name: '白露', text: '想看看温室那一部分的实现细节，求一篇过程拆解。', at: '2026-12-19T15:33:00+08:00', likes: 2 }
    ]
  };

  var state = { v: 1, name: '', ratings: {}, comments: {} };

  function load() {
    var raw = null;
    try { raw = JSON.parse(window.localStorage.getItem(KEY) || 'null'); } catch (e) { raw = null; }
    if (!raw || typeof raw !== 'object') return;
    if (typeof raw.name === 'string') state.name = cleanLine(raw.name, MAX_NAME);
    if (raw.ratings && typeof raw.ratings === 'object') {
      Object.keys(raw.ratings).forEach(function (id) {
        var r = raw.ratings[id];
        var n = r && Number(r.mine);
        if (n >= 1 && n <= 5) state.ratings[id] = { mine: Math.floor(n), at: typeof r.at === 'string' ? r.at : '' };
      });
    }
    if (raw.comments && typeof raw.comments === 'object') {
      Object.keys(raw.comments).forEach(function (id) {
        if (!Array.isArray(raw.comments[id])) return;
        state.comments[id] = raw.comments[id].map(normComment).filter(Boolean).slice(0, MAX_COMMENTS);
      });
    }
  }

  function normComment(c) {
    if (!c || typeof c !== 'object') return null;
    var text = cleanText(c.text);
    if (!text) return null;
    var likes = Number(c.likes);
    return {
      id: cleanLine(c.id, 40) || newId('c'),
      name: cleanLine(c.name, MAX_NAME) || '访客',
      text: text,
      at: typeof c.at === 'string' ? c.at : new Date().toISOString(),
      likes: isFinite(likes) && likes > 0 ? Math.floor(likes) : 0,
      liked: !!c.liked,
      mine: !!c.mine,
      uid: cleanLine(c.uid, 40),
      seed: !!c.seed,
      hidden: !!c.hidden
    };
  }

  function save() {
    try { window.localStorage.setItem(KEY, JSON.stringify(state)); return true; } catch (e) { return false; }
  }

  function str(v, max) {
    if (v == null) v = '';
    if (typeof v !== 'string') v = String(v);
    return v.replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, '').slice(0, max);
  }
  function cleanLine(v, max) { return str(v, max * 3).replace(/\s+/g, ' ').trim().slice(0, max); }
  function cleanText(v) {
    return str(v, MAX_TEXT + 80).replace(/\r\n?/g, '\n').replace(/[ \t]+\n/g, '\n').replace(/\n{4,}/g, '\n\n\n').trim().slice(0, MAX_TEXT);
  }
  function newId(prefix) { return prefix + Date.now().toString(36) + Math.random().toString(36).slice(2, 7); }
  function keyOf(name) { return String(name || '').trim().toLowerCase(); }

  function readAdmin() {
    try {
      var a = JSON.parse(window.localStorage.getItem(ADMIN_KEY) || 'null');
      return a && typeof a === 'object' ? a : null;
    } catch (e) { return null; }
  }

  /* 管理员对单件作品的处置：下架（隐藏）/ 精选 */
  function moderation(id) {
    var a = readAdmin();
    var w = a && a.works && a.works[String(id || '')];
    return { hidden: !!(w && w.hidden), featured: !!(w && w.featured), reason: w && typeof w.reason === 'string' ? w.reason : '' };
  }
  function isHidden(id) { return moderation(id).hidden; }
  function isFeatured(id) { return moderation(id).featured; }
  function isBlocked(name) {
    var a = readAdmin();
    var c = a && a.customers && a.customers[keyOf(name)];
    return !!(c && c.blocked);
  }

  function interact() { return window.LSInteract || null; }

  function findWork(id) {
    var ex = window.EXHIBITION && Array.isArray(window.EXHIBITION.projects) ? window.EXHIBITION.projects : [];
    for (var i = 0; i < ex.length; i++) if (ex[i] && ex[i].id === id) return ex[i];
    var list = window.LSCommunity && Array.isArray(window.LSCommunity.list) ? window.LSCommunity.list : [];
    for (var j = 0; j < list.length; j++) if (list[j] && list[j].id === id) return list[j];
    return null;
  }

  /* ---------- 评论存储 ---------- */
  function seedList(id) {
    return (SEED[id] || []).map(function (c) {
      return { id: c.id, name: c.name, text: c.text, at: c.at, likes: c.likes || 0, liked: false, mine: false, seed: true, hidden: false };
    });
  }
  function ensureComments(id) {
    if (!Object.prototype.hasOwnProperty.call(state.comments, id)) state.comments[id] = seedList(id);
    return state.comments[id];
  }
  function sortComments(list, sort) {
    var arr = list.slice();
    if (sort === 'hot') {
      arr.sort(function (a, b) { return (b.likes - a.likes) || (String(b.at).localeCompare(String(a.at))); });
    } else {
      arr.sort(function (a, b) { return String(b.at).localeCompare(String(a.at)); });
    }
    return arr;
  }
  function publicComments(id, sort) {
    return sortComments(ensureComments(id).filter(function (c) { return !c.hidden; }), sort || 'new');
  }
  function allComments() {
    var out = [];
    var ids = {};
    Object.keys(SEED).forEach(function (id) { ids[id] = 1; });
    Object.keys(state.comments).forEach(function (id) { ids[id] = 1; });
    Object.keys(ids).forEach(function (id) {
      var w = findWork(id);
      ensureComments(id).forEach(function (c) {
        var copy = {};
        for (var k in c) if (Object.prototype.hasOwnProperty.call(c, k)) copy[k] = c[k];
        copy.workId = id;
        copy.workTitle = w ? (w.title || '未命名作品') : '未知作品';
        out.push(copy);
      });
    });
    out.sort(function (a, b) { return String(b.at).localeCompare(String(a.at)); });
    return out;
  }

  /* ---------- 统计 ---------- */
  function stats(id) {
    id = String(id || '');
    var base = BASE[id] || { rating: [0, 0, 0, 0, 0], likes: 0, favs: 0 };
    var dist = base.rating.slice();
    var mine = state.ratings[id] ? state.ratings[id].mine : 0;
    if (mine) dist[5 - mine] += 1;
    var count = 0, sum = 0;
    for (var i = 0; i < 5; i++) { count += dist[i]; sum += dist[i] * (5 - i); }
    var it = interact();
    var liked = !!(it && it.liked(id));
    var faved = !!(it && it.faved(id));
    var visible = ensureComments(id).filter(function (c) { return !c.hidden; });
    return {
      avg: count ? Math.round((sum / count) * 10) / 10 : 0,
      count: count,
      dist: dist,
      mine: mine,
      likes: { total: base.likes + (it && it.totals ? it.totals(id).likes : (liked ? 1 : 0)), mine: liked, base: base.likes },
      favs: { total: base.favs + (it && it.totals ? it.totals(id).favs : (faved ? 1 : 0)), mine: faved, base: base.favs },
      views: it && it.views ? it.views(id) : 0,
      comments: visible.length,
      commentsAll: ensureComments(id).length
    };
  }

  /* ---------- 评分 / 收藏 / 点赞 ---------- */
  function rate(id, n) {
    id = String(id || '');
    n = Math.floor(Number(n));
    if (!id || !(n >= 1 && n <= 5)) return { ok: false, error: '评分需要在 1 到 5 分之间' };
    state.ratings[id] = { mine: n, at: new Date().toISOString() };
    save();
    return { ok: true, stats: stats(id) };
  }
  function clearRating(id) {
    id = String(id || '');
    if (state.ratings[id]) { delete state.ratings[id]; save(); }
    return stats(id);
  }
  function toggleFav(id) {
    var it = interact();
    if (!it) return false;
    var on = it.toggleFav(String(id || ''));
    save();
    return on;
  }
  function toggleLike(id) {
    var it = interact();
    if (!it) return false;
    var on = it.toggleLike(String(id || ''));
    save();
    return on;
  }

  /* ---------- 评论增删改 ---------- */
  function addComment(id, input) {
    id = String(id || '');
    input = input || {};
    var name = cleanLine(input.name, MAX_NAME);
    var text = cleanText(input.text);
    if (!name) return { ok: false, error: '请先填写昵称（最多 ' + MAX_NAME + ' 个字）', field: 'name' };
    if (isBlocked(name)) return { ok: false, error: '昵称「' + name + '」已被管理员禁用，暂时无法发表评论。', field: 'name' };
    if (!text) return { ok: false, error: '评论内容不能为空。', field: 'text' };
    var list = ensureComments(id);
    if (list.length >= MAX_COMMENTS) return { ok: false, error: '这件作品的评论已达上限（' + MAX_COMMENTS + ' 条）。', field: 'text' };
    var uid = '';
    try {
      if (window.LSAuth && window.LSAuth.current) {
        var cu = window.LSAuth.current();
        if (cu) {
          if (cu.blocked || isBlocked(cu.name)) return { ok: false, error: '当前账号已被管理员禁用，暂时无法发表评论。', field: 'text' };
          uid = cu.id || '';
        }
      }
    } catch (e) {}
    var c = {
      id: newId('c'), name: name, text: text, at: new Date().toISOString(),
      likes: 0, liked: false, mine: true, uid: uid, seed: false, hidden: false
    };
    list.unshift(c);
    state.name = name;
    save();
    return { ok: true, comment: c, stats: stats(id) };
  }

  function findComment(id, cid) {
    var list = ensureComments(String(id || ''));
    for (var i = 0; i < list.length; i++) if (list[i].id === cid) return { list: list, idx: i, c: list[i] };
    return null;
  }

  function toggleCommentLike(id, cid) {
    var f = findComment(id, cid);
    if (!f) return null;
    if (f.c.liked) { f.c.likes = Math.max(0, f.c.likes - 1); f.c.liked = false; }
    else { f.c.likes += 1; f.c.liked = true; }
    save();
    return f.c;
  }

  function removeComment(id, cid) {
    var f = findComment(id, cid);
    if (!f) return false;
    f.list.splice(f.idx, 1);
    save();
    return true;
  }

  function removeOwnComment(id, cid) {
    var f = findComment(id, cid);
    if (!f || !f.c.mine) return false;
    f.list.splice(f.idx, 1);
    save();
    return true;
  }

  function setCommentHidden(id, cid, hidden) {
    var f = findComment(id, cid);
    if (!f) return false;
    f.c.hidden = !!hidden;
    save();
    return true;
  }

  /* 作品被删除后清掉它的评分与评论 */
  function forgetWork(id) {
    id = String(id || '');
    var dirty = false;
    if (state.ratings[id]) { delete state.ratings[id]; dirty = true; }
    if (Object.prototype.hasOwnProperty.call(state.comments, id)) { delete state.comments[id]; dirty = true; }
    if (dirty) save();
  }

  /* ---------- 昵称 ---------- */
  function myName() {
    try {
      if (window.LSAuth && window.LSAuth.current) {
        var u = window.LSAuth.current();
        if (u && u.name) return cleanLine(u.name, MAX_NAME);
      }
    } catch (e) {}
    if (state.name) return state.name;
    try {
      var n = window.localStorage.getItem('record.name') || '';
      if (!n) {
        var cert = JSON.parse(window.localStorage.getItem('linkseep.cert.name.v1') || 'null');
        n = cert && typeof cert === 'string' ? cert : '';
      }
      return cleanLine(n, MAX_NAME);
    } catch (e) { return ''; }
  }
  function setName(n) {
    var v = cleanLine(n, MAX_NAME);
    if (v) { state.name = v; save(); }
    return v;
  }

  load();

  window.LSSocial = {
    KEY: KEY,
    MAX_TEXT: MAX_TEXT,
    MAX_NAME: MAX_NAME,
    stats: stats,
    rate: rate,
    clearRating: clearRating,
    toggleFav: toggleFav,
    toggleLike: toggleLike,
    comments: function (id, sort) { return publicComments(id, SORTS[sort] ? sort : 'new'); },
    commentsAll: function (id) { return ensureComments(String(id || '')); },
    allComments: allComments,
    addComment: addComment,
    toggleCommentLike: toggleCommentLike,
    removeOwnComment: removeOwnComment,
    removeComment: removeComment,
    setCommentHidden: setCommentHidden,
    forgetWork: forgetWork,
    myName: myName,
    setName: setName,
    isHidden: isHidden,
    isFeatured: isFeatured,
    isBlocked: isBlocked,
    moderation: moderation,
    findWork: findWork
  };
})();
