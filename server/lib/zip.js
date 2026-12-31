/* =========================================================
   ZIP 解压与上传条目规范化（零第三方依赖，仅用 node:zlib）
   ---------------------------------------------------------
   · 支持 store(0) / deflate(8)，支持 UTF-8 文件名与 ZIP64 扩展字段
   · 防 ZIP 炸弹：预检中央目录声明总量 + 单条 maxOutputLength + 累加校验
   · 防路径穿越：拒绝 .. / 盘符 / 绝对路径，隐藏文件与依赖目录直接跳过
   · 自动剥掉外层目录（如 my-app/dist/ → 根），并从 dist/ 等入口目录归位
   · createZip：把作品文件重新打回 ZIP（下载作品源码 / 托管项目时使用）
   ========================================================= */
'use strict';
const zlib = require('node:zlib');
const { SKIP_DIRS, SKIP_FILES, isAllowedExt, extOf } = require('./mime');

class UploadError extends Error {
  constructor(message, status, code) {
    super(message);
    this.status = status || 400;
    this.code = code || 'BAD_UPLOAD';
  }
}

const EOCD_SIG = 0x06054b50;
const CEN_SIG = 0x02014b50;
const LOC_SIG = 0x04034b50;
const UTF8_FLAG = 0x0800;
const ENCRYPTED_FLAG = 0x0001;

function decodeName(buf, flags) {
  if (flags & UTF8_FLAG) return buf.toString('utf8');
  /* 没有 UTF-8 标记时优先按 UTF-8 严格解码（现代打包工具多数直接写 UTF-8），失败再退回 latin1 */
  try {
    const dec = new TextDecoder('utf-8', { fatal: true });
    return dec.decode(buf);
  } catch (e) {
    return buf.toString('latin1');
  }
}

/* 基础路径净化：统一斜杠、去空段与 ./，拒绝 .. 与盘符；返回 '' 表示不安全/应忽略 */
function safeRelPath(raw) {
  let p = String(raw == null ? '' : raw).replace(/\\/g, '/').replace(/[\u0000-\u001f\u007f]/g, '');
  p = p.replace(/^[a-zA-Z]:/, '');
  const parts = [];
  const segs = p.split('/');
  for (let i = 0; i < segs.length; i++) {
    const s = segs[i];
    if (!s || s === '.') continue;
    if (s === '..') return '';
    parts.push(s);
  }
  return parts.join('/');
}

/* 解析 ZIP 中央目录并返回条目描述（尚未解压） */
function listZipEntries(buf) {
  if (!Buffer.isBuffer(buf) || buf.length < 22) throw new UploadError('ZIP 文件为空或已损坏', 400, 'ZIP_BAD');
  if (buf.readUInt32LE(0) !== LOC_SIG) throw new UploadError('不是有效的 ZIP 压缩包（缺少文件头）', 400, 'ZIP_BAD');
  const min = Math.max(0, buf.length - 65557);
  let eocd = -1;
  for (let i = buf.length - 22; i >= min; i--) {
    if (buf.readUInt32LE(i) === EOCD_SIG) { eocd = i; break; }
  }
  if (eocd < 0) throw new UploadError('ZIP 缺少中央目录，压缩包可能未完整上传', 400, 'ZIP_BAD');
  let total = buf.readUInt16LE(eocd + 10);
  let cdSize = buf.readUInt32LE(eocd + 12);
  let cdOff = buf.readUInt32LE(eocd + 16);
  if (total === 0xffff || cdSize === 0xffffffff || cdOff === 0xffffffff) {
    /* ZIP64 EOCD locator 紧邻 EOCD 前 20 字节 */
    const loc = eocd - 20;
    if (loc >= 0 && buf.readUInt32LE(loc) === 0x07064b50) {
      const z64 = Number(buf.readBigUInt64LE(loc + 8));
      if (z64 >= 0 && z64 + 56 <= buf.length && buf.readUInt32LE(z64) === 0x06064b50) {
        total = Number(buf.readBigUInt64LE(z64 + 32));
        cdSize = Number(buf.readBigUInt64LE(z64 + 40));
        cdOff = Number(buf.readBigUInt64LE(z64 + 48));
      }
    }
  }
  if (!cdOff || cdOff + cdSize > buf.length || total <= 0) throw new UploadError('ZIP 目录结构无效', 400, 'ZIP_BAD');

  const entries = [];
  let p = cdOff;
  for (let n = 0; n < total; n++) {
    if (p + 46 > buf.length || buf.readUInt32LE(p) !== CEN_SIG) throw new UploadError('ZIP 中央目录损坏', 400, 'ZIP_BAD');
    const flags = buf.readUInt16LE(p + 8);
    const method = buf.readUInt16LE(p + 10);
    const crc = buf.readUInt32LE(p + 16);
    let compSize = buf.readUInt32LE(p + 20);
    let uncompSize = buf.readUInt32LE(p + 24);
    const nameLen = buf.readUInt16LE(p + 28);
    const extraLen = buf.readUInt16LE(p + 30);
    const cmtLen = buf.readUInt16LE(p + 32);
    let locOff = buf.readUInt32LE(p + 42);
    if (p + 46 + nameLen + extraLen + cmtLen > buf.length) throw new UploadError('ZIP 中央目录损坏', 400, 'ZIP_BAD');
    const nameBuf = buf.subarray(p + 46, p + 46 + nameLen);
    const extra = buf.subarray(p + 46 + nameLen, p + 46 + nameLen + extraLen);
    /* ZIP64 扩展字段 0x0001 */
    if (uncompSize === 0xffffffff || compSize === 0xffffffff || locOff === 0xffffffff) {
      let q = 0;
      while (q + 4 <= extra.length) {
        const hid = extra.readUInt16LE(q);
        const hsz = extra.readUInt16LE(q + 2);
        if (hid === 0x0001) {
          let r = q + 4;
          const end = Math.min(q + 4 + hsz, extra.length);
          if (uncompSize === 0xffffffff && r + 8 <= end) { uncompSize = Number(extra.readBigUInt64LE(r)); r += 8; }
          if (compSize === 0xffffffff && r + 8 <= end) { compSize = Number(extra.readBigUInt64LE(r)); r += 8; }
          if (locOff === 0xffffffff && r + 8 <= end) { locOff = Number(extra.readBigUInt64LE(r)); r += 8; }
          break;
        }
        q += 4 + hsz;
      }
    }
    entries.push({
      name: decodeName(nameBuf, flags),
      flags, method, crc, compSize, uncompSize, locOff,
      isDir: /\/$/.test(decodeName(nameBuf, flags))
    });
    p += 46 + nameLen + extraLen + cmtLen;
  }
  return entries;
}

