/* =========================================================
   LinkSeep Team · 收藏夹分组（自定义灵感夹）favsets.js
   ---------------------------------------------------------
   · 类似 B站 / Pinterest 的收藏夹分组：在红心收藏之上把作品归入自定义收藏夹
   · 按账号隔离（游客与每个登录账号各自独立），纯本地存储
   · 取消红心收藏时自动从所属自定义夹移除；删除收藏夹不会取消作品的红心
   ========================================================= */
(function () {
  'use strict';

  var KEY = 'linkseep.favsets.v1';
  var MAX_SETS = 20;

  function readAll() {
    try {
      var raw = JSON.parse(localStorage.getItem(KEY) || 'null');
      if (raw && typeof raw === 'object' && raw.scopes && typeof raw.scopes === 'object') return raw;
    } catch (e) {}
    return { v: 1, scopes: {} };
  }
  function writeAll(all) {
    try { localStorage.setItem(KEY, JSON.stringify(all)); } catch (e) {}
  }
  function scopeKey() {
    try {
      if (window.LSAuth && typeof window.LSAuth.current === 'function') {
        var u = window.LSAuth.current();
        if (u && u.id) return 'u:' + String(u.id).toLowerCase();
      }
    } catch (e) {}
    return 'guest';
  }
  function scope() {
    var all = readAll(), k = scopeKey();
    var s = all.scopes[k];
    if (!s || typeof s !== 'object') s = { sets: [], assign: {} };
    if (!Array.isArray(s.sets)) s.sets = [];
    if (!s.assign || typeof s.assign !== 'object') s.assign = {};
    /* 清理指向已不存在收藏夹的引用 */
    var valid = {};
    s.sets.forEach(function (x) { valid[x.id] = 1; });
    Object.keys(s.assign).forEach(function (wid) {
      s.assign[wid] = (Array.isArray(s.assign[wid]) ? s.assign[wid] : []).filter(function (sid) { return valid[sid]; });
      if (!s.assign[wid].length) delete s.assign[wid];
    });
    s.sets.sort(function (a, b) { return (a.at || 0) - (b.at || 0); });
    return { all: all, key: k, data: s };
  }
  function saveScope(ctx) {
    ctx.all.scopes[ctx.key] = ctx.data;
    writeAll(ctx.all);
    try { window.dispatchEvent(new CustomEvent('ls-favsets-change', { detail: {} })); } catch (e) {}
  }
  function cleanName(n) { return String(n == null ? '' : n).trim().replace(/\s+/g, ' ').slice(0, 20); }
  function newId() { return 'fs' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6); }

  function list() { return scope().data.sets.slice(); }
  function create(name) {
    name = cleanName(name);
    if (!name) return { ok: false, error: '请给收藏夹起个名字' };
    var ctx = scope(), sets = ctx.data.sets;
    if (sets.length >= MAX_SETS) return { ok: false, error: '收藏夹最多创建 ' + MAX_SETS + ' 个' };
    if (sets.some(function (s) { return s.name.toLowerCase() === name.toLowerCase(); })) return { ok: false, error: '已经有同名收藏夹了' };
    var set = { id: newId(), name: name, at: Date.now() };
    sets.push(set);
    saveScope(ctx);
    return { ok: true, set: set };
  }
  function rename(id, name) {
    name = cleanName(name);
    if (!name) return { ok: false, error: '名称不能为空' };
    var ctx = scope(), sets = ctx.data.sets, found = null;
    sets.forEach(function (s) { if (s.id === id) found = s; });
    if (!found) return { ok: false, error: '没有找到这个收藏夹' };
    if (sets.some(function (s) { return s.id !== id && s.name.toLowerCase() === name.toLowerCase(); })) return { ok: false, error: '已经有同名收藏夹了' };
    found.name = name;
    saveScope(ctx);
    return { ok: true };
  }
  function remove(id) {
    var ctx = scope();
    ctx.data.sets = ctx.data.sets.filter(function (s) { return s.id !== id; });
    Object.keys(ctx.data.assign).forEach(function (wid) {
      ctx.data.assign[wid] = ctx.data.assign[wid].filter(function (sid) { return sid !== id; });
      if (!ctx.data.assign[wid].length) delete ctx.data.assign[wid];
    });
    saveScope(ctx);
    return { ok: true };
  }
  function idsIn(setId) {
    var as = scope().data.assign, out = [];
    Object.keys(as).forEach(function (wid) { if (as[wid].indexOf(setId) >= 0) out.push(wid); });
    return out;
  }
  function setsOf(workId) {
    var as = scope().data.assign;
    return (as[String(workId || '')] || []).slice();
  }
  function toggle(setId, workId) {
    workId = String(workId || '');
    if (!setId || !workId) return false;
    var ctx = scope(), exists = ctx.data.sets.some(function (s) { return s.id === setId; });
    if (!exists) return false;
    var arr = (ctx.data.assign[workId] || []).filter(function (x) { return ctx.data.sets.some(function (s) { return s.id === x; }); });
    var idx = arr.indexOf(setId), on;
    if (idx >= 0) { arr.splice(idx, 1); on = false; } else { arr.push(setId); on = true; }
    if (arr.length) ctx.data.assign[workId] = arr; else delete ctx.data.assign[workId];
    saveScope(ctx);
    return on;
  }
  function detachWork(workId) {
    workId = String(workId || '');
    var ctx = scope();
    if (!ctx.data.assign[workId]) return;
    delete ctx.data.assign[workId];
    saveScope(ctx);
  }

  window.addEventListener('ls-fav-change', function (e) {
    if (e && e.detail && e.detail.id && e.detail.fav === false) detachWork(e.detail.id);
  });
  window.addEventListener('ls-auth-change', function () {
    try { window.dispatchEvent(new CustomEvent('ls-favsets-change', { detail: {} })); } catch (e) {}
  });

  window.LSFavSets = {
    KEY: KEY, list: list, create: create, rename: rename, remove: remove,
    idsIn: idsIn, setsOf: setsOf, toggle: toggle, detachWork: detachWork
  };
})();
