#!/usr/bin/env node
/* =========================================================
   LinkSeep Cloud · 路线 B 托管服务（零第三方依赖，Node 18+）
   ---------------------------------------------------------
   一个进程同时提供：
     1. 主站静态页面（SITE_ROOT，默认仓库根目录）
     2. /api/health           健康检查与限额信息
     3. /api/projects         上传构建产物（ZIP 或 dist 多文件 FormData），服务端解压校验后托管
     4. /api/projects/:id     查询 / 删除托管项目
     5. /api/works            云端发布作品元数据（让所有访客都能看到并在线打开 Demo）
     6. /p/<id>/...           托管项目预览（CORS、SPA 回退、正确 MIME；可配独立预览域名）
   两种预览访问模式：
     · 路径模式（默认）：http://<站点>/p/<id>/
     · 独立预览子域名：设置 PREVIEW_ROOT_DOMAIN=preview.example.com +
       PREVIEW_BASE_URL=https://{id}.preview.example.com（通配子域指向本服务，
       项目以根路径 / 提供，Vite 默认 base:'/' 的构建产物也可直接运行）
   存储驱动（STORAGE_DRIVER）：
     · local（默认）：写入 DATA_DIR/projects/<id>/
     · s3：S3 兼容对象存储（Filebase / OSS / COS / AWS S3 / R2 / MinIO），需配置
       S3_ENDPOINT / S3_REGION / S3_BUCKET / S3_ACCESS_KEY_ID / S3_SECRET_ACCESS_KEY
       可选 S3_PREFIX（默认 projects/）、S3_PUBLIC_BASE_URL（公开访问/CDN 域名）、
       S3_FORCE_PATH_STYLE=1、S3_ACL=public-read；配置 S3_PUBLIC_BASE_URL（或 Filebase
       端点会自动推导 https://<桶>.s3.filebase.io）后，上传项目的 previewUrl
       直接指向对象存储公开地址（Filebase/OSS/COS 直连，不再经本服务 /p/<id>/ 代理）
   元数据存储：
     · 默认写 DATA_DIR（meta/*.json、works.json）
     · 设置 DATABASE_URL（或 NEON_DATABASE_URL）后改用 Neon Postgres（public.ls_kv 表，
       首次访问自动 CREATE TABLE IF NOT EXISTS），Render 免费实例无持久磁盘也可用
   可选防护：
     · UPLOAD_TOKEN=xxx        写入接口需带请求头 x-ls-token（或 Authorization: Bearer）
     · MAX_UPLOAD_MB=200       单次上传请求体上限
     · MAX_EXTRACTED_MB=300    解压后 / 托管总体积上限
     · MAX_ENTRY_MB=50         单文件上限
     · MAX_FILES=3000          文件数上限
     · MAX_WORKS=500           云端作品数量上限
     · RATE_LIMIT_UPLOADS=30   每 IP 每 10 分钟上传次数上限
   ========================================================= */
'use strict';
const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const { UploadError, safeRelPath, readZip, normalizeEntries } = require('./lib/zip');
const { mimeOf, isAllowedExt } = require('./lib/mime');
const { createStorage, createMetaStore, ID_RE } = require('./lib/storage');

const MB = 1048576;

function toInt(v, d) {
  const n = parseInt(v, 10);
  return Number.isFinite(n) && n > 0 ? n : d;
}

function loadConfig(env) {
  env = env || process.env;
  return {
    port: toInt(env.PORT, 8080),
    host: env.HOST || '0.0.0.0',
    root: path.resolve(env.SITE_ROOT || path.join(__dirname, '..')),
    dataDir: path.resolve(env.DATA_DIR || path.join(__dirname, 'data')),
    previewBaseUrl: String(env.PREVIEW_BASE_URL || '').replace(/\/+$/, ''),
    previewRootDomain: String(env.PREVIEW_ROOT_DOMAIN || '').replace(/^\.+|\.+$/g, '').toLowerCase(),
    maxUploadBytes: toInt(env.MAX_UPLOAD_MB, 200) * MB,
    maxExtractedBytes: toInt(env.MAX_EXTRACTED_MB, 300) * MB,
    maxEntryBytes: toInt(env.MAX_ENTRY_MB, 50) * MB,
    maxFiles: toInt(env.MAX_FILES, 3000),
    maxWorks: toInt(env.MAX_WORKS, 500),
    uploadToken: env.UPLOAD_TOKEN || '',
    rateUploads: toInt(env.RATE_LIMIT_UPLOADS, 30),
    trustProxy: env.TRUST_PROXY === '1',
    env
  };
}