/* 从本地文件头读出数据区并解压单条 */
function extractEntry(buf, ent, maxEntryBytes) {
  const lo = ent.locOff;
  if (lo + 30 > buf.length || buf.readUInt32LE(lo) !== LOC_SIG) throw new UploadError('ZIP 本地文件头损坏：' + ent.name, 400, 'ZIP_BAD');
  const nLen = buf.readUInt16LE(lo + 26);
  const eLen = buf.readUInt16LE(lo + 28);
  const start = lo + 30 + nLen + eLen;
  const end = start + ent.compSize;
  if (start < 0 || end > buf.length) throw new UploadError('ZIP 数据区越界：' + ent.name, 400, 'ZIP_BAD');
  if (ent.uncompSize > maxEntryBytes) throw new UploadError('压缩包内单个文件过大（上限 ' + Math.round(maxEntryBytes / 1048576) + 'MB）：' + ent.name, 413, 'ENTRY_TOO_LARGE');
  const slice = buf.subarray(start, end);
  let out;
  if (ent.method === 0) {
    if (slice.length !== ent.uncompSize) {
      if (slice.length > maxEntryBytes) throw new UploadError('文件过大：' + ent.name, 413, 'ENTRY_TOO_LARGE');
    }
    out = Buffer.from(slice);
  } else if (ent.method === 8) {
    try {
      out = zlib.inflateRawSync(slice, { maxOutputLength: Math.max(1, Math.min(maxEntryBytes, ent.uncompSize + 1024)) });
    } catch (e) {
      if (e && (e.code === 'ERR_BUFFER_TOO_LARGE' || /larger than/i.test(String(e.message)))) {
        throw new UploadError('压缩包内单个文件解压后过大：' + ent.name, 413, 'ENTRY_TOO_LARGE');
      }
      throw new UploadError('ZIP 解压失败（文件可能损坏）：' + ent.name, 400, 'ZIP_BAD');
    }
  } else {
    throw new UploadError('不支持的 ZIP 压缩算法（仅支持标准/快速压缩）：' + ent.name, 400, 'ZIP_METHOD');
  }
  if (out.length > maxEntryBytes) throw new UploadError('压缩包内单个文件过大：' + ent.name, 413, 'ENTRY_TOO_LARGE');
  if (typeof zlib.crc32 === 'function' && ent.crc) {
    const got = zlib.crc32(out) >>> 0;
    if (got !== (ent.crc >>> 0)) throw new UploadError('ZIP 校验失败（文件已损坏）：' + ent.name, 400, 'ZIP_CRC');
  }
  return out;
}

