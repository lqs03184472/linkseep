/* =========================================================
   LinkSeep Team · 公共脚本
   ---------------------------------------------------------
   · 学习进度本地存储（linkseep.learn.v1）与等级 / XP / 徽章计算
   · 顶栏「学习档案」徽标同步
   · 代码块复制按钮、提示条（toast）
   · 其他页面脚本通过 window.LSProgress / window.LSToast 使用
   ========================================================= */
(function () {
  'use strict';

  var KEY = 'linkseep.learn.v1';
  var catalog = window.LS_CATALOG || { totals: {}, tracks: [], lessons: [] };

  /* ---------- 本地进度读写 ---------- */
  function loadState() {
    var base = { done: {}, quiz: {}, code: {}, work: {}, last: '' };
    try {
      var raw = JSON.parse(window.localStorage.getItem(KEY) || 'null');
      if (raw && typeof raw === 'object') {
        if (raw.done && typeof raw.done === 'object') base.done = raw.done;
        if (raw.quiz && typeof raw.quiz === 'object') base.quiz = raw.quiz;
        if (raw.code && typeof raw.code === 'object') base.code = raw.code;
        if (raw.work && typeof raw.work === 'object') base.work = raw.work;
        if (typeof raw.last === 'string') base.last = raw.last;
      }
    } catch (e) {}
    return base;
  }

  var state = loadState();
  var saveTimer = null;

  function save(now) {
    if (saveTimer) { clearTimeout(saveTimer); saveTimer = null; }
    var write = function () {
      try { window.localStorage.setItem(KEY, JSON.stringify(state)); } catch (e) {}
    };
    if (now) write(); else saveTimer = setTimeout(write, 350);
  }

  function lessonById(id) {
    for (var i = 0; i < catalog.lessons.length; i++) if (catalog.lessons[i].id === id) return catalog.lessons[i];
    return null;
  }

  /* ---------- 统计：完成数 / 答对数 / XP / 等级 / 徽章 ---------- */
  function stats() {
    var totals = catalog.totals || {};
    var lessons = catalog.lessons || [];
    var done = 0, correct = 0, questions = 0;
    lessons.forEach(function (l) {
      if (state.done[l.id]) done++;
      var saved = state.quiz[l.id] || {};
      (l.answers || []).forEach(function (ans, qi) {
        questions++;
        if (saved[qi] === ans) correct++;
      });
    });
    var xp = done * 10 + correct * 2;
    var step = totals.levelStep || 80;
    var titles = totals.levels || ['初来乍到'];
    var level = Math.min(titles.length, Math.floor(xp / step) + 1);
    var isMax = level >= titles.length;
    var inLevel = xp - (level - 1) * step;
    var pct = isMax ? 100 : Math.round(inLevel / step * 100);
    var next = isMax ? 0 : step - inLevel;

    var trackStats = {};
    (catalog.tracks || []).forEach(function (t) {
      var d = 0;
      (t.lessonIds || []).forEach(function (id) { if (state.done[id]) d++; });
      trackStats[t.id] = { done: d, total: (t.lessonIds || []).length };
    });

    var webTrack = (catalog.tracks || []).filter(function (t) { return t.id === 'web'; })[0];
    var webFirst4 = webTrack ? webTrack.lessonIds.slice(0, 4).every(function (id) { return !!state.done[id]; }) : false;
    var total = lessons.length;
    var badges = [
      { id: 'first', glyph: '✦', name: '破冰启程', desc: '完成任意 1 节课', on: done >= 1 },
      { id: 'web', glyph: '⬡', name: '前端骨架', desc: '完成「网站开发」前 4 课', on: webFirst4 },
      { id: 'dify', glyph: '⌘', name: '工作流上手', desc: '完成 4 节 Dify 课程', on: trackStats.dify ? trackStats.dify.done >= 4 : false },
      { id: 'tips', glyph: '✧', name: '效率达人', desc: '完成 4 节技巧课程', on: trackStats.tips ? trackStats.tips.done >= 4 : false },
      { id: 'half', glyph: '◈', name: '半程', desc: '完成一半以上课程', on: total > 0 && done >= Math.ceil(total / 2) },
      { id: 'all', glyph: '★', name: '链路打通', desc: '完成全部课程', on: total > 0 && done >= total }
    ];

    var nextLesson = null;
    for (var i = 0; i < lessons.length; i++) {
      if (!state.done[lessons[i].id]) { nextLesson = lessons[i]; break; }
    }

    return {
      done: done, total: total, correct: correct, questions: questions,
      xp: xp, maxXp: totals.xpMax || (total * 10 + questions * 2),
      level: level, levelTitle: titles[level - 1] || '', pct: pct, next: next,
      isMax: isMax, step: step, tracks: trackStats, badges: badges, nextLesson: nextLesson
    };
  }

  /* ---------- 顶栏徽标同步 ---------- */
  function paintChip() {
    var s = stats();
    var nodes = document.querySelectorAll('[data-hud-text]');
    for (var i = 0; i < nodes.length; i++) nodes[i].textContent = 'Lv.' + s.level + ' · ' + s.done + '/' + s.total;
    var chips = document.querySelectorAll('#hudChip');
    for (var j = 0; j < chips.length; j++) chips[j].setAttribute('href', 'me.html');
  }

  /* ---------- 活跃行为流水（供「我的」每日 / 每周悬赏按日期统计） ----------
     linkseep.activity.v1 → { v:1, events:[{ t:epochMs, k:'lesson|code|card|share', id?:string }] }
     只保留最近 62 天、最多 4000 条，避免长期占用 localStorage。 */
  var ACT_KEY = 'linkseep.activity.v1';
  function loadActivity() {
    var raw = readJSON(ACT_KEY, {});
    return { v: 1, events: Array.isArray(raw.events) ? raw.events : [] };
  }
  function saveActivity(st) {
    var now = Date.now();
    var cutoff = now - 62 * 86400000;
    st.events = st.events.filter(function (e) { return e && e.t >= cutoff && e.t <= now + 86400000; }).slice(-4000);
    writeJSON(ACT_KEY, st);
  }
  function logActivity(kind, id) {
    if (!kind) return;
    var st = loadActivity();
    var e = { t: Date.now(), k: String(kind) };
    if (id) e.id = String(id).slice(0, 60);
    st.events.push(e);
    saveActivity(st);
    try { document.dispatchEvent(new CustomEvent('ls:activity', { detail: { kind: e.k, t: e.t } })); } catch (err) {}
  }
  window.LSActivity = {
    KEY: ACT_KEY, log: logActivity, dayKey: dateKey,
    list: function () { return loadActivity().events.slice(); }
  };

  /* ---------- 写入接口 ---------- */
  function markDone(id) {
    if (!id || state.done[id]) { paintChip(); return { newly: false }; }
    state.done[id] = true;
    state.last = id;
    save(true);
    paintChip();
    logActivity('lesson', id);
    try { document.dispatchEvent(new CustomEvent('ls:progress', { detail: { id: id } })); } catch (e) {}
    return { newly: true };
  }

  function setQuiz(id, qi, value) {
    if (!state.quiz[id] || typeof state.quiz[id] !== 'object') state.quiz[id] = {};
    state.quiz[id][qi] = value;
    state.last = id;
    save(true);
    paintChip();
    return stats();
  }

  function setCode(id, bag) {
    state.code[id] = { html: bag.html || '', css: bag.css || '', js: bag.js || '' };
    save();
  }

  function setWork(id, list) {
    state.work[id] = Array.isArray(list) ? list.slice() : [];
    save(true);
  }

  function setLast(id) {
    if (id) { state.last = id; save(); }
  }

  /* ---------- 进度导出 / 导入（换设备或清缓存前备份） ---------- */
  function exportData() {
    return {
      app: 'linkseep.learn',
      version: 1,
      exportedAt: new Date().toISOString(),
      state: JSON.parse(JSON.stringify(state))
    };
  }

  function importData(payload) {
    var src = payload && payload.state ? payload.state : payload;
    if (!src || typeof src !== 'object' || !src.done || typeof src.done !== 'object') {
      return { ok: false, error: '文件里没有找到学习进度数据' };
    }
    var valid = {};
    (catalog.lessons || []).forEach(function (l) { valid[l.id] = true; });
    var clean = { done: {}, quiz: {}, code: {}, work: {}, last: typeof src.last === 'string' ? src.last : '' };
    Object.keys(src.done).forEach(function (k) { if (valid[k] && src.done[k]) clean.done[k] = true; });
    if (src.quiz && typeof src.quiz === 'object') {
      Object.keys(src.quiz).forEach(function (k) {
        if (valid[k] && src.quiz[k] && typeof src.quiz[k] === 'object') clean.quiz[k] = src.quiz[k];
      });
    }
    if (src.code && typeof src.code === 'object') {
      Object.keys(src.code).forEach(function (k) {
        if (valid[k] && src.code[k] && typeof src.code[k] === 'object') {
          clean.code[k] = { html: String(src.code[k].html || ''), css: String(src.code[k].css || ''), js: String(src.code[k].js || '') };
        }
      });
    }
    if (src.work && typeof src.work === 'object') {
      Object.keys(src.work).forEach(function (k) {
        if (valid[k] && Array.isArray(src.work[k])) clean.work[k] = src.work[k].slice();
      });
    }
    ['done', 'quiz', 'code', 'work', 'last'].forEach(function (key) { state[key] = clean[key]; });
    save(true);
    paintChip();
    try { document.dispatchEvent(new CustomEvent('ls:progress', { detail: { imported: true } })); } catch (e) {}
    return { ok: true, done: Object.keys(clean.done).length };
  }

  window.LSProgress = {
    KEY: KEY,
    catalog: catalog,
    state: state,
    stats: stats,
    exportData: exportData,
    importData: importData,
    lessonById: lessonById,
    isDone: function (id) { return !!state.done[id]; },
    markDone: markDone,
    setQuiz: setQuiz,
    setCode: setCode,
    setWork: setWork,
    setLast: setLast,
    refresh: paintChip
  };

  /* ---------- 提示条 ---------- */
  var toastTimer = null;
  function toast(msg) {
    var t = document.getElementById('toast');
    if (!t) {
      t = document.createElement('div');
      t.className = 'toast';
      t.id = 'toast';
      t.setAttribute('role', 'status');
      t.setAttribute('aria-live', 'polite');
      document.body.appendChild(t);
    }
    t.textContent = msg;
    t.classList.add('is-show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { t.classList.remove('is-show'); }, 3000);
  }
  window.LSToast = toast;

  /* =========================================================
     每日挑战（challenge.html）与术语闪卡（glossary.html）的本地存储
     · linkseep.challenge.v1 → { days:{'YYYY-MM-DD':{c,n,ms,combo}}, wrong:{'课id:题号':次数}, best:{combo,mock,mockTotal} }
     · linkseep.cards.v1     → { known:{'术语id':true} }
     独立于 linkseep.learn.v1：不改变学习进度，也不进学习进度的导出文件
     ========================================================= */
  var CH_KEY = 'linkseep.challenge.v1';
  var CARDS_KEY = 'linkseep.cards.v1';

  function pad2(n) { return n < 10 ? '0' + n : '' + n; }
  function dateKey(d) {
    d = d || new Date();
    return d.getFullYear() + '-' + pad2(d.getMonth() + 1) + '-' + pad2(d.getDate());
  }
  function readJSON(key, fallback) {
    try {
      var raw = JSON.parse(window.localStorage.getItem(key) || 'null');
      return raw && typeof raw === 'object' ? raw : fallback;
    } catch (e) { return fallback; }
  }
  function writeJSON(key, value) {
    try { window.localStorage.setItem(key, JSON.stringify(value)); } catch (e) {}
  }

  function loadChallenge() {
    var raw = readJSON(CH_KEY, {});
    return {
      days: raw.days && typeof raw.days === 'object' ? raw.days : {},
      wrong: raw.wrong && typeof raw.wrong === 'object' ? raw.wrong : {},
      best: raw.best && typeof raw.best === 'object' ? raw.best : { combo: 0, mock: 0, mockTotal: 0 }
    };
  }
  /* 连续打卡：从今天往前数；今天还没做时从昨天开始数（当天结束前不算断签） */
  function challengeStreak(days) {
    var cur = new Date();
    cur.setHours(12, 0, 0, 0);
    if (!days[dateKey(cur)]) cur.setDate(cur.getDate() - 1);
    var n = 0;
    while (days[dateKey(cur)] && n < 3660) { n++; cur.setDate(cur.getDate() - 1); }
    return n;
  }
  function challengeSummary() {
    var s = loadChallenge();
    var today = dateKey();
    return {
      today: today, todayRec: s.days[today] || null, days: s.days, wrong: s.wrong,
      wrongCount: Object.keys(s.wrong).length, best: s.best,
      streak: challengeStreak(s.days), totalDays: Object.keys(s.days).length
    };
  }
  /* 同一天多次挑战：保留答对更多的那次；答对数相同保留用时更短的 */
  function challengeRecordDay(key, rec) {
    var s = loadChallenge();
    var prev = s.days[key];
    if (!prev || rec.c > prev.c || (rec.c === prev.c && rec.ms < (prev.ms || Infinity))) s.days[key] = rec;
    if ((rec.combo || 0) > (s.best.combo || 0)) s.best.combo = rec.combo;
    writeJSON(CH_KEY, s);
    return s;
  }
  function challengeRecordMock(correct, total, combo) {
    var s = loadChallenge();
    if (!s.best.mock || correct > s.best.mock) { s.best.mock = correct; s.best.mockTotal = total; }
    if ((combo || 0) > (s.best.combo || 0)) s.best.combo = combo;
    writeJSON(CH_KEY, s);
    return s;
  }
  function challengeMark(key, isWrong) {
    var s = loadChallenge();
    if (isWrong) s.wrong[key] = (s.wrong[key] || 0) + 1;
    else if (s.wrong[key]) delete s.wrong[key];
    writeJSON(CH_KEY, s);
  }

  function loadCards() {
    var raw = readJSON(CARDS_KEY, {});
    return { known: raw.known && typeof raw.known === 'object' ? raw.known : {} };
  }
  function cardsSet(id, on) {
    var s = loadCards();
    var fresh = !!(on && !s.known[id]);
    if (on) s.known[id] = true; else delete s.known[id];
    writeJSON(CARDS_KEY, s);
    if (fresh) logActivity('card', id);
    return s;
  }

  window.LSChallenge = {
    KEY: CH_KEY, dateKey: dateKey, load: loadChallenge, summary: challengeSummary,
    streak: function () { return challengeStreak(loadChallenge().days); },
    recordDay: challengeRecordDay, recordMock: challengeRecordMock, markWrong: challengeMark
  };
  window.LSCards = {
    KEY: CARDS_KEY, load: loadCards, setKnown: cardsSet,
    reset: function () { writeJSON(CARDS_KEY, { known: {} }); },
    knownIds: function () { return Object.keys(loadCards().known); },
    knownCount: function () { return Object.keys(loadCards().known).length; }
  };

  /* ---------- 代码块复制 ---------- */
  function copyText(text) {
    if (navigator.clipboard && navigator.clipboard.writeText) {
      return navigator.clipboard.writeText(text);
    }
    return new Promise(function (resolve, reject) {
      try {
        var ta = document.createElement('textarea');
        ta.value = text;
        ta.setAttribute('readonly', '');
        ta.style.position = 'fixed';
        ta.style.left = '-9999px';
        document.body.appendChild(ta);
        ta.select();
        var ok = document.execCommand('copy');
        ta.remove();
        if (ok) resolve(); else reject(new Error('copy failed'));
      } catch (e) { reject(e); }
    });
  }

  document.addEventListener('click', function (e) {
    var btn = e.target.closest ? e.target.closest('[data-copy]') : null;
    if (!btn) return;
    var block = btn.closest('.codeblock');
    var code = block ? block.querySelector('pre code') : null;
    if (!code) return;
    var old = btn.textContent;
    copyText(code.textContent).then(function () {
      btn.textContent = '已复制 ✓';
      btn.classList.add('is-copied');
      toast('代码已复制到剪贴板');
      setTimeout(function () { btn.textContent = old; btn.classList.remove('is-copied'); }, 1600);
    }).catch(function () {
      btn.textContent = '请手动复制';
      setTimeout(function () { btn.textContent = old; }, 1600);
    });
  });

  window.LSCopy = copyText;

  /* ---------- 代码演练场：把 {html, css, js} 编码进链接 / 代码块一键打开 ---------- */
  function enc64(str) {
    return btoa(unescape(encodeURIComponent(str))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  }
  function dec64(s) {
    s = s.replace(/-/g, '+').replace(/_/g, '/');
    while (s.length % 4) s += '=';
    return decodeURIComponent(escape(atob(s)));
  }
  window.LSPlayCode = {
    encode: function (code) {
      var o = {};
      if (code && code.html) o.h = String(code.html);
      if (code && code.css) o.c = String(code.css);
      if (code && code.js) o.j = String(code.js);
      return enc64(JSON.stringify(o));
    },
    decode: function (hash) {
      try {
        var m = /(?:^|[#&])p=([A-Za-z0-9\-_]+)/.exec(String(hash || ''));
        if (!m) return null;
        var raw = dec64(m[1]);
        if (!raw || raw.charAt(0) !== '{') return null;
        var o = JSON.parse(raw);
        if (!o || typeof o !== 'object') return null;
        return { html: String(o.h || ''), css: String(o.c || ''), js: String(o.j || '') };
      } catch (e) { return null; }
    }
  };

  /* 正文里带「在演练场运行」的代码块：把代码放进链接 #p=，直接打开演练场并运行 */
  document.addEventListener('click', function (e) {
    var btn = e.target.closest ? e.target.closest('[data-open-play]') : null;
    if (!btn) return;
    var block = btn.closest('.codeblock');
    var code = block ? block.querySelector('pre code') : null;
    if (!code) return;
    var lang = btn.getAttribute('data-open-play') || 'html';
    var payload = { html: '', css: '', js: '' };
    if (lang === 'css') payload.css = code.textContent;
    else if (lang === 'js') payload.js = code.textContent;
    else { payload.html = code.textContent; lang = 'html'; }
    window.location.href = 'playground.html#p=' + window.LSPlayCode.encode(payload);
  });

  /* =========================================================
     全站快速搜索（主页及各页顶栏 .head-search + dialog.qs-dialog）
     · 检索范围：作品（精选 + 本机投稿，自动过滤后台下架）、站点页面、课程、学习路线与术语
     · 快捷键：/ 或 Ctrl/Cmd + K（展厅页保留给展厅内搜索）与全站通用的 Alt + S
     · 样式由全站必载的 site.css 第 11 节提供，不依赖可选加载的 fx.css
     ========================================================= */
  var QS_LIMIT = 10;
  var qsEls = null;
  var qsIndex = null;
  var qsActive = 0;
  var qsHits = [];
  var qsHitCount = 0;
  var qsCommKey = '';
  var qsCommCache = [];
  var isGalleryPage = !!(document.body && document.body.classList.contains('gallery-page'));

  var KIND_BADGE = { lesson: '课', path: '路', term: '词', work: '作', proj: '项', page: '页' };
  var PAGE_EXTRA_HAY = {
    'index.html': '首页 主页 今日学习台',
    'gallery.html': '展厅 剧场 作品',
    'projects.html': '项目矩阵 项目 vue react next python dify 手机 app 下载 源码',
    'gallery-hot.html': '热门 榜单 排行',
    'gallery-more.html': '搜索 筛选 功能 类型 网格',
    'me.html': '学习档案 成就 悬赏 任务 赏金 称号',
    'publish.html': '投稿 上传 编辑作品 源代码',
    'learn.html': '课程 教程 进度',
    'glossary.html': '术语 闪卡 背单词',
    'quest.html': '闯关 关卡 算法练习',
    'playground.html': '代码 运行 编辑器 沙箱'
  };

  function readLsJson(key) {
    try { return JSON.parse(window.localStorage.getItem(key) || 'null'); } catch (e) { return null; }
  }

  function hiddenWorkMap() {
    var m = {}, a = readLsJson('linkseep.admin.v1');
    if (a && a.works && typeof a.works === 'object') {
      Object.keys(a.works).forEach(function (k) { if (a.works[k] && a.works[k].hidden) m[k] = true; });
    }
    return m;
  }

  function withPinyin(hay) {
    var PY = window.LSPinyin || null;
    if (!PY) return { pyFull: '', pyInit: '' };
    var clean = String(hay || '').toLowerCase();
    return { pyFull: PY.full(clean).replace(/\s+/g, ''), pyInit: PY.initials(clean).replace(/\s+/g, '') };
  }

  function wrapQsItem(it) {
    var py = withPinyin(it.hay);
    return { l: it, title: it.title.toLowerCase(), hay: it.hay, pyFull: py.pyFull, pyInit: py.pyInit };
  }

  /* 本机投稿实时读取：即使当前页没引入 community.js（如关于页、课程页）也能搜到刚发布的作品 */
  function communityQsItems(hiddenMap) {
    var raw = window.LSCommunity && Array.isArray(window.LSCommunity.list)
      ? window.LSCommunity.list
      : readLsJson('linkseep.community.v1');
    if (!Array.isArray(raw) || !raw.length) return [];
    var sig = raw.map(function (p) { return p && (p.id || '') + ':' + (p.title || ''); }).join('|');
    if (sig === qsCommKey) return qsCommCache.filter(function (it) { return !hiddenMap[it.l.id]; });
    qsCommKey = sig;
    qsCommCache = [];
    raw.forEach(function (p) {
      if (!p || typeof p !== 'object' || !p.id || !p.title) return;
      var id = String(p.id);
      var category = String(p.category || '个人项目');
      qsCommCache.push(wrapQsItem({
        kind: 'work', id: id, community: true,
        href: 'work.html#' + encodeURIComponent(id),
        title: String(p.title),
        meta: '作品 · 访客投稿 · ' + category + (p.author ? ' · ' + p.author : ''),
        hay: [p.title, p.en, category, p.author, (p.tags || []).join(' '), (p.tech || []).join(' '), p.summary, '作品 投稿'].join(' ').toLowerCase()
      }));
    });
    return qsCommCache.filter(function (it) { return !hiddenMap[it.l.id]; });
  }

  function buildQsIndex() {
    if (qsIndex) return qsIndex;
    var tracksById = {};
    (catalog.tracks || []).forEach(function (t) { tracksById[t.id] = t.name; });
    var items = (catalog.lessons || []).map(function (l) {
      return {
        kind: 'lesson', id: l.id, track: l.track, href: l.href, title: l.title,
        meta: '课程 · ' + (tracksById[l.track] || '') + ' · 约 ' + l.minutes + ' 分钟 · ' + (l.kind === 'code' ? '代码练习' : '动手清单'),
        hay: String(l.search || [l.title, l.en, l.goal].join(' ')).toLowerCase()
      };
    }).concat((catalog.paths || []).map(function (p) {
      return {
        kind: 'path', id: p.id, href: 'paths.html#path-' + p.id, title: p.name,
        meta: '学习路线 · ' + p.level + ' · ' + p.lessons + ' 节课 · ' + p.minutes + ' 分钟',
        hay: [p.name, p.en, p.level, p.goal, '学习路线'].join(' ').toLowerCase()
      };
    })).concat((catalog.glossary || []).map(function (g) {
      return {
        kind: 'term', id: g.id, href: 'glossary.html#term-' + g.id, title: g.term + (g.en ? ' · ' + g.en : ''),
        meta: '术语表 · ' + g.cat + ' · ' + String(g.def).slice(0, 26) + (String(g.def).length > 26 ? '…' : ''),
        hay: [g.term, g.en, g.cat, String(g.def).slice(0, 80)].join(' ').toLowerCase()
      };
    }));

    var seenPages = {};
    (catalog.pages || []).forEach(function (pg) {
      if (!pg || !pg.href || seenPages[pg.href]) return;
      seenPages[pg.href] = true;
      items.push({
        kind: 'page', id: 'page:' + pg.href, href: pg.href, title: String(pg.title).replace(/（.*）$/, ''),
        meta: '站点页面 · ' + String(pg.title),
        hay: [pg.title, pg.href, PAGE_EXTRA_HAY[pg.href] || '页面'].join(' ').toLowerCase()
      });
    });
    (catalog.tracks || []).forEach(function (t) {
      if (!t.page || seenPages[t.page]) return;
      seenPages[t.page] = true;
      items.push({
        kind: 'page', id: 'track:' + t.id, href: t.page, title: t.name,
        meta: '课程方向 · ' + (t.lessonIds || []).length + ' 节课 · ' + (t.kicker || ''),
        hay: [t.name, t.en, t.kicker, t.desc, '课程方向'].join(' ').toLowerCase()
      });
    });

    var hiddenMap = hiddenWorkMap();
    (catalog.works || []).forEach(function (w) {
      if (!w || !w.id || hiddenMap[w.id]) return;
      items.push({
        kind: 'work', id: w.id, href: w.href || ('work.html#' + encodeURIComponent(w.id)),
        title: w.title,
        meta: '作品 · ' + (w.category || '精选作品') + (w.num ? ' · ' + w.num + ' 号展品' : ''),
        hay: [w.title, w.en, w.category, (w.tags || []).join(' '), (w.tech || []).join(' '), w.summary, '作品 展品'].join(' ').toLowerCase()
      });
    });

    (catalog.matrix || []).forEach(function (w) {
      if (!w || !w.id || !w.title) return;
      items.push({
        kind: 'proj', id: 'proj:' + w.id, href: w.href || ('projects.html#' + encodeURIComponent(w.id)),
        title: w.title,
        meta: '项目矩阵 · ' + (w.catName || '项目') + (w.badge ? ' · ' + w.badge : ''),
        hay: [w.title, w.en, w.catName, w.badge, (w.stack || []).join(' '), w.summary, '项目矩阵 项目 源码 下载'].join(' ').toLowerCase()
      });
    });

    qsIndex = items.map(wrapQsItem);
    return qsIndex;
  }

  function qsTermScore(it, t, c) {
    if (it.title === t) return 120;
    if (it.title.indexOf(t) === 0) return 80;
    if (it.title.indexOf(t) !== -1) return 60;
    if (it.hay.indexOf(t) !== -1) return 35;
    if (c && ((it.pyFull && it.pyFull.indexOf(c) !== -1) || (it.pyInit && it.pyInit.indexOf(c) !== -1))) return 24;
    return 0;
  }

  function ensureQs() {
    if (qsEls) return qsEls;
    var d = document.createElement('dialog');
    d.className = 'qs-dialog';
    d.id = 'quickSearch';
    d.setAttribute('aria-labelledby', 'qsTitle');
    d.innerHTML =
      '<div class="qs-inner">' +
        '<div class="qs-head">' +
          '<h2 id="qsTitle" class="sr-only">全站快速搜索</h2>' +
          '<label class="sr-only" for="qsInput">搜索作品、课程、页面、路线与术语</label>' +
          '<svg class="search-ico" viewBox="0 0 20 20" aria-hidden="true" width="18" height="18"><circle cx="8.8" cy="8.8" r="5.3"/><path d="M12.8 12.8 17 17"/></svg>' +
          '<input id="qsInput" type="search" placeholder="搜索全站：作品、课程、页面、路线与术语（如 潮汐 / Dify / buju）" autocomplete="off" spellcheck="false" aria-controls="qsResults" aria-describedby="qsCount">' +
          '<button type="button" class="qs-clear" id="qsClear" aria-label="清空搜索关键词" hidden>清空</button>' +
          '<button type="button" class="btn-sm qs-close" id="qsClose">关闭 <kbd>Esc</kbd></button>' +
        '</div>' +
        '<p class="qs-count" id="qsCount" role="status" aria-live="polite"></p>' +
        '<ul class="qs-results" id="qsResults"></ul>' +
        '<p class="qs-hint"><kbd>↑</kbd> <kbd>↓</kbd> 选择 · <kbd>Enter</kbd> 打开 · <kbd>Esc</kbd> 关闭</p>' +
      '</div>';
    document.body.appendChild(d);
    qsEls = {
      dialog: d,
      input: d.querySelector('#qsInput'),
      list: d.querySelector('#qsResults'),
      count: d.querySelector('#qsCount'),
      clear: d.querySelector('#qsClear'),
      close: d.querySelector('#qsClose')
    };
    d.addEventListener('click', function (e) { if (e.target === d) closeQs(); });
    d.addEventListener('close', function () { qsActive = 0; });
    qsEls.close.addEventListener('click', closeQs);
    qsEls.clear.addEventListener('click', function () {
      qsEls.input.value = '';
      qsActive = 0;
      renderQs();
      qsEls.input.focus();
    });
    qsEls.input.addEventListener('input', function () { qsActive = 0; renderQs(); });
    qsEls.input.addEventListener('keydown', function (e) {
      /* 中文等输入法候选词阶段（composition）不响应上下选择与回车跳转 */
      if (e.isComposing || e.keyCode === 229) return;
      if (e.key === 'ArrowDown') { e.preventDefault(); moveQs(1); }
      else if (e.key === 'ArrowUp') { e.preventDefault(); moveQs(-1); }
      else if (e.key === 'Enter') {
        var item = qsHits[qsActive];
        if (item) { e.preventDefault(); closeQs(); window.location.href = item.l.href; }
      }
    });
    return qsEls;
  }

  function qsRow(item, extraClass) {
    var l = item.l;
    var li = document.createElement('li');
    li.className = 'qs-item' + (extraClass ? ' ' + extraClass : '') + (l.kind ? ' is-' + l.kind : '');
    var a = document.createElement('a');
    a.href = l.href;
    a.setAttribute('data-qs-item', '');
    var num = document.createElement('span');
    num.className = 'qs-num';
    num.setAttribute('aria-hidden', 'true');
    num.textContent = KIND_BADGE[l.kind] || '课';
    var body = document.createElement('span');
    body.className = 'qs-body';
    var b = document.createElement('b');
    b.textContent = l.title;
    var meta = document.createElement('span');
    meta.className = 'qs-meta';
    meta.textContent = l.meta || '';
    body.appendChild(b);
    body.appendChild(meta);
    var go = document.createElement('span');
    go.className = 'qs-go';
    go.setAttribute('aria-hidden', 'true');
    go.textContent = '→';
    a.appendChild(num);
    a.appendChild(body);
    a.appendChild(go);
    li.appendChild(a);
    a.addEventListener('mouseenter', function () { setQsActive(Array.prototype.indexOf.call(qsEls.list.children, li)); });
    /* 先关掉浮层再跳转：跳到本页其他 hash（如 work.html#另一个作品）时也不会留着遮罩 */
    a.addEventListener('click', closeQs);
    return li;
  }

  function setQsActive(i) {
    if (!qsEls) return;
    var nodes = qsEls.list.querySelectorAll('.qs-item');
    if (!nodes.length) return;
    qsActive = (i + nodes.length) % nodes.length;
    Array.prototype.forEach.call(nodes, function (n, k) {
      n.classList.toggle('is-active', k === qsActive);
    });
    var cur = nodes[qsActive];
    if (cur && cur.scrollIntoView) cur.scrollIntoView({ block: 'nearest' });
  }

  function moveQs(delta) {
    if (!qsHitCount) return;
    setQsActive((qsActive + delta + qsHitCount) % qsHitCount);
  }

  function renderQs() {
    if (!qsEls) return;
    var q = qsEls.input.value;
    qsEls.clear.hidden = !q;
    var rawTerms = String(q || '').toLowerCase().trim().split(/\s+/).filter(Boolean);
    var terms = rawTerms.map(function (t) { return { t: t, c: t.replace(/\s+/g, '') }; });
    var index = buildQsIndex();
    var hiddenMap = hiddenWorkMap();
    var staticFiltered = index.filter(function (x) { return !(x.l.kind === 'work' && hiddenMap[x.l.id]); });
    qsEls.list.innerHTML = '';
    qsActive = 0;
    if (!terms.length) {
      var s = stats();
      var picks = [];
      if (s.nextLesson) picks.push(s.nextLesson);
      ['dify-intro', 'tips-devtools', 'how-web-works'].forEach(function (id) {
        var l = lessonById(id);
        if (l && picks.indexOf(l) === -1) picks.push(l);
      });
      var all = staticFiltered.concat(communityQsItems(hiddenMap));
      qsHits = picks.slice(0, 4).map(function (l) {
        return all.filter(function (x) { return x.l.kind === 'lesson' && x.l.id === l.id; })[0] || wrapQsItem({ kind: 'lesson', id: l.id, href: l.href, title: l.title, meta: '课程 · ' + l.title, hay: l.title.toLowerCase() });
      });
      qsHitCount = qsHits.length;
      qsEls.count.textContent = (s.nextLesson ? '继续学习，或直接搜索 ' : '输入关键词搜索 ') + all.length + ' 项作品、页面、课程、路线与术语';
      qsHits.forEach(function (it) { qsEls.list.appendChild(qsRow(it, 'is-suggest')); });
      setQsActive(0);
      return;
    }
    var pool = staticFiltered.concat(communityQsItems(hiddenMap));
    var hits = [];
    pool.forEach(function (it, order) {
      var score = 0;
      for (var i = 0; i < terms.length; i++) {
        var sc = qsTermScore(it, terms[i].t, terms[i].c);
        if (!sc) return;
        score += sc;
      }
      hits.push({ item: it, score: score, order: order });
    });
    hits.sort(function (a, b) { return b.score !== a.score ? b.score - a.score : a.order - b.order; });
    var total = hits.length;
    qsHits = hits.slice(0, QS_LIMIT).map(function (h) { return h.item; });
    qsHitCount = qsHits.length;
    qsEls.count.textContent = total
      ? '找到 ' + total + ' 条相关结果' + (total > QS_LIMIT ? '（显示前 ' + QS_LIMIT + ' 条）' : '')
      : '没有找到与「' + q.trim() + '」相关的作品、课程或页面';
    if (!total) {
      var li = document.createElement('li');
      li.className = 'qs-empty';
      li.textContent = '换个关键词试试：作品名（潮汐 / 玻璃）、页面名（悬赏 / 闯关 / 更多作品）、课程（Dify / RAG）或拼音 buju。';
      qsEls.list.appendChild(li);
      return;
    }
    qsHits.forEach(function (it) { qsEls.list.appendChild(qsRow(it)); });
    setQsActive(0);
  }

  function openQs() {
    var els = ensureQs();
    if (els.dialog.open) { try { els.input.focus(); } catch (e) {} return; }
    /* 打开前先关掉其他原生 dialog，避免多层 modal 叠放 */
    Array.prototype.forEach.call(document.querySelectorAll('dialog[open]'), function (other) {
      if (other !== els.dialog) { try { other.close(); } catch (e) {} }
    });
    if (typeof els.dialog.showModal === 'function') els.dialog.showModal();
    else els.dialog.setAttribute('open', '');
    els.input.value = '';
    els.clear.hidden = true;
    renderQs();
    try { els.input.focus(); } catch (e) {}
  }

  function closeQs() {
    if (!qsEls || !qsEls.dialog.open) return;
    if (typeof qsEls.dialog.close === 'function') qsEls.dialog.close();
    else qsEls.dialog.removeAttribute('open');
  }

  function injectHeadSearch() {
    var headIn = document.querySelector('.site-head-in');
    if (!headIn || headIn.querySelector('[data-quick-search]')) return;
    var chip = headIn.querySelector('#hudChip');
    var btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'head-search';
    btn.setAttribute('data-quick-search', '');
    btn.setAttribute('aria-haspopup', 'dialog');
    btn.setAttribute('aria-label', isGalleryPage ? '搜索 Alt S（全站搜索）' : '全站搜索（快捷键 / 或 Ctrl K）');
    btn.setAttribute('aria-keyshortcuts', isGalleryPage ? 'Alt+S' : '/ Control+K');
    btn.innerHTML = '<svg viewBox="0 0 20 20" aria-hidden="true" width="16" height="16"><circle cx="8.8" cy="8.8" r="5.3"/><path d="M12.8 12.8 17 17"/></svg>' +
      '<span class="head-search-label">搜索</span><kbd class="head-search-kbd" aria-hidden="true">' + (isGalleryPage ? 'Alt S' : '/') + '</kbd>';
    if (chip && chip.parentNode) chip.parentNode.insertBefore(btn, chip);
    else headIn.appendChild(btn);
    btn.addEventListener('click', openQs);
  }

  function anyModalOpen() {
    if (document.querySelector('dialog[open]')) return true;
    if (document.querySelector('.search-modal.is-open')) return true;
    if (document.body && document.body.classList.contains('ls-overlay')) return true;
    return false;
  }

  document.addEventListener('keydown', function (e) {
    if (e.isComposing || e.keyCode === 229) return;
    var t = e.target || {};
    var tag = (t.tagName || '').toLowerCase();
    var typing = tag === 'input' || tag === 'textarea' || tag === 'select' || t.isContentEditable;
    var qsOpen = !!(qsEls && qsEls.dialog.open);

    /* Alt + S：全站通用（含展厅页）的全站搜索快捷键 */
    if (e.altKey && !e.ctrlKey && !e.metaKey && !e.shiftKey && (e.key === 's' || e.key === 'S')) {
      if (!qsOpen && anyModalOpen()) return;
      e.preventDefault();
      openQs();
      return;
    }

    /* 展厅页把 Ctrl+K 留给展厅展品搜索（顶栏按钮旁已标注），避免两个搜索弹窗同时打开 */
    if ((e.ctrlKey || e.metaKey) && !e.altKey && (e.key === 'k' || e.key === 'K')) {
      if (isGalleryPage) return;
      if (!qsOpen && anyModalOpen()) return;
      e.preventDefault();
      openQs();
      return;
    }

    if (typing || e.ctrlKey || e.metaKey || e.altKey) return;
    if (e.key === '/') {
      if (isGalleryPage || anyModalOpen()) return;
      e.preventDefault();
      openQs();
    }
  });

  injectHeadSearch();

  /* ---------- PWA：仅在 http(s) 环境注册 Service Worker（file:// 双击打开时自动跳过） ---------- */
  if ('serviceWorker' in navigator && /^https?:$/.test(location.protocol)) {
    window.addEventListener('load', function () {
      try { navigator.serviceWorker.register('sw.js').catch(function () {}); } catch (e) {}
    });
  }

  /* 管理员在后台隐藏（下架）的作品：静态列表里的入口一并隐藏（档案页 / 展厅由各自脚本整页过滤） */
  (function hideDownWorks() {
    try {
      var a = JSON.parse(window.localStorage.getItem('linkseep.admin.v1') || 'null');
      var works = a && a.works;
      if (!works) return;
      var links = document.querySelectorAll('a[href^="work.html#"]');
      for (var i = 0; i < links.length; i++) {
        var raw = links[i].getAttribute('href') || '';
        var id = raw.indexOf('#') >= 0 ? raw.slice(raw.indexOf('#') + 1) : '';
        try { id = decodeURIComponent(id); } catch (e) { id = ''; }
        if (!id || !works[id] || !works[id].hidden) continue;
        var box = links[i].closest ? (links[i].closest('li') || links[i].closest('.fx-slide')) : null;
        if (box) box.hidden = true;
      }
    } catch (e) {}
  })();

  /* ---------- 全局体验：右下角返回顶部 + 卡片封面加载失败兜底 ---------- */
  (function globalUxPolish() {
    if (!document.body || document.getElementById('lsBackTop')) return;
    var btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'ls-backtop';
    btn.id = 'lsBackTop';
    btn.setAttribute('aria-label', '返回顶部');
    btn.setAttribute('title', '返回顶部');
    btn.innerHTML = '<svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 19V5M5 12l7-7 7 7"/></svg>';
    document.body.appendChild(btn);

    var ticking = false;
    function updateBtn() {
      ticking = false;
      var y = window.pageYOffset || document.documentElement.scrollTop || 0;
      btn.classList.toggle('is-show', y > 480);
    }
    window.addEventListener('scroll', function () {
      if (!ticking) { ticking = true; window.requestAnimationFrame(updateBtn); }
    }, { passive: true });
    updateBtn();
    btn.addEventListener('click', function () {
      var reduce = false;
      try { reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches; } catch (e) {}
      window.scrollTo({ top: 0, behavior: reduce ? 'auto' : 'smooth' });
      try { window.LSToast('已返回页面顶部'); } catch (e) {}
    });

    var FALLBACK_SVG = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(
      '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 640 400" width="640" height="400">' +
      '<defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#0f2038"/><stop offset="1" stop-color="#183b56"/></linearGradient></defs>' +
      '<rect width="640" height="400" fill="url(#g)"/><circle cx="320" cy="180" r="46" fill="none" stroke="#4fd8ff" stroke-width="4" opacity="0.7"/>' +
      '<path d="M296 180h48M320 156v48" stroke="#4fd8ff" stroke-width="4" stroke-linecap="round"/>' +
      '<text x="320" y="272" text-anchor="middle" fill="#bfe9ff" font-family="sans-serif" font-size="24" font-weight="700">LinkSeep 作品封面</text>' +
      '</svg>'
    );
    document.addEventListener('error', function (e) {
      var el = e.target;
      if (!el || el.tagName !== 'IMG' || el.getAttribute('data-ls-fallback') === '1') return;
      if (!el.closest || !el.closest('.gx-card, .work-card, .mp-card-cover, .work-related-card, .gx-recent-item, .gx-favside-item, .gx-fav-item, .pub-card')) return;
      el.setAttribute('data-ls-fallback', '1');
      el.src = FALLBACK_SVG;
    }, true);
  })();

  paintChip();
})();
