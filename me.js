/* =========================================================
   LinkSeep Team · 「我的」页面交互 me.js（me.html）
   ---------------------------------------------------------
   配合 bounty.js（数据与悬赏规则）、learn-hub.js（#hud 学习档案绘制与导入导出）
   ========================================================= */
(function () {
  'use strict';

  var app = document.getElementById('meApp');
  if (!app) return;
  var B = window.LSBounty;
  var P = window.LSProgress;
  if (!B || !P) return;

  var $ = function (sel, root) { return (root || app).querySelector(sel); };
  var $$ = function (sel, root) { return Array.prototype.slice.call((root || app).querySelectorAll(sel)); };
  function setText(id, text) { var el = document.getElementById(id); if (el) el.textContent = text; }
  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }
  function toast(msg) { if (window.LSToast) window.LSToast(msg); }
  function announce(msg) { setText('meLive', ''); setTimeout(function () { setText('meLive', msg); }, 20); }

  var ACH_CATS = [
    { id: 'all', name: '全部' },
    { id: 'course', name: '课程学习' },
    { id: 'practice', name: '练习闯关' },
    { id: 'streak', name: '打卡坚持' },
    { id: 'create', name: '创作分享' },
    { id: 'bounty', name: '悬赏称号' }
  ];
  var TIER_LABEL = { bronze: '青铜', silver: '白银', gold: '黄金', rainbow: '典藏' };
  var achFilter = 'all';
  var lastPeriodKeys = { d: '', w: '' };

  function pad2(n) { return n < 10 ? '0' + n : '' + n; }
  function fmtTime(ts) {
    var d = new Date(ts);
    return pad2(d.getMonth() + 1) + '-' + pad2(d.getDate()) + ' ' + pad2(d.getHours()) + ':' + pad2(d.getMinutes());
  }
  function fmtClock(ms) {
    var s = Math.max(0, Math.floor(ms / 1000));
    var h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60), sec = s % 60;
    return pad2(h) + ':' + pad2(m) + ':' + pad2(sec);
  }

  function displayName() { return B.getName() || 'LinkSeep 学习者'; }

  function renderIdentity(sum) {
    var name = displayName();
    setText('meAvatar', name.slice(0, 1).toUpperCase());
    setText('meDisplayName', name);
    setText('meEquippedTitle', sum.title);
    setText('meHeroAch', '已点亮 ' + sum.achOn + ' / ' + sum.achTotal + ' 枚成就');
    setText('meHeroDayText', '今日悬赏已达成 ' + sum.dailyDone + ' / ' + sum.dailyTotal);
    setText('meHeroWeekText', '本周悬赏已达成 ' + sum.weeklyDone + ' / ' + sum.weeklyTotal);
    var heroBar = document.getElementById('meHeroDayBar');
    if (heroBar) {
      var pct = sum.dailyTotal ? Math.round(sum.dailyDone / sum.dailyTotal * 100) : 0;
      heroBar.setAttribute('aria-valuenow', String(pct));
      heroBar.setAttribute('aria-valuetext', '今日任务已达成 ' + sum.dailyDone + ' / ' + sum.dailyTotal);
      var fill = heroBar.querySelector('i');
      if (fill) fill.style.width = pct + '%';
    }
    var input = document.getElementById('meNameInput');
    if (input && document.activeElement !== input) input.value = B.getName();
  }

  function renderProfileStats() {
    var st = P.stats();
    var ch = window.LSChallenge ? window.LSChallenge.summary() : { streak: 0 };
    var cards = window.LSCards ? window.LSCards.knownCount() : 0;
    var qDone = 0;
    try {
      var q = JSON.parse(localStorage.getItem('linkseep.quest.v1') || 'null');
      if (q && q.done) Object.keys(q.done).forEach(function (k) { if (q.done[k]) qDone++; });
    } catch (e) {}
    var pub = 0;
    try {
      var c = JSON.parse(localStorage.getItem('linkseep.community.v1') || '[]');
      if (Array.isArray(c)) pub = c.length;
    } catch (e2) {}

    setText('meStDone', st.done + ' / ' + st.total);
    setText('meStQuiz', String(st.correct));
    setText('meStStreak', ch.streak + ' 天');
    setText('meStQuest', qDone + ' / 32');
    setText('meStCards', String(cards));
    setText('meStPub', String(pub));
    renderHeatmap();
  }

  function renderHeatmap() {
    var ul = document.getElementById('meHeatmap');
    if (!ul) return;
    var evs = window.LSActivity ? window.LSActivity.list() : [];
    var chDays = {};
    try {
      var chRaw = JSON.parse(localStorage.getItem('linkseep.challenge.v1') || 'null');
      if (chRaw && chRaw.days) chDays = chRaw.days;
    } catch (e) {}
    var qDone = {};
    try {
      var qRaw = JSON.parse(localStorage.getItem('linkseep.quest.v1') || 'null');
      if (qRaw && qRaw.done) qDone = qRaw.done;
    } catch (e2) {}
    var qByDay = {};
    Object.keys(qDone).forEach(function (k) {
      var at = qDone[k] && qDone[k].at;
      if (at) qByDay[at] = (qByDay[at] || 0) + 1;
    });
    var evByDay = {};
    evs.forEach(function (e) {
      if (!e || !e.t) return;
      var dk = window.LSActivity.dayKey(new Date(e.t));
      evByDay[dk] = (evByDay[dk] || 0) + 1;
    });
    var cells = [];
    var base = new Date();
    base.setHours(12, 0, 0, 0);
    for (var i = 13; i >= 0; i--) {
      var d = new Date(base.getTime());
      d.setDate(d.getDate() - i);
      var dk = window.LSActivity.dayKey(d);
      var cnt = (evByDay[dk] || 0) + (chDays[dk] ? 1 : 0) + (qByDay[dk] || 0);
      var lv = cnt === 0 ? 0 : cnt < 3 ? 1 : cnt < 7 ? 2 : cnt < 14 ? 3 : 4;
      var label = (d.getMonth() + 1) + '/' + d.getDate();
      var aria = (d.getMonth() + 1) + '月' + d.getDate() + '日：活跃记录 ' + cnt + ' 条' + (i === 0 ? '（今天）' : '');
      cells.push('<li class="me-hm-cell lv-' + lv + (i === 0 ? ' is-today' : '') + '" title="' + esc(aria) + '" aria-label="' + esc(aria) + '">' +
        '<span class="me-hm-box" aria-hidden="true"></span><span class="me-hm-date" aria-hidden="true">' + label + '</span></li>');
    }
    ul.innerHTML = cells.join('');
  }

  function renderAchievements(sum) {
    sum = sum || B.summary();
    setText('meAchOn', String(sum.achOn));
    setText('meAchTotal', String(sum.achTotal));
    var wrap = document.getElementById('meAchBar');
    var fill = document.getElementById('meAchFill');
    var pct = sum.achTotal ? Math.round(sum.achOn / sum.achTotal * 100) : 0;
    if (wrap) {
      wrap.setAttribute('aria-valuenow', String(pct));
      wrap.setAttribute('aria-valuetext', '已点亮 ' + sum.achOn + ' / ' + sum.achTotal + ' 枚成就');
    }
    if (fill) fill.style.width = pct + '%';

    $$('#meAchFilters [data-me-ach-filter]').forEach(function (b) {
      var on = b.getAttribute('data-me-ach-filter') === achFilter;
      b.classList.toggle('is-on', on);
      b.setAttribute('aria-pressed', on ? 'true' : 'false');
    });

    var list = sum.ach.filter(function (a) { return achFilter === 'all' || a.cat === achFilter; });
    var ul = document.getElementById('meAchGrid');
    if (!ul) return;
    ul.innerHTML = list.map(function (a) {
      return '<li class="me-ach is-' + a.tier + (a.on ? ' is-on' : '') + '" data-ach="' + esc(a.id) + '" data-ach-state="' + (a.on ? 'on' : 'off') + '">' +
        '<div class="me-ach-top"><span class="me-ach-glyph" aria-hidden="true">' + esc(a.glyph) + '</span>' +
          '<span class="me-ach-tier">' + (TIER_LABEL[a.tier] || '') + '</span>' +
          (a.on ? '<span class="me-ach-flag">已达成 ✓</span>' : '') + '</div>' +
        '<h3 class="me-ach-name">' + esc(a.name) + '</h3>' +
        '<p class="me-ach-desc">' + esc(a.desc) + '</p>' +
        '<div class="me-ach-foot">' +
          (a.on ? '<span class="me-ach-prog">已点亮</span>' : '<span class="me-ach-prog">进度 ' + a.showCur + ' / ' + a.goal + '</span>') +
          '<div class="me-mini-bar" role="progressbar" aria-label="' + esc(a.name) + '达成进度" aria-valuemin="0" aria-valuemax="100" aria-valuenow="' + a.pct + '"><i style="width:' + a.pct + '%"></i></div>' +
        '</div>' +
      '</li>';
    }).join('');
    var cntEl = document.getElementById('meAchShown');
    if (cntEl) cntEl.textContent = '当前显示 ' + list.length + ' 枚';
  }

  function taskCardHtml(t) {
    var action = '';
    if (t.claimed) {
      action = '<button type="button" class="me-btn me-btn-done" disabled>已领取 ✓</button>';
    } else if (t.ready) {
      action = '<button type="button" class="me-btn me-btn-primary" data-me-claim="' + esc(t.id) + '">领取 +' + t.reward + ' 赏金</button>';
    } else if (t.action === 'share') {
      action = '<button type="button" class="me-btn me-btn-share" data-me-share>' + esc(t.cta || '立即分享') + '</button>';
    } else {
      action = '<a class="me-btn me-btn-ghost" href="' + esc(t.href) + '">' + esc(t.cta) + ' <span aria-hidden="true">→</span></a>';
    }
    return '<li class="me-task is-' + t.state + '" data-task="' + esc(t.id) + '" data-state="' + t.state + '">' +
      '<div class="me-task-head"><span class="me-task-ico" aria-hidden="true">' + esc(t.icon) + '</span>' +
        '<h4 class="me-task-title">' + esc(t.title) + '</h4>' +
        '<span class="me-reward">+' + t.reward + ' <small>赏金</small></span></div>' +
      '<p class="me-task-desc">' + esc(t.desc) + '</p>' +
      '<div class="me-task-prog">' +
        '<div class="me-task-bar" role="progressbar" aria-label="' + esc(t.title) + '完成进度" aria-valuemin="0" aria-valuemax="' + t.goal + '" aria-valuenow="' + t.cur + '" aria-valuetext="已完成 ' + t.cur + ' / ' + t.goal + '"><i style="width:' + t.pct + '%"></i></div>' +
        '<span class="me-task-num">' + t.cur + ' / ' + t.goal + '</span>' +
      '</div>' +
      '<div class="me-task-foot"><span class="me-task-state">' +
        (t.claimed ? '赏金已入账' : t.ready ? '已达成，可领赏' : (t.action === 'share' ? '点击右侧按钮分享' : '进行中')) +
      '</span>' + action + '</div>' +
    '</li>';
  }

  function chestHtml(c) {
    var btn;
    if (c.claimed) btn = '<button type="button" class="me-btn me-btn-done" disabled>宝箱已开启 ✓</button>';
    else if (c.ready) btn = '<button type="button" class="me-btn me-btn-gold" data-me-chest="' + c.type + '">开启宝箱 +' + c.reward + ' 赏金</button>';
    else btn = '<button type="button" class="me-btn me-btn-ghost" data-me-chest="' + c.type + '" aria-describedby="chestHint-' + c.type + '">查看宝箱条件</button>';
    return '<div class="me-chest-left"><span class="me-chest-glyph" aria-hidden="true">❖</span>' +
      '<div><h4>' + esc(c.title) + ' <span class="me-chest-bonus">+' + c.reward + ' 赏金</span></h4>' +
      '<p id="chestHint-' + c.type + '">' + esc(c.desc) + ' 当前 ' + c.done + ' / ' + c.total + ' 项达成。</p></div></div>' +
      '<div class="me-chest-side">' + btn + '</div>';
  }

  function renderBounty(sum) {
    $$('[data-me-coins]').forEach(function (el) { el.textContent = String(sum.coins); });
    setText('meEarned', String(sum.earned));
    setText('meSpent', String(sum.spent));
    setText('meReadyCount', String(sum.ready));
    var allBtn = document.getElementById('meClaimAll');
    if (allBtn) allBtn.disabled = sum.ready === 0 && !B.chest('d').ready && !B.chest('w').ready;

    var dTasks = B.tasks('d'), wTasks = B.tasks('w');
    var dDone = dTasks.filter(function (t) { return t.cur >= t.goal; }).length;
    var wDone = wTasks.filter(function (t) { return t.cur >= t.goal; }).length;
    setText('meDailyProg', dDone + ' / ' + dTasks.length + ' 已达成');
    setText('meWeeklyProg', wDone + ' / ' + wTasks.length + ' 已达成');
    var df = document.getElementById('meDailyFill'), wf = document.getElementById('meWeeklyFill');
    if (df) df.style.width = Math.round(dDone / dTasks.length * 100) + '%';
    if (wf) wf.style.width = Math.round(wDone / wTasks.length * 100) + '%';
    var dp = document.getElementById('meDailyBar'), wp = document.getElementById('meWeeklyBar');
    if (dp) dp.setAttribute('aria-valuenow', String(Math.round(dDone / dTasks.length * 100)));
    if (wp) wp.setAttribute('aria-valuenow', String(Math.round(wDone / wTasks.length * 100)));

    var dl = document.getElementById('meDailyList');
    var wl = document.getElementById('meWeeklyList');
    if (dl) dl.innerHTML = dTasks.map(taskCardHtml).join('');
    if (wl) wl.innerHTML = wTasks.map(taskCardHtml).join('');
    var dc = document.getElementById('meDailyChest'), wc = document.getElementById('meWeeklyChest');
    if (dc) { dc.innerHTML = chestHtml(B.chest('d')); dc.classList.toggle('is-ready', B.chest('d').ready); }
    if (wc) { wc.innerHTML = chestHtml(B.chest('w')); wc.classList.toggle('is-ready', B.chest('w').ready); }

    var log = document.getElementById('meBountyLog');
    if (log) {
      if (!sum.log.length) {
        log.innerHTML = '<li class="me-log-empty">还没有赏金流水：完成任务并点击「领取赏金」后，这里会记下每一笔收入和兑换。</li>';
      } else {
        log.innerHTML = sum.log.slice(0, 8).map(function (item) {
          var pos = item.delta >= 0;
          return '<li class="me-log-item"><span class="me-log-label">' + esc(item.label) + '</span>' +
            '<span class="me-log-time">' + fmtTime(item.at) + '</span>' +
            '<b class="' + (pos ? 'me-delta-pos' : 'me-delta-neg') + '">' + (pos ? '+' : '') + esc(item.delta) + '</b></li>';
        }).join('');
      }
    }
  }

  function renderShop(sum) {
    var ul = document.getElementById('meShopList');
    if (!ul) return;
    var ownedMap = {};
    try {
      var raw = JSON.parse(localStorage.getItem(B.KEY) || 'null');
      if (raw && raw.owned) ownedMap = raw.owned;
    } catch (e) {}
    ul.innerHTML = B.TITLES.map(function (t) {
      var owned = !!ownedMap[t.id];
      var eq = sum.titleId === t.id;
      var btn;
      if (eq) btn = '<button type="button" class="me-btn me-btn-done" disabled>佩戴中 ✓</button>';
      else if (owned) btn = '<button type="button" class="me-btn me-btn-ghost" data-me-equip="' + t.id + '">佩戴</button>';
      else btn = '<button type="button" class="me-btn ' + (sum.coins >= t.price ? 'me-btn-primary' : 'me-btn-ghost') + '" data-me-buy="' + t.id + '">兑换 · ' + t.price + ' 赏金</button>';
      return '<li class="me-shop-item' + (eq ? ' is-equipped' : '') + (owned ? ' is-owned' : '') + '" data-title-card="' + t.id + '">' +
        '<div class="me-shop-top"><span class="me-shop-glyph" aria-hidden="true">' + esc(t.glyph) + '</span>' +
          '<span class="me-shop-price">' + (t.price === 0 ? '默认拥有' : '◈ ' + t.price) + '</span></div>' +
        '<h3 class="me-shop-name">' + esc(t.name) + '</h3>' +
        '<p class="me-shop-desc">' + esc(t.desc) + '</p>' +
        '<div class="me-shop-foot">' + btn + '</div>' +
      '</li>';
    }).join('');
  }

  function renderCountdowns() {
    var now = Date.now();
    var d = B.periodInfo('d', now), w = B.periodInfo('w', now);
    setText('meDailyCountdown', '距重置 ' + fmtClock(d.resetMs));
    var daysLeft = Math.floor(w.resetMs / 86400000);
    setText('meWeeklyCountdown', '距下周一重置 ' + daysLeft + ' 天 ' + fmtClock(w.resetMs - daysLeft * 86400000));
    if (lastPeriodKeys.d && (lastPeriodKeys.d !== d.key || lastPeriodKeys.w !== w.key)) {
      renderAll();
      return;
    }
    lastPeriodKeys = { d: d.key, w: w.key };
  }

  function renderAll() {
    var sum = B.summary();
    renderIdentity(sum);
    renderProfileStats();
    renderAchievements(sum);
    renderBounty(sum);
    renderShop(sum);
    renderCountdowns();
    renderCardMini();
    if (window.LSBounty && B.refreshChipDot) B.refreshChipDot();
  }

  /* ---------- 分享动作 ---------- */
  function doShare(btn) {
    if (btn) btn.disabled = true;
    B.share().then(function (res) {
      if (res.ok) {
        var msg = res.mode === 'native'
          ? '已调起系统分享，谢谢你把 LinkSeep 推荐给朋友！'
          : '分享文案和网站链接已复制，粘贴给朋友就能打开（分享任务进度 +1）';
        toast(msg);
        announce(msg);
      } else if (res.reason === 'cancelled') {
        toast('已取消分享，本次不计入任务进度');
      } else {
        toast('自动复制未成功，请手动复制链接分享：' + B.sharePayload().url);
        announce('自动复制未成功，链接为 ' + B.sharePayload().url);
      }
      renderAll();
      if (btn) btn.disabled = false;
    });
  }

  /* ---------- 学习成果分享名片（Canvas 海报） ---------- */
  var MOTTO_KEY = 'linkseep.me.motto';
  var DEFAULT_MOTTO = '每天练一点，把脑海里的想法做成看得见、能互动的作品。';
  function getMotto() {
    try { return localStorage.getItem(MOTTO_KEY) || DEFAULT_MOTTO; } catch (e) { return DEFAULT_MOTTO; }
  }
  function cardMetrics() {
    var st = P.stats();
    var sum = B.summary();
    var qDone = 0, pub = 0;
    try {
      var q = JSON.parse(localStorage.getItem('linkseep.quest.v1') || 'null');
      if (q && q.done) Object.keys(q.done).forEach(function (k) { if (q.done[k]) qDone++; });
    } catch (e) {}
    try {
      var c = JSON.parse(localStorage.getItem('linkseep.community.v1') || '[]');
      if (Array.isArray(c)) pub = c.length;
    } catch (e2) {}
    var lvText = (document.getElementById('hudLv') || {}).textContent || 'Lv.1';
    var xpText = (document.getElementById('hudXpText') || {}).textContent || '';
    var bar = document.getElementById('hudBar');
    var pct = bar ? Number(bar.getAttribute('aria-valuenow')) || 0 : 0;
    return { name: displayName(), title: sum.title, lv: lvText, xpText: xpText, pct: Math.max(0, Math.min(100, pct)),
      done: st.done, total: st.total, quest: qDone, pub: pub, achOn: sum.achOn, achTotal: sum.achTotal };
  }

  function renderCardMini() {
    var m = cardMetrics();
    setText('meCardPrevName', m.name);
    setText('meCardPrevTitle', m.title);
    setText('meCardPrevStats', m.lv + ' · 完课 ' + m.done + ' · 闯关 ' + m.quest + ' · 作品 ' + m.pub);
  }

  function rr(ctx, x, y, w, h, r) {
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
  }
  function fitCanvasText(ctx, text, maxW) {
    var s = String(text || '');
    if (ctx.measureText(s).width <= maxW) return s;
    while (s.length > 1 && ctx.measureText(s + '…').width > maxW) s = s.slice(0, -1);
    return s + '…';
  }

  function drawShareCard(mottoOverride) {
    var canvas = document.getElementById('meCardCanvas');
    if (!canvas) return null;
    var ctx = canvas.getContext('2d');
    if (!ctx) return null;
    var m = cardMetrics();
    var motto = typeof mottoOverride === 'string' ? mottoOverride : ((document.getElementById('meCardMotto') || {}).value || getMotto());
    var W = canvas.width, H = canvas.height;

    var bg = ctx.createLinearGradient(0, 0, W, H);
    bg.addColorStop(0, '#071122'); bg.addColorStop(0.55, '#0d1d36'); bg.addColorStop(1, '#121433');
    ctx.fillStyle = bg; ctx.fillRect(0, 0, W, H);

    var g1 = ctx.createRadialGradient(W - 120, 70, 10, W - 120, 70, 560);
    g1.addColorStop(0, 'rgba(79,216,255,.28)'); g1.addColorStop(1, 'rgba(79,216,255,0)');
    ctx.fillStyle = g1; ctx.fillRect(0, 0, W, H);
    var g2 = ctx.createRadialGradient(80, H - 40, 10, 80, H - 40, 480);
    g2.addColorStop(0, 'rgba(154,123,255,.25)'); g2.addColorStop(1, 'rgba(154,123,255,0)');
    ctx.fillStyle = g2; ctx.fillRect(0, 0, W, H);

    ctx.strokeStyle = 'rgba(160,200,255,.06)'; ctx.lineWidth = 1;
    for (var gx = 60; gx < W; gx += 60) { ctx.beginPath(); ctx.moveTo(gx, 0); ctx.lineTo(gx, H); ctx.stroke(); }
    for (var gy = 60; gy < H; gy += 60) { ctx.beginPath(); ctx.moveTo(0, gy); ctx.lineTo(W, gy); ctx.stroke(); }

    rr(ctx, 34, 34, W - 68, H - 68, 32);
    ctx.strokeStyle = 'rgba(140,215,255,.28)'; ctx.lineWidth = 2; ctx.stroke();

    ctx.fillStyle = '#4fd8ff';
    rr(ctx, 88, 78, 40, 40, 12); ctx.fill();
    ctx.fillStyle = '#062033'; ctx.font = '800 24px sans-serif'; ctx.textAlign = 'center';
    ctx.fillText('L', 108, 107);
    ctx.textAlign = 'left';
    ctx.fillStyle = '#eaf6ff'; ctx.font = '700 22px sans-serif';
    ctx.fillText('LINKSEEP TEAM', 146, 98);
    ctx.fillStyle = '#9fc0dc'; ctx.font = '400 16px sans-serif';
    ctx.fillText('链路渗透工作室 · 开放实战教室', 146, 122);

    var lvLabel = m.lv.indexOf('Lv.') === 0 ? m.lv : 'Lv.' + m.lv;
    rr(ctx, W - 248, 78, 160, 42, 21);
    ctx.fillStyle = 'rgba(79,216,255,.14)'; ctx.fill();
    ctx.strokeStyle = 'rgba(79,216,255,.42)'; ctx.lineWidth = 1.5; ctx.stroke();
    ctx.fillStyle = '#8fe9ff'; ctx.font = '700 21px sans-serif'; ctx.textAlign = 'center';
    ctx.fillText(lvLabel, W - 168, 106);
    ctx.textAlign = 'left';

    ctx.fillStyle = '#f6fbff'; ctx.font = '800 54px sans-serif';
    ctx.fillText(fitCanvasText(ctx, m.name, 700), 88, 228);

    ctx.font = '600 21px sans-serif';
    var tw = Math.min(620, ctx.measureText(m.title).width + 44);
    rr(ctx, 88, 250, tw, 42, 21);
    ctx.fillStyle = 'rgba(154,123,255,.2)'; ctx.fill();
    ctx.strokeStyle = 'rgba(179,154,255,.45)'; ctx.lineWidth = 1.5; ctx.stroke();
    ctx.fillStyle = '#e4dcff'; ctx.fillText(m.title, 110, 279);

    ctx.fillStyle = '#bdd2e8'; ctx.font = '400 17px sans-serif';
    ctx.fillText(fitCanvasText(ctx, m.xpText || '学习等级进度', 620), 88, 330);
    rr(ctx, 88, 344, 520, 9, 5);
    ctx.fillStyle = 'rgba(255,255,255,.12)'; ctx.fill();
    rr(ctx, 88, 344, Math.max(10, 520 * m.pct / 100), 9, 5);
    var pb = ctx.createLinearGradient(88, 0, 608, 0); pb.addColorStop(0, '#4fd8ff'); pb.addColorStop(1, '#9a7bff');
    ctx.fillStyle = pb; ctx.fill();

    var stats = [
      { n: m.done + ' / ' + m.total, l: '已完成课程', c: '#67e8f9' },
      { n: String(m.quest) + ' / 32', l: '代码闯关通关', c: '#a78bfa' },
      { n: m.achOn + ' / ' + m.achTotal, l: '点亮成就徽章', c: '#fbbf24' },
      { n: String(m.pub), l: '已发布作品', c: '#34d399' }
    ];
    stats.forEach(function (st, i) {
      var x = 88 + i * 260, y = 386;
      rr(ctx, x, y, 240, 112, 20);
      ctx.fillStyle = 'rgba(12,25,46,.78)'; ctx.fill();
      ctx.strokeStyle = 'rgba(165,205,255,.14)'; ctx.lineWidth = 1; ctx.stroke();
      ctx.fillStyle = st.c; ctx.font = '800 34px sans-serif';
      ctx.fillText(st.n, x + 22, y + 50);
      ctx.fillStyle = '#bfd2e8'; ctx.font = '500 16px sans-serif';
      ctx.fillText(st.l, x + 22, y + 86);
    });

    ctx.fillStyle = '#d7e8f8'; ctx.font = 'italic 21px sans-serif';
    ctx.fillText(fitCanvasText(ctx, '“' + motto.trim() + '”', 760), 88, 552);
    ctx.fillStyle = '#8fe9ff'; ctx.font = '600 16px sans-serif'; ctx.textAlign = 'right';
    ctx.fillText('linkseep.team · 免费边学边练', W - 88, 552);
    ctx.textAlign = 'left';
    return canvas;
  }

  function canvasToBlob(canvas) {
    return new Promise(function (resolve) {
      if (canvas.toBlob) {
        try { canvas.toBlob(function (b) { resolve(b || null); }, 'image/png'); return; } catch (e) {}
      }
      try {
        var data = canvas.toDataURL('image/png');
        var bin = atob(data.split(',')[1]), arr = new Uint8Array(bin.length);
        for (var i = 0; i < bin.length; i++) arr[i] = bin.charCodeAt(i);
        resolve(new Blob([arr], { type: 'image/png' }));
      } catch (e2) { resolve(null); }
    });
  }

  function openCardDialog() {
    var d = document.getElementById('meCardDialog');
    if (!d) return;
    var input = document.getElementById('meCardMotto');
    if (input && !input.value) input.value = getMotto();
    drawShareCard(input ? input.value : getMotto());
    if (typeof d.showModal === 'function') { if (!d.open) d.showModal(); }
    else d.setAttribute('open', '');
    if (input) { try { input.focus(); } catch (e) {} }
  }

  function downloadShareCard() {
    var c = drawShareCard();
    if (!c) { toast('当前浏览器无法生成图片'); return Promise.resolve(false); }
    return canvasToBlob(c).then(function (blob) {
      if (!blob) { toast('图片导出失败，请重试'); return false; }
      var url = URL.createObjectURL(blob);
      var a = document.createElement('a');
      a.href = url;
      a.download = 'linkseep-学习名片-' + new Date().toISOString().slice(0, 10) + '.png';
      document.body.appendChild(a);
      a.click();
      setTimeout(function () { document.body.removeChild(a); URL.revokeObjectURL(url); }, 400);
      toast('学习名片已开始下载');
      announce('学习名片已开始下载');
      return true;
    });
  }

  function shareCardToFriend(btn) {
    var c = drawShareCard();
    if (!c) return Promise.resolve(false);
    if (btn) btn.disabled = true;
    var m = cardMetrics();
    var text = '我在 LinkSeep 学到了 ' + m.lv + '，已完课 ' + m.done + '/' + m.total + ' 节、点亮 ' + m.achOn + ' 枚成就！这里可以免费在线写代码、一键复刻精选作品，一起来练：https://linkseep-cloud.onrender.com/';
    return canvasToBlob(c).then(function (blob) {
      var file = blob ? new File([blob], 'linkseep-card.png', { type: 'image/png' }) : null;
      var canFile = !!(file && window.location.protocol !== 'file:' && navigator.canShare && navigator.canShare({ files: [file] }) && navigator.share);
      if (canFile) {
        return navigator.share({ title: '我的 LinkSeep 学习名片', text: text, files: [file] }).then(function () {
          if (window.LSActivity) window.LSActivity.log('share');
          toast('名片已通过系统分享发出，谢谢你推荐 LinkSeep！');
          return true;
        }).catch(function (err) {
          if (err && err.name === 'AbortError') return false;
          return window.LSCopy(text).then(function () { if (window.LSActivity) window.LSActivity.log('share'); toast('分享文案已复制（分享任务进度 +1）'); return true; });
        });
      }
      return window.LSCopy(text).then(function () {
        if (window.LSActivity) window.LSActivity.log('share');
        toast('分享文案已复制，也可以先点「下载 PNG」把名片图片一起发给好友（分享任务进度 +1）');
        return true;
      }).catch(function () { toast('复制失败，请使用「下载 PNG 图片」保存名片'); return false; });
    }).catch(function () { toast('分享失败，请改用「下载 PNG 图片」'); return false; })
      .finally(function () { if (btn) btn.disabled = false; });
  }

  (function bindShareCard() {
    var openBtn = document.getElementById('meCardOpen');
    var quickBtn = document.getElementById('meCardQuickDl');
    var dlBtn = document.getElementById('meCardDownload');
    var shBtn = document.getElementById('meCardShare');
    var closeBtn = document.getElementById('meCardClose');
    var input = document.getElementById('meCardMotto');
    var dlg = document.getElementById('meCardDialog');
    if (openBtn) openBtn.addEventListener('click', openCardDialog);
    if (quickBtn) quickBtn.addEventListener('click', downloadShareCard);
    if (dlBtn) dlBtn.addEventListener('click', downloadShareCard);
    if (shBtn) shBtn.addEventListener('click', function () { shareCardToFriend(shBtn); });
    if (closeBtn) closeBtn.addEventListener('click', function () { if (dlg && dlg.close) dlg.close(); else if (dlg) dlg.removeAttribute('open'); });
    if (dlg) dlg.addEventListener('click', function (e) { if (e.target === dlg && dlg.close) dlg.close(); });
    if (input) {
      input.value = getMotto();
      input.addEventListener('input', function () {
        try { localStorage.setItem(MOTTO_KEY, input.value.slice(0, 36)); } catch (e) {}
        drawShareCard(input.value);
      });
    }
  })();

  /* ---------- 事件委托 ---------- */
  app.addEventListener('click', function (e) {
    var t = e.target.closest ? e.target.closest('button, a') : null;
    if (!t || !app.contains(t)) return;

    if (t.hasAttribute('data-me-ach-filter')) {
      achFilter = t.getAttribute('data-me-ach-filter') || 'all';
      renderAchievements(B.summary());
      return;
    }
    if (t.hasAttribute('data-me-share')) { doShare(t); return; }
    if (t.hasAttribute('data-me-claim')) {
      var id = t.getAttribute('data-me-claim');
      var res = B.claimTask(id);
      if (res.ok) {
        var msg = '领取成功：+' + res.reward + ' 赏金已入账，当前可用赏金 ' + res.balance;
        toast(msg); announce(msg);
      } else if (res.reason === 'claimed') toast('这份赏金已经领过啦');
      else toast('任务还没完成，做完再来领取赏金');
      renderAll();
      return;
    }
    if (t.hasAttribute('data-me-chest')) {
      var type = t.getAttribute('data-me-chest');
      var cr = B.claimChest(type);
      if (cr.ok) {
        var m = '宝箱开启成功！连同任务赏金共入账 +' + cr.coins + ' 赏金（含宝箱 +' + cr.chest + '）';
        toast(m); announce(m);
      } else if (cr.reason === 'claimed') toast('这个周期的全勤宝箱已经开启过了');
      else {
        var c = B.chest(type);
        toast('宝箱还差 ' + (c.total - c.done) + ' 项任务达成，当前进度 ' + c.done + ' / ' + c.total);
      }
      renderAll();
      return;
    }
    if (t.id === 'meClaimAll') {
      var all = B.claimAll();
      if (!all.count && !all.chests) { toast('现在还没有可领取的赏金，先去完成任务吧'); renderAll(); return; }
      var am = '一键领取完成：共 +' + all.coins + ' 赏金（含 ' + all.count + ' 笔任务赏金' + (all.chests ? '、' + all.chests + ' 个全勤宝箱' : '') + '）';
      toast(am); announce(am);
      renderAll();
      return;
    }
    if (t.hasAttribute('data-me-buy')) {
      var bid = t.getAttribute('data-me-buy');
      var br = B.buyTitle(bid);
      if (br.ok) { var bm = '称号兑换成功，已为你佩戴！'; toast(bm); announce(bm); }
      else if (br.reason === 'not-enough') { toast('赏金不足，还差 ' + br.need + ' 赏金，做几个悬赏任务再来吧'); announce('赏金不足，还差 ' + br.need); }
      else toast('兑换失败，请刷新后重试');
      renderAll();
      return;
    }
    if (t.hasAttribute('data-me-equip')) {
      var eid = t.getAttribute('data-me-equip');
      var er = B.equipTitle(eid);
      if (er.ok) { var ti = B.titleInfo(eid); toast('已佩戴称号「' + ti.name + '」'); announce('已佩戴称号 ' + ti.name); }
      renderAll();
    }
  });

  var nameForm = document.getElementById('meNameForm');
  if (nameForm) {
    nameForm.addEventListener('submit', function (e) {
      e.preventDefault();
      var input = document.getElementById('meNameInput');
      var v = B.setName(input ? input.value : '');
      toast(v ? '昵称已保存为「' + v + '」（结业记录页同步显示）' : '已清空昵称，恢复默认称呼');
      announce('昵称已更新为 ' + displayName());
      renderIdentity(B.summary());
    });
  }

  /* 其它页面完成课程 / 练习、或另一标签页写入时自动刷新 */
  var pending = null;
  function scheduleRender() {
    if (pending) clearTimeout(pending);
    pending = setTimeout(function () { pending = null; renderAll(); }, 80);
  }
  document.addEventListener('ls:progress', scheduleRender);
  document.addEventListener('ls:activity', function () {
    renderProfileStats();
    scheduleRender();
  });
  window.addEventListener('ls-fav-change', scheduleRender);
  window.addEventListener('ls-like-change', scheduleRender);
  window.addEventListener('ls-auth-change', scheduleRender);
  window.addEventListener('ls-tools-change', scheduleRender);
  window.addEventListener('storage', function (e) {
    if (!e.key || /^linkseep\.(bounty|activity|learn|challenge|cards|quest|play|community|finder|social|interact|tools)/.test(e.key) || e.key === 'linkseep.bounty.v1' || e.key === 'linkseep.record.name') scheduleRender();
  });
  document.addEventListener('visibilitychange', function () { if (!document.hidden) renderAll(); });

  renderAll();
  setInterval(renderCountdowns, 1000);
  /* 暴露给测试与控制台排查 */
  window.LSMePage = { refresh: renderAll };
  window.LSMeCard = { open: openCardDialog, draw: drawShareCard, toBlob: function () { return canvasToBlob(drawShareCard()); }, metrics: cardMetrics };
})();