/* 路径是否应直接忽略（依赖目录 / 隐藏文件 / 锁文件 / 系统垃圾 / 非白名单扩展名） */
function shouldSkipPath(rawPath) {
  const clean = safeRelPath(rawPath);
  if (!clean) return true;
  const segs = clean.split('/');
  for (let i = 0; i < segs.length - 1; i++) {
    const s = segs[i];
    if (SKIP_DIRS.has(s) || s.startsWith('.')) return true;
  }
  const base = segs[segs.length - 1];
  if (!base || SKIP_FILES.has(base) || base.startsWith('.')) return true;
  if (/\.map$/i.test(base)) return true;
  return false;
}

/* 读取 ZIP → 原始条目（仅解压可能保留的文件，预检炸弹） */
function readZip(buf, opts) {
  opts = opts || {};
  const maxTotalBytes = opts.maxTotalBytes || 300 * 1048576;
  const maxEntryBytes = opts.maxEntryBytes || 50 * 1048576;
  const maxEntries = opts.maxEntries || 5000;
  const entries = listZipEntries(buf);
  if (entries.length > maxEntries) throw new UploadError('压缩包内条目过多（上限 ' + maxEntries + ' 个）', 413, 'TOO_MANY_FILES');
  let declared = 0;
  for (let i = 0; i < entries.length; i++) {
    const e = entries[i];
    if (e.flags & ENCRYPTED_FLAG) throw new UploadError('不支持加密的 ZIP 压缩包，请去掉密码后重试', 400, 'ZIP_ENCRYPTED');
    if (e.isDir || shouldSkipPath(e.name)) continue;
    declared += e.uncompSize;
    if (declared > maxTotalBytes * 2 + 2097152) {
      throw new UploadError('ZIP 解压后体积过大（上限约 ' + Math.round(maxTotalBytes / 1048576) + 'MB），请只压缩构建产物 dist 目录', 413, 'TOO_LARGE');
    }
  }
  const out = [];
  let total = 0, skippedExt = 0, skippedOther = 0;
  for (let i = 0; i < entries.length; i++) {
    const e = entries[i];
    if (e.isDir) continue;
    if (shouldSkipPath(e.name)) { skippedOther++; continue; }
    if (!isAllowedExt(e.name)) { skippedExt++; continue; }
    const data = extractEntry(buf, e, maxEntryBytes);
    total += data.length;
    if (total > maxTotalBytes) throw new UploadError('ZIP 解压后总体积超过上限（' + Math.round(maxTotalBytes / 1048576) + 'MB）', 413, 'TOO_LARGE');
    out.push({ path: e.name, buffer: data });
  }
  return { entries: out, totalDeclared: declared, skippedExt, skippedOther };
}

function dirnameOf(p) {
  const i = p.lastIndexOf('/');
  return i < 0 ? '' : p.slice(0, i);
}

