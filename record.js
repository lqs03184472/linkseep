/* =========================================================
   LinkSeep Team · 学习结业记录 record.html
   ---------------------------------------------------------
   · 读取 localStorage['linkseep.learn.v1']（通过 window.LSProgress）
   · 生成可打印 / 可保存为 PDF 的学习记录：等级、XP、完成课程、
     各方向进度、徽章与已完成课程清单
   · 姓名可选，只保存在本机 localStorage['linkseep.record.name']
   ========================================================= */
(function () {
  'use strict';

  var app = document.getElementById('recordApp');
  var P = window.LSProgress;
  if (!app || !P) return;

  var NAME_KEY = 'linkseep.record.name';

  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }

  function getCatalog() {
    return (P.catalog && P.catalog.lessons) ? P.catalog : { lessons: [], tracks: [], totals: {} };
  }

  function todayText() {
    var d = new Date();
    var p = function (n) { return String(n).padStart(2, '0'); };
    return d.getFullYear() + '-' + p(d.getMonth() + 1) + '-' + p(d.getDate());
  }

  function trackName(id) {
    var ts = getCatalog().tracks || [];
    for (var i = 0; i < ts.length; i++) if (ts[i].id === id) return ts[i].name;
    return id;
  }

  /* ---------- 全量数据备份与恢复 ---------- */
  function backupHtml() {
    var bk = window.LSBackup;
    var sum = bk ? bk.summaryText(bk.summary()) : '备份脚本未加载，暂时无法导出或恢复数据。';
    return '<section class="record-backup no-print" aria-labelledby="recBackupTitle">' +
      '<div class="record-backup-copy">' +
        '<h2 id="recBackupTitle">数据备份与恢复</h2>' +
        '<p>学习进度、每日挑战、术语闪卡、演练场草稿、闯关记录、测评结果、发布的作品与源代码，全部保存在当前浏览器里。换设备或清理缓存前，先导出完整备份。</p>' +
        '<p class="record-backup-sum" id="recBackupSum">' + esc(sum) + '</p>' +
      '</div>' +
      '<div class="record-backup-actions">' +
        '<button type="button" class="btn btn-primary btn-sm" id="recBackupExport">导出全部数据</button>' +
        '<button type="button" class="btn btn-ghost btn-sm" id="recBackupImport">导入备份</button>' +
        '<input type="file" id="recBackupFile" accept=".json,application/json" class="sr-only" tabindex="-1" aria-label="选择备份文件">' +
        '<fieldset class="record-backup-mode">' +
          '<legend>导入方式</legend>' +
          '<label><input type="radio" name="recBackupMode" value="merge" checked> 合并（补进缺失记录）</label>' +
          '<label><input type="radio" name="recBackupMode" value="replace"> 覆盖（清空本机后还原）</label>' +
        '</fieldset>' +
        '<p class="record-backup-msg" id="recBackupMsg" role="status" aria-live="polite"></p>' +
      '</div>' +
    '</section>';
  }
  function bindBackup() {
    var exp = document.getElementById('recBackupExport');
    var imp = document.getElementById('recBackupImport');
    var file = document.getElementById('recBackupFile');
    var msg = document.getElementById('recBackupMsg');
    var sumEl = document.getElementById('recBackupSum');
    if (!exp || !imp || !file) return;
    function say(t) { if (msg) msg.textContent = t; }
    exp.addEventListener('click', function () {
      if (!window.LSBackup) { say('备份脚本未加载'); return; }
      var r = window.LSBackup.download();
      say('已导出 ' + r.name + '（' + r.count + ' 项数据，' + Math.max(1, Math.round(r.bytes / 1024)) + ' KB），请妥善保存。');
      if (window.LSToast) window.LSToast('已导出完整备份：' + r.name);
    });
    imp.addEventListener('click', function () { file.value = ''; file.click(); });
    file.addEventListener('change', function () {
      var f = file.files && file.files[0];
      if (!f || !window.LSBackup) return;
      var modeEl = document.querySelector('input[name="recBackupMode"]:checked');
      var mode = modeEl ? modeEl.value : 'merge';
      window.LSBackup.importFile(f, mode).then(function (res) {
        var label = res.mode === 'replace' ? '覆盖' : '合并';
        say('已按「' + label + '」导入 ' + res.count + ' 项数据，正在刷新页面…');
        if (window.LSToast) window.LSToast('备份已导入（' + label + ' · ' + res.count + ' 项）');
        setTimeout(function () { window.location.reload(); }, 700);
      }).catch(function (err) {
        say('导入失败：' + ((err && err.message) || '文件格式不正确'));
      });
    });
    if (sumEl && window.LSBackup) sumEl.textContent = window.LSBackup.summaryText(window.LSBackup.summary());
  }

  /* ---------- 结课项目进度（paths.html 保存，这里只读） ---------- */
  function capstoneProgress() {
    var total = 10;
    try {
      var saved = JSON.parse(localStorage.getItem('linkseep.paths.v1') || 'null');
      var c = saved && saved.capstone ? saved.capstone : null;
      if (!c) return { total: total, steps: 0, checks: 0, all: 0 };
      var steps = 0, checks = 0;
      if (c.steps) Object.keys(c.steps).forEach(function (k) { if (c.steps[k] && Number(k) < 5) steps += 1; });
      if (c.checks) Object.keys(c.checks).forEach(function (k) { if (c.checks[k] && Number(k) < 5) checks += 1; });
      return { total: total, steps: Math.min(5, steps), checks: Math.min(5, checks), all: Math.min(5, steps) + Math.min(5, checks) };
    } catch (e) { return { total: total, steps: 0, checks: 0, all: 0 }; }
  }

  function render() {
    var st = P.stats();
    var catalog = getCatalog();
    var lessons = catalog.lessons || [];
    var doneLessons = lessons.filter(function (l) { return P.state.done && P.state.done[l.id]; });
    var litBadges = st.badges.filter(function (b) { return b.on; });
    var savedName = '';
    try { savedName = window.localStorage.getItem(NAME_KEY) || ''; } catch (e) {}

    if (!st.done) {
      app.innerHTML =
        '<section class="record-empty card-soft">' +
          '<p class="eyebrow"><span class="dot" aria-hidden="true"></span>Learning Record</p>' +
          '<h1>还没有可以生成的学习记录</h1>' +
          '<p class="lead">完成任意一节课后，这里会自动整理出你的等级、徽章、各方向进度与已完成课程清单，并可以打印或保存为 PDF。</p>' +
          '<div class="btn-row">' +
            '<a class="btn btn-primary" href="learn-web.html">从网站开发第 1 课开始 <span aria-hidden="true">→</span></a>' +
            '<a class="btn btn-ghost" href="challenge.html">先做今日 5 题</a>' +
            '<a class="btn btn-ghost" href="learn.html">返回教程中心</a>' +
          '</div>' +
        '</section>' +
        backupHtml();
      bindBackup();
      return;
    }

    var trackRows = (catalog.tracks || []).map(function (t) {
      var s = st.tracks[t.id] || { done: 0, total: (t.lessonIds || []).length };
      var pct = s.total ? Math.round(s.done / s.total * 100) : 0;
      return '<li class="record-track" style="--c:' + esc(t.accent || '#7fe2ff') + ';--crgb:' + esc(t.rgb || '127,226,255') + '">' +
        '<div class="record-track-head"><b><a href="' + esc(t.page) + '">' + esc(t.name) + '</a></b><span>' + s.done + ' / ' + s.total + ' 课 · ' + pct + '%</span></div>' +
        '<div class="track-bar" role="progressbar" aria-label="' + esc(t.name) + '完成进度" aria-valuemin="0" aria-valuemax="100" aria-valuenow="' + pct + '" aria-valuetext="' + pct + '%"><i style="width:' + pct + '%"></i></div>' +
      '</li>';
    }).join('');

    var badgeItems = st.badges.map(function (b) {
      return '<li class="record-badge' + (b.on ? ' is-on' : '') + '">' +
        '<span class="badge-ico" aria-hidden="true">' + esc(b.glyph) + '</span>' +
        '<span><b>' + esc(b.name) + '</b><small>' + (b.on ? '已点亮' : '未点亮 · ' + esc(b.desc)) + '</small></span>' +
      '</li>';
    }).join('');

    var doneItems = doneLessons.map(function (l) {
      return '<li class="record-done-item">' +
        '<a href="' + esc(l.href) + '"><span class="rd-num" aria-hidden="true">' + esc(l.num) + '</span>' + esc(l.title) + '</a>' +
        '<span class="rd-meta">' + esc(trackName(l.track)) + ' · ' + l.minutes + ' 分钟</span>' +
      '</li>';
    }).join('');

    var glossaryTotal = (catalog.glossary || []).length;
    var ch = window.LSChallenge ? window.LSChallenge.summary() : null;
    var cardsKnown = window.LSCards ? window.LSCards.knownCount() : 0;
    var play = null;
    try { play = JSON.parse(localStorage.getItem('linkseep.play.v1') || 'null'); } catch (e) { play = null; }
    var playText = (play && play.code)
      ? ('已运行 ' + (Number(play.runs) || 0) + ' 次' + (play.day ? ' · 最近保存 ' + esc(String(play.day)) : ''))
      : '还没打开过，去写第一段代码看看效果';
    var questDone = 0, questTotal = 0;
    try {
      var qd = JSON.parse(localStorage.getItem('linkseep.quest.v1') || 'null');
      if (qd && qd.done) questDone = Object.keys(qd.done).length;
    } catch (e) {}
    questTotal = window.LS_QUEST && window.LS_QUEST.levels ? window.LS_QUEST.levels.length : 32;
    var cap = capstoneProgress();
    var engageHtml = '';
    if (ch) {
      var lastDay = Object.keys(ch.days).sort().pop() || '';
      engageHtml =
        '<section class="record-section" aria-labelledby="recEngageTitle">' +
          '<h2 id="recEngageTitle">每日一练、代码闯关与创作记录</h2>' +
          '<ul class="record-engage">' +
            '<li class="record-engage-item">' +
              '<b><a href="challenge.html">每日挑战</a></b>' +
              '<span>连续打卡 ' + ch.streak + ' 天 · 累计 ' + ch.totalDays + ' 天 · 最高连击 ' + (ch.best.combo || 0) + ' · 错题本 ' + ch.wrongCount + ' 题' +
                (lastDay ? '（最近打卡 ' + esc(lastDay) + '）' : '（还没打过卡，去做 5 题就算第一天）') + '</span>' +
            '</li>' +
            '<li class="record-engage-item">' +
              '<b><a href="glossary.html#cards">术语闪卡</a></b>' +
              '<span>已掌握 ' + cardsKnown + (glossaryTotal ? ' / ' + glossaryTotal : '') + ' 个术语' +
                (glossaryTotal && cardsKnown >= glossaryTotal ? ' · 全部掌握' : '') + '</span>' +
            '</li>' +
            '<li class="record-engage-item">' +
              '<b><a href="playground.html">代码演练场</a></b>' +
              '<span>' + playText + '</span>' +
            '</li>' +
            '<li class="record-engage-item">' +
              '<b><a href="quest.html">代码闯关</a></b>' +
              '<span>已通关 ' + questDone + ' / ' + questTotal + ' 关' +
                (questDone >= questTotal && questTotal ? ' · 全部通关' : '') + '</span>' +
            '</li>' +
          '</ul>' +
          '<p class="record-cap">结课项目进度：<b>' + cap.all + ' / ' + cap.total + '</b>（步骤 ' + cap.steps + '/5 · 自检清单 ' + cap.checks + '/5）· <a href="paths.html#capstone">继续完成结课大作业 <span aria-hidden="true">→</span></a></p>' +
        '</section>';
    }

    app.innerHTML =
      '<div class="record-bar no-print">' +
        '<a class="btn btn-ghost btn-sm" href="me.html"><span aria-hidden="true">←</span> 返回「我的」学习档案</a>' +
        '<button type="button" class="btn btn-primary btn-sm" id="recordPrint">打印 / 保存为 PDF</button>' +
      '</div>' +
      '<article class="record-sheet" aria-labelledby="recordTitle">' +
        '<header class="record-head">' +
          '<div class="record-brand">' +
            '<img src="assets/logo.svg" alt="" width="40" height="40">' +
            '<div><strong>LINKSEEP TEAM</strong><span>链路渗透工作室 · 教程中心</span></div>' +
          '</div>' +
          '<div class="record-date"><span>生成日期</span><b>' + esc(todayText()) + '</b></div>' +
        '</header>' +
        '<div class="record-title-wrap">' +
          '<p class="eyebrow"><span class="dot" aria-hidden="true"></span>Learning Record · 学习结业记录</p>' +
          '<h1 id="recordTitle">链路学习记录</h1>' +
          '<div class="record-name">' +
            '<label for="recordName">姓名（可选，仅保存在本机）</label>' +
            '<input id="recordName" type="text" maxlength="24" autocomplete="off" placeholder="在这里输入你的名字" value="' + esc(savedName) + '">' +
          '</div>' +
        '</div>' +
        '<section class="record-summary" aria-label="学习概况">' +
          '<div class="rs-main"><b>Lv.' + st.level + '</b><span>' + esc(st.levelTitle) + '</span></div>' +
          '<dl class="rs-grid">' +
            '<div><dt>已完成课程</dt><dd>' + st.done + ' / ' + st.total + '</dd></div>' +
            '<div><dt>测验答对</dt><dd>' + st.correct + ' / ' + st.questions + '</dd></div>' +
            '<div><dt>累计 XP</dt><dd>' + st.xp + ' / ' + st.maxXp + '</dd></div>' +
            '<div><dt>点亮徽章</dt><dd>' + litBadges.length + ' / ' + st.badges.length + '</dd></div>' +
          '</dl>' +
        '</section>' +
        '<section class="record-section" aria-labelledby="recTrackTitle">' +
          '<h2 id="recTrackTitle">各方向进度</h2>' +
          '<ul class="record-tracks">' + trackRows + '</ul>' +
        '</section>' +
        '<section class="record-section" aria-labelledby="recBadgeTitle">' +
          '<h2 id="recBadgeTitle">学习徽章</h2>' +
          '<ul class="record-badges">' + badgeItems + '</ul>' +
        '</section>' +
        '<section class="record-section" aria-labelledby="recDoneTitle">' +
          '<h2 id="recDoneTitle">已完成课程（' + doneLessons.length + '）</h2>' +
          '<ul class="record-done">' + doneItems + '</ul>' +
        '</section>' +
        engageHtml +
        backupHtml() +
        '<footer class="record-foot">' +
          '<p>本记录由当前浏览器中保存的学习进度自动生成，仅作学习留档；换设备可通过 <a href="me.html#profile">「我的」页面的「导出学习进度」</a> 迁移。</p>' +
          '<p class="record-sign"><b>LinkSeep Team</b> · 沿链路深入，打通每一层</p>' +
        '</footer>' +
      '</article>' +
      '<section class="record-next no-print" aria-label="结课之后">' +
        '<div class="record-next-copy">' +
          '<b>学完之后，把作品放进展厅</b>' +
          '<span>结课大作业要求一个能上线的作品页 + 一个 AI 问答入口；完成后到发布作品页提交项目档案。</span>' +
        '</div>' +
        '<div class="btn-row">' +
          '<a class="btn btn-primary" href="publish.html">去发布作品 <span aria-hidden="true">→</span></a>' +
          '<a class="btn btn-ghost" href="paths.html#capstone">看结课大作业要求</a>' +
        '</div>' +
      '</section>';

    var printBtn = document.getElementById('recordPrint');
    if (printBtn) printBtn.addEventListener('click', function () { window.print(); });
    var nameInput = document.getElementById('recordName');
    if (nameInput) {
      nameInput.addEventListener('input', function () {
        try { window.localStorage.setItem(NAME_KEY, nameInput.value.slice(0, 24)); } catch (e) {}
      });
      nameInput.addEventListener('keydown', function (e) {
        if (e.key === 'Enter') { e.preventDefault(); nameInput.blur(); }
      });
    }
    bindBackup();
  }

  render();
})();