/* ---------- 小工具 ---------- */
function json(res, status, obj, headers) {
  const body = JSON.stringify(obj);
  res.writeHead(status, Object.assign({
    'Content-Type': 'application/json; charset=utf-8',
    'Content-Length': Buffer.byteLength(body),
    'Cache-Control': 'no-store',
    'X-Content-Type-Options': 'nosniff'
  }, headers || {}));
  res.end(body);
}
function apiHeaders(res) {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET,POST,DELETE,OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization, X-Ls-Token');
  res.setHeader('Access-Control-Max-Age', '86400');
}
function originOf(req) {
  const proto = String(req.headers['x-forwarded-proto'] || '').split(',')[0].trim() || 'http';
  const host = String(req.headers['x-forwarded-host'] || req.headers.host || 'localhost').split(',')[0].trim();
  return proto + '://' + host;
}
function clientIp(req, config) {
  if (config.trustProxy) {
    const xf = String(req.headers['x-forwarded-for'] || '').split(',')[0].trim();
    if (xf) return xf;
  }
  return (req.socket && req.socket.remoteAddress) || 'unknown';
}
function makeRateLimiter(limit, windowMs) {
  const map = new Map();
  return function (key) {
    const now = Date.now();
    let arr = map.get(key);
    if (!arr) { arr = []; map.set(key, arr); }
    while (arr.length && now - arr[0] > windowMs) arr.shift();
    if (arr.length >= limit) return false;
    arr.push(now);
    if (map.size > 4000) {
      for (const [k, v] of map) if (!v.length || now - v[v.length - 1] > windowMs) map.delete(k);
    }
    return true;
  };
}
function safeEqual(a, b) {
  const ba = Buffer.from(String(a || ''));
  const bb = Buffer.from(String(b || ''));
  if (ba.length !== bb.length) return false;
  try { return crypto.timingSafeEqual(ba, bb); } catch (e) { return false; }
}
function checkAuth(req, config) {
  if (!config.uploadToken) return true;
  const tok = String(req.headers['x-ls-token'] || '');
  const auth = String(req.headers.authorization || '');
  const m = /^Bearer\s+(.+)$/i.exec(auth);
  const bearer = m ? m[1].trim() : '';
  return safeEqual(tok, config.uploadToken) || safeEqual(bearer, config.uploadToken);
}

/* ---------- 请求体读取 ---------- */
function readBody(req, maxBytes) {
  return new Promise((resolve, reject) => {
    const cl = Number(req.headers['content-length'] || 0);
    if (cl && cl > maxBytes) {
      reject(new UploadError('请求体超过上限（' + Math.round(maxBytes / MB) + 'MB）', 413, 'TOO_LARGE'));
      return;
    }
    const chunks = [];
    let total = 0, done = false;
    req.on('data', (c) => {
      if (done) return;
      total += c.length;
      if (total > maxBytes) {
        done = true;
        reject(new UploadError('请求体超过上限（' + Math.round(maxBytes / MB) + 'MB）', 413, 'TOO_LARGE'));
        return;
      }
      chunks.push(c);
    });
    req.on('end', () => { if (!done) { done = true; resolve(Buffer.concat(chunks, total)); } });
    req.on('error', (e) => { if (!done) { done = true; reject(e); } });
  });
}

function parseMultipart(body, contentType, maxParts) {
  const m = /boundary=(?:"([^"]+)"|([^;]+))/i.exec(String(contentType || ''));
  if (!m) throw new UploadError('上传格式不正确（缺少 multipart boundary）', 400, 'BAD_MULTIPART');
  const boundary = (m[1] || m[2]).trim();
  const delim = Buffer.from('--' + boundary);
  const fields = {};
  const files = [];
  let pos = body.indexOf(delim);
  if (pos < 0) throw new UploadError('上传内容为空或格式错误', 400, 'BAD_MULTIPART');
  while (pos >= 0) {
    pos += delim.length;
    if (body[pos] === 0x2d && body[pos + 1] === 0x2d) break; /* 结束边界 --boundary-- */
    if (body[pos] === 0x0d && body[pos + 1] === 0x0a) pos += 2;
    else if (body[pos] === 0x0a) pos += 1;
    const next = body.indexOf(delim, pos);
    if (next < 0) break;
    let part = body.subarray(pos, next);
    if (part.length >= 2 && part[part.length - 2] === 0x0d && part[part.length - 1] === 0x0a) part = part.subarray(0, part.length - 2);
    else if (part.length >= 1 && part[part.length - 1] === 0x0a) part = part.subarray(0, part.length - 1);
    const hEnd = part.indexOf('\r\n\r\n');
    if (hEnd >= 0 && files.length + Object.keys(fields).length < (maxParts || 10000)) {
      const head = part.subarray(0, hEnd).toString('utf8');
      const data = part.subarray(hEnd + 4);
      const disp = /content-disposition\s*:\s*([^\r\n]+)/i.exec(head);
      if (disp) {
        const d = disp[1];
        const nm = /\bname="([^"]*)"/i.exec(d);
        const fn = /\bfilename="([^"]*)"/i.exec(d);
        const fnStar = /\bfilename\*=UTF-8''([^;\r\n]+)/i.exec(d);
        let filename = fn ? fn[1] : '';
        if (fnStar) { try { filename = decodeURIComponent(fnStar[1]); } catch (e) { filename = filename || fnStar[1]; } }
        filename = filename.replace(/\\"/g, '"');
        const field = nm ? nm[1] : '';
        if (fn || fnStar) files.push({ field, filename, data });
        else if (field) fields[field] = data.toString('utf8');
      }
    }
    pos = next;
  }
  return { fields, files };
}