/* 规范化条目：路径净化 → 过滤 → 剥外层目录 → 归位入口目录 → 选入口 HTML */
function normalizeEntries(rawEntries, opts) {
  opts = opts || {};
  const maxFiles = opts.maxFiles || 3000;
  const maxTotalBytes = opts.maxTotalBytes || 300 * 1048576;
  const maxEntryBytes = opts.maxEntryBytes || 50 * 1048576;
  if (!Array.isArray(rawEntries) || !rawEntries.length) throw new UploadError('没有可上传的文件', 400, 'EMPTY');

  const files = [];
  let skippedExt = 0, skippedOther = 0;
  for (let i = 0; i < rawEntries.length; i++) {
    const item = rawEntries[i];
    if (!item || !Buffer.isBuffer(item.buffer)) continue;
    const rawPath = String(item.path || '');
    if (rawPath.endsWith('/')) continue;
    let clean = safeRelPath(rawPath);
    if (!clean) { skippedOther++; continue; }
    if (shouldSkipPath(clean)) { skippedOther++; continue; }
    if (!isAllowedExt(clean)) { skippedExt++; continue; }
    if (item.buffer.length > maxEntryBytes) {
      throw new UploadError('单个文件过大（上限 ' + Math.round(maxEntryBytes / 1048576) + 'MB）：' + clean, 413, 'ENTRY_TOO_LARGE');
    }
    files.push({ path: clean, buffer: item.buffer, size: item.buffer.length });
  }
  if (!files.length) throw new UploadError('没有找到可托管的网页文件（需要 HTML 入口，以及 CSS/JS/图片等）', 400, 'EMPTY');

  /* 1) 剥掉所有文件共有的外层目录：如 dist/index.html + dist/assets/a.js → index.html + assets/a.js */
  for (let guard = 0; guard < 8; guard++) {
    if (files.some((f) => f.path.indexOf('/') < 0)) break;
    const first = files[0].path.slice(0, files[0].path.indexOf('/'));
    if (files.every((f) => f.path.startsWith(first + '/'))) {
      files.forEach((f) => { f.path = f.path.slice(first.length + 1); });
    } else break;
  }

  /* 2) 选入口 HTML：优先根目录 index.html → 根目录其他 html → 找 dist/build 等目录里的 index.html */
  function pickEntry(list) {
    const atRoot = list.filter((f) => f.path.indexOf('/') < 0 && /\.html?$/i.test(f.path));
    const idx = atRoot.find((f) => /^index\.html?$/i.test(f.path));
    if (idx) return idx;
    if (atRoot.length) return atRoot.sort((a, b) => a.path.localeCompare(b.path))[0];
    const deepIdx = list.filter((f) => /(^|\/)index\.html?$/i.test(f.path)).sort((a, b) => a.path.split('/').length - b.path.split('/').length || a.path.localeCompare(b.path));
    if (deepIdx.length) return deepIdx[0];
    const anyHtml = list.filter((f) => /\.html?$/i.test(f.path)).sort((a, b) => a.path.split('/').length - b.path.split('/').length || a.path.localeCompare(b.path));
    return anyHtml[0] || null;
  }
  let entryFile = pickEntry(files);
  if (!entryFile) throw new UploadError('压缩包/文件夹里没有 .html 入口文件（如 index.html）', 400, 'NO_ENTRY');
  const entryDir = dirnameOf(entryFile.path);
  if (entryDir) {
    /* 把入口所在目录当作站点根，丢掉目录外的无关文件（如仓库里的源码、README、package.json） */
    const prefix = entryDir + '/';
    const kept = [];
    files.forEach((f) => {
      if (f.path.startsWith(prefix)) { f.path = f.path.slice(prefix.length); kept.push(f); }
    });
    files.length = 0;
    Array.prototype.push.apply(files, kept);
  }

  /* 重新按相对路径去重（后出现的覆盖先出现的） */
  const map = new Map();
  files.forEach((f) => {
    if (!f.path || f.path.indexOf('..') >= 0) return;
    map.set(f.path, f);
  });
  const finalFiles = Array.from(map.values());
  if (!finalFiles.length) throw new UploadError('没有可托管的有效文件', 400, 'EMPTY');
  if (finalFiles.length > maxFiles) throw new UploadError('文件数量超过上限（最多 ' + maxFiles + ' 个，当前 ' + finalFiles.length + ' 个）', 413, 'TOO_MANY_FILES');

  let totalSize = 0;
  for (let i = 0; i < finalFiles.length; i++) totalSize += finalFiles[i].size;
  if (totalSize > maxTotalBytes) throw new UploadError('项目总体积超过上限（' + Math.round(maxTotalBytes / 1048576) + 'MB）', 413, 'TOO_LARGE');

  /* 入口文件：优先根 index.html；否则用上一步选出的文件名（已被剥成根目录下 basename） */
  let entry = 'index.html';
  if (!map.has('index.html')) {
    const rootHtml = finalFiles.filter((f) => f.path.indexOf('/') < 0 && /\.html?$/i.test(f.path)).sort((a, b) => a.path.localeCompare(b.path));
    if (rootHtml.length) {
      const idx = rootHtml.find((f) => /^index\.htm?$/i.test(f.path)) || rootHtml[0];
      entry = idx.path;
    } else {
      entry = finalFiles[0].path;
    }
  }
  const htmlFiles = finalFiles.filter((f) => /\.html?$/i.test(f.path)).map((f) => f.path).sort();
  return {
    files: finalFiles,
    entry,
    htmlFiles,
    totalSize,
    skippedExt,
    skippedOther
  };
}

/* ---------- 创建 ZIP（供作品下载使用） ----------
   · 仅用 node:zlib，无需第三方依赖；UTF-8 文件名（通用标志位 0x0800）
   · 能压缩的条目用 deflate（method 8），否则 store（method 0）
   · 结构 / 校验与上方解析器兼容：下载产物可被 readZip/listZipEntries 原样读回 */
