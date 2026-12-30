/* =========================================================
   LinkSeep Team · 全量数据备份与恢复 backup.js
   ---------------------------------------------------------
   · 把当前浏览器里所有 linkseep.* 本地数据打包成一个 JSON
   · 导入支持两种模式：合并（把备份里有、当前没有的补进来）
     与覆盖（先清空本机数据再整体还原）
   · 也兼容旧版「导出学习进度」生成的 linkseep-progress-*.json
   · 只操作 localStorage，不发起任何网络请求
   ========================================================= */
(function () {
  'use strict';
  var PREFIX = 'linkseep.';
  /* 演练场的临时交接键与管理后台的口令 / 会话不进入用户数据备份（后台配置有自己的导出） */
  var EXCLUDE = {
    'linkseep.play.prev': 1,
    'linkseep.play.handoff': 1,
    'linkseep.admin.v1': 1,
    'linkseep.admin.sess': 1,
    'linkseep.auth.session.v1': 1
  };

  function isPlainObject(v) {
    return !!v && typeof v === 'object' && !Array.isArray(v);
  }
  function safeParse(raw) {
    if (raw == null) return undefined;
    try { return JSON.parse(raw); } catch (e) { return raw; }
  }
  function listKeys() {
    var out = [];
    try {
      for (var i = 0; i < localStorage.length; i++) {
        var k = localStorage.key(i);
        if (k && k.indexOf(PREFIX) === 0 && !EXCLUDE[k]) out.push(k);
      }
    } catch (e) {}
    return out.sort();
  }

  function collect() {
    var keys = {};
    listKeys().forEach(function (k) {
      try { keys[k] = safeParse(localStorage.getItem(k)); } catch (e) {}
    });
    return { app: 'LinkSeep', kind: 'backup', v: 1, exportedAt: new Date().toISOString(), keys: keys };
  }

  function pad(n) { return String(n).padStart(2, '0'); }
  function stamp() {
    var d = new Date();
    return d.getFullYear() + pad(d.getMonth() + 1) + pad(d.getDate()) + '-' + pad(d.getHours()) + pad(d.getMinutes());
  }

  function readLocal(key) {
    try { return safeParse(localStorage.getItem(key)); } catch (e) { return undefined; }
  }

  function summary() {
    var s = { keys: 0, totalChars: 0, lessons: 0, challengeDays: 0, cards: 0, runs: 0, works: 0, quests: 0, capstone: 0 };
    listKeys().forEach(function (k) {
      try { s.keys += 1; s.totalChars += (localStorage.getItem(k) || '').length; } catch (e) {}
    });
    var learn = readLocal('linkseep.learn.v1');
    if (learn && learn.done) s.lessons = Object.keys(learn.done).filter(function (k) { return learn.done[k]; }).length;
    var ch = readLocal('linkseep.challenge.v1');
    if (ch) {
      if (ch.days && typeof ch.days === 'object') s.challengeDays = Object.keys(ch.days).length;
      else if (typeof ch.totalDays === 'number') s.challengeDays = ch.totalDays;
    }
    var cards = readLocal('linkseep.cards.v1');
    if (cards && cards.known && typeof cards.known === 'object') s.cards = Object.keys(cards.known).filter(function (k) { return cards.known[k]; }).length;
    else if (cards && typeof cards === 'object') s.cards = Object.keys(cards).length;
    var play = readLocal('linkseep.play.v1');
    if (play && typeof play.runs === 'number') s.runs = play.runs;
    var com = readLocal('linkseep.community.v1');
    if (Array.isArray(com)) s.works = com.length;
    else if (com && Array.isArray(com.items)) s.works = com.items.length;
    var quest = readLocal('linkseep.quest.v1');
    if (quest && quest.done && typeof quest.done === 'object') s.quests = Object.keys(quest.done).length;
    var paths = readLocal('linkseep.paths.v1');
    if (paths && paths.capstone) {
      var c = paths.capstone;
      var n = 0;
      if (c.checks) Object.keys(c.checks).forEach(function (k) { if (c.checks[k]) n += 1; });
      if (c.steps) Object.keys(c.steps).forEach(function (k) { if (c.steps[k]) n += 1; });
      s.capstone = n;
    }
    return s;
  }

  function summaryText(s) {
    if (!s.keys) return '当前浏览器里还没有 LinkSeep 的本地数据。';
    return '当前本机共 ' + s.keys + ' 项数据：已完成课程 ' + s.lessons + ' 节 · 挑战打卡 ' + s.challengeDays + ' 天 · 闪卡掌握 ' + s.cards +
      ' 个 · 演练场运行 ' + s.runs + ' 次 · 发布作品 ' + s.works + ' 件 · 闯关通关 ' + s.quests + ' 关' +
      (s.capstone ? ' · 结课清单 ' + s.capstone + ' 项' : '') + '。';
  }

  function download() {
    var data = collect();
    var text = JSON.stringify(data, null, 2);
    var name = 'linkseep-backup-' + stamp() + '.json';
    try {
      var blob = new Blob([text], { type: 'application/json;charset=utf-8' });
      var url = URL.createObjectURL(blob);
      var a = document.createElement('a');
      a.href = url;
      a.download = name;
      a.setAttribute('rel', 'noopener');
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(function () { URL.revokeObjectURL(url); }, 1500);
    } catch (e) {}
    return { data: data, name: name, count: Object.keys(data.keys).length, bytes: text.length };
  }

  /* 合并：对象按键并集、数组去重拼接、数字取较大值、其余保留当前值 */
  function mergeVal(cur, bak) {
    if (cur === undefined) return bak;
    if (isPlainObject(cur) && isPlainObject(bak)) {
      var out = {};
      Object.keys(cur).forEach(function (k) { out[k] = cur[k]; });
      Object.keys(bak).forEach(function (k) { out[k] = mergeVal(out[k], bak[k]); });
      return out;
    }
    if (Array.isArray(cur) && Array.isArray(bak)) {
      var seen = {};
      return cur.concat(bak).filter(function (x) {
        var key = JSON.stringify(x);
        if (seen[key]) return false;
        seen[key] = true;
        return true;
      });
    }
    if (typeof cur === 'number' && typeof bak === 'number') return Math.max(cur, bak);
    return cur;
  }

  function normalizePayload(obj) {
    if (!obj || typeof obj !== 'object') throw new Error('文件内容不是有效的备份');
    if (obj.kind === 'backup' && isPlainObject(obj.keys)) return obj;
    /* 旧版「导出学习进度」：{app:'linkseep.learn', state:{done,...}} */
    if (obj.app === 'linkseep.learn' && obj.state && typeof obj.state === 'object') {
      return { kind: 'backup', keys: { 'linkseep.learn.v1': obj.state } };
    }
    if (obj.done && typeof obj.done === 'object' && obj.app !== 'LinkSeep') {
      return { kind: 'backup', keys: { 'linkseep.learn.v1': obj } };
    }
    throw new Error('这不是 LinkSeep 的备份文件（缺少 kind: "backup" 或 keys）');
  }

  function apply(payload, mode) {
    var src = normalizePayload(payload);
    var keys = src.keys;
    var replace = mode === 'replace';
    var count = 0;
    if (replace) listKeys().forEach(function (k) { try { localStorage.removeItem(k); } catch (e) {} });
    Object.keys(keys).forEach(function (k) {
      if (k.indexOf(PREFIX) !== 0 || EXCLUDE[k]) return;
      var val = keys[k];
      try {
        if (!replace) val = mergeVal(safeParse(localStorage.getItem(k)), val);
        localStorage.setItem(k, JSON.stringify(val));
        count += 1;
      } catch (e) {}
    });
    return { ok: true, count: count, mode: replace ? 'replace' : 'merge' };
  }

  function importFile(file, mode) {
    return new Promise(function (resolve, reject) {
      if (!file) { reject(new Error('没有选择文件')); return; }
      var reader = new FileReader();
      reader.onerror = function () { reject(new Error('读取文件时出错，请重试')); };
      reader.onload = function () {
        var obj;
        try { obj = JSON.parse(String(reader.result || '')); }
        catch (e) { reject(new Error('这个文件不是有效的 JSON')); return; }
        try { resolve(apply(obj, mode)); }
        catch (e2) { reject(e2); }
      };
      reader.readAsText(file);
    });
  }

  window.LSBackup = {
    PREFIX: PREFIX,
    listKeys: listKeys,
    collect: collect,
    summary: summary,
    summaryText: summaryText,
    download: download,
    mergeVal: mergeVal,
    apply: apply,
    importFile: importFile
  };
})();
