/* =========================================================
   社区投稿数据层（本地版）
   ---------------------------------------------------------
   访客在「发布作品」里提交的项目，保存在浏览器 localStorage 中，
   并在页面启动时合并进 window.EXHIBITION.projects，和团队项目一起展出。
   注意：当前为本地模式，数据只存在当前浏览器里，可导出 / 导入 JSON。
   之后接入云端后端时，只需要替换这一层的读写实现。
   ========================================================= */

(function () {
  'use strict';

  var KEY = 'linkseep.community.v1';
  var MAX = 12;

  /* 作品源代码（可选）：三份文件分别限长，避免本地存储被单件作品占满 */
  var CODE_MAX = { html: 18000, css: 12000, js: 18000 };
  function cleanCodePart(v, max) {
    if (v == null) v = '';
    if (typeof v !== 'string') v = String(v);
    v = v.replace(/\r\n?/g, '\n').replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, '');
    if (v.length > max) v = v.slice(0, max);
    /* 去掉开头空行与结尾空白，保留代码本身的首行缩进 */
    return v.replace(/^(?:[ \t]*\n)+/, '').replace(/\s+$/, '');
  }
  function cleanFilePkg(r) {
    if (!r || typeof r !== 'object') return null;
    var id = str(r.id, 60);
    if (!/^[a-z0-9_-]{4,60}$/i.test(id)) return null;
    var count = Math.floor(Number(r.count) || 0);
    var size = Math.floor(Number(r.size) || 0);
    return {
      id: id,
      name: str(r.name, 60) || '上传的项目',
      entry: str(r.entry, 160) || 'index.html',
      count: count > 0 && count < 1000 ? count : 0,
      size: size >= 0 && size < 104857600 ? size : 0,
      at: str(r.at, 40)
    };
  }
  function cleanRemixFrom(r) {
    if (!r || typeof r !== 'object') return null;
    var id = str(r.id, 40), title = str(r.title, 40), author = str(r.author, 24);
    if (!title) return null;
    return { id: id, title: title, author: author || 'LinkSeep Team' };
  }
  /* 云端托管项目（路线 B）：只保存服务端返回的预览地址与统计，不保存文件本体 */
  function cleanCloudDemo(r) {
    if (!r || typeof r !== 'object') return null;
    var url = str(r.url, 500);
    if (!/^https?:\/\/[^\s]+$/i.test(url)) return null;
    var baseUrl = str(r.baseUrl, 500);
    if (baseUrl && !/^https?:\/\/[^\s]+$/i.test(baseUrl)) baseUrl = '';
    var pid = str(r.id, 40);
    return {
      url: url,
      baseUrl: baseUrl || url.replace(/[^/]*$/, ''),
      entry: str(r.entry, 200) || 'index.html',
      count: Math.max(0, Math.min(100000, Math.floor(Number(r.count) || 0))),
      size: Math.max(0, Math.min(2e9, Math.floor(Number(r.size) || 0))),
      id: /^[a-z0-9][a-z0-9_-]{4,39}$/i.test(pid) ? pid : ''
    };
  }

  function cleanCode(raw) {
    if (!raw || typeof raw !== 'object') return null;
    var o = {
      html: cleanCodePart(raw.html, CODE_MAX.html),
      css: cleanCodePart(raw.css, CODE_MAX.css),
      js: cleanCodePart(raw.js, CODE_MAX.js)
    };
    if (!o.html && !o.css && !o.js) return null;
    return o;
  }

  var SAMPLE_COVERS = [
    'assets/work-01.webp',
    'assets/work-02.webp',
    'assets/work-03.webp',
    'assets/work-04.webp',
    'assets/work-05.webp'
  ];

  var ACCENTS = [
    { name: '青', accent: '#4fd8ff', rgb: '79,216,255' },
    { name: '紫', accent: '#9a7bff', rgb: '154,123,255' },
    { name: '蓝', accent: '#5b9bff', rgb: '91,155,255' },
    { name: '碧', accent: '#3fe0c8', rgb: '63,224,200' },
    { name: '堇', accent: '#b07bff', rgb: '176,123,255' }
  ];

  function str(v, max) {
    if (v == null) v = '';
    if (typeof v !== 'string') v = String(v);
    v = v.replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, '').replace(/\s+/g, ' ').trim();
    return v.slice(0, max);
  }

  function uid() {
    return 'c' + Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
  }

  function accentOf(a) {
    a = String(a || '').toLowerCase();
    for (var i = 0; i < ACCENTS.length; i++) {
      if (ACCENTS[i].accent === a) return ACCENTS[i];
    }
    return ACCENTS[0];
  }

  function validCover(c, maxLen) {
    if (typeof c !== 'string') return false;
    if (/^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/.test(c)) return c.length < (maxLen || 1500000);
    return /^assets\/work-0[1-5]\.(jpg|webp)$/.test(c);
  }

  function normalize(raw) {
    raw = raw || {};
    var acc = accentOf(raw.accent);
    var id = str(raw.id, 40);
    if (!/^[a-z0-9_-]+$/i.test(id)) id = uid();

    var cover = validCover(raw.cover) ? raw.cover : SAMPLE_COVERS[0];

    var tags = Array.isArray(raw.tags) ? raw.tags : String(raw.tags || '').split(/[,，、\s]+/);
    tags = tags.map(function (t) { return str(t, 14); }).filter(Boolean).slice(0, 5);
    if (!tags.length) tags = ['个人项目'];

    /* 技术栈 / 工具（最多 6 个） */
    var tech = Array.isArray(raw.tech) ? raw.tech : String(raw.tech || '').split(/[,，、;；]+/);
    tech = tech.map(function (t) { return str(t, 16); }).filter(Boolean).slice(0, 6);

    /* 更多截图（最多 4 张，不含主封面），单张压缩后限制 700KB 以内 */
    var shots = (Array.isArray(raw.shots) ? raw.shots : []).filter(function (s) {
      return validCover(s, 700000) && s !== cover;
    }).filter(function (s, i, arr) { return arr.indexOf(s) === i; }).slice(0, 4);

    var repo = str(raw.repo, 200);
    if (repo && !/^https?:\/\/[^\s/]+\.[^\s]+/i.test(repo)) repo = '';

    var process = (Array.isArray(raw.process) ? raw.process : []).map(function (s) {
      return { name: str(s && s.name, 24), desc: str(s && s.desc, 160) };
    }).filter(function (s) { return s.name && s.desc; }).slice(0, 3);

    var results = (Array.isArray(raw.results) ? raw.results : []).map(function (r) {
      return { value: str(r && r.value, 10), label: str(r && r.label, 22) };
    }).filter(function (r) { return r.value && r.label; }).slice(0, 3);

    var demo = raw.demo || {};
    var demoUrl = str(demo.url, 200);
    if (demoUrl && !/^https?:\/\//i.test(demoUrl)) demoUrl = '';
    var cloudDemo = cleanCloudDemo(raw.cloudDemo);
    var hasLocalPkg = !cloudDemo && !!cleanFilePkg(raw.filePkg);

    var video = null;
    if (raw.video && (str(raw.video.title, 40) || str(raw.video.url, 200))) {
      var vUrl = str(raw.video.url, 200);
      if (vUrl && !/^https?:\/\//i.test(vUrl)) vUrl = '';
      video = {
        duration: str(raw.video.duration, 10) || '00:00',
        title: str(raw.video.title, 40) || '过程记录',
        note: str(raw.video.note, 60) || '作者提供的过程视频',
        url: vUrl
      };
    }

    var title = str(raw.title, 40) || '未命名作品';

    return {
      id: id,
      title: title,
      en: str(raw.en, 60),
      category: str(raw.category, 30) || '个人项目',
      year: str(raw.year, 8) || String(new Date().getFullYear()),
      role: str(raw.role, 40) || '独立创作',
      duration: str(raw.duration, 16) || '—',
      tags: tags,
      accent: acc.accent,
      rgb: acc.rgb,
      cover: cover,
      shots: shots,
      tech: tech,
      team: str(raw.team, 16),
      status: str(raw.status, 12),
      repo: repo,
      summary: str(raw.summary, 140),
      background: str(raw.background, 500),
      process: process,
      results: results,
      outcome: str(raw.outcome, 220),
      demo: {
        label: '在线 Demo',
        cta: demoUrl ? '打开在线 Demo' : (cloudDemo ? '在线运行项目文件' : (hasLocalPkg ? '在线运行项目文件' : '查看项目预览')),
        device: 'browser',
        url: demoUrl || (cloudDemo ? cloudDemo.url : ''),
        title: str(demo.title, 40) || (title + ' · 项目预览'),
        desc: str(demo.desc, 60) || (demoUrl ? '点击打开作者提供的在线链接' : (cloudDemo ? '云端托管运行，所有访客均可在线体验' : (hasLocalPkg ? '作者上传的项目文件已打包，可在页面内直接运行' : '作者暂未提供在线链接'))),
        note: demoUrl ? '由作者提供的在线链接' : (cloudDemo ? '云端托管 · 独立预览地址' : (hasLocalPkg ? '上传项目文件 · 沙箱实时运行' : '作者暂未提供在线链接')),
        file: !demoUrl && !cloudDemo && hasLocalPkg
      },
      video: video,
      code: cleanCode(raw.code),
      filePkg: cloudDemo ? null : cleanFilePkg(raw.filePkg),
      cloudDemo: cloudDemo,
      remixFrom: cleanRemixFrom(raw.remixFrom),
      community: true,
      author: str(raw.author, 24) || '匿名创作者',
      authorRole: str(raw.authorRole, 30),
      contact: str(raw.contact, 60),
      createdAt: str(raw.createdAt, 40) || new Date().toISOString(),
      updatedAt: str(raw.updatedAt, 40)
    };
  }

  function readRaw() {
    try {
      var txt = window.localStorage.getItem(KEY);
      if (!txt) return [];
      var parsed = JSON.parse(txt);
      return Array.isArray(parsed) ? parsed : [];
    } catch (e) { return []; }
  }

  var list = readRaw().slice(0, MAX).map(normalize);

  function save() {
    try {
      window.localStorage.setItem(KEY, JSON.stringify(list));
      return true;
    } catch (e) { return false; }
  }

  function add(raw) {
    if (list.length >= MAX) {
      return { ok: false, error: '本地最多保存 ' + MAX + ' 个投稿作品，请先在「我的发布」里删除一些。' };
    }
    var project = normalize(raw);
    list.push(project);
    if (!save()) {
      list.pop();
      return { ok: false, error: '浏览器本地存储空间不足：请换一张更小的封面图，或先删除部分已发布作品。' };
    }
    return { ok: true, project: project };
  }

  function remove(id) {
    for (var i = 0; i < list.length; i++) {
      if (list[i].id === id) {
        var removed = list[i];
        list.splice(i, 1);
        save();
        return removed;
      }
    }
    return null;
  }

  function get(id) {
    for (var i = 0; i < list.length; i++) if (list[i].id === id) return list[i];
    return null;
  }

  /* 修改已发布的作品（信息 + 源代码）：保留 id 与首发时间，写入 updatedAt；失败时回滚 */
  function update(id, raw) {
    var idx = -1;
    for (var i = 0; i < list.length; i++) if (list[i].id === id) { idx = i; break; }
    if (idx < 0) return { ok: false, error: '没有找到要修改的作品，可能已经被删除。' };
    var prev = list[idx];
    var merged = {};
    for (var k in (raw || {})) if (Object.prototype.hasOwnProperty.call(raw, k)) merged[k] = raw[k];
    merged.id = prev.id;
    merged.createdAt = prev.createdAt;
    if (merged.remixFrom === undefined) merged.remixFrom = prev.remixFrom;
    if (merged.filePkg === undefined) merged.filePkg = prev.filePkg;
    merged.updatedAt = new Date().toISOString();
    var next = normalize(merged);
    list[idx] = next;
    if (!save()) {
      list[idx] = prev;
      return { ok: false, error: '浏览器本地存储空间不足：请换一张更小的封面图，或删掉部分已发布作品后再试。' };
    }
    return { ok: true, project: next };
  }

  function exportJSON() {
    return JSON.stringify({
      app: 'linkseep-showroom',
      kind: 'community-projects',
      version: 1,
      exportedAt: new Date().toISOString(),
      projects: list
    }, null, 2);
  }

  function importJSON(text) {
    var parsed;
    try { parsed = JSON.parse(text); } catch (e) { throw new Error('文件不是有效的 JSON'); }
    var arr = Array.isArray(parsed) ? parsed : (parsed && Array.isArray(parsed.projects) ? parsed.projects : null);
    if (!arr) throw new Error('JSON 里没有找到 projects 列表');
    if (parsed && parsed.app && parsed.app !== 'linkseep-showroom') throw new Error('这不是 LinkSeep 展厅导出的作品文件');
    var added = [];
    var skipped = 0;
    for (var i = 0; i < arr.length; i++) {
      var item = arr[i];
      if (!item || typeof item !== 'object' || !str(item.title, 40)) { skipped++; continue; }
      if (list.length >= MAX) { skipped++; continue; }
      var copy = {};
      for (var k in item) if (Object.prototype.hasOwnProperty.call(item, k)) copy[k] = item[k];
      // 同一份备份重复导入时，按 id 去重，不产生副本
      var exists = false;
      for (var j = 0; j < list.length; j++) {
        if (list[j].id === copy.id) { exists = true; break; }
      }
      if (exists) { skipped++; continue; }
      var p = normalize(copy);
      list.push(p);
      added.push(p);
    }
    if (added.length && !save()) {
      for (var r = 0; r < added.length; r++) list.pop();
      throw new Error('浏览器本地存储空间不足，无法导入这些作品');
    }
    return { added: added, skipped: skipped };
  }

  window.LSCommunity = {
    KEY: KEY,
    MAX: MAX,
    CODE_MAX: CODE_MAX,
    SAMPLE_COVERS: SAMPLE_COVERS,
    ACCENTS: ACCENTS,
    list: list,
    normalize: normalize,
    cleanCloudDemo: cleanCloudDemo,
    add: add,
    update: update,
    remove: remove,
    get: get,
    save: save,
    exportJSON: exportJSON,
    importJSON: importJSON,
    uid: uid
  };

  /* 启动时合并到展厅数据：让访客发布的作品和团队作品一起展出 */
  if (window.EXHIBITION && Array.isArray(window.EXHIBITION.projects) && list.length) {
    list.forEach(function (p) { window.EXHIBITION.projects.push(p); });
  }
})();
