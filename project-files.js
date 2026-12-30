/* =========================================================
   项目文件上传、存储与沙箱运行引擎（纯本地 · 无后端）
   ---------------------------------------------------------
   · 支持单 HTML、多文件（HTML/CSS/JS/图片等）、整个文件夹、.zip 压缩包
   · 原始文件存入 IndexedDB（localStorage 只存元数据，避免撑爆 5MB 配额）
   · 运行时把入口 HTML 引用的本地 CSS / JS / 图片内联打包进 srcdoc，
     放进 sandbox="allow-scripts"（无 allow-same-origin）的 iframe 运行
   · 适用纯静态网页或已构建好的 dist 产物；React/Vue 源码工程需先 build
   ========================================================= */
(function () {
  'use strict';

  var DB_NAME = 'linkseep-project-files';
  var DB_VER = 1;
  var STORE = 'packages';
  var MAX_FILES = 300;
  var MAX_BYTES = 60 * 1024 * 1024; /* 60MB 解压后原始文件总量（IndexedDB 本地存储） */
  var MAX_ZIP_BYTES = 40 * 1024 * 1024; /* 40MB ZIP 压缩包本身大小上限 */
  var MAX_ENTRY_BYTES = 32 * 1024 * 1024;
  var TEXT_EXT = /\.(html?|css|m?js|json|svg|txt|xml|md|csv|webmanifest)$/i;
  var MEDIA_EXT = /\.(mp4|webm|mov|m4v|avi|mkv|mp3|wav|ogg|flac)$/i;
  var IMG_COMPRESS_EXT = /\.(png|jpe?g|webp)$/i;
  var SKIP_DIR = /(^|\/)(node_modules|\.git|__MACOSX|\.svn|\.cache|\.parcel-cache|\.next|\.nuxt|\.turbo|\.idea|\.vscode|coverage)(\/|$)/i;
  var SKIP_FILE = /(^|\/)(\.DS_Store|Thumbs\.db|package-lock\.json|yarn\.lock|pnpm-lock\.yaml|bun\.lockb)(\/|$)|\.(map|log)$/i;

  var dbPromise = null;

  function openDB() {
    if (dbPromise) return dbPromise;
    dbPromise = new Promise(function (resolve, reject) {
      if (!window.indexedDB) { reject(new Error('当前浏览器不支持 IndexedDB 本地文件存储')); return; }
      var req = window.indexedDB.open(DB_NAME, DB_VER);
      req.onupgradeneeded = function () {
        var db = req.result;
        if (!db.objectStoreNames.contains(STORE)) db.createObjectStore(STORE, { keyPath: 'id' });
      };
      req.onsuccess = function () { resolve(req.result); };
      req.onerror = function () { reject(new Error('打开本地文件库失败，请确认浏览器允许 IndexedDB')); };
    });
    dbPromise.catch(function () { dbPromise = null; });
    return dbPromise;
  }

  function txDone(tx) {
    return new Promise(function (resolve, reject) {
      tx.oncomplete = function () { resolve(); };
      tx.onerror = function () { reject(tx.error || new Error('本地文件库写入失败')); };
      tx.onabort = function () { reject(tx.error || new Error('本地文件库操作已中止')); };
    });
  }

  function savePackage(rec) {
    return openDB().then(function (db) {
      var tx = db.transaction(STORE, 'readwrite');
      tx.objectStore(STORE).put(rec);
      return txDone(tx).then(function () { return rec; });
    });
  }

  function getPackage(id) {
    if (!id) return Promise.resolve(null);
    return openDB().then(function (db) {
      return new Promise(function (resolve, reject) {
        var req = db.transaction(STORE, 'readonly').objectStore(STORE).get(id);
        req.onsuccess = function () { resolve(req.result || null); };
        req.onerror = function () { reject(req.error || new Error('读取本地项目文件失败')); };
      });
    }).catch(function () { return null; });
  }

  function deletePackage(id) {
    if (!id) return Promise.resolve(false);
    return openDB().then(function (db) {
      var tx = db.transaction(STORE, 'readwrite');
      tx.objectStore(STORE).delete(id);
      return txDone(tx).then(function () { return true; });
    }).catch(function () { return false; });
  }

  function normPath(p) {
    var parts = String(p || '').replace(/\\/g, '/').split('/');
    var out = [];
    for (var i = 0; i < parts.length; i++) {
      var seg = parts[i];
      if (!seg || seg === '.') continue;
      if (seg === '..') { if (out.length) out.pop(); continue; }
      out.push(seg.replace(/[\u0000-\u001f]/g, ''));
    }
    return out.join('/');
  }

  function keepPath(p) {
    if (!p || SKIP_DIR.test(p) || SKIP_FILE.test(p)) return false;
    return true;
  }

  function stripCommonRoot(inputPaths) {
    var paths = inputPaths.slice();
    var prefix = '';
    while (paths.length && paths[0]) {
      var firstSeg = paths[0].split('/')[0];
      if (!firstSeg || paths[0].indexOf('/') < 0) break;
      if (!paths.every(function (p) { return p.indexOf(firstSeg + '/') === 0; })) break;
      paths = paths.map(function (p) { return p.slice(firstSeg.length + 1); });
      prefix += firstSeg + '/';
    }
    return { prefix: prefix, paths: paths };
  }

  function pickEntry(files) {
    var htmls = files.map(function (f) { return f.path; }).filter(function (p) { return /\.html?$/i.test(p); });
    if (!htmls.length) return '';
    var exact = htmls.filter(function (p) { return p.toLowerCase() === 'index.html'; })[0];
    if (exact) return exact;
    var idxs = htmls.filter(function (p) { return /\/index\.html?$/i.test(p) || p.toLowerCase().indexOf('index.html') === 0 && !/\//.test(p); });
    idxs.sort(function (a, b) { return a.split('/').length - b.split('/').length || a.length - b.length; });
    if (idxs.length) return idxs[0];
    htmls.sort(function (a, b) { return a.split('/').length - b.split('/').length || a.length - b.length; });
    return htmls[0];
  }

  function uid() {
    return 'pf' + Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
  }

  function toDataURLBlob(blob, mime) {
    return new Promise(function (resolve, reject) {
      var r = new FileReader();
      r.onload = function () { resolve(String(r.result || '')); };
      r.onerror = function () { reject(new Error('读取文件失败')); };
      if (blob instanceof Blob) r.readAsDataURL(blob);
      else {
        var b = new Blob([blob], { type: mime || 'application/octet-stream' });
        r.readAsDataURL(b);
      }
    });
  }

  /* entries: [{ path, text?, bytes?: Uint8Array, type?, size? }] */
  function buildRecord(entries, opts) {
    opts = opts || {};
    var cleaned = [];
    var skipped = 0;
    entries.forEach(function (e) {
      var p = normPath(e.path);
      if (!keepPath(p)) { skipped++; return; }
      cleaned.push({ path: p, raw: e });
    });
    var dedup = {};
    cleaned.forEach(function (c) { dedup[c.path] = c; });
    cleaned = Object.keys(dedup).map(function (k) { return dedup[k]; });

    var root = stripCommonRoot(cleaned.map(function (c) { return c.path; }));
    if (root.prefix) {
      cleaned = cleaned.filter(function (c) { return c.path.indexOf(root.prefix) === 0; })
        .map(function (c) { return { path: c.path.slice(root.prefix.length), raw: c.raw }; });
    }
    if (!cleaned.length) throw new Error('没有识别到有效的项目文件（请排除 node_modules 后重试）');

    var total = 0;
    cleaned.forEach(function (c) {
      var sz = c.raw.text != null ? new Blob([c.raw.text]).size : (c.raw.bytes ? c.raw.bytes.byteLength : (c.raw.size || 0));
      c.size = sz;
      total += sz;
    });
    if (cleaned.length > MAX_FILES || total > MAX_BYTES) {
      var err = new Error(
        cleaned.length > MAX_FILES
          ? '文件数量超过上限（最多 ' + MAX_FILES + ' 个文件，当前 ' + cleaned.length + ' 个）'
          : '项目文件总大小约 ' + (total / 1048576).toFixed(1) + 'MB，超过 ' + (MAX_BYTES / 1048576) + 'MB 上限'
      );
      err.code = 'PKG_OVERSIZE';
      err.oversize = {
        kind: cleaned.length > MAX_FILES ? 'count' : 'size',
        count: cleaned.length,
        total: total,
        maxFiles: MAX_FILES,
        maxBytes: MAX_BYTES,
        largest: cleaned.map(function (c) { return { path: c.path, size: c.size }; }).sort(function (a, b) { return b.size - a.size; }).slice(0, 5)
      };
      throw err;
    }

    var entry = opts.entry && cleaned.some(function (c) { return c.path === opts.entry; }) ? opts.entry : pickEntry(cleaned.map(function (c) { return { path: c.path }; }));
    if (!entry) throw new Error('没有找到 .html 入口文件：请上传包含 index.html 的网页项目或 ZIP 压缩包');

    var chain = Promise.resolve();
    var outFiles = [];
    cleaned.forEach(function (c) {
      chain = chain.then(function () {
        var r = c.raw;
        if (r.text != null) {
          outFiles.push({ path: c.path, size: c.size, kind: 'text', text: String(r.text).replace(/^\uFEFF/, '') });
        } else if (TEXT_EXT.test(c.path)) {
          var blob = new Blob([r.bytes], { type: r.type || 'text/plain' });
          return blob.text().then(function (t) {
            outFiles.push({ path: c.path, size: c.size, kind: 'text', text: t.replace(/^\uFEFF/, '') });
          });
        } else {
          return toDataURLBlob(r.bytes, r.type || 'application/octet-stream').then(function (du) {
            outFiles.push({ path: c.path, size: c.size, kind: 'data', dataUrl: du });
          });
        }
        return null;
      });
    });
    return chain.then(function () {
      var now = new Date().toISOString();
      return {
        id: opts.id || uid(),
        name: String(opts.name || (root.prefix ? root.prefix.replace(/\/$/, '') : '') || entry.replace(/\.html?$/i, '') || '上传的项目').slice(0, 60),
        entry: entry,
        files: outFiles,
        totalSize: total,
        skipped: skipped,
        createdAt: now,
        updatedAt: now
      };
    });
  }

  /* File 对象异步读取版（buildRecord 只接受 text/bytes，这里先统一读出） */
  function ingestFileList(fileList, opts) {
    opts = opts || {};
    var arr = Array.prototype.slice.call(fileList || []);
    if (!arr.length) return Promise.reject(new Error('请先选择要上传的项目文件'));
    var zips = arr.filter(function (f) { return /\.zip$/i.test(f.name || ''); });
    if (zips.length === 1 && arr.length === 1) {
      var zipName = zips[0].name.replace(/\.zip$/i, '');
      var zipOpts = { name: zipName, entry: opts.entry };
      if (zips[0].size > MAX_ZIP_BYTES) {
        var ze = new Error('ZIP 压缩包本身大小为 ' + formatSize(zips[0].size) + '，超过 ' + (MAX_ZIP_BYTES / 1048576) + 'MB 压缩包上限。请改用「选择项目文件 / 整个文件夹」直接上传，或先去掉大视频等大文件再压缩。');
        ze.code = 'ZIP_FILE_OVERSIZE';
        return Promise.reject(ze);
      }
      return zips[0].arrayBuffer().then(function (buf) { return unzip(buf); }).then(function (entries) {
        return Promise.resolve().then(function () { return buildRecord(entries, zipOpts); }).catch(function (err) {
          if (err && err.code === 'PKG_OVERSIZE') { err.candidateEntries = entries; err.pkgName = zipName; err.pkgOpts = zipOpts; }
          throw err;
        });
      });
    }
    var filtered = [];
    arr.forEach(function (f) {
      var p = normPath(f.webkitRelativePath || f._lsRelPath || f.name);
      if (!keepPath(p)) return;
      filtered.push(f);
    });
    if (!filtered.length) return Promise.reject(new Error('选择的文件都在忽略目录（如 node_modules）中，没有可运行的网页文件'));
    var chain = Promise.resolve([]);
    filtered.forEach(function (f) {
      chain = chain.then(function (acc) {
        var p = f.webkitRelativePath || f._lsRelPath || f.name;
        if (TEXT_EXT.test(p) || (f.type && f.type.indexOf('text/') === 0)) {
          return f.text().then(function (t) {
            acc.push({ path: p, text: t });
            return acc;
          });
        }
        return f.arrayBuffer().then(function (buf) {
          acc.push({ path: p, bytes: new Uint8Array(buf), type: f.type, size: f.size });
          return acc;
        });
      });
    });
    return chain.then(function (entries) {
      var name = opts.name || (filtered[0] && (filtered[0].webkitRelativePath || filtered[0].name) || '').split('/')[0] || '上传的项目';
      return Promise.resolve().then(function () { return buildRecord(entries, opts); }).catch(function (err) {
        if (err && err.code === 'PKG_OVERSIZE') { err.candidateEntries = entries; err.pkgName = name; err.pkgOpts = opts; }
        throw err;
      });
    });
  }

  /* ---------- 超限一键拯救：压缩大图 或 剔除大媒体/超大素材 ---------- */
  function rawSize(e) {
    if (e.text != null) return new Blob([e.text]).size;
    if (e.bytes) return e.bytes.byteLength;
    return e.size || 0;
  }

  function compressOneImage(entry, maxDim, quality) {
    return new Promise(function (resolve) {
      if (!entry.bytes || !IMG_COMPRESS_EXT.test(entry.path)) return resolve(entry);
      if (typeof document === 'undefined' || !window.Image) return resolve(entry);
      var blob = new Blob([entry.bytes], { type: entry.type || 'image/png' });
      var url = URL.createObjectURL(blob);
      var img = new Image();
      var done = false;
      var finish = function (val) { if (!done) { done = true; try { URL.revokeObjectURL(url); } catch (e) {} resolve(val); } };
      var timer = setTimeout(function () { finish(entry); }, 12000);
      img.onload = function () {
        clearTimeout(timer);
        try {
          var w = img.naturalWidth || img.width, h = img.naturalHeight || img.height;
          if (!w || !h) return finish(entry);
          var scale = Math.min(1, maxDim / Math.max(w, h));
          var cw = Math.max(1, Math.round(w * scale)), ch = Math.max(1, Math.round(h * scale));
          var cv = document.createElement('canvas');
          cv.width = cw; cv.height = ch;
          var ctx = cv.getContext('2d');
          if (!ctx) return finish(entry);
          ctx.drawImage(img, 0, 0, cw, ch);
          cv.toBlob(function (outBlob) {
            if (!outBlob || outBlob.size >= entry.bytes.byteLength * 0.92) return finish(entry);
            var u8 = new Uint8Array(outBlob.size);
            var fr = new FileReader();
            fr.onload = function () {
              u8 = new Uint8Array(fr.result);
              /* 保持原扩展名不变，避免 HTML/CSS 中的相对引用路径失效；浏览器按 dataURL MIME 解码图片 */
              finish({ path: entry.path, bytes: u8, type: outBlob.type || 'image/jpeg', size: u8.byteLength, compressedFrom: entry.bytes.byteLength });
            };
            fr.onerror = function () { finish(entry); };
            fr.readAsArrayBuffer(outBlob);
          }, 'image/webp', quality);
        } catch (e) { finish(entry); }
      };
      img.onerror = function () { clearTimeout(timer); finish(entry); };
      img.src = url;
    });
  }

  function dropHeavy(candidates, opts) {
    var htmlCount = candidates.filter(function (e) { return /\.html?$/i.test(e.path); }).length;
    var items = candidates.map(function (e) { return { e: e, size: rawSize(e), p: normPath(e.path) }; });
    function fits(list) {
      var sz = list.reduce(function (s, x) { return s + x.size; }, 0);
      var cnt = list.length;
      var htmls = list.filter(function (x) { return /\.html?$/i.test(x.p); }).length;
      return sz <= MAX_BYTES && cnt <= MAX_FILES && htmls >= 1;
    }
    var kept = items.slice();
    var removed = [];
    /* 优先级 1：大音视频（>512KB）；优先级 2：大位图（>1MB）；优先级 3：其余非 HTML 大文件 */
    function priority(x) {
      if (/\.html?$/i.test(x.p)) return 999;
      if (MEDIA_EXT.test(x.p)) return 1;
      if (/\.(png|jpe?g|gif|webp|bmp|tiff?)$/i.test(x.p) && x.size > 1048576) return 2;
      return 3;
    }
    var sorted = items.slice().sort(function (a, b) {
      var pa = priority(a), pb = priority(b);
      if (pa !== pb) return pa - pb;
      return b.size - a.size;
    });
    for (var i = 0; i < sorted.length && !fits(kept); i++) {
      var target = sorted[i];
      if (priority(target) === 3 && target.size < 65536) continue; /* 小文件尽量保留 */
      var idx = kept.indexOf(target);
      if (idx >= 0) { kept.splice(idx, 1); removed.push(target.p); }
    }
    if (!fits(kept)) {
      /* 极端兜底：仍超限时继续剔除剩余非 HTML 文件 */
      kept.filter(function (x) { return !/\.html?$/i.test(x.p); }).sort(function (a, b) { return b.size - a.size; }).some(function (x) {
        if (fits(kept)) return true;
        var ix = kept.indexOf(x);
        if (ix >= 0) { kept.splice(ix, 1); removed.push(x.p); }
        return false;
      });
    }
    var htmlCountAfter = kept.filter(function (x) { return /\.html?$/i.test(x.p); }).length;
    if (!htmlCountAfter) throw new Error('瘦身过程中没有可保留的 HTML 入口，请只上传入口网页与核心文件');
    return { entries: kept.map(function (x) { return x.e; }), removed: removed, compressedCount: 0 };
  }

  function rescuePackage(candidates, mode, opts) {
    opts = opts || {};
    var list = Array.isArray(candidates) ? candidates.slice() : [];
    var before = list.reduce(function (s, e) { return s + rawSize(e); }, 0);
    if (mode === 'compress') {
      var chain = Promise.resolve([]);
      list.forEach(function (e) {
        chain = chain.then(function (acc) {
          var sz = rawSize(e);
          if (IMG_COMPRESS_EXT.test(e.path) && sz > 256 * 1024) {
            return compressOneImage(e, 1440, 0.8).then(function (r) { acc.push(r); return acc; });
          }
          /* 超过 8MB 的音视频无法在浏览器内有效压缩，先剔除并在结果中说明 */
          if (MEDIA_EXT.test(e.path) && sz > 8 * 1048576) { acc.removedBig = (acc.removedBig || []); acc.removedBig.push(e.path); return acc; }
          acc.push(e);
          return acc;
        });
      });
      return chain.then(function (arr) {
        var bigRemoved = [];
        list.forEach(function (e) {
          if (MEDIA_EXT.test(e.path) && rawSize(e) > 8 * 1048576) bigRemoved.push(normPath(e.path));
        });
        var totalNow = arr.reduce(function (s, e) { return s + rawSize(e); }, 0);
        var res;
        if (totalNow > MAX_BYTES || arr.length > MAX_FILES) {
          res = dropHeavy(arr, opts);
        } else {
          res = { entries: arr, removed: [], compressedCount: 0 };
        }
        res.removed = res.removed.concat(bigRemoved);
        res.compressedCount = arr.filter(function (e) { return e.compressedFrom; }).length;
        return buildRecord(res.entries, opts).then(function (rec) {
          rec.slimInfo = { mode: mode, beforeBytes: before, afterBytes: rec.totalSize, removed: res.removed, compressed: res.compressedCount };
          return rec;
        });
      });
    }
    var dropped = dropHeavy(list, opts);
    return buildRecord(dropped.entries, opts).then(function (rec) {
      rec.slimInfo = { mode: 'drop', beforeBytes: before, afterBytes: rec.totalSize, removed: dropped.removed, compressed: 0 };
      return rec;
    });
  }

  /* 支持拖入文件夹（webkitGetAsEntry 递归读取） */
  function readDataTransfer(dt) {
    if (!dt) return Promise.resolve([]);
    var items = Array.prototype.slice.call(dt.items || []);
    var entries = [];
    items.forEach(function (it) {
      if (it.webkitGetAsEntry) {
        var e = it.webkitGetAsEntry();
        if (e) entries.push(e);
      }
    });
    function readEntry(entry) {
      return new Promise(function (resolve) {
        if (!entry) return resolve([]);
        if (entry.isFile) {
          entry.file(function (f) {
            if (entry.fullPath && !f.webkitRelativePath) {
              try { Object.defineProperty(f, '_lsRelPath', { value: entry.fullPath.replace(/^\//, '') }); } catch (err) { f._lsRelPath = entry.fullPath.replace(/^\//, ''); }
            }
            resolve([f]);
          }, function () { resolve([]); });
        } else if (entry.isDirectory) {
          var reader = entry.createReader();
          var all = [];
          function readBatch() {
            reader.readEntries(function (batch) {
              if (!batch.length) return resolve(all);
              var chain = Promise.resolve();
              batch.forEach(function (b) { chain = chain.then(function () { return readEntry(b).then(function (sub) { all = all.concat(sub); }); }); });
              chain.then(readBatch, function () { resolve(all); });
            }, function () { resolve(all); });
          }
          readBatch();
        } else resolve([]);
      });
    }
    if (entries.length) {
      var chain = Promise.resolve([]);
      entries.forEach(function (e) { chain = chain.then(function (acc) { return readEntry(e).then(function (sub) { return acc.concat(sub); }); }); });
      return chain;
    }
    return Promise.resolve(Array.prototype.slice.call(dt.files || []));
  }

  /* ---------- ZIP 解压（store / deflate，使用原生 DecompressionStream） ---------- */
  function decodeUtf8(bytes) {
    try { return new TextDecoder('utf-8').decode(bytes); } catch (e) { return ''; }
  }

  function unzip(arrayBuffer) {
    var bytes = new Uint8Array(arrayBuffer);
    var dv = new DataView(arrayBuffer);
    var len = bytes.length;
    var eocd = -1;
    for (var i = len - 22; i >= Math.max(0, len - 65557); i--) {
      if (dv.getUint32(i, true) === 0x06054b50) { eocd = i; break; }
    }
    if (eocd < 0) return Promise.reject(new Error('这不是有效的 ZIP 压缩包，或文件已损坏'));
    var count = dv.getUint16(eocd + 10, true);
    var offset = dv.getUint32(eocd + 16, true);
    if (count === 0xffff || offset === 0xffffffff) return Promise.reject(new Error('暂不支持 ZIP64 格式的超大压缩包'));
    var p = offset;
    var tasks = [];
    for (let n = 0; n < count; n++) {
      if (p + 46 > len || dv.getUint32(p, true) !== 0x02014b50) return Promise.reject(new Error('ZIP 目录结构不完整，无法解压'));
      const method = dv.getUint16(p + 10, true);
      const compSize = dv.getUint32(p + 20, true);
      const uncompSize = dv.getUint32(p + 24, true);
      const nameLen = dv.getUint16(p + 28, true);
      const extraLen = dv.getUint16(p + 30, true);
      const commentLen = dv.getUint16(p + 32, true);
      const localOff = dv.getUint32(p + 42, true);
      const rawName = bytes.slice(p + 46, p + 46 + nameLen);
      const name = decodeUtf8(rawName);
      p += 46 + nameLen + extraLen + commentLen;
      if (!name || /\/$/.test(name) || !keepPath(normPath(name))) continue;
      if (uncompSize > MAX_ENTRY_BYTES) return Promise.reject(new Error('压缩包内单个文件过大：' + name));
      if (localOff + 30 > len || dv.getUint32(localOff, true) !== 0x04034b50) continue;
      const lName = dv.getUint16(localOff + 26, true);
      const lExtra = dv.getUint16(localOff + 28, true);
      const dataStart = localOff + 30 + lName + lExtra;
      if (dataStart + compSize > len) continue;
      const comp = bytes.slice(dataStart, dataStart + compSize);
      const mime = 'application/octet-stream';
      if (method === 0) {
        tasks.push(Promise.resolve({ path: name, bytes: comp, size: uncompSize, type: mime }));
      } else if (method === 8) {
        if (typeof DecompressionStream !== 'function') return Promise.reject(new Error('当前浏览器不支持解压 deflate ZIP，请改用多文件上传'));
        const stream = new Blob([comp]).stream().pipeThrough(new DecompressionStream('deflate-raw'));
        tasks.push(new Response(stream).arrayBuffer().then(function (ab) {
          return { path: name, bytes: new Uint8Array(ab), size: ab.byteLength, type: mime };
        }));
      }
    }
    return Promise.all(tasks).then(function (list) {
      if (!list.length) throw new Error('ZIP 压缩包里没有可用的网页文件');
      return list;
    });
  }

  /* ---------- ZIP 导出（store 模式，带 CRC32） ---------- */
  var CRC_TABLE = (function () {
    var t = new Uint32Array(256);
    for (var i = 0; i < 256; i++) {
      var c = i;
      for (var k = 0; k < 8; k++) c = (c & 1) ? (0xedb88320 ^ (c >>> 1)) : (c >>> 1);
      t[i] = c >>> 0;
    }
    return t;
  })();
  function crc32(u8) {
    var c = 0xffffffff;
    for (var i = 0; i < u8.length; i++) c = CRC_TABLE[(c ^ u8[i]) & 0xff] ^ (c >>> 8);
    return (c ^ 0xffffffff) >>> 0;
  }
  function b64ToBytes(b64) {
    var bin = atob(b64);
    var u = new Uint8Array(bin.length);
    for (var i = 0; i < bin.length; i++) u[i] = bin.charCodeAt(i);
    return u;
  }
  function fileBytes(f) {
    if (f.kind === 'text') return new TextEncoder().encode(f.text || '');
    var du = f.dataUrl || '';
    var idx = du.indexOf(',');
    return b64ToBytes(idx >= 0 ? du.slice(idx + 1) : '');
  }
  function buildZipBlob(files) {
    var enc = new TextEncoder();
    var locals = [], centrals = [];
    var offset = 0;
    files.forEach(function (f) {
      var nameB = enc.encode(f.path);
      var data = fileBytes(f);
      var crc = crc32(data);
      var lh = new DataView(new ArrayBuffer(30));
      lh.setUint32(0, 0x04034b50, true);
      lh.setUint16(4, 20, true);
      lh.setUint16(6, 0x0800, true);
      lh.setUint16(8, 0, true);
      lh.setUint32(14, crc, true);
      lh.setUint32(18, data.length, true);
      lh.setUint32(22, data.length, true);
      lh.setUint16(26, nameB.length, true);
      locals.push(new Uint8Array(lh.buffer), nameB, data);

      var ch = new DataView(new ArrayBuffer(46));
      ch.setUint32(0, 0x02014b50, true);
      ch.setUint16(4, 20, true);
      ch.setUint16(6, 20, true);
      ch.setUint16(8, 0x0800, true);
      ch.setUint16(10, 0, true);
      ch.setUint32(16, crc, true);
      ch.setUint32(20, data.length, true);
      ch.setUint32(24, data.length, true);
      ch.setUint16(28, nameB.length, true);
      ch.setUint32(42, offset, true);
      centrals.push(new Uint8Array(ch.buffer), nameB);
      offset += 30 + nameB.length + data.length;
    });
    var cdSize = 0;
    centrals.forEach(function (c) { cdSize += c.length; });
    var eo = new DataView(new ArrayBuffer(22));
    eo.setUint32(0, 0x06054b50, true);
    eo.setUint16(8, files.length, true);
    eo.setUint16(10, files.length, true);
    eo.setUint32(12, cdSize, true);
    eo.setUint32(16, offset, true);
    return new Blob(locals.concat(centrals, [new Uint8Array(eo.buffer)]), { type: 'application/zip' });
  }

  function triggerDownload(blob, filename) {
    var url = URL.createObjectURL(blob);
    var a = document.createElement('a');
    a.href = url;
    a.download = filename || 'project.zip';
    document.body.appendChild(a);
    a.click();
    setTimeout(function () { URL.revokeObjectURL(url); a.remove(); }, 600);
  }

  function downloadZip(rec, title) {
    if (!rec || !rec.files || !rec.files.length) return false;
    var blob = buildZipBlob(rec.files);
    var safe = String(title || rec.name || 'project').replace(/[\\/:*?"<>|\s]+/g, '-').slice(0, 40);
    triggerDownload(blob, safe + '-项目文件.zip');
    return true;
  }

  /* ---------- HTML / CSS 打包与本地资源内联 ---------- */
  function dirnameOf(p) {
    var i = p.lastIndexOf('/');
    return i < 0 ? '' : p.slice(0, i);
  }
  function resolvePath(baseDir, ref) {
    var r = String(ref || '').trim();
    if (!r || /^(data:|blob:|https?:|\/\/|#|javascript:|mailto:|tel:)/i.test(r)) return '';
    try { r = decodeURIComponent(r); } catch (e) {}
    r = r.split('#')[0].split('?')[0].replace(/\\/g, '/');
    if (!r) return '';
    var parts = (baseDir ? baseDir + '/' : '') + r;
    var out = [];
    parts.split('/').forEach(function (seg) {
      if (!seg || seg === '.') return;
      if (seg === '..') { if (out.length) out.pop(); return; }
      out.push(seg);
    });
    return out.join('/');
  }
  function textToDataUrl(text, mime) {
    var bytes = new TextEncoder().encode(text);
    var bin = '';
    for (var i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i]);
    return 'data:' + (mime || 'application/octet-stream') + ';base64,' + btoa(bin);
  }
  function fileAsUrl(f) {
    if (!f) return '';
    if (f.kind === 'data' && f.dataUrl) return f.dataUrl;
    var ext = (f.path.split('.').pop() || '').toLowerCase();
    var mime = { svg: 'image/svg+xml', png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', gif: 'image/gif', webp: 'image/webp' }[ext] || 'application/octet-stream';
    return textToDataUrl(f.text || '', mime);
  }

  function buildSrcdoc(rec, opts) {
    opts = opts || {};
    if (!rec || !Array.isArray(rec.files) || !rec.files.length) return '<!doctype html><html lang="zh-CN"><body style="font-family:sans-serif;padding:24px;color:#334">没有找到项目文件。</body></html>';
    var map = {}, lowerMap = {};
    rec.files.forEach(function (f) { map[f.path] = f; lowerMap[f.path.toLowerCase()] = f; });
    function findFile(baseDir, ref) {
      var p = resolvePath(baseDir, ref);
      if (!p) return null;
      return map[p] || lowerMap[p.toLowerCase()] || null;
    }
    function cssUrls(cssText, baseDir) {
      return String(cssText || '').replace(/url\(\s*(['"]?)([^'")]+)\1\s*\)/gi, function (whole, q, url) {
        var u = String(url).trim();
        if (/^(data:|blob:|https?:|\/\/|#)/i.test(u)) return whole;
        var f = findFile(baseDir, u);
        return f ? 'url("' + fileAsUrl(f) + '")' : whole;
      });
    }

    var entryPath = opts.entry && map[opts.entry] ? opts.entry : (map[rec.entry] ? rec.entry : (pickEntry(rec.files) || rec.files[0].path));
    var entryFile = map[entryPath] || rec.files[0];
    var baseDir = dirnameOf(entryPath);
    var html = entryFile.kind === 'text' ? String(entryFile.text || '') : '';
    if (!/<html[\s>]/i.test(html)) html = '<!doctype html><html lang="zh-CN"><head><meta charset="utf-8"></head><body>\n' + html + '\n</body></html>';

    /* 1. 外链本地样式表 → <style> */
    html = html.replace(/<link\b[^>]*>/gi, function (tag) {
      if (!/rel\s*=\s*["']?[^"'>]*stylesheet/i.test(tag)) return tag;
      var hm = tag.match(/href\s*=\s*("([^"]*)"|'([^']*)'|([^\s>]+))/i);
      if (!hm) return tag;
      var href = hm[2] != null ? hm[2] : (hm[3] != null ? hm[3] : hm[4]);
      var f = findFile(baseDir, href);
      if (!f) return tag;
      var cssPath = f.path;
      var cssText = f.kind === 'text' ? f.text : '';
      return '<style data-ls-inlined="' + cssPath.replace(/"/g, '') + '">' + cssUrls(cssText, dirnameOf(cssPath)).replace(/<\/style/gi, '<\\/style') + '</style>';
    });

    /* 1b. HTML 内嵌 <style> 中的本地 url() 也一并内联 */
    html = html.replace(/<style\b[^>]*>([\s\S]*?)<\/style>/gi, function (whole, inner) {
      return whole.replace(inner, cssUrls(inner, baseDir).replace(/<\/style/gi, '<\\/style'));
    });

    /* 2. 外链本地脚本 → 内联 <script>（保留 type 等非资源属性） */
    html = html.replace(/<script\b[^>]*\bsrc\s*=\s*(?:"[^"]*"|'[^']*'|[^\s>]+)[^>]*>\s*<\/script>/gi, function (tag) {
      var sm = tag.match(/\bsrc\s*=\s*("([^"]*)"|'([^']*)'|([^\s>]+))/i);
      if (!sm) return tag;
      var src = sm[2] != null ? sm[2] : (sm[3] != null ? sm[3] : sm[4]);
      var f = findFile(baseDir, src);
      if (!f) return tag;
      var openTag = tag.slice(0, tag.indexOf('>') + 1);
      var cleanOpen = openTag.replace(/\s+src\s*=\s*(?:"[^"]*"|'[^']*'|[^\s>]+)/i, '')
        .replace(/\s+(integrity|crossorigin)\s*=\s*(?:"[^"]*"|'[^']*'|[^\s>]+)/gi, '');
      var code = f.kind === 'text' ? f.text : '';
      return cleanOpen + code.replace(/<\/script/gi, '<\\/script') + '</script>';
    });

    /* 3. 图片 / 音视频 / poster / srcset / 内联 style 资源替换为 data URL */
    html = html.replace(/\b(src|poster)\s*=\s*("([^"]*)"|'([^']*)')/gi, function (whole, attr, quoted, dq, sq) {
      if (String(attr).toLowerCase() === 'src' && /^(https?:|\/\/)/i.test(dq != null ? dq : sq)) return whole;
      var u = dq != null ? dq : sq;
      /* script 标签的 src 已处理过；这里跳过带 src 的 script 行内外链由 CSP 拦截 */
      var f = findFile(baseDir, u);
      if (!f || f.path.toLowerCase() === entryPath.toLowerCase() || /\.(html?|m?js|css)$/i.test(f.path)) return whole;
      return attr + '="' + fileAsUrl(f) + '"';
    });
    html = html.replace(/\bsrcset\s*=\s*"([^"]*)"/gi, function (whole, val) {
      var out = val.split(',').map(function (part) {
        var bits = part.trim().split(/\s+/);
        if (!bits[0]) return '';
        var f = findFile(baseDir, bits[0]);
        if (f) bits[0] = fileAsUrl(f);
        return bits.join(' ');
      }).filter(Boolean).join(', ');
      return 'srcset="' + out + '"';
    });
    html = html.replace(/\bstyle\s*=\s*"([^"]*)"/gi, function (whole, s) {
      return 'style="' + cssUrls(s, baseDir).replace(/"/g, '&quot;') + '"';
    });

    /* 4. 注入 CSP 与错误回传桥（sandbox iframe 无同源权限，外链脚本默认拦截） */
    var csp = "default-src 'none'; img-src data: blob:; media-src data: blob:; font-src data: blob:; style-src 'unsafe-inline'; script-src 'unsafe-inline'; connect-src 'none'; form-action 'none'";
    var meta = '<meta http-equiv="Content-Security-Policy" content="' + csp + '">';
    var bridge = '<script>(function(){window.addEventListener("error",function(e){try{parent.postMessage({source:"ls-proj-file",type:"error",text:String((e.error&&e.error.message)||e.message||"运行出错")},"*");}catch(x){}});})();</script>';
    if (/<head[^>]*>/i.test(html)) {
      html = html.replace(/<head[^>]*>/i, function (h) { return h + meta + bridge; });
      if (!/name\s*=\s*["']viewport["']/i.test(html)) html = html.replace(/<head[^>]*>/i, function (h) { return h + '<meta name="viewport" content="width=device-width,initial-scale=1">'; });
    } else {
      html = html.replace(/<html[^>]*>/i, function (h) { return h + '<head>' + meta + bridge + '</head>'; });
    }
    return html;
  }

  /* ---------- 文件树 / 摘要辅助 ---------- */
  function metaOf(rec) {
    if (!rec) return null;
    return {
      id: rec.id,
      name: String(rec.name || '').slice(0, 60),
      entry: rec.entry,
      count: rec.files ? rec.files.length : 0,
      size: rec.totalSize || 0,
      at: rec.updatedAt || rec.createdAt || ''
    };
  }

  function formatSize(bytes) {
    var n = Number(bytes) || 0;
    if (n < 1024) return n + ' B';
    if (n < 1048576) return (n / 1024).toFixed(1) + ' KB';
    return (n / 1048576).toFixed(2) + ' MB';
  }

  /* 把上传包里的入口 HTML 与相邻 JS/CSS 提取为可查看的 code 摘要（仅用于档案页源码标签） */
  function codePreview(rec) {
    if (!rec || !rec.files) return null;
    var entry = rec.entry;
    var f = rec.files.filter(function (x) { return x.path === entry; })[0];
    var html = f && f.kind === 'text' ? String(f.text || '').slice(0, 18000) : '';
    return html ? { html: html, css: '', js: '' } : null;
  }

  /* ---------- 示例项目包（供用户一键体验） ---------- */
  function createSample() {
    var svg = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 120 120"><defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#4fd8ff"/><stop offset="1" stop-color="#9a7bff"/></linearGradient></defs><circle cx="60" cy="60" r="48" fill="url(#g)" opacity=".9"/><circle cx="60" cy="60" r="22" fill="#0b1324"/></svg>';
    var entries = [
      { path: 'index.html', text: '<!doctype html>\n<html lang="zh-CN">\n<head>\n<meta charset="utf-8">\n<title>我的光影节拍器</title>\n<link rel="stylesheet" href="css/style.css">\n</head>\n<body>\n<main class="app">\n  <img class="logo" src="assets/logo.svg" alt="节拍器图标" width="72" height="72">\n  <p class="tag">上传文件包实时运行示例</p>\n  <h1>光影节拍器</h1>\n  <p id="tip">点击按钮切换氛围，灯光颜色与节拍速度会一起变化。</p>\n  <div class="orb" id="orb"></div>\n  <div class="btns">\n    <button id="pulse" type="button">敲击节拍 <b id="num">0</b></button>\n    <button id="color" type="button">换一种氛围</button>\n  </div>\n</main>\n<script src="js/app.js"></script>\n</body>\n</html>\n' },
      { path: 'css/style.css', text: '*{box-sizing:border-box}body{margin:0;min-height:100vh;display:grid;place-items:center;background:radial-gradient(circle at 30% 20%,#1b2a4d,#070d1c 70%);color:#eaf4ff;font-family:system-ui,"Microsoft YaHei",sans-serif}.app{width:min(440px,92vw);padding:28px;border-radius:24px;background:rgba(255,255,255,.06);border:1px solid rgba(255,255,255,.14);text-align:center;backdrop-filter:blur(12px)}.logo{filter:drop-shadow(0 8px 24px rgba(79,216,255,.4))}.tag{font-size:12px;letter-spacing:2px;color:#4fd8ff}h1{margin:6px 0 10px;font-size:30px}#tip{font-size:13px;color:#a9bbd8;line-height:1.7}.orb{width:86px;height:86px;margin:22px auto;border-radius:50%;background:#4fd8ff;box-shadow:0 0 40px #4fd8ff88;transition:transform .12s}.orb.hit{transform:scale(1.18)}.btns{display:flex;gap:10px;justify-content:center;flex-wrap:wrap}button{border:0;border-radius:12px;padding:11px 16px;font-weight:600;cursor:pointer;background:#4fd8ff;color:#061222}#color{background:rgba(255,255,255,.14);color:#eaf4ff}\n' },
      { path: 'js/app.js', text: '(function(){var n=0,idx=0,colors=["#4fd8ff","#9a7bff","#3fe0c8","#ff7aa2"];var orb=document.getElementById("orb");var num=document.getElementById("num");document.getElementById("pulse").addEventListener("click",function(){n++;num.textContent=String(n);orb.classList.add("hit");setTimeout(function(){orb.classList.remove("hit");},130);});document.getElementById("color").addEventListener("click",function(){idx=(idx+1)%colors.length;var c=colors[idx];orb.style.background=c;orb.style.boxShadow="0 0 40px "+c;});})();\n' },
      { path: 'assets/logo.svg', text: svg }
    ];
    return buildRecord(entries, { name: '光影节拍器示例' }).then(savePackage);
  }

  /* ---------- 独立大屏预览弹窗 ---------- */
  var activeModalRec = null;
  var modalTitle = '';
  function ensureModal() {
    var d = document.getElementById('projFileDialog');
    if (d) return d;
    d = document.createElement('dialog');
    d.id = 'projFileDialog';
    d.className = 'wlab-dialog';
    d.setAttribute('aria-labelledby', 'pfModalTitle');
    d.innerHTML =
      '<div class="wlab-head">' +
        '<div class="wlab-head-txt"><h2 id="pfModalTitle">项目在线预览</h2><p id="pfModalSub">上传文件包 · 安全沙箱实时运行</p></div>' +
        '<div class="wlab-tools">' +
          '<div class="wlab-dev" role="group" aria-label="预览宽度">' +
            '<button type="button" class="btn-sm is-on" data-pf-dev="desktop" aria-pressed="true">桌面</button>' +
            '<button type="button" class="btn-sm" data-pf-dev="phone" aria-pressed="false">手机</button>' +
          '</div>' +
          '<button type="button" class="btn-sm" id="pfModalReload">重新运行</button>' +
          '<button type="button" class="btn-sm" id="pfModalDl">下载 ZIP</button>' +
          '<button type="button" class="btn-sm" id="pfModalClose">关闭 Esc</button>' +
        '</div>' +
      '</div>' +
      '<div class="wlab-stage" id="pfModalStage"><iframe id="pfModalFrame" title="上传项目在线预览" sandbox="allow-scripts" referrerpolicy="no-referrer"></iframe></div>';
    document.body.appendChild(d);
    d.querySelector('#pfModalClose').addEventListener('click', function () { d.close(); });
    d.querySelector('#pfModalReload').addEventListener('click', function () { runModal(); });
    d.querySelector('#pfModalDl').addEventListener('click', function () { if (activeModalRec) downloadZip(activeModalRec, modalTitle); });
    Array.prototype.forEach.call(d.querySelectorAll('[data-pf-dev]'), function (b) {
      b.addEventListener('click', function () {
        var phone = b.getAttribute('data-pf-dev') === 'phone';
        d.querySelector('#pfModalStage').classList.toggle('is-phone', phone);
        Array.prototype.forEach.call(d.querySelectorAll('[data-pf-dev]'), function (x) {
          var on = (x.getAttribute('data-pf-dev') === 'phone') === phone;
          x.classList.toggle('is-on', on);
          x.setAttribute('aria-pressed', on ? 'true' : 'false');
        });
      });
    });
    d.addEventListener('close', function () {
      var f = document.getElementById('pfModalFrame');
      if (f) f.srcdoc = '';
    });
    return d;
  }
  function runModal(entryOverride) {
    if (!activeModalRec) return;
    var f = document.getElementById('pfModalFrame');
    if (f) f.srcdoc = buildSrcdoc(activeModalRec, entryOverride ? { entry: entryOverride } : {});
  }
  function openModal(title, rec) {
    activeModalRec = rec;
    modalTitle = title || (rec && rec.name) || '项目预览';
    var d = ensureModal();
    document.getElementById('pfModalTitle').textContent = modalTitle;
    document.getElementById('pfModalSub').textContent = rec ? ('入口 ' + rec.entry + ' · 共 ' + rec.files.length + ' 个文件 · 本地安全沙箱运行') : '上传文件包 · 安全沙箱实时运行';
    document.querySelectorAll('dialog[open]').forEach(function (other) { if (other !== d) { try { other.close(); } catch (e) {} } });
    runModal();
    if (!d.open) { try { d.showModal(); } catch (e) { d.setAttribute('open', ''); } }
    return d;
  }

  window.LSProjectFiles = {
    DB_NAME: DB_NAME,
    MAX_FILES: MAX_FILES,
    MAX_BYTES: MAX_BYTES,
    MAX_ZIP_BYTES: MAX_ZIP_BYTES,
    savePackage: savePackage,
    getPackage: getPackage,
    deletePackage: deletePackage,
    ingestFileList: ingestFileList,
    rescuePackage: rescuePackage,
    readDataTransfer: readDataTransfer,
    unzip: unzip,
    buildZipBlob: buildZipBlob,
    downloadZip: downloadZip,
    buildSrcdoc: buildSrcdoc,
    metaOf: metaOf,
    formatSize: formatSize,
    codePreview: codePreview,
    pickEntry: pickEntry,
    createSample: createSample,
    openModal: openModal,
    runModal: runModal
  };
})();
