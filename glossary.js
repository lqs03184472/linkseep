/* =========================================================
   LinkSeep Team · 术语表（glossary.html）
   ---------------------------------------------------------
   · 列表模式：输入关键词即时过滤（术语 / 英文 / 解释 / 分类），
     隐藏空分组、更新计数、显示空状态
   · 闪卡模式：一张张背术语，翻面看解释，点「认识 / 还不熟」，
     掌握进度存 localStorage['linkseep.cards.v1']（window.LSCards）
   ========================================================= */
(function () {
  'use strict';

  var input = document.getElementById('glossaryFilter');
  var form = document.getElementById('glossaryForm');
  var clearBtn = document.getElementById('glossaryClear');
  var count = document.getElementById('glossaryCount');
  var empty = document.getElementById('glossaryEmpty');
  var body = document.getElementById('glossaryBody');
  var nav = document.querySelector('.glossary-nav');
  if (!input || !body) return;

  var items = Array.prototype.slice.call(body.querySelectorAll('[data-glossary-item]'));
  var groups = Array.prototype.slice.call(body.querySelectorAll('[data-glossary-group]'));
  var total = items.length;

  /* ---------------------------------------------------------
     闪卡模式（变量先声明，apply 里会用到 flashMode）
     --------------------------------------------------------- */
  var modes = document.querySelector('.glossary-modes');
  var cardsWrap = document.getElementById('glossaryCards');
  var cardEl = document.getElementById('flashcard');
  var liveEl = document.getElementById('flashcardLive');
  var progressEl = document.getElementById('cardsProgress');
  var barEl = document.getElementById('cardsBar');
  var barWrap = document.getElementById('cardsBarWrap');
  var shuffleBtn = document.getElementById('cardsShuffle');
  var resetBtn = document.getElementById('cardsReset');
  var modeNote = document.getElementById('glossaryModeNote');
  var LC = window.LSCards;
  var flashMode = false;

  var terms = [];
  var catalogGlossary = (window.LSProgress && window.LSProgress.catalog && window.LSProgress.catalog.glossary) || [];
  if (catalogGlossary.length && modes && cardsWrap && cardEl && LC) {
    terms = catalogGlossary.map(function (g) {
      var li = document.getElementById('term-' + g.id);
      var a = li ? li.querySelector('.term-link') : null;
      return {
        id: g.id, term: g.term, en: g.en || '', cat: g.cat, def: g.def,
        href: a ? a.getAttribute('href') : '',
        link: a ? a.textContent.replace(/\s*→\s*$/, '') : ''
      };
    });
  }
  var flashReady = terms.length > 0;
  var deck = [], idx = 0, flipped = false, round = { known: 0, unknown: 0 };

  function apply(q) {
    var terms2 = String(q || '').trim().toLowerCase().split(/\s+/).filter(Boolean);
    var shown = 0;
    items.forEach(function (li) {
      var hay = li.getAttribute('data-search') || '';
      var ok = terms2.every(function (t) { return hay.indexOf(t) !== -1; });
      li.hidden = !ok;
      if (ok) shown++;
    });
    groups.forEach(function (g) {
      var any = !!g.querySelector('[data-glossary-item]:not([hidden])');
      g.hidden = !any;
    });
    if (count) {
      count.textContent = terms2.length
        ? '找到 ' + shown + ' 个相关术语（共 ' + total + ' 个）'
        : '共 ' + total + ' 个术语';
    }
    if (empty) empty.hidden = shown !== 0 || flashMode;
    if (nav) nav.hidden = !!terms2.length || flashMode;
    if (clearBtn) clearBtn.hidden = !terms2.length;
  }

  input.addEventListener('input', function () { apply(input.value); });
  if (form) form.addEventListener('submit', function (e) { e.preventDefault(); apply(input.value); });
  if (clearBtn) {
    clearBtn.addEventListener('click', function () {
      input.value = '';
      apply('');
      input.focus();
    });
  }

  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }
  function announce(msg) { if (liveEl) liveEl.textContent = msg; }
  function toast(msg) { if (window.LSToast) window.LSToast(msg); }
  function knownMap() { return LC.load().known || {}; }

  function paintProgress() {
    var k = LC.knownCount();
    var pct = terms.length ? Math.round(k / terms.length * 100) : 0;
    if (progressEl) progressEl.textContent = '已掌握 ' + k + ' / ' + terms.length + '（' + pct + '%）';
    if (barEl) barEl.style.width = pct + '%';
    if (barWrap) {
      barWrap.setAttribute('aria-valuenow', String(k));
      barWrap.setAttribute('aria-valuetext', '已掌握 ' + k + ' / ' + terms.length + '，' + pct + '%');
    }
  }

  function buildDeck(which) {
    var known = knownMap();
    var list = which === 'all' ? terms.slice() : terms.filter(function (t) { return !known[t.id]; });
    for (var i = list.length - 1; i > 0; i--) {
      var j = Math.floor(Math.random() * (i + 1));
      var tmp = list[i]; list[i] = list[j]; list[j] = tmp;
    }
    deck = list;
    idx = 0;
    flipped = false;
    round = { known: 0, unknown: 0 };
  }

  function cardHtml() {
    var knownCount = LC.knownCount();
    if (!deck.length) {
      if (knownCount >= terms.length) {
        return '<div class="fc-done" tabindex="-1">' +
          '<p class="eyebrow"><span class="dot" aria-hidden="true"></span>All Clear</p>' +
          '<h3>' + terms.length + ' 个术语全部背完了</h3>' +
          '<p>它们已经全部标为「认识」。可以回到列表随时查，或者清空记录再背一轮。</p>' +
          '<div class="fc-done-actions">' +
            '<button type="button" class="btn btn-primary btn-sm" data-fc-action="all">再背一轮（全部 ' + terms.length + ' 张）</button>' +
            '<button type="button" class="btn btn-ghost btn-sm" data-fc-action="list">回到列表</button>' +
          '</div>' +
        '</div>';
      }
      return '<div class="fc-done" tabindex="-1">' +
        '<h3>还有 ' + (terms.length - knownCount) + ' 张没背，换一副牌再来</h3>' +
        '<div class="fc-done-actions">' +
          '<button type="button" class="btn btn-primary btn-sm" data-fc-action="unknown">只背没掌握的（' + (terms.length - knownCount) + ' 张）</button>' +
          '<button type="button" class="btn btn-ghost btn-sm" data-fc-action="all">全部 ' + terms.length + ' 张重来</button>' +
        '</div>' +
      '</div>';
    }
    if (idx >= deck.length) {
      var left = terms.length - knownCount;
      var leftTip = left ? '还有 ' + left + ' 个没掌握，再背一轮专门攻它们。' : '太棒了，已经全部掌握！';
      return '<div class="fc-done" tabindex="-1">' +
        '<p class="eyebrow"><span class="dot" aria-hidden="true"></span>Round Complete</p>' +
        '<h3>这一轮过完了：认识 ' + round.known + ' 张，还不熟 ' + round.unknown + ' 张</h3>' +
        '<p>' + leftTip + '</p>' +
        '<div class="fc-done-actions">' +
          (left ? '<button type="button" class="btn btn-primary btn-sm" data-fc-action="unknown">再背一轮（只含没掌握的 ' + left + ' 张）</button>' : '') +
          '<button type="button" class="btn btn-ghost btn-sm" data-fc-action="all">全部 ' + terms.length + ' 张重来</button>' +
          '<button type="button" class="btn btn-ghost btn-sm" data-fc-action="list">回到列表</button>' +
        '</div>' +
      '</div>';
    }
    var t = deck[idx];
    var pos = '第 ' + (idx + 1) + ' / ' + deck.length + ' 张';
    if (!flipped) {
      return '<div class="fc-face fc-front" tabindex="-1">' +
        '<p class="fc-cat">' + esc(t.cat) + ' · ' + pos + '</p>' +
        '<p class="fc-term">' + esc(t.term) + '</p>' +
        (t.en ? '<p class="fc-en" lang="en">' + esc(t.en) + '</p>' : '') +
        '<p class="fc-hint">先想一想：它是什么意思？通常用在哪？</p>' +
        '<button type="button" class="btn btn-primary fc-flip" data-fc-action="flip">翻面看解释 <kbd>空格</kbd></button>' +
      '</div>';
    }
    return '<div class="fc-face fc-back" tabindex="-1">' +
      '<p class="fc-cat">' + esc(t.cat) + ' · ' + pos + '</p>' +
      '<p class="fc-term">' + esc(t.term) + (t.en ? ' <span class="fc-en" lang="en">' + esc(t.en) + '</span>' : '') + '</p>' +
      '<p class="fc-def">' + esc(t.def) + '</p>' +
      (t.href ? '<a class="fc-link" href="' + esc(t.href) + '">' + esc(t.link || '相关课程') + ' <span aria-hidden="true">→</span></a>' : '') +
      '<div class="fc-actions">' +
        '<button type="button" class="btn btn-primary fc-know" data-fc-action="know">认识，下一张 <span aria-hidden="true">→</span></button>' +
        '<button type="button" class="btn btn-ghost fc-unknown" data-fc-action="unknown-one">还不熟，待会儿再来</button>' +
      '</div>' +
    '</div>';
  }

  function renderCard(focus) {
    if (!flashReady) return;
    cardEl.setAttribute('data-face', deck.length && idx < deck.length ? (flipped ? 'back' : 'front') : 'done');
    cardEl.innerHTML = cardHtml();
    paintProgress();
    if (focus) {
      var f = cardEl.querySelector('.fc-face, .fc-done');
      if (f) f.focus();
    }
  }

  function startCards() {
    if (!flashReady) return;
    buildDeck('unknown');
    renderCard(true);
  }

  function setMode(next) {
    if (!flashReady) return;
    flashMode = next === 'cards';
    Array.prototype.forEach.call(modes.querySelectorAll('[data-gmode]'), function (b) {
      var on = b.getAttribute('data-gmode') === (flashMode ? 'cards' : 'list');
      b.classList.toggle('is-on', on);
      b.setAttribute('aria-pressed', on ? 'true' : 'false');
    });
    cardsWrap.hidden = !flashMode;
    if (form) form.hidden = flashMode;
    if (count) count.hidden = flashMode;
    if (nav) nav.hidden = flashMode;
    body.hidden = flashMode;
    if (empty) empty.hidden = true;
    if (modeNote) {
      modeNote.textContent = flashMode
        ? '闪卡：翻面看解释 → 点「认识」或「还不熟」；空格翻面，掌握记录只存在当前浏览器'
        : '列表：按分类筛选；闪卡：一张张过，认识 / 还不熟两键循环';
    }
    if (flashMode) {
      startCards();
    } else {
      apply(input.value);
      input.focus();
    }
  }

  if (flashReady) {
    paintProgress();
    Array.prototype.forEach.call(modes.querySelectorAll('[data-gmode]'), function (b) {
      b.addEventListener('click', function () { setMode(b.getAttribute('data-gmode')); });
    });

    cardEl.addEventListener('click', function (e) {
      var t = e.target.closest ? e.target.closest('[data-fc-action]') : null;
      if (!t) return;
      var act = t.getAttribute('data-fc-action');
      if (act === 'flip') {
        flipped = true;
        renderCard(true);
        announce('已翻面，' + (deck[idx] ? deck[idx].term : ''));
        return;
      }
      if (act === 'know' || act === 'unknown-one') {
        var card = deck[idx];
        if (!card) return;
        if (act === 'know') {
          LC.setKnown(card.id, true);
          round.known++;
          announce('已掌握「' + card.term + '」，还剩 ' + Math.max(0, deck.length - idx - 1) + ' 张');
        } else {
          LC.setKnown(card.id, false);
          round.unknown++;
          announce('「' + card.term + '」还不熟，已放回下一轮');
        }
        idx++;
        flipped = false;
        renderCard(true);
        if (idx >= deck.length) {
          toast('这一轮过完了：认识 ' + round.known + ' 张，还不熟 ' + round.unknown + ' 张 · 已掌握 ' + LC.knownCount() + ' / ' + terms.length);
        }
        return;
      }
      if (act === 'unknown' || act === 'all') {
        buildDeck(act === 'all' ? 'all' : 'unknown');
        renderCard(true);
        announce('新的一轮，共 ' + deck.length + ' 张');
        return;
      }
      if (act === 'list') {
        setMode('list');
      }
    });

    cardEl.addEventListener('keydown', function (e) {
      if (e.key !== ' ' && e.key !== 'Spacebar') return;
      var onBtn = e.target && e.target.closest && e.target.closest('button, a');
      if (onBtn) return;
      if (flipped || idx >= deck.length) return;
      e.preventDefault();
      flipped = true;
      renderCard(true);
      announce('已翻面，' + (deck[idx] ? deck[idx].term : ''));
    });

    if (shuffleBtn) {
      shuffleBtn.addEventListener('click', function () {
        buildDeck('unknown');
        renderCard(true);
        toast(deck.length ? '已重新洗牌，共 ' + deck.length + ' 张' : '没有待背的卡，已全部掌握');
      });
    }
    if (resetBtn) {
      resetBtn.addEventListener('click', function () {
        LC.reset();
        buildDeck('all');
        paintProgress();
        renderCard(true);
        toast('已清空掌握记录，从头开始');
      });
    }
    if (window.location.hash === '#cards') setMode('cards');
  } else if (modes) {
    modes.hidden = true;
  }

  apply('');
})();
