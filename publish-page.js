/* =========================================================
   LinkSeep Team · 发布作品页（publish.html 专用脚本）
   ---------------------------------------------------------
   本轮重构：
   · 核心方式改为「直接上传项目文件并在线运行」（LSProjectFiles + IndexedDB）
   · 保留基本信息、封面图、在线 Demo 与视频、关于你与选填代码输入
   · 项目故事精简为「项目摘要 + 项目背景」两项
   · 「我的发布」拆分为独立页面 my-publish.html，本页底部只保留超链接入口
   ========================================================= */
(function () {
  'use strict';

  var COM = window.LSCommunity;
  if (!COM) return;
  var PF = window.LSProjectFiles || null;

  var DRAFT_KEY = 'linkseep.publish.draft.v1';
  var MAX_SHOTS = 4;

  function $(sel, root) { return (root || document).querySelector(sel); }
  function $$(sel, root) { return Array.prototype.slice.call((root || document).querySelectorAll(sel)); }
  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c];
    });
  }
  function accentOf(hex) {
    for (var i = 0; i < COM.ACCENTS.length; i++) if (COM.ACCENTS[i].accent === hex) return COM.ACCENTS[i];
    return COM.ACCENTS[0];
  }
  function parseTags(raw, max) {
    return String(raw || '').split(/[,，、;；\n]+/).map(function (t) { return t.replace(/\s+/g, ' ').trim(); }).filter(Boolean).slice(0, max || 5);
  }
  function toast(msg) { if (typeof window.LSToast === 'function') window.LSToast(msg); }

  var F = {
    cover: '', shots: [], accent: COM.ACCENTS[0].accent,
    busy: false, shotBusy: false, projBusy: false, draftTimer: null, dirty: false,
    editingId: '', remixFrom: null,
    filePkg: null, fileRec: null, pendingSlim: null,
    cloudDemo: null, cloudProj: null
  };

  var FOCUS = {
    pmTitle: 'pmTitle', pmCategory: 'pmCategory', pmYear: 'pmYear', pmRole: 'pmRole', pmDuration: 'pmDuration',
    pmTags: 'pmTags', pmSummary: 'pmSummary', pmBackground: 'pmBackground', pmCover: 'pmDrop',
    pmPkg: 'pmPickFiles', pmDemoUrl: 'pmDemoUrl', pmVideoUrl: 'pmVideoUrl', pmAuthor: 'pmAuthor',
    pmRepo: 'pmRepo', pmCode: 'pmCodeHtml'
  };

  var DRAFT_IDS = [
    'pmTitle', 'pmEn', 'pmCategory', 'pmYear', 'pmRole', 'pmDuration', 'pmTags',
    'pmTech', 'pmTeam', 'pmStatus', 'pmRepo', 'pmSummary', 'pmBackground',
    'pmCodeHtml', 'pmCodeCss', 'pmCodeJs',
    'pmDemoTitle', 'pmDemoUrl', 'pmDemoDesc', 'pmVideoTitle', 'pmVideoUrl', 'pmVideoDuration',
    'pmAuthor', 'pmAuthorRole', 'pmContact'
  ];
  var CODE_IDS = ['pmCodeHtml', 'pmCodeCss', 'pmCodeJs'];
  var CODE_LABEL = { html: 'HTML', css: 'CSS', js: 'JavaScript' };
  var CODE_MAX = (COM && COM.CODE_MAX) || { html: 18000, css: 12000, js: 18000 };

  var formEl = $('#pmForm');
  if (!formEl) return;
  var errBar = $('#pmErrorBar');
  var draftBar = $('#pmDraft');
  var fileInput = $('#pmFile');
  var coverPreview = $('#pmCoverPreview');
  var coverEmpty = $('#pmCoverEmpty');
  var coverRemove = $('#pmCoverRemove');
  var dropEl = $('#pmDrop');
  var pvImg = $('#pmPvImg');
  var shotsEl = $('#pmShots');
  var shotsFile = $('#pmShotsFile');
  var editBar = $('#pmEditBar');
  var editText = $('#pmEditText');
  var formTitle = $('#pubFormTitle');
  var submitBtn = $('#pmSubmit');
  var submitHead = $('#pmSubmitHead');
  var submitDefaultHtml = submitBtn ? submitBtn.innerHTML : '';
  var submitHeadDefault = submitHead ? submitHead.textContent : '';

  /* ---------- 代码编辑区（选填折叠面板，默认可展开） ---------- */
  function codeVal(id) {
    var el = document.getElementById(id);
    return el ? String(el.value || '').replace(/\s+$/, '') : '';
  }
  function readCode() {
    return { html: codeVal('pmCodeHtml'), css: codeVal('pmCodeCss'), js: codeVal('pmCodeJs') };
  }
  function refreshCodeEditors() {
    CODE_IDS.forEach(function (id) {
      var ta = document.getElementById(id);
      if (ta && window.LSEditor) { try { window.LSEditor.refresh(ta); } catch (e) {} }
    });
  }
  function selectCodeTab(lang, focus) {
    if (!CODE_LABEL[lang]) return;
    var fold = document.getElementById('pmCodeFold');
    if (fold && focus) fold.open = true;
    $$('[data-pm-code-tab]').forEach(function (tab) {
      var on = tab.getAttribute('data-pm-code-tab') === lang;
      tab.classList.toggle('is-active', on);
      tab.setAttribute('aria-selected', on ? 'true' : 'false');
      tab.tabIndex = on ? 0 : -1;
      if (on && focus) { try { tab.focus(); } catch (e) {} }
      var panel = document.getElementById('pmCodePanel-' + tab.getAttribute('data-pm-code-tab'));
      if (panel) panel.hidden = !on;
    });
    if (window.LSEditor) refreshCodeEditors();
  }
  function setCode(code) {
    code = code || {};
    setVal('pmCodeHtml', code.html || '');
    setVal('pmCodeCss', code.css || '');
    setVal('pmCodeJs', code.js || '');
    if (code.html || code.css || code.js) {
      var fold = document.getElementById('pmCodeFold');
      if (fold) fold.open = true;
    }
    refreshCodeEditors();
  }
  function hasCodeInput() {
    var c = readCode();
    return !!(c.html || c.css || c.js);
  }

  function importPlayDraft() {
    var src = null;
    try {
      var raw = window.localStorage.getItem('linkseep.play.v1');
      if (raw) {
        var d = JSON.parse(raw);
        if (d && d.code && (d.code.html || d.code.css || d.code.js)) src = d.code;
      }
      if (!src) {
        var hs = window.localStorage.getItem('linkseep.play.handoff');
        if (hs) {
          var h = JSON.parse(hs);
          if (h && (h.html || h.css || h.js)) src = h;
        }
      }
    } catch (e) { src = null; }
    if (!src) { toast('演练场里还没有可带入的代码，先去 playground.html 写一段吧'); return; }
    if (hasCodeInput() && !window.confirm('带入会替换下面已经填写的源代码，继续吗？')) return;
    setCode(src);
    F.dirty = true;
    if (!F.editingId) queueDraft();
    clearFieldError('pmCode');
    toast('已带入演练场的代码（HTML / CSS / JS）');
    selectCodeTab(src.html ? 'html' : (src.css ? 'css' : 'js'), false);
  }

  function applyPlayPublish() {
    var raw = null;
    try { raw = window.localStorage.getItem('linkseep.play.pubhandoff'); } catch (e) { raw = null; }
    if (!raw) return false;
    try { window.localStorage.removeItem('linkseep.play.pubhandoff'); } catch (e) {}
    var o = null;
    try { o = JSON.parse(raw); } catch (e2) { o = null; }
    if (!o || (!o.html && !o.css && !o.js) || F.editingId) return false;
    var hadDraft = false;
    try {
      var d = JSON.parse(window.localStorage.getItem(DRAFT_KEY) || 'null');
      hadDraft = !!(d && d.fields && Object.keys(d.fields).some(function (k) { return String(d.fields[k] || '').trim(); }));
    } catch (e3) { hadDraft = false; }
    if (hadDraft && !window.confirm('发布这份演练场作品会替换发布页里还没提交的草稿，继续吗？')) return false;
    resetFormFields();
    draftBar.hidden = true;
    setCode({ html: o.html || '', css: o.css || '', js: o.js || '' });
    if (o.title && !val('pmTitle')) setVal('pmTitle', String(o.title).slice(0, 40));
    var rm = o.remix && typeof o.remix === 'object' ? o.remix : null;
    if (rm) {
      var srcTitle = String(rm.title || '原作').slice(0, 40);
      var srcAuthor = String(rm.author || 'LinkSeep Team').slice(0, 24);
      F.remixFrom = { id: String(rm.id || '').slice(0, 40), title: srcTitle, author: srcAuthor };
      if (!val('pmCategory')) setVal('pmCategory', String(rm.category || '互动作品改编').slice(0, 30));
      setVal('pmRole', val('pmRole') || '二次创作 · 前端与交互');
      setVal('pmDuration', val('pmDuration') || '1 天');
      if (!val('pmTags')) setVal('pmTags', ('作品改编, ' + (rm.category || '交互网页')).slice(0, 60));
      setVal('pmSummary', val('pmSummary') || ('改编自《' + srcTitle + '》，在保留原作核心创意的基础上调整视觉与交互细节。').slice(0, 140));
      setVal('pmBackground', val('pmBackground') || ('在体验原作《' + srcTitle + '》时受到启发，希望通过复刻源码并动手改造的方式，拆解其中的实现思路。').slice(0, 500));
      var myName = (window.LSBounty && LSBounty.getName) ? LSBounty.getName() : '';
      setVal('pmAuthor', myName || '');
      if (!F.cover) F.cover = (typeof rm.cover === 'string' && /^assets\/work-0[1-5]\.(webp|jpg)$/.test(rm.cover)) ? rm.cover : 'assets/work-01.webp';
      syncCoverUI();
      syncSwatches();
      renderShots();
      var note = document.getElementById('pmRemixNote');
      if (!note) {
        note = document.createElement('p');
        note.id = 'pmRemixNote';
        note.className = 'pm-remix-note';
        note.setAttribute('role', 'status');
        formEl.insertBefore(note, formEl.firstChild);
      }
      note.textContent = '正在改编《' + srcTitle + '》（原作者：' + srcAuthor + '）。已预填改编信息，发布后将自动标注原作来源；所有字段都可以修改。';
    }
    F.dirty = true;
    clearErrors();
    renderPreview();
    saveDraft();
    draftBar.hidden = false;
    selectCodeTab(o.html ? 'html' : (o.css ? 'css' : 'js'), false);
    toast(rm ? '已载入复刻代码并预填改编信息，核对一下就能发布' : '已带入演练场作品「' + (o.title || '未命名') + '」的代码，补全必填项就能发布');
    return true;
  }

  function clearCodeInputs() {
    if (!hasCodeInput()) { toast('源代码已经是空的了'); return; }
    if (!window.confirm('确定清空已填写的 HTML / CSS / JS 源代码吗？')) return;
    setCode(null);
    F.dirty = true;
    if (!F.editingId) queueDraft();
    toast('已清空源代码');
  }

  /* ---------- 主色与示例封面 ---------- */
  $('#pmSwatches').innerHTML = COM.ACCENTS.map(function (a) {
    return '<button class="pm-swatch" type="button" role="radio" aria-checked="false" data-accent="' + a.accent + '" title="' + a.name + '" style="--sw:' + a.accent + ';--sw-rgb:' + a.rgb + '">' +
      '<i></i><span>' + a.name + '</span></button>';
  }).join('');

  $('#pmSamples').innerHTML = COM.SAMPLE_COVERS.map(function (src, i) {
    return '<button class="pm-sample" type="button" data-sample="' + src + '" aria-label="使用示例封面 ' + (i + 1) + '">' +
      '<img src="' + src + '" alt="" draggable="false">' +
    '</button>';
  }).join('');

  function syncSwatches() {
    $$('.pm-swatch').forEach(function (b) {
      var on = b.getAttribute('data-accent') === F.accent;
      b.classList.toggle('is-active', on);
      b.setAttribute('aria-checked', on ? 'true' : 'false');
      b.tabIndex = on ? 0 : -1;
    });
  }
  function syncCoverUI() {
    var has = !!F.cover;
    if (has) {
      coverPreview.src = F.cover;
      coverPreview.hidden = false;
      coverEmpty.hidden = true;
      coverRemove.hidden = false;
    } else {
      coverPreview.hidden = true;
      coverPreview.removeAttribute('src');
      coverEmpty.hidden = false;
      coverRemove.hidden = true;
    }
    $$('.pm-sample').forEach(function (b) {
      b.classList.toggle('is-active', has && b.getAttribute('data-sample') === F.cover);
    });
    if (pvImg) {
      if (has) { pvImg.src = F.cover; pvImg.hidden = false; $('#pmPvEmpty').hidden = true; }
      else { pvImg.hidden = true; pvImg.removeAttribute('src'); $('#pmPvEmpty').hidden = false; }
    }
  }

  function renderShots() {
    if (!shotsEl) return;
    var html = F.shots.map(function (src, k) {
      return '<span class="pm-shot">' +
        '<img src="' + esc(src) + '" alt="附加截图 ' + (k + 1) + '">' +
        '<button class="pm-shot-remove" type="button" data-shot-remove="' + k + '" aria-label="移除第 ' + (k + 1) + ' 张截图">×</button>' +
      '</span>';
    }).join('');
    if (F.shots.length < MAX_SHOTS) {
      html += '<button class="pm-shot-add" type="button" id="pmShotAdd"' + (F.shotBusy ? ' disabled' : '') + '>' +
        '<b>' + (F.shotBusy ? '处理中…' : '+') + '</b><span>' + (F.shots.length ? '继续添加' : '添加截图') + '</span>' +
        '<i>' + F.shots.length + ' / ' + MAX_SHOTS + '</i>' +
      '</button>';
    } else {
      html += '<span class="pm-shot-full">已添加 ' + MAX_SHOTS + ' 张（上限）</span>';
    }
    shotsEl.innerHTML = html;
  }

  /* ---------- 上传项目文件：面板、预览、上传与清理 ---------- */
  function setPkgStatus(msg, isErr) {
    var st = $('#pmProjStatus');
    if (st) st.textContent = msg || '';
    var runMsg = $('#pmProjRunMsg');
    if (runMsg && msg) runMsg.textContent = isErr ? ('小提示：' + msg) : String(msg).slice(0, 40);
  }

  function mountPkgPreview() {
    var iframe = $('#pmProjFrame');
    if (!iframe) return;
    if (F.cloudDemo && F.cloudDemo.url) {
      iframe.removeAttribute('srcdoc');
      if (iframe.getAttribute('src') !== F.cloudDemo.url) iframe.src = F.cloudDemo.url;
      var runMsgC = $('#pmProjRunMsg');
      if (runMsgC) runMsgC.textContent = '云端托管运行中 · 入口 ' + (F.cloudDemo.entry || 'index.html');
      return;
    }
    iframe.removeAttribute('src');
    if (F.fileRec && PF) {
      iframe.srcdoc = PF.buildSrcdoc(F.fileRec);
      var runMsg = $('#pmProjRunMsg');
      if (runMsg) runMsg.textContent = '实时沙箱运行中 · 入口 ' + F.fileRec.entry;
    } else {
      iframe.srcdoc = '<!doctype html><html lang="zh-CN"><body style="margin:0;padding:28px;font-family:sans-serif;background:#0d1526;color:#aebdd8">本机未找到原始项目文件（文件保存在首次上传时的浏览器 IndexedDB 中）。你可以重新上传新的项目文件包来替换，或保留已有外部 Demo 链接。</body></html>';
      var rm = $('#pmProjRunMsg');
      if (rm) rm.textContent = '未找到本机原始文件包';
    }
  }

  function renderPkgUI() {
    var panel = $('#pmProjPanel');
    if (!panel) return;
    var meta = F.filePkg;
    var cloud = F.cloudDemo;
    panel.hidden = !(meta || cloud);
    if (!meta && !cloud) return;
    var sel = $('#pmEntrySelect');
    var tree = $('#pmProjFileTree');
    if (cloud) {
      $('#pmProjName').textContent = (F.cloudProj && F.cloudProj.name) || '云端托管项目';
      var cSize = PF ? PF.formatSize(cloud.size) : (Math.round((cloud.size || 0) / 1024) + ' KB');
      $('#pmProjMeta').textContent = '云端托管 · 共 ' + (cloud.count || 0) + ' 个文件 · 约 ' + cSize + ' · 入口 ' + (cloud.entry || 'index.html') + ' · 所有访客均可在线访问';
      var cHtml = (Array.isArray(cloud.htmlFiles) && cloud.htmlFiles.length) ? cloud.htmlFiles : [cloud.entry || 'index.html'];
      if (sel) {
        sel.innerHTML = cHtml.map(function (p) {
          return '<option value="' + esc(p) + '"' + (p === (cloud.entry || 'index.html') ? ' selected' : '') + '>' + esc(p) + '</option>';
        }).join('');
        sel.disabled = cHtml.length < 2;
      }
      if (tree) tree.innerHTML = '<li><code>' + esc(cloud.url) + '</code><span>独立预览地址</span></li>';
      mountPkgPreview();
      return;
    }
    $('#pmProjName').textContent = meta.name || '上传的项目文件包';
    var sizeTxt = PF ? PF.formatSize(meta.size) : (Math.round((meta.size || 0) / 1024) + ' KB');
    $('#pmProjMeta').textContent = '共 ' + (meta.count || (F.fileRec ? F.fileRec.files.length : 0)) + ' 个文件 · 约 ' + sizeTxt + ' · 入口 ' + (meta.entry || 'index.html');
    if (sel) {
      var htmlFiles = F.fileRec ? F.fileRec.files.filter(function (f) { return /\.html?$/i.test(f.path); }) : [];
      if (!htmlFiles.length && meta.entry) htmlFiles = [{ path: meta.entry }];
      sel.innerHTML = htmlFiles.map(function (f) {
        return '<option value="' + esc(f.path) + '"' + (f.path === meta.entry ? ' selected' : '') + '>' + esc(f.path) + '</option>';
      }).join('');
      sel.disabled = false;
    }
    if (tree) {
      if (F.fileRec) {
        tree.innerHTML = F.fileRec.files.map(function (f) {
          return '<li><code>' + esc(f.path) + '</code><span>' + esc(PF.formatSize(f.size)) + '</span></li>';
        }).join('');
      } else {
        tree.innerHTML = '<li>原始文件列表保存在首次上传的浏览器中</li>';
      }
    }
    mountPkgPreview();
  }

  function applyCloudProject(proj) {
    F.cloudProj = Object.assign({}, proj);
    F.cloudDemo = {
      url: proj.previewUrl,
      baseUrl: proj.baseUrl,
      entry: proj.entry || 'index.html',
      count: proj.count || 0,
      size: proj.size || 0,
      htmlFiles: Array.isArray(proj.htmlFiles) ? proj.htmlFiles.slice(0, 60) : [],
      id: proj.id || ''
    };
    F.filePkg = null;
    F.fileRec = null;
    F.dirty = true;
    if (!val('pmTitle')) setVal('pmTitle', '我的云端作品');
    if (!val('pmCategory')) setVal('pmCategory', '网页应用');
    if (!val('pmTags')) setVal('pmTags', '上传项目, 在线运行');
    if (!val('pmRole')) setVal('pmRole', '独立开发');
    if (!val('pmDuration')) setVal('pmDuration', '1 周');
    clearFieldError('pmPkg');
    setPkgStatus('云端托管成功：' + (proj.count || 0) + ' 个文件（' + (PF ? PF.formatSize(proj.size || 0) : '') + '）已上传服务器，下方直接预览独立在线地址，发布后所有访客都能打开。');
    renderPkgUI();
    renderPreview();
    if (!F.editingId) saveDraft();
  }

  function applyUploadedRecord(rec) {
    F.fileRec = rec;
    F.filePkg = PF.metaOf(rec);
    F.cloudDemo = null;
    F.cloudProj = null;
    F.dirty = true;
    if (!val('pmTitle')) setVal('pmTitle', String(rec.name || '我的上传作品').replace(/\.zip$/i, '').slice(0, 40));
    if (!val('pmCategory')) setVal('pmCategory', '网页应用');
    if (!val('pmTags')) setVal('pmTags', '上传项目, 在线运行');
    if (!val('pmRole')) setVal('pmRole', '独立开发');
    if (!val('pmDuration')) setVal('pmDuration', '1 周');
    clearFieldError('pmPkg');
    setPkgStatus('已就绪 ' + rec.files.length + ' 个文件（' + (PF ? PF.formatSize(rec.totalSize) : '') + '），下方预览已在运行。发布时随作品一起保存。');
    renderPkgUI();
    renderPreview();
    if (!F.editingId) saveDraft();
  }

  function hideSlimBox() {
    F.pendingSlim = null;
    var box = document.getElementById('pmSlimBox');
    if (box) box.hidden = true;
  }

  function showSlimBox(err) {
    var info = err.oversize || {};
    F.pendingSlim = { entries: err.candidateEntries, opts: err.pkgOpts || {}, name: err.pkgName || '上传的项目' };
    var box = document.getElementById('pmSlimBox');
    if (!box) return;
    var badge = document.getElementById('pmSlimBadge');
    var sizeTxt = PF.formatSize(info.total || 0);
    var limitTxt = PF.formatSize(info.maxBytes || PF.MAX_BYTES);
    if (badge) badge.textContent = sizeTxt + ' / 上限 ' + limitTxt + ' · ' + (info.count || 0) + ' 个文件';
    var desc = document.getElementById('pmSlimDesc');
    if (desc) {
      desc.textContent = info.kind === 'count'
        ? '文件数量达到 ' + info.count + ' 个（上限 ' + (info.maxFiles || PF.MAX_FILES) + ' 个）。已自动忽略 node_modules 与缓存目录，你仍可一键剔除多余素材后导入：'
        : '项目总大小为 ' + sizeTxt + '（上限 ' + limitTxt + '）。下面是占空间最大的 5 个文件，不用回电脑重新打包，直接选一种方式瘦身：';
    }
    var ul = document.getElementById('pmSlimTopList');
    if (ul) {
      ul.innerHTML = '';
      (info.largest || []).forEach(function (it, idx) {
        var li = document.createElement('li');
        var tag = document.createElement('span');
        tag.className = 'pm-slim-rank';
        tag.textContent = String(idx + 1);
        var path = document.createElement('code');
        path.className = 'pm-slim-path';
        path.textContent = it.path;
        var sz = document.createElement('b');
        sz.className = 'pm-slim-size';
        sz.textContent = PF.formatSize(it.size);
        li.appendChild(tag); li.appendChild(path); li.appendChild(sz);
        ul.appendChild(li);
      });
    }
    box.hidden = false;
  }

  function runRescue(mode) {
    if (F.projBusy || !F.pendingSlim || !PF) return;
    var p = F.pendingSlim;
    F.projBusy = true;
    F.busy = true;
    var btnC = document.getElementById('pmSlimCompress'), btnD = document.getElementById('pmSlimDrop');
    if (btnC) btnC.disabled = true;
    if (btnD) btnD.disabled = true;
    setPkgStatus(mode === 'compress' ? '正在压缩大图并精简超大素材，请稍候…' : '正在剔除大视频与超大素材并重新打包…');
    clearFieldError('pmPkg');
    PF.rescuePackage(p.entries, mode, p.opts).then(function (rec) {
      return PF.savePackage(rec).then(function () { return rec; });
    }).then(function (rec) {
      hideSlimBox();
      applyUploadedRecord(rec);
      var s = rec.slimInfo || {};
      var parts = [];
      if (s.compressed) parts.push('压缩了 ' + s.compressed + ' 张大图');
      if (s.removed && s.removed.length) parts.push('剔除了 ' + s.removed.length + ' 个大文件（' + s.removed.slice(0, 2).join('、') + (s.removed.length > 2 ? ' 等' : '') + '）');
      var detail = (parts.length ? parts.join('、') : '已精简项目结构') + '：' + PF.formatSize(s.beforeBytes || 0) + ' → ' + PF.formatSize(rec.totalSize);
      setPkgStatus('已瘦身并成功运行！' + detail + '。补全摘要和背景即可发布。');
      toast('瘦身成功（' + PF.formatSize(s.afterBytes || rec.totalSize) + '），已自动运行');
    }).catch(function (err) {
      var msg = (err && err.message) ? err.message : '瘦身处理失败，请尝试手动精简文件后重试';
      setPkgStatus(msg, true);
      toast(msg);
    }).then(function () {
      F.projBusy = false;
      F.busy = false;
      if (btnC) btnC.disabled = false;
      if (btnD) btnD.disabled = false;
    });
  }

  function handleProjectFiles(files) {
    if (F.projBusy) return;
    if (!PF) { setPkgStatus('文件引擎未加载，请刷新页面重试', true); return; }
    hideSlimBox();
    F.projBusy = true;
    F.busy = true;
    clearFieldError('pmPkg');
    var CL = window.LSCloud || null;
    var savedList = null;
    Promise.resolve(files).then(function (list) {
      savedList = list;
      /* 路线 B：检测到云端托管服务时，直接把构建产物 / ZIP 流式上传到服务器 */
      return (CL && typeof CL.isAvailable === 'function' ? CL.isAvailable() : Promise.resolve(false)).then(function (cloudOn) {
        if (!cloudOn) return null;
        setPkgStatus('已连接云端托管服务，正在上传项目文件… 0%');
        return CL.uploadProject(list, {
          onProgress: function (loaded, total) {
            var pct = total ? Math.min(100, Math.round(loaded / total * 100)) : 0;
            setPkgStatus('正在上传到云端服务器… ' + pct + '%（' + (PF ? PF.formatSize(loaded) : '') + ' / ' + (PF ? PF.formatSize(total) : '') + '）');
          },
          onServer: function () { setPkgStatus('上传完成，服务器正在解压、校验并部署预览…'); }
        }).then(function (proj) {
          return { cloud: proj };
        }, function (err) {
          if (err && err.code === 'NO_CLOUD') return null;
          if (err) err.isCloud = true;
          throw err;
        });
      });
    }).then(function (res) {
      if (res && res.cloud) {
        applyCloudProject(res.cloud);
        toast('项目已上传到云端并托管，其他访客也能在线打开');
        return null;
      }
      /* 本地模式回退：无云端服务时沿用浏览器内解压 + IndexedDB */
      setPkgStatus('正在读取并打包项目文件，请稍候…');
      return PF.ingestFileList(savedList, {}).then(function (rec) {
        return PF.savePackage(rec);
      }).then(function (rec) {
        applyUploadedRecord(rec);
        toast('项目文件已上传并运行，补全摘要和背景就能发布');
      });
    }).catch(function (err) {
      var msg = (err && err.message) ? err.message : '文件读取失败，请重试';
      if (err && err.code === 'PKG_OVERSIZE' && err.candidateEntries) {
        showSlimBox(err);
        setPkgStatus('文件包超过默认上限（' + msg + '），可点击下方「一键瘦身」按钮直接处理上传，无需手动删减。', false);
        toast('文件包偏大，可一键压缩大图或剔除大视频后继续上传');
      } else {
        setPkgStatus(msg, true);
        var el = $('[data-err="pmPkg"]');
        if (el) { el.textContent = msg; }
        toast(msg);
      }
    }).then(function () {
      F.projBusy = false;
      F.busy = false;
      ['#pmProjFiles', '#pmProjDir', '#pmProjZip'].forEach(function (s) { var i = $(s); if (i) i.value = ''; });
    });
  }

  function removeCurrentPackage() {
    if (!F.filePkg && !F.cloudDemo) return;
    var pid = F.filePkg ? F.filePkg.id : '';
    var cloudPid = F.cloudDemo ? F.cloudDemo.id : '';
    var stillUsed = pid && COM.list.some(function (x) {
      return x && x.id !== F.editingId && x.filePkg && x.filePkg.id === pid;
    });
    var cloudStillUsed = cloudPid && COM.list.some(function (x) {
      return x && x.id !== F.editingId && x.cloudDemo && x.cloudDemo.id === cloudPid;
    });
    F.filePkg = null;
    F.fileRec = null;
    F.cloudDemo = null;
    F.cloudProj = null;
    renderPkgUI();
    var fr = $('#pmProjFrame');
    if (fr) { fr.removeAttribute('src'); fr.srcdoc = ''; }
    setPkgStatus('已移除项目文件。你可以重新上传项目文件，或在下方粘贴代码 / 填写外部 Demo 链接。');
    if (cloudPid) {
      toast(cloudStillUsed ? '已解除当前作品与该云端预览的关联（其他作品仍在使用）' : '已移除云端预览（云端文件保留，其他访客不会看到未发布的作品）');
    } else if (stillUsed) {
      toast('已解除当前作品与该文件包的关联（其他作品仍在使用原文件）');
    } else if (pid && PF) {
      PF.deletePackage(pid).then(function () { toast('已移除未提交的文件包'); });
    }
    F.dirty = true;
    if (!F.editingId) saveDraft();
  }

  /* ---------- 表单读写 / 校验 ---------- */
  function val(id) { var el = document.getElementById(id); return el ? el.value.trim() : ''; }
  function setVal(id, v) { var el = document.getElementById(id); if (el) el.value = v == null ? '' : v; }

  function readForm() {
    return {
      title: val('pmTitle'), en: val('pmEn'), category: val('pmCategory'), year: val('pmYear'),
      role: val('pmRole'), duration: val('pmDuration'), tags: parseTags(val('pmTags')),
      accent: F.accent, cover: F.cover, shots: F.shots.slice(),
      tech: parseTags(val('pmTech'), 6), team: val('pmTeam'), status: val('pmStatus'), repo: val('pmRepo'),
      summary: val('pmSummary'), background: val('pmBackground'),
      process: [], results: [], outcome: '',
      demo: { title: val('pmDemoTitle'), url: val('pmDemoUrl'), desc: val('pmDemoDesc') },
      video: { title: val('pmVideoTitle'), url: val('pmVideoUrl'), duration: val('pmVideoDuration') },
      code: readCode(),
      filePkg: F.filePkg || null,
      cloudDemo: F.cloudDemo ? {
        url: F.cloudDemo.url, baseUrl: F.cloudDemo.baseUrl, entry: F.cloudDemo.entry,
        count: F.cloudDemo.count, size: F.cloudDemo.size, id: F.cloudDemo.id
      } : null,
      remixFrom: F.remixFrom || null,
      author: val('pmAuthor'), authorRole: val('pmAuthorRole'), contact: val('pmContact')
    };
  }

  function validate(d) {
    var errs = {};
    if (!d.title) errs.pmTitle = '请填写作品标题';
    if (!d.category) errs.pmCategory = '请填写分类，比如「个人主页」「小工具」';
    if (!d.year) errs.pmYear = '请填写年份';
    if (!d.role) errs.pmRole = '请填写你的角色';
    if (!d.duration) errs.pmDuration = '请填写耗时，比如「2 周」';
    if (!d.summary) errs.pmSummary = '请填写项目摘要（一句话介绍作品）';
    if (!d.background) errs.pmBackground = '请填写项目背景（为什么做这个项目）';
    if (!d.cover) errs.pmCover = '请上传一张封面图，或先选用示例封面';
    if (d.repo && !/^https?:\/\/[^\s/]+\.[^\s]+/i.test(d.repo)) errs.pmRepo = '请填写以 http:// 或 https:// 开头的完整仓库链接，或留空';
    if (d.demo.url && !/^https?:\/\/[^\s/]+\.[^\s]+/i.test(d.demo.url)) errs.pmDemoUrl = '请填写以 http:// 或 https:// 开头的完整链接，或留空';
    if (d.video.url && !/^https?:\/\/[^\s/]+\.[^\s]+/i.test(d.video.url)) errs.pmVideoUrl = '请填写以 http:// 或 https:// 开头的完整链接，或留空';
    if (!d.author) errs.pmAuthor = '请填写署名';
    var code = d.code || {};
    var over = '';
    ['html', 'css', 'js'].forEach(function (k) {
      if (!over && String(code[k] || '').length > CODE_MAX[k]) over = k;
    });
    if (over) errs.pmCode = CODE_LABEL[over] + ' 代码超过 ' + CODE_MAX[over] + ' 个字符，请精简或改用文件上传';
    return errs;
  }

  function clearErrors() {
    $$('.pm-err').forEach(function (e) { e.textContent = ''; });
    $$('.is-invalid').forEach(function (e) { e.classList.remove('is-invalid'); });
    if (errBar) { errBar.hidden = true; errBar.textContent = ''; }
  }

  function showErrors(errs) {
    var keys = Object.keys(errs);
    if (!keys.length) return;
    clearErrors();
    keys.forEach(function (k) {
      var el = $('[data-err="' + k + '"]');
      if (el) {
        el.textContent = errs[k];
        var wrap = el.closest('.pm-field');
        if (wrap) wrap.classList.add('is-invalid');
      }
    });
    var first = keys[0];
    errBar.hidden = false;
    errBar.textContent = '还有 ' + keys.length + ' 项需要补充：' + errs[first];
    var focusId = FOCUS[first];
    var focusEl = focusId ? document.getElementById(focusId) : null;
    if (focusEl) { try { focusEl.focus({ preventScroll: true }); } catch (e) { focusEl.focus(); } }
    var target = focusEl || $('[data-err="' + first + '"]');
    if (target && target.scrollIntoView) {
      try { target.scrollIntoView({ block: 'center', behavior: 'smooth' }); } catch (e) { target.scrollIntoView(); }
    }
  }

  function clearFieldError(key) {
    var el = $('[data-err="' + key + '"]');
    if (el) {
      el.textContent = '';
      var wrap = el.closest('.pm-field');
      if (wrap) wrap.classList.remove('is-invalid');
    }
    if (!$$('.pm-err').some(function (e) { return e.textContent; })) errBar.hidden = true;
  }

  /* ---------- 卡片实时预览 ---------- */
  var pvTitle = $('#pmPvTitle'), pvSum = $('#pmPvSum'), pvCat = $('#pmPvCat'),
    pvYear = $('#pmPvYear'), pvTags = $('#pmPvTags'), pvAuthor = $('#pmPvAuthor'), pvWrap = $('#pmPreview');

  function renderPreview() {
    var d = readForm();
    var acc = accentOf(F.accent);
    pvWrap.style.setProperty('--accent', acc.accent);
    pvWrap.style.setProperty('--accent-rgb', acc.rgb);
    pvTitle.textContent = d.title || '你的作品标题';
    pvSum.textContent = d.summary || '项目摘要会显示在这里。';
    pvCat.textContent = d.category || '分类';
    pvYear.textContent = d.year || '年份';
    pvAuthor.textContent = d.author || '作者';
    pvTags.innerHTML = d.tags.slice(0, 3).map(function (t) { return '<span>' + esc(t) + '</span>'; }).join('');
    pvTitle.classList.toggle('is-placeholder', !d.title);
  }

  /* ---------- 草稿 ---------- */
  function saveDraft() {
    if (F.editingId) return;
    try {
      var d = { fields: {}, cover: F.cover, shots: F.shots.slice(), accent: F.accent, filePkg: F.filePkg || null, cloudDemo: F.cloudDemo || null, savedAt: Date.now() };
      DRAFT_IDS.forEach(function (id) {
        var el = document.getElementById(id);
        if (el) d.fields[id] = el.value;
      });
      window.localStorage.setItem(DRAFT_KEY, JSON.stringify(d));
    } catch (e) {}
  }
  function queueDraft() {
    if (F.editingId) return;
    clearTimeout(F.draftTimer);
    F.draftTimer = setTimeout(saveDraft, 500);
  }
  function clearDraft() {
    clearTimeout(F.draftTimer);
    try { window.localStorage.removeItem(DRAFT_KEY); } catch (e) {}
  }
  function readDraft() {
    try {
      var txt = window.localStorage.getItem(DRAFT_KEY);
      if (!txt) return null;
      var d = JSON.parse(txt);
      if (!d || !d.fields) return null;
      return d;
    } catch (e) { return null; }
  }

  function resetFormFields() {
    DRAFT_IDS.forEach(function (id) { setVal(id, ''); });
    var y = document.getElementById('pmYear');
    if (y) y.value = String(new Date().getFullYear());
    F.cover = '';
    F.shots = [];
    F.accent = COM.ACCENTS[0].accent;
    F.remixFrom = null;
    F.filePkg = null;
    F.fileRec = null;
    F.cloudDemo = null;
    F.cloudProj = null;
    var rmNote = document.getElementById('pmRemixNote');
    if (rmNote) rmNote.remove();
    F.dirty = false;
    try {
      if (window.LSAuth && LSAuth.current && LSAuth.current()) setVal('pmAuthor', LSAuth.current().name || '');
    } catch (eA) {}
    syncSwatches();
    syncCoverUI();
    renderShots();
    renderPkgUI();
    setPkgStatus('还没上传项目文件？也可以点右边先跑一个示例看看效果。');
    clearErrors();
    refreshCodeEditors();
    renderPreview();
  }

  function restoreDraftIfAny() {
    var d = readDraft();
    if (!d) { draftBar.hidden = true; return false; }
    var curYear = String(new Date().getFullYear());
    var hasContent = false;
    DRAFT_IDS.forEach(function (id) {
      var v = d.fields[id];
      if (!v) return;
      if (id === 'pmYear' && v === curYear) return;
      setVal(id, v);
      hasContent = true;
    });
    if (d.cover && (/^data:image\/(jpeg|png|webp);base64,/.test(d.cover) && d.cover.length < 1500000 || /^assets\/work-0[1-5]\.(jpg|webp)$/.test(d.cover))) F.cover = d.cover;
    F.shots = [];
    if (Array.isArray(d.shots)) {
      F.shots = d.shots.filter(function (x) {
        return typeof x === 'string' && (/^data:image\/(jpeg|png|webp);base64,/.test(x) && x.length < 700000 || /^assets\/work-0[1-5]\.(jpg|webp)$/.test(x));
      }).filter(function (x, i, arr) { return x !== F.cover && arr.indexOf(x) === i; }).slice(0, MAX_SHOTS);
    }
    if (d.accent) F.accent = accentOf(d.accent).accent;
    if (d.filePkg && d.filePkg.id) {
      F.filePkg = d.filePkg;
      hasContent = true;
      if (PF) PF.getPackage(d.filePkg.id).then(function (rec) {
        F.fileRec = rec;
        renderPkgUI();
      });
    }
    if (d.cloudDemo && COM.cleanCloudDemo) {
      var cd = COM.cleanCloudDemo(d.cloudDemo);
      if (cd) {
        F.cloudDemo = Object.assign({ htmlFiles: [] }, cd);
        F.cloudProj = null;
        hasContent = true;
        if (!val('pmTitle')) setVal('pmTitle', '我的云端作品');
      }
    }
    renderPkgUI();
    var y = document.getElementById('pmYear');
    if (y && !y.value) y.value = String(new Date().getFullYear());
    syncSwatches();
    syncCoverUI();
    renderShots();
    refreshCodeEditors();
    renderPreview();
    draftBar.hidden = !hasContent && !F.cover && !F.shots.length;
    if (!draftBar.hidden) {
      F.dirty = true;
      draftBar.innerHTML = '已恢复上次未发布的草稿' + (F.cloudDemo ? '（含云端托管项目）' : (F.filePkg ? '（含上传的项目文件包）' : '')) + ' <button type="button" id="pmDraftClear">清空草稿，重新开始</button>';
    }
    return hasContent || !!F.cover || !!F.shots.length;
  }

  /* ---------- 封面与截图压缩 ---------- */
  function fileToCover(file) {
    return new Promise(function (resolve, reject) {
      if (!file) return reject(new Error('没有选择图片'));
      if (!/^image\/(jpeg|png|webp)$/i.test(file.type)) return reject(new Error('请选择 JPG / PNG / WebP 格式的图片'));
      if (file.size > 12 * 1024 * 1024) return reject(new Error('图片超过 12MB，请换一张小一点的图片'));
      var url = URL.createObjectURL(file);
      var img = new Image();
      img.onload = function () {
        try {
          var TW = 720, TH = 960;
          var targetRatio = TW / TH;
          var sw, sh, sx, sy;
          if (img.width / img.height > targetRatio) {
            sh = img.height; sw = sh * targetRatio; sx = (img.width - sw) / 2; sy = 0;
          } else {
            sw = img.width; sh = sw / targetRatio; sx = 0; sy = (img.height - sh) / 2;
          }
          var canvas = document.createElement('canvas');
          canvas.width = TW; canvas.height = TH;
          var ctx = canvas.getContext('2d');
          ctx.imageSmoothingEnabled = true;
          if ('imageSmoothingQuality' in ctx) ctx.imageSmoothingQuality = 'high';
          ctx.drawImage(img, sx, sy, sw, sh, 0, 0, TW, TH);
          URL.revokeObjectURL(url);
          resolve(canvas.toDataURL('image/jpeg', 0.78));
        } catch (err) {
          URL.revokeObjectURL(url);
          reject(new Error('图片处理失败，请换一张试试'));
        }
      };
      img.onerror = function () { URL.revokeObjectURL(url); reject(new Error('图片读取失败，请确认文件没有损坏')); };
      img.src = url;
    });
  }

  function fileToShot(file) {
    return new Promise(function (resolve, reject) {
      if (!file) return reject(new Error('没有选择图片'));
      if (!/^image\/(jpeg|png|webp)$/i.test(file.type)) return reject(new Error('请选择 JPG / PNG / WebP 格式的图片'));
      if (file.size > 12 * 1024 * 1024) return reject(new Error('图片超过 12MB，请换一张小一点的图片'));
      var url = URL.createObjectURL(file);
      var img = new Image();
      img.onload = function () {
        try {
          var scale = Math.min(1, 960 / img.width, 960 / img.height);
          var w = Math.max(1, Math.round(img.width * scale));
          var h = Math.max(1, Math.round(img.height * scale));
          var canvas = document.createElement('canvas');
          canvas.width = w; canvas.height = h;
          var ctx = canvas.getContext('2d');
          ctx.imageSmoothingEnabled = true;
          if ('imageSmoothingQuality' in ctx) ctx.imageSmoothingQuality = 'high';
          ctx.drawImage(img, 0, 0, w, h);
          URL.revokeObjectURL(url);
          var out = canvas.toDataURL('image/jpeg', 0.72);
          if (out.length > 700000) out = canvas.toDataURL('image/jpeg', 0.52);
          resolve(out);
        } catch (err) { URL.revokeObjectURL(url); reject(new Error('图片处理失败，请换一张试试')); }
      };
      img.onerror = function () { URL.revokeObjectURL(url); reject(new Error('图片读取失败，请确认文件没有损坏')); };
      img.src = url;
    });
  }

  function handleShots(files) {
    files = Array.prototype.slice.call(files || []);
    if (!files.length) return;
    var room = MAX_SHOTS - F.shots.length;
    var errEl = $('[data-err="pmShots"]');
    if (room <= 0) { if (errEl) errEl.textContent = '附加截图最多 ' + MAX_SHOTS + ' 张'; return; }
    var take = files.slice(0, room);
    if (errEl) errEl.textContent = files.length > room ? '最多添加 ' + MAX_SHOTS + ' 张截图，已只处理前 ' + room + ' 张' : '';
    F.shotBusy = true;
    F.busy = true;
    renderShots();
    var chain = Promise.resolve();
    var failed = '';
    take.forEach(function (file) {
      chain = chain.then(function () {
        return fileToShot(file).then(function (url) {
          if (F.shots.length < MAX_SHOTS) F.shots.push(url);
        }).catch(function (err) { failed = err.message || '图片处理失败'; });
      });
    });
    chain.then(function () {
      F.shotBusy = false;
      F.busy = false;
      F.dirty = true;
      if (errEl) errEl.textContent = failed || '';
      renderShots();
      saveDraft();
      if (shotsFile) shotsFile.value = '';
    });
  }

  function handleFile(file) {
    if (!file) return;
    F.busy = true;
    dropEl.classList.add('is-busy');
    coverEmpty.hidden = false;
    coverEmpty.querySelector('b').textContent = '正在处理图片…';
    fileToCover(file).then(function (dataUrl) {
      F.cover = dataUrl;
      F.dirty = true;
      dropEl.classList.remove('is-busy');
      coverEmpty.querySelector('b').textContent = '点击或拖入图片';
      syncCoverUI();
      renderPreview();
      clearFieldError('pmCover');
      saveDraft();
    }).catch(function (err) {
      dropEl.classList.remove('is-busy');
      coverEmpty.querySelector('b').textContent = '点击或拖入图片';
      var el = $('[data-err="pmCover"]');
      if (el) { el.textContent = err.message || '图片处理失败'; var w = el.closest('.pm-field'); if (w) w.classList.add('is-invalid'); }
    }).then(function () {
      F.busy = false;
      if (fileInput) fileInput.value = '';
    });
  }

  /* ---------- 提交 ---------- */
  var successEl = null;
  function showSuccess(project, isEdit) {
    if (!successEl) {
      successEl = document.createElement('div');
      successEl.className = 'pub-success';
      successEl.setAttribute('role', 'status');
      formEl.parentNode.insertBefore(successEl, formEl);
    }
    var href = 'work.html#' + encodeURIComponent(project.id);
    var lead = isEdit ? '修改已保存 ·「' + esc(project.title) + '」已更新，正在为你打开项目档案页… ' : '发布成功 ·「' + esc(project.title) + '」已进入展厅，正在为你打开项目档案页… ';
    successEl.innerHTML = lead + '<a href="' + href + '">立即查看 <span aria-hidden="true">→</span></a> · <a href="my-publish.html">去我的发布看数据</a>';
    successEl.hidden = false;
    try { successEl.scrollIntoView({ block: 'center', behavior: 'smooth' }); } catch (e) {}
    setTimeout(function () { window.location.href = href; }, 1100);
  }

  function submitForm() {
    if (F.busy || F.projBusy) { toast('文件还在处理中，请稍候'); return; }
    var d = readForm();
    var errs = validate(d);
    if (Object.keys(errs).length) { showErrors(errs); return; }
    if (window.LSSocial && window.LSSocial.isBlocked(d.author)) {
      var bmsg = '昵称「' + d.author + '」已被管理员禁用，暂时无法发布或修改作品。如需恢复请联系管理员。';
      showErrors({ _form: bmsg });
      if (errBar) { errBar.hidden = false; errBar.textContent = bmsg; }
      return;
    }
    var editingId = F.editingId;
    var dCloud = d.cloudDemo || null;
    var res = editingId ? COM.update(editingId, d) : COM.add(d);
    var cloudFallback = null;
    if (!res.ok && dCloud && window.LSCloud) {
      /* 本地投稿名额已满时，云端托管作品仍可直接发布到服务器 */
      cloudFallback = COM.normalize(Object.assign({}, d, { id: COM.uid(), createdAt: new Date().toISOString() }));
      res = { ok: true, project: cloudFallback };
    }
    if (!res.ok) {
      var msg = res.error || (editingId ? '保存失败，请稍后重试' : '发布失败，请稍后重试');
      showErrors({ _form: msg });
      errBar.hidden = false;
      errBar.textContent = msg;
      return;
    }
    var wasEdit = !!editingId;
    var published = res.project;
    if (wasEdit) setEditMode('');
    else clearDraft();
    resetFormFields();
    draftBar.hidden = true;
    renderMine();
    toast(wasEdit ? '已保存修改 · 「' + published.title + '」' : '发布成功 · 「' + published.title + '」已进入展厅');
    showSuccess(published, wasEdit);
    /* 路线 B：把作品同步到云端，其他浏览器 / 访客即可在项目页看到、在线体验并下载
       · 上传了项目文件 / 云端托管的作品：同时同步 cloudDemo，供云端预览与打包下载
       · 纯代码 / 本机文件包作品：同步代码与作品信息，服务端提供源码 ZIP / 单文件 HTML 下载 */
    if (window.LSCloud) {
      window.LSCloud.isAvailable().then(function (on) {
        if (!on) return;
        return window.LSCloud.publishWork(published).then(function (saved) {
          if (saved && window.LSCommunity && typeof window.LSCommunity.save === 'function') {
            var cur = window.LSCommunity.get(saved.id);
            if (cur) {
              if (saved.cloudDemo) cur.cloudDemo = saved.cloudDemo;
              cur.updatedAt = saved.updatedAt || cur.updatedAt;
              window.LSCommunity.save();
            }
          }
          var hasDemo = !!(saved && saved.cloudDemo) || !!dCloud || !!cloudFallback;
          toast(hasDemo
            ? '已同步到云端 · 其他访客也能看到并在线打开这个 Demo'
            : '已同步到云端 · 其他访客可以在项目页看到并下载这件作品');
        }).catch(function (err) {
          if (err && err.code === 'AUTH_REQUIRED') { toast('作品已保存在本机；云端同步需要上传口令'); return; }
          toast('作品已保存在本机，云端同步失败：' + (err && err.message ? err.message : '请稍后重试'));
        });
      });
    }
  }

  /* ---------- 编辑模式 ---------- */
  function setEditMode(id) {
    F.editingId = id || '';
    var on = !!F.editingId;
    if (editBar) editBar.hidden = !on;
    if (formTitle) formTitle.textContent = on ? '编辑作品' : '发布新作品';
    if (submitBtn) submitBtn.innerHTML = on ? '保存修改 <span aria-hidden="true">↗</span>' : submitDefaultHtml;
    if (submitHead) submitHead.textContent = on ? '改好了吗？' : (submitHeadDefault || '准备好发布了吗？');
    document.body.classList.toggle('is-editing-pub', on);
    if (formEl) {
      if (on) formEl.setAttribute('data-editing', F.editingId);
      else formEl.removeAttribute('data-editing');
    }
  }

  function fillForm(p) {
    setVal('pmTitle', p.title || '');
    setVal('pmEn', p.en || '');
    setVal('pmCategory', p.category || '');
    setVal('pmYear', p.year || '');
    setVal('pmRole', p.role || '');
    setVal('pmDuration', p.duration || '');
    setVal('pmTags', (p.tags || []).join(', '));
    setVal('pmTech', (p.tech || []).join(', '));
    setVal('pmTeam', p.team || '');
    setVal('pmStatus', p.status || '');
    setVal('pmRepo', p.repo || '');
    setVal('pmSummary', p.summary || '');
    setVal('pmBackground', p.background || '');
    var demo = p.demo || {};
    var demoUrl = /^https?:\/\//i.test(demo.url || '') ? demo.url : '';
    setVal('pmDemoUrl', demoUrl);
    setVal('pmDemoTitle', demoUrl ? (demo.title || '') : '');
    setVal('pmDemoDesc', demoUrl ? (demo.desc || '') : '');
    var video = p.video || {};
    setVal('pmVideoTitle', video.title || '');
    setVal('pmVideoUrl', /^https?:\/\//i.test(video.url || '') ? video.url : '');
    setVal('pmVideoDuration', video.duration || '');
    setVal('pmAuthor', p.author || '');
    setVal('pmAuthorRole', p.authorRole || '');
    setVal('pmContact', p.contact || '');
    F.cover = p.cover || '';
    F.shots = (p.shots || []).slice(0, MAX_SHOTS);
    F.accent = accentOf(p.accent).accent;
    var code = p.code || {};
    F.remixFrom = p.remixFrom || null;
    F.filePkg = p.filePkg || null;
    F.fileRec = null;
    F.cloudDemo = p.cloudDemo ? Object.assign({ htmlFiles: [] }, p.cloudDemo) : null;
    F.cloudProj = null;
    setVal('pmCodeHtml', code.html || '');
    setVal('pmCodeCss', code.css || '');
    setVal('pmCodeJs', code.js || '');
    if (F.filePkg && F.filePkg.id && PF) {
      PF.getPackage(F.filePkg.id).then(function (rec) { F.fileRec = rec || null; renderPkgUI(); });
    }
    syncSwatches();
    syncCoverUI();
    renderShots();
    renderPkgUI();
    clearErrors();
    refreshCodeEditors();
    renderPreview();
    selectCodeTab(code.html ? 'html' : (code.css ? 'css' : (code.js ? 'js' : 'html')), false);
  }

  function startEdit(id, opts) {
    var p = COM.get(id);
    if (!p) { toast('没有找到这个作品，可能已经被删除'); return false; }
    opts = opts || {};
    if (!F.editingId && !opts.silent) {
      var hasStuff = ['pmTitle', 'pmSummary', 'pmBackground', 'pmAuthor'].some(function (k) { return val(k); }) || hasCodeInput() || !!F.cover || !!F.filePkg;
      if (hasStuff && !window.confirm('编辑已发布的作品会替换表单里当前填写的内容（没发布的草稿会保留），继续吗？')) return false;
    }
    clearTimeout(F.draftTimer);
    fillForm(p);
    setEditMode(id);
    if (editText) {
      editText.textContent = '正在编辑《' + p.title + '》' + (p.code ? '（含源代码）' : (p.filePkg ? '（含上传项目文件包）' : '（还没有运行文件，可上传或粘贴代码）')) + '，改完点「保存修改」生效。';
    }
    F.dirty = false;
    try { document.getElementById('pubForm').scrollIntoView({ behavior: 'smooth', block: 'start' }); } catch (e) {}
    var t = document.getElementById('pmTitle');
    if (t) { try { t.focus({ preventScroll: true }); } catch (e2) {} }
    return true;
  }

  function cancelEdit() {
    if (!F.editingId) return;
    setEditMode('');
    resetFormFields();
    draftBar.hidden = true;
    toast('已退出编辑，表单已清空');
  }

  /* 只维护页面上的计数徽标；作品管理列表在独立页面 my-publish.html */
  function renderMine() {
    var n = COM.list.length;
    var c1 = $('#pmMineCount');
    if (c1) c1.textContent = String(n);
  }

  /* ---------- 事件绑定 ---------- */
  document.addEventListener('click', function (e) {
    var sw = e.target.closest('.pm-swatch');
    if (sw) {
      F.accent = accentOf(sw.getAttribute('data-accent')).accent;
      F.dirty = true;
      syncSwatches(); renderPreview(); clearFieldError('pmAccent'); queueDraft();
      return;
    }
    var sample = e.target.closest('.pm-sample');
    if (sample) {
      F.cover = sample.getAttribute('data-sample');
      F.dirty = true;
      syncCoverUI(); renderPreview(); clearFieldError('pmCover'); saveDraft();
      return;
    }
    if (e.target.closest('#pmCoverRemove')) {
      F.cover = ''; F.dirty = true; syncCoverUI(); renderPreview(); saveDraft();
      return;
    }
    if (e.target.closest('#pmShotAdd')) {
      if (F.shotBusy) return;
      if (shotsFile) shotsFile.click();
      return;
    }
    var shotRm = e.target.closest('[data-shot-remove]');
    if (shotRm) {
      var sk = parseInt(shotRm.getAttribute('data-shot-remove'), 10);
      if (!isNaN(sk)) {
        F.shots.splice(sk, 1);
        F.dirty = true;
        renderShots();
        saveDraft();
      }
      return;
    }
    if (e.target.closest('#pmDrop')) {
      if (e.target.closest('#pmCoverRemove')) return;
      fileInput.click();
      return;
    }
    if (e.target.closest('#pmDraftClear')) {
      if (F.filePkg && !F.editingId && PF) removeCurrentPackage();
      clearDraft(); resetFormFields(); draftBar.hidden = true;
      toast('已清空草稿，重新开始填写');
      var t = document.getElementById('pmTitle'); if (t) t.focus();
      return;
    }
    if (e.target.closest('#pmReset')) {
      clearDraft(); resetFormFields(); draftBar.hidden = true;
      if (successEl) successEl.hidden = true;
      toast('已清空表单');
      return;
    }
    if (e.target.closest('#pmSubmit')) return;

    /* 上传项目文件按钮 */
    if (e.target.closest('#pmPickFiles')) { $('#pmProjFiles').click(); return; }
    if (e.target.closest('#pmPickDir')) { $('#pmProjDir').click(); return; }
    if (e.target.closest('#pmPickZip')) { $('#pmProjZip').click(); return; }
    if (e.target.closest('#pmProjRemove')) { removeCurrentPackage(); return; }
    if (e.target.closest('#pmProjReload')) {
      if (F.cloudDemo && F.cloudDemo.url) {
        var cf = $('#pmProjFrame');
        if (cf) { cf.src = 'about:blank'; setTimeout(function () { if (F.cloudDemo) cf.src = F.cloudDemo.url; }, 40); }
        toast('已重新加载云端预览');
        return;
      }
      mountPkgPreview();
      toast('已重新运行上传的项目');
      return;
    }
    if (e.target.closest('#pmProjModal')) {
      if (F.cloudDemo && F.cloudDemo.url) {
        window.open(F.cloudDemo.url, '_blank', 'noopener');
        toast('已在新标签页打开云端托管 Demo');
        return;
      }
      if (!F.fileRec) { toast('本机未找到可预览的原始文件包'); return; }
      PF.openModal(val('pmTitle') || F.fileRec.name, F.fileRec);
      return;
    }
    if (e.target.closest('#pmProjDownload')) {
      if (F.cloudDemo) { toast('云端托管项目由服务器保存与发布，访客直接在线访问，无需下载 ZIP'); return; }
      if (F.fileRec) { PF.downloadZip(F.fileRec, val('pmTitle') || F.fileRec.name); toast('已开始下载 ZIP'); }
      else toast('本机未找到可下载的原始文件包');
      return;
    }
    if (e.target.closest('#pmSlimCompress')) { runRescue('compress'); return; }
    if (e.target.closest('#pmSlimDrop')) { runRescue('drop'); return; }
    if (e.target.closest('#pmSlimCancel')) { hideSlimBox(); setPkgStatus('已关闭瘦身建议。你可以精简文件后重新上传，或只上传 dist 构建产物。'); return; }
    if (e.target.closest('#pmProjSample')) {
      if (!PF) return;
      F.busy = true;
      setPkgStatus('正在载入示例项目包…');
      PF.createSample().then(function (rec) {
        applyUploadedRecord(rec);
        setVal('pmTitle', val('pmTitle') && val('pmTitle') !== '我的上传作品' ? val('pmTitle') : '光影节拍器');
        setVal('pmCategory', '互动小工具');
        setVal('pmSummary', val('pmSummary') || '一个会随点击变换灯光与节拍的网页小玩具。');
        setVal('pmBackground', val('pmBackground') || '用来验证多文件上传：HTML 引入本地 CSS、JS 和 SVG 图片，发布后访客也能直接在线点击运行。');
        if (!F.cover) { F.cover = COM.SAMPLE_COVERS[0]; syncCoverUI(); }
        renderPreview();
        saveDraft();
        toast('示例项目包已载入，可以直接点击发布体验');
      }).catch(function (err) { setPkgStatus(err.message || '示例载入失败', true); }).then(function () { F.busy = false; });
      return;
    }
    var pdev = e.target.closest('[data-pm-proj-dev]');
    if (pdev) {
      var phone = pdev.getAttribute('data-pm-proj-dev') === 'phone';
      $('#pmProjStage').classList.toggle('is-phone', phone);
      $$('[data-pm-proj-dev]').forEach(function (b) {
        var on = (b.getAttribute('data-pm-proj-dev') === 'phone') === phone;
        b.classList.toggle('is-on', on);
        b.setAttribute('aria-pressed', on ? 'true' : 'false');
      });
      return;
    }

    var codeTab = e.target.closest('[data-pm-code-tab]');
    if (codeTab) { selectCodeTab(codeTab.getAttribute('data-pm-code-tab'), false); return; }
    if (e.target.closest('#pmCodeImport')) { importPlayDraft(); return; }
    if (e.target.closest('#pmCodeClear')) { clearCodeInputs(); return; }
    if (e.target.closest('[data-pm-edit-cancel]')) { cancelEdit(); return; }
  });

  $('#pmEntrySelect').addEventListener('change', function () {
    if (F.cloudDemo) {
      var cNext = this.value;
      if (!cNext || !F.cloudDemo.baseUrl) return;
      F.cloudDemo.entry = cNext;
      F.cloudDemo.url = F.cloudDemo.baseUrl + cNext.split('/').map(encodeURIComponent).join('/');
      renderPkgUI();
      if (!F.editingId) saveDraft();
      toast('云端预览入口已切换为 ' + cNext);
      return;
    }
    if (!F.fileRec || !F.filePkg) return;
    var next = this.value;
    if (!next) return;
    F.fileRec.entry = next;
    F.filePkg.entry = next;
    PF.savePackage(F.fileRec).then(function () {
      renderPkgUI();
      if (!F.editingId) saveDraft();
      toast('运行入口已切换为 ' + next);
    });
  });

  $('#pmSwatches').addEventListener('keydown', function (e) {
    var keys = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 };
    if (!(e.key in keys)) return;
    var items = $$('.pm-swatch');
    var cur = items.indexOf(document.activeElement);
    if (cur < 0) return;
    e.preventDefault();
    var next = items[(cur + keys[e.key] + items.length) % items.length];
    if (next) { next.focus(); next.click(); }
  });

  formEl.addEventListener('submit', function (e) {
    e.preventDefault();
    submitForm();
  });

  formEl.addEventListener('input', function (e) {
    var t = e.target;
    if (!t) return;
    F.dirty = true;
    if (t.closest) {
      var wrap = t.closest('.pm-field');
      if (wrap) {
        var err = wrap.querySelector('.pm-err');
        if (err && err.textContent) {
          err.textContent = '';
          wrap.classList.remove('is-invalid');
          if (!$$('.pm-err').some(function (el) { return el.textContent; })) errBar.hidden = true;
        }
      }
      if (t.closest('#pmCodeFold')) clearFieldError('pmCode');
    }
    renderPreview();
    queueDraft();
  });

  formEl.addEventListener('change', function (e) {
    if (e.target && e.target.tagName === 'SELECT' && e.target.id !== 'pmEntrySelect') { F.dirty = true; queueDraft(); }
  });

  formEl.addEventListener('keydown', function (e) {
    var tab = e.target && e.target.closest ? e.target.closest('[data-pm-code-tab]') : null;
    if (!tab) return;
    var order = ['html', 'css', 'js'];
    var cur = order.indexOf(tab.getAttribute('data-pm-code-tab'));
    if (cur < 0) return;
    var next = -1;
    if (e.key === 'ArrowRight' || e.key === 'ArrowDown') next = (cur + 1) % order.length;
    else if (e.key === 'ArrowLeft' || e.key === 'ArrowUp') next = (cur - 1 + order.length) % order.length;
    else if (e.key === 'Home') next = 0;
    else if (e.key === 'End') next = order.length - 1;
    if (next < 0) return;
    e.preventDefault();
    selectCodeTab(order[next], true);
  });
  formEl.addEventListener('code-editor-run', function () { submitForm(); });

  /* 封面拖拽 */
  dropEl.addEventListener('keydown', function (e) {
    if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); fileInput.click(); }
  });
  ['dragenter', 'dragover'].forEach(function (type) {
    dropEl.addEventListener(type, function (e) { e.preventDefault(); e.stopPropagation(); dropEl.classList.add('is-drag'); });
  });
  ['dragleave', 'dragend'].forEach(function (type) {
    dropEl.addEventListener(type, function (e) { e.preventDefault(); e.stopPropagation(); dropEl.classList.remove('is-drag'); });
  });
  dropEl.addEventListener('drop', function (e) {
    e.preventDefault();
    e.stopPropagation();
    dropEl.classList.remove('is-drag');
    var files = e.dataTransfer && e.dataTransfer.files;
    if (files && files.length) handleFile(files[0]);
  });
  fileInput.addEventListener('change', function () {
    if (fileInput.files && fileInput.files[0]) handleFile(fileInput.files[0]);
  });
  if (shotsFile) shotsFile.addEventListener('change', function () {
    if (shotsFile.files && shotsFile.files.length) handleShots(shotsFile.files);
  });

  /* 项目文件上传 input / 拖拽（支持拖入文件夹） */
  ['#pmProjFiles', '#pmProjDir', '#pmProjZip'].forEach(function (s) {
    var inp = $(s);
    if (inp) inp.addEventListener('change', function () {
      if (inp.files && inp.files.length) handleProjectFiles(inp.files);
    });
  });
  var projDrop = $('#pmProjDrop');
  if (projDrop && PF) {
    ['dragenter', 'dragover'].forEach(function (type) {
      projDrop.addEventListener(type, function (e) { e.preventDefault(); e.stopPropagation(); projDrop.classList.add('is-drag'); });
    });
    ['dragleave', 'dragend'].forEach(function (type) {
      projDrop.addEventListener(type, function (e) { e.preventDefault(); e.stopPropagation(); projDrop.classList.remove('is-drag'); });
    });
    projDrop.addEventListener('drop', function (e) {
      e.preventDefault();
      e.stopPropagation();
      projDrop.classList.remove('is-drag');
      handleProjectFiles(PF.readDataTransfer(e.dataTransfer));
    });
  }

  window.addEventListener('message', function (e) {
    var d = e.data;
    if (d && d.source === 'ls-proj-file' && d.type === 'error') {
      var msg = String(d.text || '').slice(0, 80);
      var runMsg = $('#pmProjRunMsg');
      if (runMsg) runMsg.textContent = '运行小提示：' + msg;
    }
  });

  window.addEventListener('ls-auth-change', function () {
    if (!F.editingId && !val('pmAuthor')) {
      try { if (window.LSAuth && LSAuth.current()) { setVal('pmAuthor', LSAuth.current().name || ''); renderPreview(); } } catch (e) {}
    }
  });

  document.addEventListener('keydown', function (e) {
    if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') {
      e.preventDefault();
      submitForm();
    }
  });

  /* ---------- 初始化 ---------- */
  var editHash = '';
  try {
    var em = /(?:^|[#&])edit=([A-Za-z0-9_-]+)/.exec(window.location.hash || '');
    if (em) editHash = em[1];
  } catch (e) {}
  var editTarget = editHash ? COM.get(editHash) : null;
  if (editTarget) {
    draftBar.hidden = true;
    startEdit(editTarget.id, { silent: true });
  } else if (applyPlayPublish()) {
    /* 演练场交接代码已带入 */
  } else {
    var restored = restoreDraftIfAny();
    if (!restored) {
      resetFormFields();
      draftBar.hidden = true;
    }
  }
  selectCodeTab('html', false);
  renderMine();

  window.addEventListener('hashchange', function () {
    var m = /(?:^|[#&])edit=([A-Za-z0-9_-]+)/.exec(window.location.hash || '');
    if (m && COM.get(m[1])) startEdit(m[1], { silent: true });
  });

  window.LSPublishPage = {
    fileToCover: fileToCover,
    fileToShot: fileToShot,
    count: function () { return COM.list.length; },
    editingId: function () { return F.editingId; },
    startEdit: startEdit,
    cancelEdit: cancelEdit,
    uploadFiles: handleProjectFiles,
    getPackage: function () { return F.fileRec; }
  };
})();