/* ---------- 作品数据净化（云端版，字段与 community.js 对齐） ---------- */
const SAMPLE_COVERS = ['assets/work-01.webp', 'assets/work-02.webp', 'assets/work-03.webp', 'assets/work-04.webp', 'assets/work-05.webp'];
const ACCENTS = [
  { accent: '#4fd8ff', rgb: '79,216,255' },
  { accent: '#9a7bff', rgb: '154,123,255' },
  { accent: '#5b9bff', rgb: '91,155,255' },
  { accent: '#3fe0c8', rgb: '63,224,200' },
  { accent: '#b07bff', rgb: '176,123,255' }
];
const CODE_MAX = { html: 18000, css: 12000, js: 18000 };

function cleanStr(v, max) {
  if (v == null) v = '';
  if (typeof v !== 'string') v = String(v);
  return v.replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, '').replace(/\s+/g, ' ').trim().slice(0, max);
}
function cleanHttpUrl(v, max) {
  const s = cleanStr(v, max || 200);
  return /^https?:\/\/[^\s]+$/i.test(s) ? s : '';
}
function cleanCover(v, maxLen) {
  if (typeof v !== 'string') return '';
  if (/^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/.test(v)) return v.length <= (maxLen || 900000) ? v : '';
  if (/^assets\/work-0[1-5]\.(jpg|webp)$/.test(v)) return v;
  if (/^https?:\/\/[^\s]+$/i.test(v) && v.length <= 400) return v;
  return '';
}
function cleanCloudDemo(r) {
  if (!r || typeof r !== 'object') return null;
  const url = cleanHttpUrl(r.url, 500);
  if (!url) return null;
  const baseUrl = cleanHttpUrl(r.baseUrl, 500);
  return {
    url,
    baseUrl: baseUrl || url.replace(/[^/]*$/, ''),
    entry: cleanStr(r.entry, 200) || 'index.html',
    count: Math.max(0, Math.min(100000, Math.floor(Number(r.count) || 0))),
    size: Math.max(0, Math.min(2e9, Math.floor(Number(r.size) || 0))),
    id: /^[a-z0-9][a-z0-9_-]{4,39}$/i.test(String(r.id || '')) ? String(r.id) : ''
  };
}
function cleanWork(raw) {
  raw = raw || {};
  let id = cleanStr(raw.id, 40);
  if (!/^[a-z0-9_-]{4,40}$/i.test(id)) id = 'c' + Date.now().toString(36) + crypto.randomBytes(2).toString('hex');
  const acc = ACCENTS.find((a) => a.accent === String(raw.accent || '').toLowerCase()) || ACCENTS[0];
  const cover = cleanCover(raw.cover, 900000) || SAMPLE_COVERS[0];
  const tags = (Array.isArray(raw.tags) ? raw.tags : String(raw.tags || '').split(/[,，、\s]+/)).map((t) => cleanStr(t, 14)).filter(Boolean).slice(0, 5);
  const tech = (Array.isArray(raw.tech) ? raw.tech : String(raw.tech || '').split(/[,，、;；]+/)).map((t) => cleanStr(t, 16)).filter(Boolean).slice(0, 6);
  const shots = (Array.isArray(raw.shots) ? raw.shots : []).map((s) => cleanCover(s, 500000)).filter((s) => s && s !== cover).slice(0, 4);
  const cloudDemo = cleanCloudDemo(raw.cloudDemo);
  const demo = raw.demo || {};
  const demoUrl = cleanHttpUrl(demo.url, 300);
  const videoRaw = raw.video || {};
  let video = null;
  if (cleanStr(videoRaw.title, 40) || cleanHttpUrl(videoRaw.url, 300) || videoRaw.src || videoRaw.srcMp4) {
    video = {
      duration: cleanStr(videoRaw.duration, 10) || '00:00',
      title: cleanStr(videoRaw.title, 40) || '过程记录',
      note: cleanStr(videoRaw.note, 60),
      url: cleanHttpUrl(videoRaw.url, 300)
    };
  }
  const codeRaw = raw.code && typeof raw.code === 'object' ? raw.code : null;
  let code = null;
  if (codeRaw) {
    code = {
      html: String(codeRaw.html || '').slice(0, CODE_MAX.html),
      css: String(codeRaw.css || '').slice(0, CODE_MAX.css),
      js: String(codeRaw.js || '').slice(0, CODE_MAX.js)
    };
    if (!code.html && !code.css && !code.js) code = null;
  }
  const title = cleanStr(raw.title, 40);
  if (!title) throw new UploadError('缺少作品标题', 400, 'BAD_WORK');
  const remix = raw.remixFrom && cleanStr(raw.remixFrom.title, 40) ? { id: cleanStr(raw.remixFrom.id, 40), title: cleanStr(raw.remixFrom.title, 40), author: cleanStr(raw.remixFrom.author, 40) } : null;
  const nowIso = new Date().toISOString();
  return {
    id,
    title,
    en: cleanStr(raw.en, 60),
    category: cleanStr(raw.category, 30) || '个人项目',
    year: cleanStr(raw.year, 8) || String(new Date().getFullYear()),
    role: cleanStr(raw.role, 40) || '独立创作',
    duration: cleanStr(raw.duration, 16) || '—',
    tags: tags.length ? tags : ['个人项目'],
    accent: acc.accent,
    rgb: acc.rgb,
    cover,
    shots,
    tech,
    team: cleanStr(raw.team, 16),
    status: cleanStr(raw.status, 12),
    repo: cleanHttpUrl(raw.repo, 300),
    summary: cleanStr(raw.summary, 140),
    background: cleanStr(raw.background, 500),
    process: [],
    results: [],
    outcome: '',
    demo: {
      label: '在线 Demo',
      cta: demoUrl ? '打开在线 Demo' : (cloudDemo ? '在线运行项目文件' : '查看项目预览'),
      device: 'browser',
      url: demoUrl || (cloudDemo ? cloudDemo.url : ''),
      title: cleanStr(demo.title, 40) || (title + ' · 项目预览'),
      desc: cleanStr(demo.desc, 60) || (cloudDemo ? '云端托管运行，所有访客均可在线体验' : ''),
      note: cloudDemo ? '云端托管 · 独立预览地址' : (demoUrl ? '由作者提供的在线链接' : ''),
      file: false
    },
    video,
    code,
    filePkg: null,
    cloudDemo,
    remixFrom: remix,
    community: true,
    author: cleanStr(raw.author, 24) || '匿名创作者',
    authorRole: cleanStr(raw.authorRole, 30),
    contact: cleanStr(raw.contact, 60),
    createdAt: cleanStr(raw.createdAt, 40) || nowIso,
    updatedAt: nowIso
  };
}

