/* =========================================================
   LinkSeep Team · 教程中心脚本（learn.html）
   ---------------------------------------------------------
   · 学习档案 HUD：等级 / XP / 进度条 / 徽章 / 当前任务 / 继续学习按钮
   · 各方向卡片进度
   · 课程搜索：标题 / 目标 / 标签 / 英文 / 拼音全拼与首字母
   ========================================================= */
(function () {
  'use strict';

  /* 学习档案已独立到「我的」（me.html）；旧书签或同页锚点 learn.html#hud 自动带过去 */
  function redirectHudHash() {
    if (document.body.classList.contains('page-learn') && window.location.hash === '#hud') {
      try { window.location.replace('me.html'); return true; } catch (e) {}
    }
    return false;
  }
  if (redirectHudHash()) return;
  window.addEventListener('hashchange', function () { redirectHudHash(); });

  var P = window.LSProgress;
  var C = window.LS_CATALOG;
  if (!P || !C) return;

  var $ = function (sel, root) { return (root || document).querySelector(sel); };
  var $$ = function (sel, root) { return Array.prototype.slice.call((root || document).querySelectorAll(sel)); };

  var qs = '';
  try { qs = new URLSearchParams(window.location.search).get('q') || ''; } catch (e) {}

  /* ---------- 学习档案 HUD ---------- */
  function paintHud() {
    var s = P.stats();
    var set = function (id, text) { var el = document.getElementById(id); if (el) el.textContent = text; };
    set('hudLv', 'Lv.' + s.level);
    set('hudLevelTitle', s.levelTitle);
    set('hudXpText', '已获得 ' + s.xp + ' / ' + s.maxXp + ' XP · 已完成 ' + s.done + ' / ' + s.total + ' 课');
    set('hudPct', s.pct + '%');
    var bar = document.getElementById('hudBar');
    var fill = document.getElementById('hudBarFill');
    if (bar) {
      bar.setAttribute('aria-valuenow', String(s.pct));
      bar.setAttribute('aria-valuetext', '等级进度 ' + s.pct + '%');
    }
    if (fill) fill.style.width = s.pct + '%';
    set('hudNext', s.isMax ? '已达到最高等级，继续把剩下的课程学完吧' : '距离下一级（Lv.' + (s.level + 1) + '）还需要 ' + s.next + ' XP');

    var quest = document.getElementById('hudQuest');
    if (quest) {
      quest.textContent = '';
      if (s.nextLesson) {
        var a = document.createElement('a');
        a.href = s.nextLesson.href;
        a.textContent = '当前任务：第 ' + s.nextLesson.num + ' 课《' + s.nextLesson.title + '》';
        quest.appendChild(a);
      } else if (s.total) {
        quest.textContent = '全部 ' + s.total + ' 节课都已完成，链路已打通。';
      }
    }

    $$('#hudBadges .badge').forEach(function (li, i) {
      var b = s.badges[i];
      if (!b) return;
      li.classList.toggle('is-on', !!b.on);
      var ico = $('.badge-ico', li);
      var name = $('.badge-body b', li);
      var desc = $('[data-badge-desc]', li);
      if (ico) ico.textContent = b.glyph;
      if (name) name.textContent = b.name;
      if (desc) desc.textContent = b.desc + (b.on ? ' · 已点亮' : ' · 未点亮');
    });

    var cont = document.getElementById('learnContinue');
    if (cont) {
      var l = s.nextLesson || C.lessons[0];
      if (l) {
        cont.href = l.href;
        var span = document.createElement('span');
        span.setAttribute('aria-hidden', 'true');
        span.textContent = ' →';
        cont.textContent = s.nextLesson
          ? '继续学习：第 ' + l.num + ' 课 ' + l.title
          : '全部完成 · 复习第 ' + l.num + ' 课 ' + l.title;
        cont.appendChild(span);
      }
    }

    $$('[data-track-progress]').forEach(function (el) {
      var t = s.tracks[el.getAttribute('data-track-progress')];
      if (t) el.textContent = t.done + ' / ' + t.total;
    });
    $$('[data-track-bar]').forEach(function (el) {
      var t = s.tracks[el.getAttribute('data-track-bar')];
      if (t) el.style.width = (t.total ? Math.round(t.done / t.total * 100) : 0) + '%';
    });

    /* 专题导航里的练习进度 */
    var qEl = document.getElementById('topicQuestDone');
    if (qEl) {
      var qd = 0;
      try {
        var q = JSON.parse(localStorage.getItem('linkseep.quest.v1') || 'null');
        if (q && q.done) qd = Object.keys(q.done).length;
      } catch (e) {}
      var m = /\d+\s*$/.exec(qEl.textContent || '');
      var qt = m ? parseInt(m[0], 10) : 32;
      qEl.textContent = qd + ' / ' + qt;
    }
    var stEl = document.getElementById('topicStreak');
    if (stEl && window.LSChallenge && window.LSChallenge.summary) {
      try { stEl.textContent = String(window.LSChallenge.summary().streak || 0); } catch (e2) {}
    }
    var cdEl = document.getElementById('topicCards');
    if (cdEl && window.LSCards && window.LSCards.knownCount) {
      try { cdEl.textContent = String(window.LSCards.knownCount() || 0); } catch (e3) {}
    }
  }

  /* ---------- 方向页：按完成状态筛选课程 ---------- */
  var trackFilter = 'all';
  function applyTrackFilter() {
    var bar = $('[data-track-filter]');
    if (!bar) return;
    var cards = $$('.lcard[data-lesson]');
    var done = 0, todo = 0, shown = 0;
    cards.forEach(function (card) {
      var id = card.getAttribute('data-lesson');
      var isDone = !!(P.state.done && P.state.done[id]);
      if (isDone) done += 1; else todo += 1;
      var li = card.closest ? (card.closest('li') || card) : card;
      var hide = (trackFilter === 'done' && !isDone) || (trackFilter === 'todo' && isDone);
      li.classList.toggle('is-filtered', hide);
      if (!hide) shown += 1;
    });
    var cTodo = bar.querySelector('[data-tf-count="todo"]');
    var cDone = bar.querySelector('[data-tf-count="done"]');
    if (cTodo) cTodo.textContent = String(todo);
    if (cDone) cDone.textContent = String(done);
    $$('.tf-chip', bar).forEach(function (b) {
      var on = b.getAttribute('data-tf') === trackFilter;
      b.classList.toggle('is-active', on);
      b.setAttribute('aria-pressed', on ? 'true' : 'false');
    });
    var empty = $('[data-track-empty]');
    if (empty) empty.hidden = shown > 0;
  }

  /* ---------- 搜索 ---------- */
  var input = document.getElementById('learnSearch');
  var form = document.getElementById('learnSearchForm');
  var clearBtn = document.getElementById('learnSearchClear');
  var countEl = document.getElementById('searchCount');
  var listEl = document.getElementById('searchResults');
  var PY = window.LSPinyin || null;

  var INDEX = (C.lessons || []).map(function (l) {
    var hay = String(l.search || [l.title, l.en, l.goal].join(' ')).toLowerCase();
    var pyFull = '', pyInit = '';
    if (PY) {
      pyFull = PY.full(hay).replace(/\s+/g, '');
      pyInit = PY.initials(hay).replace(/\s+/g, '');
    }
    return { l: l, hay: hay, pyFull: pyFull, pyInit: pyInit };
  });
  var trackName = {};
  (C.tracks || []).forEach(function (t) { trackName[t.id] = t.name; });

  function termsOf(q) {
    return String(q || '').toLowerCase().trim().split(/\s+/).filter(Boolean);
  }
  function matches(item, terms) {
    return terms.every(function (t) {
      if (item.hay.indexOf(t) !== -1) return true;
      var c = t.replace(/\s+/g, '');
      if (!c) return true;
      return (item.pyFull && item.pyFull.indexOf(c) !== -1) || (item.pyInit && item.pyInit.indexOf(c) !== -1);
    });
  }

  function runSearch(q, opts) {
    opts = opts || {};
    var terms = termsOf(q);
    if (!input || !listEl || !countEl) return;
    if (!terms.length) {
      listEl.hidden = true;
      listEl.innerHTML = '';
      countEl.textContent = '';
      if (clearBtn) clearBtn.hidden = true;
      return;
    }
    var hits = INDEX.filter(function (item) { return matches(item, terms); });
    if (clearBtn) clearBtn.hidden = false;
    countEl.textContent = hits.length
      ? '找到 ' + hits.length + ' 节相关课程（共 ' + C.lessons.length + ' 节）'
      : '没有找到与「' + q.trim() + '」相关的课程';
    listEl.innerHTML = '';
    if (!hits.length) {
      var empty = document.createElement('li');
      empty.className = 'search-empty';
      empty.innerHTML = '换个关键词试试：<b>html</b>、<b>Dify</b>、<b>知识库</b>、<b>提示词</b>，或者拼音 <b>buju</b>、<b>git</b>。';
      listEl.appendChild(empty);
      listEl.hidden = false;
      return;
    }
    hits.forEach(function (item) {
      var l = item.l;
      var track = null;
      for (var i = 0; i < C.tracks.length; i++) if (C.tracks[i].id === l.track) track = C.tracks[i];
      var li = document.createElement('li');
      li.className = 'search-result';
      if (track) li.style.setProperty('--c', track.accent);
      var a = document.createElement('a');
      a.href = l.href;
      var num = document.createElement('span');
      num.className = 'sr-num';
      num.setAttribute('aria-hidden', 'true');
      num.textContent = l.num;
      var body = document.createElement('span');
      body.className = 'sr-body';
      var b = document.createElement('b');
      b.textContent = l.title;
      var meta = document.createElement('span');
      meta.className = 'sr-meta';
      meta.textContent = (trackName[l.track] || '') + ' · 约 ' + l.minutes + ' 分钟 · ' + (P.isDone(l.id) ? '已完成 ✓' : '未完成');
      var goal = document.createElement('span');
      goal.className = 'sr-goal';
      goal.textContent = l.goal;
      body.appendChild(b); body.appendChild(meta); body.appendChild(goal);
      var go = document.createElement('span');
      go.className = 'sr-go';
      go.setAttribute('aria-hidden', 'true');
      go.textContent = '→';
      a.appendChild(num); a.appendChild(body); a.appendChild(go);
      li.appendChild(a);
      listEl.appendChild(li);
    });
    listEl.hidden = false;
    if (opts.scrollTo) {
      var sec = document.getElementById('searchTitle');
      if (sec && sec.scrollIntoView) sec.scrollIntoView({ block: 'start' });
      try { input.focus({ preventScroll: true }); } catch (e) {}
    }
  }

  if (input && form) {
    input.value = qs;
    runSearch(input.value);
    input.addEventListener('input', function () { runSearch(input.value); });
    input.addEventListener('keydown', function (e) {
      if (e.key === 'Escape' && input.value) {
        input.value = '';
        runSearch('');
      }
    });
    form.addEventListener('submit', function (e) {
      e.preventDefault();
      runSearch(input.value);
      try {
        var next = input.value.trim() ? '?q=' + encodeURIComponent(input.value.trim()) : window.location.pathname;
        window.history.replaceState(null, '', next);
      } catch (err) {}
    });
    if (clearBtn) {
      clearBtn.addEventListener('click', function () {
        input.value = '';
        runSearch('');
        input.focus();
      });
    }
    if (qs) runSearch(qs, { scrollTo: true });
  }

  /* ---------- 方向目录页：每课完成状态与「下一课」提示 ---------- */
  var byId = {};
  (C.lessons || []).forEach(function (l) { byId[l.id] = l; });

  function paintLessonCards() {
    var cards = $$('.lcard[data-lesson]');
    if (!cards.length) return;
    var first = byId[cards[0].getAttribute('data-lesson')];
    var trackId = first ? first.track : '';
    var track = null;
    (C.tracks || []).forEach(function (t) { if (t.id === trackId) track = t; });
    var nextId = '';
    if (track) {
      for (var k = 0; k < track.lessonIds.length; k++) {
        if (!P.isDone(track.lessonIds[k])) { nextId = track.lessonIds[k]; break; }
      }
    }
    cards.forEach(function (card) {
      var id = card.getAttribute('data-lesson');
      var stateEl = card.querySelector('[data-lesson-state]');
      var done = P.isDone(id);
      card.classList.toggle('is-done', done);
      if (!stateEl) return;
      stateEl.classList.remove('is-done', 'is-next', 'is-soft');
      if (done) {
        stateEl.textContent = '已完成 ✓';
        stateEl.classList.add('is-done');
      } else if (id === nextId) {
        stateEl.textContent = '下一课';
        stateEl.classList.add('is-next');
      } else {
        stateEl.textContent = '';
      }
    });
    applyTrackFilter();
  }

  /* ---------- 进度导出 / 导入 ---------- */
  var exportBtn = document.getElementById('hudExport');
  var importBtn = document.getElementById('hudImportBtn');
  var importFile = document.getElementById('hudImportFile');
  var ioMsg = document.getElementById('hudIOMsg');

  function setIoMsg(text) {
    if (ioMsg) ioMsg.textContent = text;
  }

  function exportProgress() {
    try {
      var data = P.exportData();
      var blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
      var d = new Date();
      var pad = function (n) { return String(n).padStart(2, '0'); };
      var name = 'linkseep-progress-' + d.getFullYear() + pad(d.getMonth() + 1) + pad(d.getDate()) + '.json';
      var url = URL.createObjectURL(blob);
      var a = document.createElement('a');
      a.href = url;
      a.download = name;
      a.setAttribute('rel', 'noopener');
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(function () { URL.revokeObjectURL(url); }, 1200);
      setIoMsg('已导出学习进度：' + name + '（共 ' + Object.keys(P.state.done || {}).length + ' 节已完成课程）。换设备时用「导入学习进度」恢复。');
      if (window.LSToast) window.LSToast('学习进度已导出为 JSON 文件');
      else if (window.LSProgress && window.LSToast) window.LSToast('已导出');
    } catch (e) {
      setIoMsg('导出失败：当前浏览器不允许下载文件，请换用现代浏览器再试。');
    }
  }

  function importProgressFile(file) {
    if (!file) return;
    var reader = new FileReader();
    reader.onload = function () {
      var payload;
      try { payload = JSON.parse(String(reader.result || '')); }
      catch (e) { setIoMsg('导入失败：这个文件不是有效的 JSON，请选择由本页「导出学习进度」生成的 .json 文件。'); return; }
      var res = P.importData(payload);
      if (!res || !res.ok) {
        setIoMsg('导入失败：' + ((res && res.error) || '文件格式不正确') + '。');
        return;
      }
      paintHud();
      paintLessonCards();
      setIoMsg('已导入学习进度：共恢复 ' + res.done + ' 节已完成课程及其测验、清单与代码。');
      if (window.LSToast) window.LSToast('学习进度已导入（' + res.done + ' 节课程）');
    };
    reader.onerror = function () { setIoMsg('导入失败：读取文件时出错，请重试。'); };
    reader.readAsText(file);
  }

  var backupBtn = document.getElementById('hudBackup');
  if (backupBtn) backupBtn.addEventListener('click', function () {
    if (!window.LSBackup) { setIoMsg('备份脚本未加载，请刷新页面后重试。'); return; }
    var r = window.LSBackup.download();
    setIoMsg('已导出完整备份：' + r.name + '（' + r.count + ' 项数据，约 ' + Math.max(1, Math.round(r.bytes / 1024)) + ' KB）。包含学习进度、挑战、闪卡、演练场、闯关与发布的作品。');
    if (window.LSToast) window.LSToast('完整备份已导出：' + r.name);
  });

  if (exportBtn) exportBtn.addEventListener('click', exportProgress);
  if (importBtn && importFile) {
    importBtn.addEventListener('click', function () { importFile.value = ''; importFile.click(); });
    importFile.addEventListener('change', function () {
      if (importFile.files && importFile.files[0]) importProgressFile(importFile.files[0]);
    });
  }

  var tfBar = $('[data-track-filter]');
  if (tfBar) {
    tfBar.addEventListener('click', function (e) {
      var b = e.target.closest ? e.target.closest('[data-tf]') : null;
      if (!b) return;
      trackFilter = b.getAttribute('data-tf') || 'all';
      applyTrackFilter();
    });
  }

  document.addEventListener('ls:progress', function () { paintHud(); paintLessonCards(); });
  paintHud();
  paintLessonCards();
})();