const CRC_TABLE = (() => {
  const t = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = (c & 1) ? (0xedb88320 ^ (c >>> 1)) : (c >>> 1);
    t[n] = c >>> 0;
  }
  return t;
})();
function crc32(buf) {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) c = CRC_TABLE[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}
function dosDateTime(d) {
  const dt = d instanceof Date ? d : new Date();
  const year = Math.max(1980, dt.getFullYear());
  const time = ((dt.getHours() & 31) << 11) | ((dt.getMinutes() & 63) << 5) | ((Math.floor(dt.getSeconds() / 2)) & 31);
  const date = (((year - 1980) & 127) << 9) | (((dt.getMonth() + 1) & 15) << 5) | (dt.getDate() & 31);
  return { time, date };
}

/* entries: [{ path, buffer|string }] → 完整 ZIP Buffer */
function createZip(entries, opts) {
  opts = opts || {};
  const list = Array.isArray(entries) ? entries : [];
  if (!list.length) throw new UploadError('没有可打包的文件', 400, 'EMPTY_ZIP');
  const when = dosDateTime(opts.date || new Date());
  const locals = [];
  const centrals = [];
  let offset = 0;
  const seen = new Set();
  for (let i = 0; i < list.length; i++) {
    const raw = list[i] || {};
    const name = safeRelPath(raw.path || raw.name || '');
    if (!name || seen.has(name)) continue;
    seen.add(name);
    let data = raw.buffer != null ? raw.buffer : (raw.data != null ? raw.data : '');
    if (!Buffer.isBuffer(data)) data = Buffer.from(String(data), 'utf8');
    const nameBuf = Buffer.from(name, 'utf8');
    const crc = crc32(data);
    let method = 0;
    let body = data;
    if (data.length > 24) {
      try {
        const packed = zlib.deflateRawSync(data, { level: 6 });
        if (packed.length < data.length) { method = 8; body = packed; }
      } catch (e) { method = 0; body = data; }
    }
    if (data.length > 0xffffff00 || body.length > 0xffffff00) throw new UploadError('打包文件过大：' + name, 413, 'ZIP_TOO_LARGE');
    const flags = UTF8_FLAG;
    const local = Buffer.alloc(30);
    local.writeUInt32LE(LOC_SIG, 0);
    local.writeUInt16LE(20, 4);
    local.writeUInt16LE(flags, 6);
    local.writeUInt16LE(method, 8);
    local.writeUInt16LE(when.time, 10);
    local.writeUInt16LE(when.date, 12);
    local.writeUInt32LE(crc, 14);
    local.writeUInt32LE(body.length, 18);
    local.writeUInt32LE(data.length, 22);
    local.writeUInt16LE(nameBuf.length, 26);
    local.writeUInt16LE(0, 28);
    locals.push(local, nameBuf, body);

    const cen = Buffer.alloc(46);
    cen.writeUInt32LE(CEN_SIG, 0);
    cen.writeUInt16LE(20, 4);
    cen.writeUInt16LE(20, 6);
    cen.writeUInt16LE(flags, 8);
    cen.writeUInt16LE(method, 10);
    cen.writeUInt16LE(when.time, 12);
    cen.writeUInt16LE(when.date, 14);
    cen.writeUInt32LE(crc, 16);
    cen.writeUInt32LE(body.length, 20);
    cen.writeUInt32LE(data.length, 24);
    cen.writeUInt16LE(nameBuf.length, 28);
    cen.writeUInt16LE(0, 30);
    cen.writeUInt16LE(0, 32);
    cen.writeUInt16LE(0, 34);
    cen.writeUInt16LE(0, 36);
    cen.writeUInt32LE(0, 38);
    cen.writeUInt32LE(offset, 42);
    centrals.push(cen, nameBuf);
    offset += local.length + nameBuf.length + body.length;
  }
  if (!centrals.length) throw new UploadError('没有可打包的文件', 400, 'EMPTY_ZIP');
  if (centrals.length / 2 > 65535) throw new UploadError('文件数量过多，无法打包', 413, 'ZIP_TOO_LARGE');
  const cd = Buffer.concat(centrals);
  const eocd = Buffer.alloc(22);
  eocd.writeUInt32LE(EOCD_SIG, 0);
  eocd.writeUInt16LE(0, 4);
  eocd.writeUInt16LE(0, 6);
  eocd.writeUInt16LE(centrals.length / 2, 8);
  eocd.writeUInt16LE(centrals.length / 2, 10);
  eocd.writeUInt32LE(cd.length, 12);
  eocd.writeUInt32LE(offset, 16);
  eocd.writeUInt16LE(0, 20);
  return Buffer.concat([...locals, cd, eocd]);
}

module.exports = { UploadError, safeRelPath, shouldSkipPath, readZip, normalizeEntries, listZipEntries, extOf, createZip, crc32 };
