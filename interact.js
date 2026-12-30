/* =========================================================
   本地互动层：喜欢 / 收藏 / 浏览计数（本地版）
   ---------------------------------------------------------
   当前没有云端后端，这些数据只记录在当前浏览器的 localStorage 里，
   界面上也会如实标注“本机”。接入云端后只需替换这一层的读写。
   · 未登录（游客）：写入 linkseep.interact.v1 顶层 likes / favs
   · 已登录账号：写入 linkseep.interact.v1 的 byUser[账号id] 中，
     每个注册账号拥有独立的收藏夹与点赞记录
   ========================================================= */

(function () {
  'use strict';

  var KEY = 'linkseep.interact.v1';
  var data = { likes: {}, favs: {}, views: {}, byUser: {} };

  function cleanMap(m, onlyBool) {
    var out = {};
    if (m && typeof m === 'object') {
      Object.keys(m).forEach(function (id) {
        var n = Number(m[id]);
        if (m[id] && isFinite(n) && n >= 0) out[id] = onlyBool ? 1 : Math.floor(n);
      });
    }
    return out;
  }

  function load() {
    try {
      var raw = JSON.parse(window.localStorage.getItem(KEY) || 'null');
      if (!raw || typeof raw !== 'object') return;
      data.likes = cleanMap(raw.likes, false);
      data.favs = cleanMap(raw.favs, true);
      data.views = cleanMap(raw.views, false);
      data.byUser = {};
      if (raw.byUser && typeof raw.byUser === 'object') {
        Object.keys(raw.byUser).forEach(function (k) {
          var b = raw.byUser[k];
          if (!b || typeof b !== 'object') return;
          data.byUser[k] = { favs: cleanMap(b.favs, true), likes: cleanMap(b.likes, false) };
        });
      }
    } catch (e) {}
  }
  load();

  function save() {
    try { window.localStorage.setItem(KEY, JSON.stringify(data)); } catch (e) {}
  }

  function idOf(id) { return String(id || ''); }

  function userKey() {
    try {
      if (window.LSAuth && typeof window.LSAuth.current === 'function') {
        var u = window.LSAuth.current();
        if (u && u.id) return String(u.id).toLowerCase();
      }
    } catch (e) {}
    return '';
  }
  function scope() {
    var uk = userKey();
    if (!uk) return { favs: data.favs, likes: data.likes };
    if (!data.byUser[uk]) {
      data.byUser[uk] = { favs: {}, likes: {} };
      save();
    }
    return data.byUser[uk];
  }
  function emitFav(id, fav) {
    try { window.dispatchEvent(new CustomEvent('ls-fav-change', { detail: { id: id, fav: !!fav } })); } catch (e) {}
  }
  function emitLike(id, on) {
    try { window.dispatchEvent(new CustomEvent('ls-like-change', { detail: { id: id, on: !!on } })); } catch (e) {}
  }

  function liked(id) { return !!scope().likes[idOf(id)]; }
  function likeCount(id) { return scope().likes[idOf(id)] || 0; }
  function likeIds() { return Object.keys(scope().likes); }
  function toggleLike(id) {
    id = idOf(id);
    if (!id) return false;
    var s = scope();
    if (s.likes[id]) delete s.likes[id];
    else s.likes[id] = 1;
    save();
    var on = !!s.likes[id];
    emitLike(id, on);
    return on;
  }

  function faved(id) { return !!scope().favs[idOf(id)]; }
  function toggleFav(id) {
    id = idOf(id);
    if (!id) return false;
    var s = scope();
    if (s.favs[id]) delete s.favs[id];
    else s.favs[id] = 1;
    save();
    var on = !!s.favs[id];
    emitFav(id, on);
    return on;
  }
  function favIds() { return Object.keys(scope().favs); }

  function views(id) { return data.views[idOf(id)] || 0; }
  function bumpView(id) {
    id = idOf(id);
    if (!id) return 0;
    data.views[id] = (data.views[id] || 0) + 1;
    save();
    return data.views[id];
  }

  /* 跨账号汇总计数：游客 + 所有已登录账号的点赞 / 收藏人次，用于作品总互动数与作者数据看板 */
  function totals(id) {
    id = idOf(id);
    var likes = data.likes[id] ? 1 : 0;
    var favs = data.favs[id] ? 1 : 0;
    Object.keys(data.byUser || {}).forEach(function (k) {
      var b = data.byUser[k];
      if (!b) return;
      if (b.likes && b.likes[id]) likes++;
      if (b.favs && b.favs[id]) favs++;
    });
    return { likes: likes, favs: favs, views: data.views[id] || 0 };
  }

  function clearAll() {
    data = { likes: {}, favs: {}, views: {}, byUser: {} };
    save();
    try { window.localStorage.removeItem('linkseep.favsets.v1'); } catch (e) {}
  }

  window.LSInteract = {
    KEY: KEY,
    liked: liked, likeCount: likeCount, likeIds: likeIds, toggleLike: toggleLike,
    faved: faved, toggleFav: toggleFav, favIds: favIds,
    views: views, bumpView: bumpView, totals: totals,
    clearAll: clearAll,
    data: function () { return data; }
  };

  /* ---------- 最近浏览足迹（跨作品档案页与列表页共享，最多 12 件） ---------- */
  var RECENT_KEY = 'linkseep.recent.v1';
  function readRecent() {
    try {
      var raw = JSON.parse(window.localStorage.getItem(RECENT_KEY) || 'null');
      if (!Array.isArray(raw)) return [];
      return raw.filter(function (x) { return x && typeof x.id === 'string' && x.id; }).slice(0, 12);
    } catch (e) { return []; }
  }
  function writeRecent(list) {
    try { window.localStorage.setItem(RECENT_KEY, JSON.stringify(list.slice(0, 12))); } catch (e) {}
    try { window.dispatchEvent(new CustomEvent('ls-recent-change', { detail: {} })); } catch (e) {}
  }
  window.LSRecent = {
    KEY: RECENT_KEY,
    list: readRecent,
    add: function (item) {
      if (!item || !item.id) return;
      var list = readRecent().filter(function (x) { return x.id !== item.id; });
      list.unshift({
        id: String(item.id),
        title: String(item.title || '未命名作品').slice(0, 60),
        cover: String(item.cover || 'assets/work-01.webp'),
        at: Date.now()
      });
      writeRecent(list);
    },
    clear: function () { writeRecent([]); }
  };
})();