/* ---------- 应用工厂 ---------- */
function createApp(env, deps) {
  const config = loadConfig(env);
  fs.mkdirSync(config.dataDir, { recursive: true });
  const store = (deps && deps.store) || createStorage(config.env, config.dataDir);
  const metaStore = (deps && deps.metaStore) || createMetaStore(config.env, config.dataDir);
  if (store.driver && store.driver._filesLookup == null) {
    store.driver._filesLookup = (id) => metaStore.getProject(id);
  }
  const allowUpload = makeRateLimiter(config.rateUploads, 10 * 60 * 1000);
  const allowApi = makeRateLimiter(180, 10 * 60 * 1000);

  function computePreview(id, entry, req) {
    let baseUrl;
    let direct = false;
    if (config.previewBaseUrl) {
      baseUrl = config.previewBaseUrl.indexOf('{id}') >= 0
        ? config.previewBaseUrl.replace(/\{id\}/g, id) + '/'
        : config.previewBaseUrl + '/' + id + '/';
    } else if (config.previewRootDomain) {
      baseUrl = originOf(req).replace(/^[a-z]+:\/\/[^/]+/i, (m) => m.split('://')[0] + '://' + id + '.' + config.previewRootDomain) + '/';
    } else if (store.driver && typeof store.driver.projectBaseUrl === 'function' && store.driver.projectBaseUrl(id)) {
      /* Filebase/OSS/COS 公开桶直连：previewUrl 直接指向对象存储公开地址 */
      baseUrl = store.driver.projectBaseUrl(id);
      direct = true;
    } else {
      baseUrl = originOf(req) + '/p/' + id + '/';
    }
    baseUrl = baseUrl.replace(/([^:]\/)\/+/g, '$1');
    if (!baseUrl.endsWith('/')) baseUrl += '/';
    const encEntry = entry.split('/').map(encodeURIComponent).join('/');
    /* 对象存储公开桶不会把目录 URL 解析成 index.html，因此始终显式带上入口文件名 */
    const previewUrl = (direct || entry !== 'index.html') ? baseUrl + encEntry : baseUrl;
    return { baseUrl, previewUrl };
  }

  async function handleApi(req, res, pathname) {
    apiHeaders(res);
    const method = req.method || 'GET';
    if (method === 'OPTIONS') { res.writeHead(204); res.end(); return; }
    const ip = clientIp(req, config);

    if (pathname === '/api/health' && method === 'GET') {
      json(res, 200, {
        ok: true,
        name: 'linkseep-cloud',
        storage: store.name,
        meta: metaStore.name || 'local',
        maxUploadBytes: config.maxUploadBytes,
        maxExtractedBytes: config.maxExtractedBytes,
        maxEntryBytes: config.maxEntryBytes,
        maxFiles: config.maxFiles,
        maxWorks: config.maxWorks,
        authRequired: !!config.uploadToken,
        previewMode: config.previewBaseUrl ? (config.previewBaseUrl.indexOf('{id}') >= 0 ? 'subdomain' : 'custom') : (config.previewRootDomain ? 'subdomain' : (store.driver && typeof store.driver.projectBaseUrl === 'function' && store.driver.projectBaseUrl('probe') ? 'object-storage' : 'path'))
      });
      return;
    }

    /* 写操作统一校验口令 + 限流 */
    const isWrite = method === 'POST' || method === 'DELETE';
    if (isWrite) {
      if (!checkAuth(req, config)) {
        json(res, 401, { ok: false, error: '需要上传口令（x-ls-token）', code: 'AUTH_REQUIRED' });
        return;
      }
      if (!allowApi(ip)) {
        json(res, 429, { ok: false, error: '操作过于频繁，请稍后再试', code: 'RATE_LIMITED' });
        return;
      }
    }

    if (pathname === '/api/projects' && method === 'POST') {
      if (!allowUpload(ip)) throw new UploadError('上传过于频繁，请稍后再试', 429, 'RATE_LIMITED');
      const ct = String(req.headers['content-type'] || '');
      if (!/^multipart\/form-data/i.test(ct)) throw new UploadError('请使用 multipart/form-data 上传 ZIP 或项目文件', 415, 'BAD_MULTIPART');
      const body = await readBody(req, config.maxUploadBytes);
      const parsed = parseMultipart(body, ct, config.maxFiles + 5000);
      const archive = parsed.files.find((f) => f.field === 'archive') || parsed.files.find((f) => /\.zip$/i.test(f.filename || ''));
      const looseFiles = parsed.files.filter((f) => f !== archive && (f.field === 'files' || f.field === 'file' || f.field === ''));
      const limits = { maxFiles: config.maxFiles, maxTotalBytes: config.maxExtractedBytes, maxEntryBytes: config.maxEntryBytes };
      let norm;
      if (archive) {
        const zres = readZip(archive.data, { maxTotalBytes: config.maxExtractedBytes, maxEntryBytes: config.maxEntryBytes, maxEntries: config.maxFiles + 2000 });
        if (!zres.entries.length) throw new UploadError('压缩包里没有可托管的网页文件（请上传 npm run build 生成的 dist 目录）', 400, 'EMPTY');
        norm = normalizeEntries(zres.entries, limits);
        norm.skippedExt = (norm.skippedExt || 0) + (zres.skippedExt || 0);
        norm.skippedOther = (norm.skippedOther || 0) + (zres.skippedOther || 0);
      } else if (looseFiles.length) {
        let quickTotal = 0;
        for (const f of looseFiles) quickTotal += f.data.length;
        if (quickTotal > config.maxUploadBytes) throw new UploadError('上传总体积超过上限', 413, 'TOO_LARGE');
        norm = normalizeEntries(looseFiles.map((f) => ({ path: f.filename, buffer: f.data })), limits);
      } else {
        throw new UploadError('没有收到上传文件：请上传 ZIP（字段 archive）或构建产物文件列表（字段 files）', 400, 'NO_FILE');
      }
      const id = 'p' + Date.now().toString(36) + crypto.randomBytes(3).toString('hex');
      try {
        await store.driver.putFiles(id, norm.files);
      } catch (e) {
        /* 上传中途失败（如对象存储抖动）：尽力清掉已写入的对象，避免桶里留下孤儿文件 */
        try { await store.driver.deleteProject(id, norm.files.map((f) => f.path)); } catch (e2) {}
        throw e;
      }
      const meta = {
        id,
        entry: norm.entry,
        htmlFiles: norm.htmlFiles,
        count: norm.files.length,
        size: norm.totalSize,
        createdAt: new Date().toISOString(),
        files: norm.files.map((f) => ({ path: f.path, size: f.size }))
      };
      await metaStore.saveProject(meta);
      const urls = computePreview(id, norm.entry, req);
      meta.baseUrl = urls.baseUrl;
      meta.previewUrl = urls.previewUrl;
      await metaStore.saveProject(meta);
      json(res, 201, {
        ok: true,
        project: {
          id, entry: meta.entry, htmlFiles: meta.htmlFiles, count: meta.count, size: meta.size,
          baseUrl: meta.baseUrl, previewUrl: meta.previewUrl, createdAt: meta.createdAt,
          skippedExt: norm.skippedExt || 0, skippedOther: norm.skippedOther || 0
        }
      });
      return;
    }

    const pM = /^\/api\/projects\/([a-z0-9_-]+)$/i.exec(pathname);
    if (pM) {
      const id = pM[1];
      if (!ID_RE.test(id)) throw new UploadError('项目编号不合法', 400, 'BAD_ID');
      const meta = await metaStore.getProject(id);
      if (method === 'GET') {
        if (!meta) { json(res, 404, { ok: false, error: '项目不存在或已过期', code: 'NOT_FOUND' }); return; }
        const urls = meta.baseUrl ? { baseUrl: meta.baseUrl, previewUrl: meta.previewUrl } : computePreview(id, meta.entry, req);
        json(res, 200, { ok: true, project: Object.assign({}, meta, urls) });
        return;
      }
      if (method === 'DELETE') {
        if (!meta) { json(res, 404, { ok: false, error: '项目不存在', code: 'NOT_FOUND' }); return; }
        await store.driver.deleteProject(id, meta);
        await metaStore.deleteProject(id);
        json(res, 200, { ok: true });
        return;
      }
      json(res, 405, { ok: false, error: '不支持的请求方法' });
      return;
    }

    if (pathname === '/api/works' && method === 'GET') {
      json(res, 200, { ok: true, works: await metaStore.listWorks() });
      return;
    }
    if (pathname === '/api/works' && method === 'POST') {
      const body = await readBody(req, 3 * MB);
      let raw;
      try { raw = JSON.parse(body.toString('utf8')); } catch (e) { throw new UploadError('作品数据不是有效的 JSON', 400, 'BAD_JSON'); }
      const work = cleanWork(raw);
      const list = await metaStore.listWorks();
      const idx = list.findIndex((w) => w.id === work.id);
      if (idx >= 0) {
        work.createdAt = list[idx].createdAt || work.createdAt;
        list[idx] = work;
      } else {
        if (list.length >= config.maxWorks) throw new UploadError('云端作品数量已达上限（' + config.maxWorks + ' 个）', 413, 'WORKS_FULL');
        list.push(work);
      }
      await metaStore.saveWorks(list);
      json(res, 201, { ok: true, work });
      return;
    }
    const wM = /^\/api\/works\/([a-z0-9_-]+)$/i.exec(pathname);
    if (wM && method === 'DELETE') {
      const id = wM[1];
      const list = await metaStore.listWorks();
      const next = list.filter((w) => w.id !== id);
      if (next.length === list.length) { json(res, 404, { ok: false, error: '作品不存在', code: 'NOT_FOUND' }); return; }
      await metaStore.saveWorks(next);
      json(res, 200, { ok: true });
      return;
    }

    json(res, 404, { ok: false, error: '接口不存在', code: 'NOT_FOUND' });
  }

  async function servePreview(req, res, projectId, relPath) {
    if (!ID_RE.test(projectId)) { sendText(res, 404, '预览不存在'); return; }
    if (req.method !== 'GET' && req.method !== 'HEAD') {
      res.writeHead(405, { 'Content-Type': 'text/plain; charset=utf-8', 'Access-Control-Allow-Origin': '*' });
      res.end('Method Not Allowed');
      return;
    }
    const meta = await metaStore.getProject(projectId);
    if (!meta) { sendNotFoundPage(res, '这个预览项目不存在或已被作者删除'); return; }
    let decoded = '';
    try { decoded = decodeURIComponent(relPath || ''); } catch (e) { sendText(res, 400, 'Bad Request'); return; }
    if (decoded.indexOf('\0') >= 0) { sendText(res, 400, 'Bad Request'); return; }
    decoded = decoded.replace(/\\/g, '/');
    const clean = safeRelPath(decoded);
    if (decoded.split('/').some((s) => s === '..')) { sendText(res, 403, 'Forbidden'); return; }

    let target = clean;
    if (!target) target = meta.entry;
    else if (decoded.endsWith('/')) target = clean + '/' + meta.entry;
    let found = null;
    if (isAllowedExt(target)) found = await store.driver.readFile(projectId, target);
    if (!found) {
      /* SPA 回退：无扩展名的前端路由 / 导航请求返回入口 HTML */
      const lastSeg = target.slice(target.lastIndexOf('/') + 1);
      const accept = String(req.headers.accept || '');
      const looksLikeRoute = !lastSeg.includes('.') || /text\/html/i.test(accept) || req.headers['sec-fetch-mode'] === 'navigate';
      if (looksLikeRoute) {
        found = await store.driver.readFile(projectId, meta.entry);
        target = meta.entry;
        if (found) res.setHeader('X-Ls-Spa-Fallback', '1');
      }
    }
    if (!found) {
      if (req.method === 'HEAD') { res.writeHead(404, previewBaseHeaders()); res.end(); return; }
      sendNotFoundPage(res, '项目里没有这个文件');
      return;
    }
    const headers = previewBaseHeaders();
    headers['Content-Type'] = found.contentType || mimeOf(target);
    headers['Cache-Control'] = /\.html?$/i.test(target) ? 'no-cache' : 'public, max-age=3600';
    if (found.filePath) {
      let st;
      try { st = fs.statSync(found.filePath); } catch (e) { sendNotFoundPage(res, '读取文件失败'); return; }
      headers['Content-Length'] = st.size;
      res.writeHead(200, headers);
      if (req.method === 'HEAD') { res.end(); return; }
      fs.createReadStream(found.filePath).on('error', () => { try { res.destroy(); } catch (e) {} }).pipe(res);
      return;
    }
    const buf = found.buffer || Buffer.alloc(0);
    headers['Content-Length'] = buf.length;
    res.writeHead(200, headers);
    res.end(req.method === 'HEAD' ? undefined : buf);
  }
  function previewBaseHeaders() {
    return {
      'Access-Control-Allow-Origin': '*',
      'Cross-Origin-Resource-Policy': 'cross-origin',
      'X-Content-Type-Options': 'nosniff',
      'Referrer-Policy': 'strict-origin-when-cross-origin'
    };
  }
  function sendText(res, status, txt) {
    res.writeHead(status, { 'Content-Type': 'text/plain; charset=utf-8', 'Access-Control-Allow-Origin': '*', 'X-Content-Type-Options': 'nosniff' });
    res.end(txt);
  }
  function sendNotFoundPage(res, msg) {
    const html = '<!doctype html><html lang="zh-CN"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>预览不存在</title><body style="margin:0;padding:40px;font-family:system-ui,sans-serif;background:#0d1526;color:#dbe7ff;line-height:1.8"><h1 style="font-size:19px;color:#7fe2ff;margin:0 0 8px">预览不可用</h1><p style="margin:0;color:#aebdd8">' + String(msg || '没有找到这个预览') + '</p></body></html>';
    res.writeHead(404, { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store', 'Access-Control-Allow-Origin': '*', 'X-Content-Type-Options': 'nosniff' });
    res.end(html);
  }

  /* ---------- 主站静态文件 ---------- */
  const DENY_TOP = new Set(['server', 'node_modules', '.git', '.workbuddy', 'scripts', 'github-skills']);
  function serveSite(req, res, pathname) {
    if (req.method !== 'GET' && req.method !== 'HEAD') {
      res.writeHead(405, { 'Content-Type': 'text/plain; charset=utf-8' });
      res.end('Method Not Allowed');
      return;
    }
    let decoded;
    try { decoded = decodeURIComponent(pathname); } catch (e) { res.writeHead(400); res.end('Bad Request'); return; }
    if (decoded.indexOf('\0') >= 0 || decoded.includes('..')) { res.writeHead(400); res.end('Bad Request'); return; }
    const segs = decoded.split('/').filter(Boolean);
    if (segs.length && (DENY_TOP.has(segs[0].toLowerCase()) || (segs[0].startsWith('.') && segs[0] !== '.well-known'))) {
      notFound(res);
      return;
    }
    if (segs.some((s) => s.startsWith('.') && !(segs[0] === '.well-known'))) { notFound(res); return; }
    const rootResolved = path.resolve(config.root);
    let file = path.resolve(rootResolved, segs.join('/'));
    if (file !== rootResolved && !file.startsWith(rootResolved + path.sep)) { notFound(res); return; }
    fs.stat(file, (err, st) => {
      if (!err && st.isDirectory()) { file = path.join(file, 'index.html'); return sendFile(file); }
      if (err) return notFound(res);
      sendFile(file);
      function sendFile(f) {
        fs.stat(f, (e2, s2) => {
          if (e2 || !s2.isFile()) return notFound(res);
          const ext = path.extname(f).toLowerCase();
          const relName = path.basename(f).toLowerCase();
          const headers = {
            'Content-Type': mimeOf(f),
            'Content-Length': s2.size,
            'Cache-Control': (ext === '.html' || relName === 'sw.js') ? 'no-cache' : 'public, max-age=3600',
            'X-Content-Type-Options': 'nosniff',
            'Referrer-Policy': 'strict-origin-when-cross-origin'
          };
          res.writeHead(200, headers);
          if (req.method === 'HEAD') { res.end(); return; }
          fs.createReadStream(f).on('error', () => { try { res.destroy(); } catch (e3) {} }).pipe(res);
        });
      }
    });
  }
  function notFound(res) {
    const custom = path.join(config.root, '404.html');
    fs.readFile(custom, (e, buf) => {
      if (e) { res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' }); res.end('404 Not Found'); return; }
      res.writeHead(404, { 'Content-Type': 'text/html; charset=utf-8', 'Content-Length': buf.length, 'Cache-Control': 'no-cache' });
      res.end(buf);
    });
  }

  async function handler(req, res) {
    try {
      const rawUrl = req.url || '/';
      let u;
      try { u = new URL(rawUrl, 'http://localhost'); } catch (e) { res.writeHead(400); res.end('Bad Request'); return; }
      const pathname = u.pathname;
      if (pathname === '/api' || pathname.startsWith('/api/')) { await handleApi(req, res, pathname); return; }

      /* 独立预览子域名模式：<id>.previewRootDomain */
      const hostHeader = String(req.headers['x-forwarded-host'] || req.headers.host || '').split(',')[0].trim().toLowerCase().replace(/:\d+$/, '');
      if (config.previewRootDomain && hostHeader.endsWith('.' + config.previewRootDomain)) {
        const sub = hostHeader.slice(0, -(config.previewRootDomain.length + 1));
        if (sub && ID_RE.test(sub)) { await servePreview(req, res, sub, pathname); return; }
      }

      if (pathname.startsWith('/p/')) {
        const rest = pathname.slice(3);
        const slash = rest.indexOf('/');
        const pid = slash < 0 ? rest : rest.slice(0, slash);
        const subPath = slash < 0 ? '' : rest.slice(slash + 1);
        if (!pid) { notFound(res); return; }
        if (slash < 0 && req.method === 'GET') {
          res.writeHead(302, { Location: '/p/' + pid + '/' });
          res.end();
          return;
        }
        await servePreview(req, res, pid, subPath);
        return;
      }

      serveSite(req, res, pathname);
    } catch (err) {
      if (res.headersSent) { try { res.destroy(); } catch (e) {} return; }
      if (err instanceof UploadError) {
        apiHeaders(res);
        json(res, err.status || 400, { ok: false, error: err.message, code: err.code || 'BAD_UPLOAD' });
        return;
      }
      console.error('[cloud] 未处理错误:', err && err.stack || err);
      apiHeaders(res);
      json(res, 500, { ok: false, error: '服务器内部错误', code: 'INTERNAL' });
    }
  }

  return { handler, config, store, metaStore };
}

function createServer(env, deps) {
  const app = createApp(env, deps);
  const server = http.createServer(app.handler);
  server.app = app;
  return server;
}

if (require.main === module) {
  const server = createServer(process.env);
  const c = server.app.config;
  server.listen(c.port, c.host, () => {
    console.log('[cloud] LinkSeep Cloud 已启动');
    console.log('        站点目录 : ' + c.root);
    console.log('        数据目录 : ' + c.dataDir + '（文件驱动：' + server.app.store.name + ' / 元数据驱动：' + (server.app.metaStore.name || 'local') + '）');
    console.log('        访问地址 : http://localhost:' + c.port + '/');
    console.log('        预览模式 : ' + (c.previewBaseUrl ? c.previewBaseUrl + '（自定义/子域名）' : (c.previewRootDomain ? '<id>.' + c.previewRootDomain + '（独立子域名）' : '路径 /p/<id>/')));
    console.log('        上传口令 : ' + (c.uploadToken ? '已启用' : '未启用（公开可上传，公网部署建议设置 UPLOAD_TOKEN）'));
    console.log('        限额     : 单次上传 ' + Math.round(c.maxUploadBytes / MB) + 'MB / 解压后 ' + Math.round(c.maxExtractedBytes / MB) + 'MB / 单文件 ' + Math.round(c.maxEntryBytes / MB) + 'MB / ' + c.maxFiles + ' 个文件');
  });
}

module.exports = { createServer, createApp, loadConfig, cleanWork };
