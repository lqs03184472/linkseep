/* =========================================================
   LinkSeep Team · 「我的」任务悬赏与成就数据引擎 bounty.js
   ---------------------------------------------------------
   · 纯本地模式：赏金与领取记录存 linkseep.bounty.v1（虚拟积分，不可提现）
   · 每日任务按自然日重置（次日 00:00）；每周任务按周一 00:00 重置
   · 进度来自真实数据：课程 LSProgress + 活动流水 LSActivity（linkseep.activity.v1）
     + 每日挑战 linkseep.challenge.v1 + 闪卡 linkseep.cards.v1
     + 闯关 linkseep.quest.v1 + 演练场 linkseep.play.v1 + 投稿 linkseep.community.v1
   ========================================================= */
(function () {
  'use strict';

  var KEY = 'linkseep.bounty.v1';
  var NAME_KEY = 'linkseep.record.name';
  var QUEST_TOTAL = 32;

  function pad2(n) { return n < 10 ? '0' + n : '' + n; }
  function dayKey(d) {
    d = d instanceof Date ? d : new Date(d || Date.now());
    return d.getFullYear() + '-' + pad2(d.getMonth() + 1) + '-' + pad2(d.getDate());
  }
  function readJSON(key, fallback) {
    try {
      var raw = JSON.parse(localStorage.getItem(key) || 'null');
      if (Array.isArray(fallback)) return Array.isArray(raw) ? raw : fallback;
      return raw && typeof raw === 'object' ? raw : fallback;
    } catch (e) { return fallback; }
  }
  function saveState(st) {
    try { localStorage.setItem(KEY, JSON.stringify(st)); } catch (e) {}
  }

  /* ---------- 周期：每日 / 每周（周一起算） ---------- */
  function mondayOf(d) {
    d = d instanceof Date ? new Date(d.getTime()) : new Date(d || Date.now());
    d.setHours(0, 0, 0, 0);
    var shift = (d.getDay() + 6) % 7; /* 周一=0 … 周日=6 */
    d.setDate(d.getDate() - shift);
    return d;
  }
  function periodInfo(type, now) {
    var t = now instanceof Date ? new Date(now.getTime()) : new Date(now || Date.now());
    t.setHours(0, 0, 0, 0);
    var start;
    if (type === 'w') start = mondayOf(t);
    else start = t;
    var end = new Date(start.getTime());
    end.setDate(end.getDate() + (type === 'w' ? 7 : 1));
    var ref = now || Date.now();
    var refMs = ref instanceof Date ? ref.getTime() : ref;
    return {
      type: type, start: start, end: end,
      key: dayKey(start), endKey: dayKey(new Date(end.getTime() - 1000)),
      startMs: start.getTime(), endMs: end.getTime(),
      resetMs: Math.max(0, end.getTime() - refMs)
    };
  }

  /* ---------- 任务目录 ---------- */
  var DAILY_TASKS = [
    { id: 'd-code', type: 'd', icon: '⌘', kind: 'code', title: '每日练代码', desc: '在代码演练场运行代码、课程里运行练习或闯关运行测试，累计 3 次。', goal: 3, reward: 30, href: 'playground.html', cta: '去练代码' },
    { id: 'd-share', type: 'd', icon: '↗', kind: 'share', action: 'share', title: '分享 LinkSeep', desc: '把网站分享给朋友：调起系统分享，或复制专属邀请文案粘贴给好友。', goal: 1, reward: 25, action2: '立即分享', href: 'index.html' },
    { id: 'd-challenge', type: 'd', icon: '✓', kind: 'challenge', title: '每日挑战打卡', desc: '完成今天的 5 题每日挑战（答完自动打卡），保持你的连续记录。', goal: 1, reward: 30, href: 'challenge.html', cta: '去答题' },
    { id: 'd-lesson', type: 'd', icon: '✦', kind: 'lesson', title: '今天学一课', desc: '读完任意 1 节短课并点击「我学完了」，自动计入今日进度。', goal: 1, reward: 20, href: 'learn.html', cta: '去学课' },
    { id: 'd-cards', type: 'd', icon: '◈', kind: 'card', title: '术语闪卡热身', desc: '在术语闪卡里把 3 张新卡片标为「认识」（取消重标不计）。', goal: 3, reward: 20, href: 'glossary.html#cards', cta: '去翻闪卡' },
    { id: 'd-quest', type: 'd', icon: '⚑', kind: 'quest', title: '闯关赢一局', desc: '今天新通关 1 个代码闯关关卡（已通关的关卡重复刷不计入）。', goal: 1, reward: 35, href: 'quest.html', cta: '去闯关' }
  ];
  var WEEKLY_TASKS = [
    { id: 'w-publish', type: 'w', icon: '★', kind: 'publish', title: '发布作品进展厅', desc: '本周在「发布作品」页新提交并上架 1 件自己的作品。', goal: 1, reward: 120, href: 'publish.html', cta: '去发布' },
    { id: 'w-code', type: 'w', icon: '⌘', kind: 'code', title: '每周代码特训', desc: '本周累计练习代码 15 次（演练场 / 课程练习 / 闯关测试均可）。', goal: 15, reward: 90, href: 'playground.html', cta: '去练代码' },
    { id: 'w-lesson', type: 'w', icon: '✦', kind: 'lesson', title: '每周进阶三课', desc: '本周新完成 3 节短课，稳步把学习路线往前推。', goal: 3, reward: 80, href: 'learn.html', cta: '去选课' },
    { id: 'w-quest', type: 'w', icon: '⚑', kind: 'quest', title: '闯关推进五关', desc: '本周新通关 5 个代码闯关关卡，从基础一路打到进阶。', goal: 5, reward: 100, href: 'quest.html', cta: '去闯关' },
    { id: 'w-challenge', type: 'w', icon: '✓', kind: 'challenge', title: '挑战全勤周', desc: '本周累计完成 4 天的每日挑战，把刷题变成习惯。', goal: 4, reward: 80, href: 'challenge.html', cta: '去挑战' },
    { id: 'w-share', type: 'w', icon: '↗', kind: 'share', action: 'share', title: '口碑安利官', desc: '本周累计分享 LinkSeep 网站 3 次，邀请朋友一起来学。', goal: 3, reward: 60, action2: '立即分享', href: 'index.html' }
  ];
  var ALL_TASKS = DAILY_TASKS.concat(WEEKLY_TASKS);
  var CHESTS = {
    d: { id: 'chest-d', type: 'd', title: '每日全勤宝箱', reward: 40, desc: '今日 6 项每日任务全部达成后开启（未领的任务赏金会一并发放）。' },
    w: { id: 'chest-w', type: 'w', title: '每周全勤宝箱', reward: 120, desc: '本周 6 项每周任务全部达成后开启（未领的任务赏金会一并发放）。' }
  };

  var TITLES = [
    { id: 't-novice', name: '链路新秀', price: 0, glyph: '✦', desc: '加入 LinkSeep 的起步称号，每位学习者默认拥有。' },
    { id: 't-maker', name: '代码匠人', price: 120, glyph: '⌘', desc: '靠每日练习打磨出来的手感，授予认真写代码的你。' },
    { id: 't-ambassador', name: '安利大使', price: 160, glyph: '↗', desc: '乐于把好东西分享给朋友的学习伙伴专属称号。' },
    { id: 't-star', name: '创作之星', price: 200, glyph: '★', desc: '把想法做成作品摆进展厅的人，值得一颗星。' },
    { id: 't-master', name: '链路掌门人', price: 520, glyph: '◈', desc: '高阶悬赏称号：课程、闯关与创作全面开花的目标勋章。' }
  ];

  /* ---------- 状态读写 ---------- */
  function normalize(st) {
    st = st && typeof st === 'object' ? st : {};
    var s = {
      v: 1,
      coins: Math.max(0, Number(st.coins) || 0),
      earned: Math.max(0, Number(st.earned) || 0),
      spent: Math.max(0, Number(st.spent) || 0),
      claims: st.claims && typeof st.claims === 'object' ? st.claims : {},
      owned: st.owned && typeof st.owned === 'object' ? st.owned : { 't-novice': true },
      equipped: typeof st.equipped === 'string' ? st.equipped : 't-novice',
      log: Array.isArray(st.log) ? st.log.slice(0, 40) : []
    };
    s.owned['t-novice'] = true;
    if (!s.owned[s.equipped]) s.equipped = 't-novice';
    return s;
  }
  function load() {
    var s = normalize(readJSON(KEY, {}));
    prune(s);
    return s;
  }
  function prune(s) {
    var cutoff = dayKey(Date.now() - 70 * 86400000);
    Object.keys(s.claims).forEach(function (k) {
      var parts = k.split('|');
      if (parts.length >= 2 && parts[1] < cutoff) delete s.claims[k];
    });
  }
  function claimKey(type, periodKey, id) { return type + '|' + periodKey + '|' + id; }

  /* ---------- 进度统计 ---------- */
  function activityEvents() {
    if (window.LSActivity && window.LSActivity.list) return window.LSActivity.list();
    var raw = readJSON('linkseep.activity.v1', { events: [] });
    return Array.isArray(raw.events) ? raw.events : [];
  }
  function countEventsIn(kind, startMs, endMs, evs) {
    evs = evs || activityEvents();
    var n = 0;
    for (var i = 0; i < evs.length; i++) {
      var e = evs[i];
      if (e && e.k === kind && e.t >= startMs && e.t < endMs) n++;
    }
    return n;
  }
  function countDaysIn(obj, startKey, endKey) {
    var n = 0;
    if (!obj || typeof obj !== 'object') return 0;
    Object.keys(obj).forEach(function (k) { if (k >= startKey && k < endKey && obj[k]) n++; });
    return n;
  }
  function codeOnDay(dk, play, evs) {
    var n = 0;
    for (var i = 0; i < evs.length; i++) {
      if (evs[i] && evs[i].k === 'code' && dayKey(evs[i].t) === dk) n++;
    }
    if (play && play.day === dk && Number(play.runs) > n) n = Number(play.runs);
    return n;
  }
  function kindCount(kind, info) {
    var evs = activityEvents();
    var sKey = info.key, eKey = dayKey(info.end);
    if (kind === 'code') {
      var play = readJSON('linkseep.play.v1', {});
      var cur = new Date(info.start.getTime()), sum = 0;
      while (cur.getTime() < info.end.getTime()) {
        sum += codeOnDay(dayKey(cur), play, evs);
        cur.setDate(cur.getDate() + 1);
      }
      return sum;
    }
    if (kind === 'challenge') {
      var ch = readJSON('linkseep.challenge.v1', { days: {} });
      return countDaysIn(ch.days, sKey, eKey);
    }
    if (kind === 'quest') {
      var q = readJSON('linkseep.quest.v1', { done: {} });
      var n = 0;
      if (q.done) {
        Object.keys(q.done).forEach(function (id) {
          var at = q.done[id] && q.done[id].at;
          if (typeof at === 'string' && at >= sKey && at < eKey) n++;
        });
      }
      return n;
    }
    if (kind === 'publish') {
      var list = readJSON('linkseep.community.v1', []);
      var p = 0;
      list.forEach(function (it) {
        if (!it || !it.createdAt) return;
        var t = Date.parse(it.createdAt);
        if (!isNaN(t) && t >= info.startMs && t < info.endMs) p++;
      });
      return p;
    }
    return countEventsIn(kind, info.startMs, info.endMs, evs);
  }

  function tasks(type, now) {
    var list = type === 'd' ? DAILY_TASKS : type === 'w' ? WEEKLY_TASKS : ALL_TASKS;
    var st = load();
    var infoD = periodInfo('d', now), infoW = periodInfo('w', now);
    var nextLessonHref = null;
    return list.map(function (def) {
      var info = def.type === 'd' ? infoD : infoW;
      var cur = Math.min(def.goal, Math.max(0, kindCount(def.kind, info)));
      var key = claimKey(def.type, info.key, def.id);
      var claimed = !!st.claims[key];
      var ready = cur >= def.goal && !claimed;
      var href = def.href;
      if (def.id === 'd-lesson' && window.LSProgress) {
        try {
          var nl = window.LSProgress.stats().nextLesson;
          if (nl && nl.href) href = nl.href;
        } catch (e) {}
      }
      return {
        id: def.id, type: def.type, icon: def.icon, kind: def.kind,
        title: def.title, desc: def.desc, goal: def.goal, reward: def.reward,
        href: href, cta: def.cta || def.action2 || '去完成', action: def.action || '',
        cur: cur, pct: Math.min(100, Math.round(cur / def.goal * 100)),
        claimed: claimed, ready: ready,
        state: claimed ? 'claimed' : (ready ? 'ready' : 'todo'),
        key: key, periodKey: info.key
      };
    });
  }

  function addLog(s, label, delta, nowMs) {
    s.log.unshift({ at: nowMs || Date.now(), label: String(label), delta: delta });
    s.log = s.log.slice(0, 40);
  }
  function grantTask(s, task, nowMs) {
    if (s.claims[task.key]) return 0;
    s.claims[task.key] = nowMs;
    s.coins += task.reward;
    s.earned += task.reward;
    addLog(s, task.title, task.reward, nowMs);
    return task.reward;
  }

  function chestInfo(type, now) {
    var meta = CHESTS[type];
    var list = tasks(type, now);
    var doneCount = 0, claimedCount = 0;
    list.forEach(function (t) { if (t.cur >= t.goal) doneCount++; if (t.claimed) claimedCount++; });
    var info = periodInfo(type, now);
    var st = load();
    var claimed = !!st.claims[claimKey(type, info.key, meta.id)];
    var ready = doneCount === list.length && !claimed;
    return {
      id: meta.id, type: type, title: meta.title, desc: meta.desc, reward: meta.reward,
      total: list.length, done: doneCount, claimedTasks: claimedCount,
      claimed: claimed, ready: ready,
      pct: list.length ? Math.round(doneCount / list.length * 100) : 0
    };
  }

  function claimTask(id, now) {
    var def = null;
    for (var i = 0; i < ALL_TASKS.length; i++) if (ALL_TASKS[i].id === id) def = ALL_TASKS[i];
    if (!def) return { ok: false, reason: 'unknown' };
    var info = periodInfo(def.type, now);
    var nowMs = (now && (now.getTime ? now.getTime() : now)) || Date.now();
    var st = load();
    var key = claimKey(def.type, info.key, def.id);
    if (st.claims[key]) return { ok: false, reason: 'claimed' };
    var t = tasks(def.type, now).filter(function (x) { return x.id === id; })[0];
    if (!t || t.cur < def.goal) return { ok: false, reason: 'incomplete', cur: t ? t.cur : 0, goal: def.goal };
    var gained = grantTask(st, { key: key, reward: def.reward, title: def.title }, nowMs);
    saveState(st);
    emitChange();
    return { ok: true, id: def.id, reward: gained, balance: st.coins };
  }

  function claimChest(type, now) {
    var meta = CHESTS[type];
    if (!meta) return { ok: false, reason: 'unknown' };
    var nowMs = (now && (now.getTime ? now.getTime() : now)) || Date.now();
    var c = chestInfo(type, now);
    if (c.claimed) return { ok: false, reason: 'claimed' };
    if (!c.ready) return { ok: false, reason: 'incomplete', done: c.done, total: c.total };
    var info = periodInfo(type, now);
    var st = load();
    var total = 0;
    tasks(type, now).forEach(function (t) {
      if (!t.claimed) total += grantTask(st, { key: claimKey(type, info.key, t.id), reward: t.reward, title: t.title }, nowMs);
    });
    st.claims[claimKey(type, info.key, meta.id)] = nowMs;
    st.coins += meta.reward;
    st.earned += meta.reward;
    total += meta.reward;
    addLog(st, meta.title, meta.reward, nowMs);
    saveState(st);
    emitChange();
    return { ok: true, coins: total, chest: meta.reward, balance: st.coins };
  }

  function claimAll(now) {
    var nowMs = (now && (now.getTime ? now.getTime() : now)) || Date.now();
    var st = load();
    var count = 0, coins = 0, chests = 0;
    var infoD = periodInfo('d', now), infoW = periodInfo('w', now);
    tasks('a', now).forEach(function (t) {
      if (t.ready) {
        coins += grantTask(st, { key: t.key, reward: t.reward, title: t.title }, nowMs);
        count++;
      }
    });
    ['d', 'w'].forEach(function (type) {
      var info = type === 'd' ? infoD : infoW;
      var meta = CHESTS[type];
      var allDone = tasks(type, now).every(function (t) { return t.cur >= t.goal; });
      var ck = claimKey(type, info.key, meta.id);
      if (allDone && !st.claims[ck]) {
        st.claims[ck] = nowMs;
        st.coins += meta.reward; st.earned += meta.reward;
        addLog(st, meta.title, meta.reward, nowMs);
        coins += meta.reward; chests++;
      }
    });
    saveState(st);
    emitChange();
    return { count: count, chests: chests, coins: coins, balance: st.coins };
  }

  /* ---------- 称号兑换与佩戴 ---------- */
  function buyTitle(id, now) {
    var t = TITLES.filter(function (x) { return x.id === id; })[0];
    if (!t) return { ok: false, reason: 'unknown' };
    var st = load();
    if (st.owned[id]) { st.equipped = id; saveState(st); emitChange(); return { ok: true, owned: true, equipped: true, balance: st.coins }; }
    if (st.coins < t.price) return { ok: false, reason: 'not-enough', need: t.price - st.coins };
    st.coins -= t.price;
    st.spent += t.price;
    st.owned[id] = true;
    st.equipped = id;
    addLog(st, '兑换称号「' + t.name + '」', -t.price, (now && now.getTime ? now.getTime() : now) || Date.now());
    saveState(st);
    emitChange();
    return { ok: true, bought: true, equipped: true, balance: st.coins };
  }
  function equipTitle(id) {
    var st = load();
    if (!st.owned[id]) return { ok: false, reason: 'not-owned' };
    st.equipped = id;
    saveState(st);
    emitChange();
    return { ok: true, equipped: id };
  }
  function titleInfo(id) {
    return TITLES.filter(function (x) { return x.id === id; })[0] || TITLES[0];
  }

  function emitChange() {
    try { document.dispatchEvent(new CustomEvent('ls:bounty', { detail: {} })); } catch (e) {}
  }

  /* ---------- 昵称（与学习记录 record.html 共用同一个键） ---------- */
  function getName() {
    try { return String(localStorage.getItem(NAME_KEY) || '').slice(0, 24); } catch (e) { return ''; }
  }
  function setName(v) {
    v = String(v == null ? '' : v).trim().slice(0, 24);
    try { localStorage.setItem(NAME_KEY, v); } catch (e) {}
    emitChange();
    return v;
  }

  /* ---------- 分享网站 ---------- */
  function shareUrl() {
    try {
      var loc = window.location;
      if (/^https?:$/.test(loc.protocol) && !/^(localhost|127\.0\.0\.1|0\.0\.0\.0)$/.test(loc.hostname)) {
        return loc.origin + loc.pathname.replace(/[^/]*$/, '');
      }
    } catch (e) {}
    return 'https://linkseep-cloud.onrender.com/';
  }
  function sharePayload() {
    var s = window.LSProgress ? window.LSProgress.stats() : { level: 1, done: 0 };
    var text = '我在 LinkSeep 学到 Lv.' + s.level + '（已完成 ' + s.done + ' 节实战短课），这里有 Web 开发、Dify 工作流、术语闪卡和 32 关代码闯关，一起来练！';
    return { title: 'LinkSeep · 链路渗透工作室', text: text, url: shareUrl() };
  }
  function recordShare() {
    if (window.LSActivity) window.LSActivity.log('share');
    else {
      var st = load(); emitChange();
    }
  }
  function share() {
    var p = sharePayload();
    /* file:// 本地打开时系统分享面板可能不可用或挂起，直接走复制分享文案 */
    if (typeof navigator !== 'undefined' && typeof navigator.share === 'function' && window.location.protocol !== 'file:') {
      return navigator.share(p).then(function () {
        recordShare();
        return { ok: true, mode: 'native' };
      }).catch(function (err) {
        var name = err && err.name;
        if (name === 'AbortError' || /cancel/i.test(String((err && err.message) || ''))) return { ok: false, reason: 'cancelled' };
        return copyShare(p);
      });
    }
    return copyShare(p);
  }
  function legacyCopy(text) {
    return new Promise(function (resolve) {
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
        resolve(!!ok);
      } catch (e) { resolve(false); }
    });
  }
  function copyShare(p) {
    var text = p.text + '\n' + p.url;
    var clipJob = (navigator.clipboard && navigator.clipboard.writeText)
      ? Promise.race([
          navigator.clipboard.writeText(text).then(function () { return true; }).catch(function () { return false; }),
          new Promise(function (res) { setTimeout(function () { res(false); }, 1200); })
        ])
      : Promise.resolve(false);
    return clipJob.then(function (ok) { return ok ? true : legacyCopy(text); }).then(function (ok) {
      if (ok) { recordShare(); return { ok: true, mode: 'copy' }; }
      return { ok: false, reason: 'copy-failed' };
    });
  }

  /* ---------- 成就展示：32 枚成就，分 5 类 ---------- */
  function achievements() {
    var P = window.LSProgress;
    var st = P ? P.stats() : { done: 0, total: 29, correct: 0, tracks: {}, badges: [] };
    var tracks = st.tracks || {};
    var stState = (P && P.state) || { done: {} };
    var webIds = [];
    (P && P.catalog && P.catalog.tracks || []).forEach(function (t) { if (t.id === 'web') webIds = (t.lessonIds || []).slice(0, 4); });
    var web4 = webIds.filter(function (id) { return stState.done && stState.done[id]; }).length;

    var ch = window.LSChallenge ? window.LSChallenge.load() : { days: {}, best: {} };
    var chSum = window.LSChallenge ? window.LSChallenge.summary() : { streak: 0, totalDays: 0 };
    var cardsKnown = window.LSCards ? window.LSCards.knownCount() : 0;
    var glossaryTotal = (P && P.catalog && P.catalog.glossary || []).length || 30;

    var q = readJSON('linkseep.quest.v1', { done: {} });
    var qDone = 0;
    Object.keys(q.done || {}).forEach(function (k) { if (q.done[k]) qDone++; });
    var play = readJSON('linkseep.play.v1', { runs: 0 });
    var evs = activityEvents();
    var codeAll = countEventsIn('code', 0, Date.now() + 86400000, evs);
    var shareAll = countEventsIn('share', 0, Date.now() + 86400000, evs);
    var pubCount = readJSON('linkseep.community.v1', []).length;
    var finder = readJSON('linkseep.finder.v1', null);
    var bst = load();
    var claimTotal = 0, chestClaimed = 0;
    Object.keys(bst.claims).forEach(function (k) {
      if (/\|(chest-[dw])$/.test(k) || /\|chest-/.test(k)) chestClaimed++;
      else claimTotal++;
    });
    var titlesOwned = Object.keys(bst.owned).filter(function (k) { return bst.owned[k]; }).length;

    var comm = readJSON('linkseep.community.v1', []);
    if (!Array.isArray(comm)) comm = [];
    var pkgCount = comm.filter(function (x) { return x && x.filePkg && x.filePkg.id; }).length;
    var remixCount = comm.filter(function (x) { return x && x.remixFrom && x.remixFrom.title; }).length;
    var adminRaw = readJSON('linkseep.admin.v1', { works: {} });
    var adminWorks = (adminRaw && adminRaw.works) || {};
    var featCount = comm.filter(function (x) {
      return x && x.id && adminWorks[x.id] && adminWorks[x.id].featured;
    }).length;
    var socialRaw = readJSON('linkseep.social.v1', { comments: {} });
    var myComments = 0;
    Object.keys((socialRaw && socialRaw.comments) || {}).forEach(function (id) {
      var arr = socialRaw.comments[id];
      if (!Array.isArray(arr)) return;
      arr.forEach(function (c) { if (c && c.mine && !c.seed) myComments++; });
    });
    var itRaw = readJSON('linkseep.interact.v1', {});
    var myFavIds = window.LSInteract && LSInteract.favIds ? LSInteract.favIds() : Object.keys(itRaw.favs || {});
    var myLikeIds = window.LSInteract && LSInteract.likeIds ? LSInteract.likeIds() : Object.keys(itRaw.likes || {});
    var tstate = readJSON('linkseep.tools.v1', { actions: 0, focusSessions: 0 });
    var toolActions = Number(tstate.actions) || 0;
    var focusSessions = Number(tstate.focusSessions) || 0;

    function a(id, cat, tier, glyph, name, desc, cur, goal) {
      cur = Math.max(0, Number(cur) || 0);
      return { id: id, cat: cat, tier: tier, glyph: glyph, name: name, desc: desc, cur: cur, goal: goal, showCur: Math.min(cur, goal), pct: Math.min(100, Math.round(cur / goal * 100)), on: cur >= goal };
    }
    return [
      a('first-lesson', 'course', 'bronze', '✦', '破冰启程', '完成第 1 节课程', st.done, 1),
      a('web-first4', 'course', 'bronze', '⬡', '前端骨架', '完成「网站开发」前 4 课', web4, 4),
      a('dify-4', 'course', 'bronze', '⌘', '工作流上手', '完成 4 节 Dify 方向课程', tracks.dify ? tracks.dify.done : 0, 4),
      a('tips-4', 'course', 'bronze', '✧', '效率达人', '完成 4 节实用小技巧课程', tracks.tips ? tracks.tips.done : 0, 4),
      a('quiz-30', 'course', 'silver', '✓', '测验猎手', '课程随堂测验累计答对 30 题', st.correct, 30),
      a('half-course', 'course', 'gold', '◈', '半程突破', '完成一半以上课程（' + Math.ceil(st.total / 2) + ' 节）', st.done, Math.max(1, Math.ceil(st.total / 2))),
      a('all-course', 'course', 'rainbow', '★', '链路打通', '完成全部 ' + st.total + ' 节课程', st.done, Math.max(1, st.total)),

      a('quest-1', 'practice', 'bronze', '⚑', '首关告捷', '首次通关任意 1 个代码闯关关卡', qDone, 1),
      a('quest-10', 'practice', 'silver', '⚑', '闯关熟手', '累计通关 10 个闯关关卡', qDone, 10),
      a('quest-all', 'practice', 'rainbow', '♛', '闯关大师', '通关全部 ' + QUEST_TOTAL + ' 个闯关关卡', qDone, QUEST_TOTAL),
      a('code-50', 'practice', 'silver', '</>', '代码练习生', '累计手动运行代码 50 次', Math.max(codeAll, Number(play.runs) || 0), 50),
      a('cards-20', 'practice', 'silver', '▣', '术语小百科', '在术语闪卡中掌握 20 个术语', cardsKnown, 20),
      a('cards-all', 'practice', 'gold', '❖', '术语全掌握', '掌握全部 ' + glossaryTotal + ' 个术语', cardsKnown, glossaryTotal),
      a('tool-10', 'practice', 'bronze', '⚒', '巧工利器', '在「在线工具箱」累计完成 10 次生成 / 格式化操作', toolActions, 10),
      a('fav-5', 'practice', 'bronze', '♥', '慧眼识珠', '用爱心收藏 5 件心仪的作品', myFavIds.length, 5),
      a('like-5', 'practice', 'silver', '赞', '点赞鼓励师', '为 5 件作品点亮点赞', myLikeIds.length, 5),

      a('ch-first', 'streak', 'bronze', '☀', '首次打卡', '完成第 1 次每日挑战打卡', chSum.totalDays || 0, 1),
      a('ch-streak7', 'streak', 'gold', '♨', '七日不断', '每日挑战连续打卡达到 7 天', chSum.streak || 0, 7),
      a('ch-days30', 'streak', 'rainbow', '❂', '坚持三十天', '每日挑战累计打卡 30 天', chSum.totalDays || 0, 30),
      a('ch-combo5', 'streak', 'silver', '⚡', '连击高手', '每日挑战单局最佳连击达到 5', (ch.best && ch.best.combo) || 0, 5),
      a('focus-3', 'streak', 'silver', '⏱', '深度专注时刻', '用工具箱的番茄钟完成 3 轮深度专注', focusSessions, 3),

      a('pub-1', 'create', 'bronze', '▲', '首作上架', '发布第 1 件作品到展厅', pubCount, 1),
      a('pub-3', 'create', 'gold', '▲', '高产作者', '累计发布 3 件作品到展厅', pubCount, 3),
      a('share-1', 'create', 'silver', '↗', '第一次安利', '通过「分享网站」把 LinkSeep 推荐给朋友 1 次', shareAll, 1),
      a('finder-1', 'create', 'bronze', '◎', '方向明确', '完成 1 次 30 秒方向测评', finder && finder.key ? 1 : 0, 1),
      a('pkg-pub', 'create', 'bronze', '⇪', '一键交付', '直接上传项目文件包并发布 1 件可运行作品', pkgCount, 1),
      a('remix-pub', 'create', 'silver', '⑂', '站在肩膀上', '通过「一键复刻」改编并发布 1 件作品', remixCount, 1),
      a('featured-1', 'create', 'gold', '✦', '精选认证', '发布的作品被管理员推荐为「平台精选」', featCount, 1),
      a('comment-5', 'create', 'bronze', '✎', '走心评论官', '在社区作品下发表 5 条自己的评论', myComments, 5),

      a('b-first', 'bounty', 'bronze', '◈', '首笔赏金', '领取第 1 笔悬赏任务赏金', claimTotal + chestClaimed, 1),
      a('b-earn500', 'bounty', 'gold', '◈', '赏金猎人', '累计赚取 500 赏金', bst.earned, 500),
      a('b-titles3', 'bounty', 'silver', '♕', '收藏家', '收集 3 款专属称号', titlesOwned, 3)
    ];
  }

  /* ---------- 汇总 & 顶栏可领提醒 ---------- */
  function summary(now) {
    var st = load();
    var all = tasks('a', now);
    var ready = all.filter(function (t) { return t.ready; }).length;
    var doneD = tasks('d', now).filter(function (t) { return t.cur >= t.goal; }).length;
    var doneW = tasks('w', now).filter(function (t) { return t.cur >= t.goal; }).length;
    var ach = achievements();
    var achOn = ach.filter(function (x) { return x.on; }).length;
    var equippedTitle = titleInfo(st.equipped);
    return {
      coins: st.coins, earned: st.earned, spent: st.spent, balance: st.coins,
      ready: ready, tasks: all,
      dailyDone: doneD, dailyTotal: DAILY_TASKS.length,
      weeklyDone: doneW, weeklyTotal: WEEKLY_TASKS.length,
      ownedTitles: Object.keys(st.owned).filter(function (k) { return st.owned[k]; }).length,
      titlesTotal: TITLES.length, title: equippedTitle.name, titleId: equippedTitle.id,
      ach: ach, achOn: achOn, achTotal: ach.length,
      name: getName(), log: st.log.slice()
    };
  }

  function refreshChipDot() {
    var chip = document.getElementById('hudChip');
    if (!chip) return;
    var ready = 0;
    try { ready = summary().ready; } catch (e) {}
    chip.classList.toggle('has-bounty', ready > 0);
    chip.setAttribute('data-bounty-ready', String(ready));
    chip.setAttribute('title', ready > 0 ? '我的学习档案 · 有 ' + ready + ' 项悬赏赏金可领取' : '我的学习档案与任务悬赏');
  }

  window.LSBounty = {
    KEY: KEY, DAILY_TASKS: DAILY_TASKS, WEEKLY_TASKS: WEEKLY_TASKS, CHESTS: CHESTS, TITLES: TITLES,
    periodInfo: periodInfo, mondayOf: mondayOf, tasks: tasks, chest: chestInfo, summary: summary,
    claimTask: claimTask, claimChest: claimChest, claimAll: claimAll,
    buyTitle: buyTitle, equipTitle: equipTitle, titleInfo: titleInfo,
    getName: getName, setName: setName, share: share, sharePayload: sharePayload,
    achievements: achievements, refreshChipDot: refreshChipDot
  };

  function boot() {
    refreshChipDot();
    document.addEventListener('ls:progress', refreshChipDot);
    document.addEventListener('ls:activity', refreshChipDot);
    document.addEventListener('ls:bounty', refreshChipDot);
    window.addEventListener('storage', function (e) {
      if (!e.key || e.key === KEY || e.key === 'linkseep.activity.v1') refreshChipDot();
    });
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();
})();
