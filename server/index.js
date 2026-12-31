#!/usr/bin/env node
/* =========================================================
   LinkSeep Cloud · 路线 B 托管服务（零第三方依赖，Node 18+）
   静态资源版本：sw.js = linkseep-v38（2026-12-31 新增 5 作品 + 5 项目、全部作品项目页 + 本周热度榜，以及主页 Hero 链路星图）
   ---------------------------------------------------------
   一个进程同时提供：
     1. 主站静态页面（SITE_ROOT，默认仓库根目录）
     2. /api/health           健康检查与限额信息
     3. /api/projects         上传构建产物（ZIP 或 dist 多文件 FormData），服务端解压校验后托管
     4. /api/projects/:id     查询 / 删除托管项目；/api/projects/:id/download 打包下载项目文件
     5. /api/works            云端发布作品元数据（让所有访客都能看到并在线打开 Demo）
     6. /api/works/:id/download  打包下载作品（上传的项目文件 ZIP，或代码作品源码 ZIP / 单文件 HTML）
     7. /api/stats            本周热度统计（浏览 / 点赞 / 收藏 / 下载，每周一 00:00 重置并归档）
     8. /p/<id>/...           托管项目预览（CORS、SPA 回退、正确 MIME；可配独立预览域名）
     9. /api/auth/*           云端账号：注册 / 登录 / 会话校验 / 退出 / 修改昵称 / 绑定或换绑邮箱（scrypt 哈希 + 随机 token）
   安全防护：
     · 全站安全响应头（CSP / X-Frame-Options / nosniff / Referrer-Policy / Permissions-Policy / HSTS）
     · 预览内容强制 CSP sandbox（无 allow-same-origin），直接打开用户上传页面也无法读取本站登录态
     · API 仅允许同源或 CORS_ORIGINS 白名单；登录 / 注册 / 上传 / 预览分维度限流
     · 密码 scrypt（N=32768）加盐哈希；会话只在服务端保存 SHA-256 哈希；登录失败统一提示并计数锁定
     · 限制请求头与请求体大小，设置请求超时；静态服务屏蔽 server / node_modules / 配置文件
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
const { UploadError, safeRelPath, readZip, normalizeEntries, createZip } = require('./lib/zip');
const { mimeOf, isAllowedExt } = require('./lib/mime');
const { createStorage, createMetaStore, ID_RE } = require('./lib/storage');
const { createWeeklyStats, TYPES: STAT_TYPES, WEIGHTS: STAT_WEIGHTS } = require('./lib/stats');
const {
  createAuthStore, hashPassword, verifyPassword, burnPasswordCheck,
  hashToken, newSessionToken, normalizeUsername,
  validateUsername, validateEmail, normalizeEmail, validatePassword, validateDisplayName, cleanName
} = require('./lib/auth');

const MB = 1048576;
const SITE_CSP = "default-src 'self'; script-src 'self' 'unsafe-inline' 'unsafe-eval'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob: https:; media-src 'self' data: blob: https:; font-src 'self' data:; connect-src 'self' https: http://127.0.0.1:* http://localhost:*; frame-src 'self' blob: data:; worker-src 'self' blob:; manifest-src 'self'; object-src 'none'; base-uri 'self'; form-action 'self'; frame-ancestors 'self'";
const PREVIEW_CSP = 'sandbox allow-scripts allow-forms allow-modals allow-popups allow-downloads allow-pointer-lock';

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
    rateApi: toInt(env.RATE_LIMIT_API, 180),
    rateApiRead: toInt(env.RATE_LIMIT_API_READ, 1800),
    rateStats: toInt(env.RATE_LIMIT_STATS, 600),
    rateAuth: toInt(env.RATE_LIMIT_AUTH, 300),
    rateRegister: toInt(env.RATE_LIMIT_REGISTER, 8),
    rateLoginIp: toInt(env.RATE_LIMIT_LOGIN_IP, 30),
    rateLoginAccount: toInt(env.RATE_LIMIT_LOGIN_ACCOUNT, 8),
    rateSite: toInt(env.RATE_LIMIT_SITE, 3000),
    ratePreview: toInt(env.RATE_LIMIT_PREVIEW, 3000),
    maxUsers: toInt(env.MAX_USERS, 2000),
    publicOrigin: String(env.PUBLIC_ORIGIN || '').replace(/\/+$/, ''),
    corsOrigins: String(env.CORS_ORIGINS || '').split(',').map((s) => s.trim().replace(/\/+$/, '')).filter(Boolean),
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
    'X-Content-Type-Options': 'nosniff',
    'Referrer-Policy': 'no-referrer'
  }, headers || {}));
  res.end(body);
}
function isHttps(req) {
  return !!(req.socket && req.socket.encrypted) || String(req.headers['x-forwarded-proto'] || '').split(',')[0].trim() === 'https';
}
function originOf(req) {
  const proto = String(req.headers['x-forwarded-proto'] || '').split(',')[0].trim() || 'http';
  const host = String(req.headers['x-forwarded-host'] || req.headers.host || 'localhost').split(',')[0].trim();
  return proto + '://' + host;
}
function siteOrigin(req, config) {
  return (config.publicOrigin || originOf(req)).replace(/\/+$/, '');
}
/* CORS 默认仅同源；跨源前端需在 CORS_ORIGINS 中显式列出（逗号分隔，或 *） */
function apiHeaders(req, res, config) {
  res.setHeader('Access-Control-Allow-Methods', 'GET,POST,DELETE,OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization, X-Ls-Token');
  res.setHeader('Access-Control-Max-Age', '600');
  res.setHeader('Vary', 'Origin');
  const origin = String(req.headers.origin || '').trim();
  if (!origin) return;
  const list = (config && config.corsOrigins) || [];
  if (list.indexOf('*') >= 0) {
    res.setHeader('Access-Control-Allow-Origin', '*');
    return;
  }
  const same = origin === originOf(req) || (config && config.publicOrigin && origin === config.publicOrigin);
  if (same || list.indexOf(origin) >= 0) res.setHeader('Access-Control-Allow-Origin', origin);
}
function siteSecurityHeaders(req) {
  const h = {
    'Content-Security-Policy': SITE_CSP,
    'X-Frame-Options': 'SAMEORIGIN',
    'X-Content-Type-Options': 'nosniff',
    'Referrer-Policy': 'strict-origin-when-cross-origin',
    'Permissions-Policy': 'camera=(), microphone=(), geolocation=(), payment=(), usb=(), serial=(), bluetooth=()',
    'Cross-Origin-Resource-Policy': 'same-origin'
  };
  if (isHttps(req)) h['Strict-Transport-Security'] = 'max-age=31536000; includeSubDomains';
  return h;
}
function clientIp(req, config) {
  if (config.trustProxy) {
    const xf = String(req.headers['x-forwarded-for'] || '').split(',')[0].trim();
    if (xf) return xf.slice(0, 64);
  }
  return (req.socket && req.socket.remoteAddress) || 'unknown';
}
function makeLimiter(limit, windowMs) {
  const map = new Map();
  function prune(key, now) {
    const arr = map.get(key);
    if (!arr) return null;
    while (arr.length && now - arr[0] > windowMs) arr.shift();
    if (!arr.length) { map.delete(key); return null; }
    return arr;
  }
  return {
    hit(key) {
      const now = Date.now();
      const arr = prune(key, now) || [];
      if (arr.length >= limit) return false;
      arr.push(now);
      map.set(key, arr);
      if (map.size > 5000) {
        for (const [k] of map) { if (!prune(k, now)) map.delete(k); }
      }
      return true;
    },
    check(key) {
      const arr = prune(key, Date.now());
      return !arr || arr.length < limit;
    },
    reset(key) { map.delete(key); }
  };
}
function makeRateLimiter(limit, windowMs) {
  const l = makeLimiter(limit, windowMs);
  return (key) => l.hit(key);
}
function safeEqual(a, b) {
  const ba = Buffer.from(String(a || ''));
  const bb = Buffer.from(String(b || ''));
  if (ba.length !== bb.length) return false;
  try { return crypto.timingSafeEqual(ba, bb); } catch (e) { return false; }
}
function bearerToken(req) {
  const m = /^Bearer\s+(.+)$/i.exec(String(req.headers.authorization || ''));
  return m ? m[1].trim() : '';
}
function checkAuth(req, config) {
  if (!config.uploadToken) return true;
  const tok = String(req.headers['x-ls-token'] || '');
  const bearer = bearerToken(req);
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

async function readJsonBody(req, maxBytes) {
  const ct = String(req.headers['content-type'] || '');
  if (!/^application\/json\b/i.test(ct)) {
    return { error: { status: 415, code: 'BAD_CONTENT_TYPE', error: '请求需要使用 application/json' } };
  }
  let raw;
  try { raw = await readBody(req, maxBytes); }
  catch (e) {
    if (e instanceof UploadError) return { error: { status: e.status || 400, code: e.code || 'BAD_REQUEST', error: e.message } };
    throw e;
  }
  let data;
  try { data = JSON.parse(raw.toString('utf8')); }
  catch (e) { return { error: { status: 400, code: 'BAD_JSON', error: '请求内容不是有效的 JSON' } }; }
  if (!data || typeof data !== 'object' || Array.isArray(data)) {
    return { error: { status: 400, code: 'BAD_JSON', error: '请求内容格式不正确' } };
  }
  return { data };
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
  const authStore = (deps && deps.authStore) || createAuthStore(config.env, config.dataDir, metaStore);
  if (store.driver && store.driver._filesLookup == null) {
    store.driver._filesLookup = (id) => metaStore.getProject(id);
  }
  const allowUpload = makeRateLimiter(config.rateUploads, 10 * 60 * 1000);
  const allowApi = makeRateLimiter(config.rateApi, 10 * 60 * 1000);
  const allowApiRead = makeRateLimiter(config.rateApiRead, 10 * 60 * 1000);
  const allowStats = makeRateLimiter(config.rateStats, 10 * 60 * 1000);
  const stats = createWeeklyStats(metaStore);
  const allowAuth = makeRateLimiter(config.rateAuth, 10 * 60 * 1000);
  const allowRegister = makeRateLimiter(config.rateRegister, 60 * 60 * 1000);
  const loginIpFail = makeLimiter(config.rateLoginIp, 15 * 60 * 1000);
  const loginAcctFail = makeLimiter(config.rateLoginAccount, 15 * 60 * 1000);
  const allowSite = makeRateLimiter(config.rateSite, 5 * 60 * 1000);
  const allowPreview = makeRateLimiter(config.ratePreview, 5 * 60 * 1000);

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
      baseUrl = siteOrigin(req, config) + '/p/' + id + '/';
    }
    baseUrl = baseUrl.replace(/([^:]\/)\/+/g, '$1');
    if (!baseUrl.endsWith('/')) baseUrl += '/';
    const encEntry = entry.split('/').map(encodeURIComponent).join('/');
    /* 对象存储公开桶不会把目录 URL 解析成 index.html，因此始终显式带上入口文件名 */
    const previewUrl = (direct || entry !== 'index.html') ? baseUrl + encEntry : baseUrl;
    return { baseUrl, previewUrl };
  }

  /* ---------- 云端账号 ---------- */
  function fail(res, status, error, code, field) {
    const body = { ok: false, error, code };
    if (field) body.field = field;
    json(res, status, body);
  }
  function publicUser(u) {
    if (!u) return null;
    return { id: u.username, username: u.username, name: u.name, email: u.email || '', createdAt: u.createdAt || '', cloud: true };
  }
  async function issueSession(user, remember, req) {
    const token = newSessionToken();
    const ttl = remember ? 7 * 24 * 60 * 60 * 1000 : 24 * 60 * 60 * 1000;
    const expiresAt = new Date(Date.now() + ttl).toISOString();
    await authStore.createSession({
      tokenHash: hashToken(token),
      username: user.username,
      expiresAt,
      ip: clientIp(req, config),
      ua: String(req.headers['user-agent'] || '')
    });
    return { token, expiresAt };
  }
  async function sessionOf(req) {
    const token = bearerToken(req);
    if (!token || token.length < 20 || token.length > 200) return null;
    const th = hashToken(token);
    const sess = await authStore.getSession(th);
    if (!sess) return null;
    const user = await authStore.getByUsername(sess.username);
    if (!user || user.blocked) {
      await authStore.deleteSession(th);
      return null;
    }
    return { token, tokenHash: th, sess, user };
  }

  async function handleAuthApi(req, res, pathname, ip) {
    const method = req.method || 'GET';
    if (!allowAuth(ip)) {
      fail(res, 429, '操作过于频繁，请稍后再试。', 'RATE_LIMITED');
      return;
    }

    if (pathname === '/api/auth/register' && method === 'POST') {
      if (!allowRegister(ip)) { fail(res, 429, '注册过于频繁，请稍后再试。', 'RATE_LIMITED'); return; }
      const jb = await readJsonBody(req, 8 * 1024);
      if (jb.error) { fail(res, jb.error.status, jb.error.error, jb.error.code); return; }
      const raw = jb.data;
      const uv = validateUsername(raw.username);
      if (!uv.ok) { fail(res, 400, uv.error, 'BAD_USERNAME', uv.field); return; }
      const ev = validateEmail(raw.email);
      if (!ev.ok) { fail(res, 400, ev.error, 'BAD_EMAIL', ev.field); return; }
      const fallbackName = cleanName(raw.username).slice(0, 16);
      const nv = validateDisplayName(cleanName(raw.name) || fallbackName);
      if (!nv.ok) { fail(res, 400, nv.error, 'BAD_NAME', nv.field); return; }
      const pv = validatePassword(raw.password);
      if (!pv.ok) { fail(res, 400, pv.error, 'BAD_PASSWORD', pv.field); return; }
      if (raw.confirm === undefined) {
        fail(res, 400, '请再次输入密码以确认。', 'PASSWORD_MISMATCH', 'confirm');
        return;
      }
      if (String(raw.confirm) !== pv.password) {
        fail(res, 400, '两次输入的密码不一致，请重新确认。', 'PASSWORD_MISMATCH', 'confirm');
        return;
      }
      try {
        if ((await authStore.countUsers()) >= config.maxUsers) {
          fail(res, 403, '云端注册账号数已达上限（' + config.maxUsers + '）。', 'USERS_FULL');
          return;
        }
        if (await authStore.findByEmail(ev.email)) {
          fail(res, 409, '邮箱「' + ev.email + '」已被注册，可直接登录或换一个邮箱。', 'EMAIL_TAKEN', 'email');
          return;
        }
        const passwordHash = await hashPassword(pv.password);
        const user = await authStore.createUser({
          username: uv.username, name: nv.name, email: ev.email, passwordHash, createdAt: new Date().toISOString()
        });
        if (!user) {
          fail(res, 409, '用户名「' + uv.username + '」已被注册，可直接登录或换一个用户名。', 'USERNAME_TAKEN', 'username');
          return;
        }
        const remember = !(raw.remember === false || raw.remember === 'false' || raw.remember === 0);
        const sess = await issueSession(user, remember, req);
        json(res, 201, { ok: true, token: sess.token, expiresAt: sess.expiresAt, user: publicUser(user) });
      } catch (e) {
        const constraint = String((e && (e.constraint || e.message)) || '');
        if (e && (e.code === '23505' || /duplicate key|unique/i.test(constraint))) {
          if (/email/i.test(constraint)) {
            fail(res, 409, '邮箱「' + ev.email + '」已被注册，可直接登录或换一个邮箱。', 'EMAIL_TAKEN', 'email');
          } else {
            fail(res, 409, '用户名「' + uv.username + '」已被注册，可直接登录或换一个用户名。', 'USERNAME_TAKEN', 'username');
          }
          return;
        }
        console.error('[cloud] 注册失败:', e && e.message || e);
        fail(res, 503, '账号服务暂时不可用，请稍后重试。', 'AUTH_UNAVAILABLE');
      }
      return;
    }

    if (pathname === '/api/auth/login' && method === 'POST') {
      const jb = await readJsonBody(req, 8 * 1024);
      if (jb.error) { fail(res, jb.error.status, jb.error.error, jb.error.code); return; }
      const raw = jb.data;
      const account = String(raw.account == null ? '' : raw.account).trim().slice(0, 254);
      const password = String(raw.password == null ? '' : raw.password);
      if (!account || !password) {
        fail(res, 400, '请输入邮箱与密码。', 'BAD_INPUT', !account ? 'account' : 'password');
        return;
      }
      const acctKey = ip + '|' + (normalizeEmail(account) || normalizeUsername(account));
      if (!loginIpFail.check(ip) || !loginAcctFail.check(acctKey)) {
        fail(res, 429, '尝试次数过多，请稍后再试。', 'RATE_LIMITED');
        return;
      }
      try {
        const user = await authStore.findByLogin(account);
        let passOk = false;
        if (user) passOk = await verifyPassword(password, user.passwordHash);
        else await burnPasswordCheck(password);
        if (!user || !passOk) {
          loginIpFail.hit(ip);
          loginAcctFail.hit(acctKey);
          fail(res, 401, '邮箱或密码不正确。', 'BAD_CREDENTIALS', 'password');
          return;
        }
        if (user.blocked) {
          fail(res, 403, '该账号已被管理员停用，暂时无法登录。', 'ACCOUNT_BLOCKED', 'account');
          return;
        }
        loginAcctFail.reset(acctKey);
        await authStore.touchLogin(user.username);
        const remember = !(raw.remember === false || raw.remember === 'false' || raw.remember === 0);
        const sess = await issueSession(user, remember, req);
        json(res, 200, { ok: true, token: sess.token, expiresAt: sess.expiresAt, user: publicUser(user) });
      } catch (e) {
        console.error('[cloud] 登录失败:', e && e.message || e);
        fail(res, 503, '账号服务暂时不可用，请稍后重试。', 'AUTH_UNAVAILABLE');
      }
      return;
    }

    if (pathname === '/api/auth/me' && method === 'GET') {
      try {
        const s = await sessionOf(req);
        if (!s) { fail(res, 401, '登录状态已失效，请重新登录。', 'UNAUTHENTICATED'); return; }
        json(res, 200, { ok: true, user: publicUser(s.user), expiresAt: s.sess.expiresAt });
      } catch (e) {
        console.error('[cloud] 会话校验失败:', e && e.message || e);
        fail(res, 503, '账号服务暂时不可用，请稍后重试。', 'AUTH_UNAVAILABLE');
      }
      return;
    }

    if (pathname === '/api/auth/logout' && method === 'POST') {
      try {
        const token = bearerToken(req);
        if (token && token.length >= 20 && token.length <= 200) await authStore.deleteSession(hashToken(token));
        json(res, 200, { ok: true });
      } catch (e) {
        console.error('[cloud] 退出登录失败:', e && e.message || e);
        json(res, 200, { ok: true });
      }
      return;
    }

    if (pathname === '/api/auth/name' && method === 'POST') {
      try {
        const s = await sessionOf(req);
        if (!s) { fail(res, 401, '登录状态已失效，请重新登录。', 'UNAUTHENTICATED'); return; }
        const jb = await readJsonBody(req, 4 * 1024);
        if (jb.error) { fail(res, jb.error.status, jb.error.error, jb.error.code); return; }
        const nv = validateDisplayName(jb.data.name);
        if (!nv.ok) { fail(res, 400, nv.error, 'BAD_NAME', nv.field); return; }
        const user = await authStore.updateName(s.user.username, nv.name);
        if (!user) { fail(res, 404, '账号不存在。', 'NOT_FOUND'); return; }
        json(res, 200, { ok: true, user: publicUser(user) });
      } catch (e) {
        console.error('[cloud] 修改昵称失败:', e && e.message || e);
        fail(res, 503, '账号服务暂时不可用，请稍后重试。', 'AUTH_UNAVAILABLE');
      }
      return;
    }

    /* 绑定 / 换绑邮箱：需要已登录会话 + 当前密码确认；无邮件服务，因此不做邮件验证码 */
    if (pathname === '/api/auth/email' && method === 'POST') {
      try {
        const s = await sessionOf(req);
        if (!s) { fail(res, 401, '登录状态已失效，请重新登录。', 'UNAUTHENTICATED'); return; }
        const jb = await readJsonBody(req, 4 * 1024);
        if (jb.error) { fail(res, jb.error.status, jb.error.error, jb.error.code); return; }
        const raw = jb.data;
        const ev = validateEmail(raw.email);
        if (!ev.ok) { fail(res, 400, ev.error, 'BAD_EMAIL', ev.field); return; }
        const password = String(raw.password == null ? '' : raw.password);
        if (!password) { fail(res, 400, '请输入当前登录密码以确认身份。', 'BAD_INPUT', 'password'); return; }
        const currentEmail = normalizeEmail(s.user.email);
        if (currentEmail && currentEmail === ev.email) {
          fail(res, 400, '新邮箱与当前邮箱相同，无需修改。', 'EMAIL_SAME', 'email');
          return;
        }
        const acctKey = ip + '|' + s.user.username;
        if (!loginIpFail.check(ip) || !loginAcctFail.check(acctKey)) {
          fail(res, 429, '尝试次数过多，请稍后再试。', 'RATE_LIMITED');
          return;
        }
        const passOk = await verifyPassword(password, s.user.passwordHash);
        if (!passOk) {
          loginIpFail.hit(ip);
          loginAcctFail.hit(acctKey);
          fail(res, 403, '当前密码不正确，请重新输入。', 'BAD_PASSWORD', 'password');
          return;
        }
        loginAcctFail.reset(acctKey);
        const taken = await authStore.findByEmail(ev.email);
        if (taken && taken.username !== s.user.username) {
          fail(res, 409, '邮箱「' + ev.email + '」已被其他账号使用，请换一个邮箱。', 'EMAIL_TAKEN', 'email');
          return;
        }
        const out = await authStore.updateEmail(s.user.username, ev.email);
        if (!out || !out.ok) {
          if (out && out.error === 'EMAIL_TAKEN') {
            fail(res, 409, '邮箱「' + ev.email + '」已被其他账号使用，请换一个邮箱。', 'EMAIL_TAKEN', 'email');
          } else {
            fail(res, 404, '账号不存在。', 'NOT_FOUND');
          }
          return;
        }
        json(res, 200, { ok: true, user: publicUser(out.user) });
      } catch (e) {
        console.error('[cloud] 修改邮箱失败:', e && e.message || e);
        fail(res, 503, '账号服务暂时不可用，请稍后重试。', 'AUTH_UNAVAILABLE');
      }
      return;
    }

    /* 管理接口：用 UPLOAD_TOKEN 保护；未配置口令时直接禁用 */
    if (pathname === '/api/auth/admin/users' && method === 'GET') {
      if (!config.uploadToken) { fail(res, 403, '未配置管理口令，管理接口已禁用。', 'ADMIN_DISABLED'); return; }
      if (!checkAuth(req, config)) { fail(res, 401, '需要管理口令（x-ls-token）。', 'AUTH_REQUIRED'); return; }
      try {
        json(res, 200, { ok: true, users: await authStore.listUsers() });
      } catch (e) {
        console.error('[cloud] 读取用户列表失败:', e && e.message || e);
        fail(res, 503, '账号服务暂时不可用，请稍后重试。', 'AUTH_UNAVAILABLE');
      }
      return;
    }
    const bm = /^\/api\/auth\/admin\/users\/([a-zA-Z][a-zA-Z0-9_]{3,19})\/block$/.exec(pathname);
    if (bm && method === 'POST') {
      if (!config.uploadToken) { fail(res, 403, '未配置管理口令，管理接口已禁用。', 'ADMIN_DISABLED'); return; }
      if (!checkAuth(req, config)) { fail(res, 401, '需要管理口令（x-ls-token）。', 'AUTH_REQUIRED'); return; }
      const jb = await readJsonBody(req, 2 * 1024);
      if (jb.error) { fail(res, jb.error.status, jb.error.error, jb.error.code); return; }
      try {
        const user = await authStore.setBlocked(bm[1].toLowerCase(), jb.data.blocked !== false);
        if (!user) { fail(res, 404, '账号不存在。', 'NOT_FOUND'); return; }
        json(res, 200, { ok: true, user: Object.assign({}, user, { id: user.username, cloud: true }) });
      } catch (e) {
        console.error('[cloud] 更新账号状态失败:', e && e.message || e);
        fail(res, 503, '账号服务暂时不可用，请稍后重试。', 'AUTH_UNAVAILABLE');
      }
      return;
    }

    if (['/api/auth/register', '/api/auth/login', '/api/auth/me', '/api/auth/logout', '/api/auth/name', '/api/auth/email', '/api/auth/admin/users'].indexOf(pathname) >= 0 || bm) {
      fail(res, 405, '不支持的请求方法。', 'METHOD_NOT_ALLOWED');
      return;
    }
    fail(res, 404, '接口不存在。', 'NOT_FOUND');
  }

  /* ---------- 周榜统计（免上传口令，独立限流） ---------- */
  async function handleStatsApi(req, res, method, ip) {
    if (method === 'GET' || method === 'HEAD') {
      try {
        const doc = await stats.read();
        json(res, 200, {
          ok: true,
          week: doc.week,
          start: doc.start,
          end: doc.end,
          nextAt: doc.nextAt,
          updatedAt: doc.updatedAt,
          weights: STAT_WEIGHTS,
          items: doc.items,
          archive: doc.archive
        });
      } catch (e) {
        console.error('[cloud] 读取周榜失败:', e && e.message || e);
        json(res, 503, { ok: false, error: '周榜服务暂时不可用', code: 'STATS_UNAVAILABLE' });
      }
      return;
    }
    if (method === 'POST') {
      if (!allowStats(ip)) {
        json(res, 429, { ok: false, error: '操作过于频繁，请稍后再试', code: 'RATE_LIMITED' });
        return;
      }
      const jb = await readJsonBody(req, 2 * 1024);
      if (jb.error) { json(res, jb.error.status, { ok: false, error: jb.error.error, code: jb.error.code }); return; }
      const raw = jb.data || {};
      const id = String(raw.id || '');
      const type = String(raw.type || '');
      if (!/^[a-z0-9_-]{1,40}$/i.test(id)) { json(res, 400, { ok: false, error: '作品编号不合法', code: 'BAD_ID' }); return; }
      if (STAT_TYPES.indexOf(type) < 0) { json(res, 400, { ok: false, error: '统计类型不支持', code: 'BAD_TYPE' }); return; }
      const visitor = typeof raw.visitor === 'string' ? raw.visitor.slice(0, 64) : '';
      try {
        const out = await stats.record(id, type, visitor, ip);
        json(res, 200, { ok: true, id: id, type: type, week: out.week, item: out.item, score: out.score });
      } catch (e) {
        json(res, 400, { ok: false, error: e && e.message || '记录失败', code: 'STATS_FAILED' });
      }
      return;
    }
    json(res, 405, { ok: false, error: '不支持的请求方法', code: 'METHOD_NOT_ALLOWED' });
  }

  /* ---------- 作品 / 项目下载（重新打成 ZIP，或输出单文件 HTML） ---------- */
  function queryOf(req) {
    try { return new URL(req.url || '/', 'http://localhost').searchParams; } catch (e) { return new URLSearchParams(); }
  }
  function escapeHtmlText(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  }
  function contentDisposition(name, ext) {
    const base = String(name || 'work').replace(/[\\/:*?"<>|\u0000-\u001f]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 48) || 'work';
    const full = base + '.' + ext;
    let asciiBase = base.replace(/[^\x20-\x7e]/g, '').replace(/["\\]/g, '').replace(/\s+/g, '-').replace(/^[-.]+|[-.]+$/g, '');
    if (!asciiBase) asciiBase = 'linkseep-work';
    const ascii = asciiBase + '.' + ext;
    const enc = encodeURIComponent(full).replace(/['()*]/g, (c) => '%' + c.charCodeAt(0).toString(16).toUpperCase());
    return 'attachment; filename="' + ascii + '"; filename*=UTF-8\'\'' + enc;
  }
  function sendDownload(req, res, buffer, out) {
    res.writeHead(200, {
      'Content-Type': out.type || (out.ext === 'zip' ? 'application/zip' : 'application/octet-stream'),
      'Content-Length': buffer.length,
      'Content-Disposition': contentDisposition(out.name, out.ext),
      'Cache-Control': 'no-store',
      'X-Content-Type-Options': 'nosniff'
    });
    res.end(req.method === 'HEAD' ? undefined : buffer);
  }
  async function projectFilesZip(projectId, meta) {
    const list = [];
    const paths = (meta && Array.isArray(meta.files) ? meta.files : []).map((f) => (f && f.path) || '').filter((p) => p && isAllowedExt(p));
    for (const rel of paths) {
      let got = null;
      try { got = await store.driver.readFile(projectId, rel); } catch (e) { got = null; }
      if (!got) continue;
      let buf = got.buffer;
      if (!buf && got.filePath) { try { buf = fs.readFileSync(got.filePath); } catch (e) { buf = null; } }
      if (buf) list.push({ path: rel, buffer: buf });
    }
    if (!list.length) return null;
    return createZip(list);
  }
  function codeSourceBundle(work) {
    const code = work.code || {};
    const css = String(code.css || '');
    const js = String(code.js || '').replace(/<\/script/gi, '<\\/script');
    let html = String(code.html || '');
    if (!html && (css || js)) {
      html = '<!DOCTYPE html>\n<html lang="zh-CN">\n<head>\n<meta charset="utf-8">\n<meta name="viewport" content="width=device-width, initial-scale=1">\n<title>' +
        escapeHtmlText(work.title || '作品') + '</title>\n</head>\n<body>\n</body>\n</html>';
    }
    let doc = html;
    if (css) {
      const block = '<style>\n' + css + '\n</style>';
      doc = /<\/head>/i.test(doc) ? doc.replace(/<\/head>/i, block + '\n</head>') : (block + '\n' + doc);
    }
    if (js) {
      const block = '<script>\n' + js + '\n</script>';
      doc = /<\/body>/i.test(doc) ? doc.replace(/<\/body>/i, block + '\n</body>') : (doc + '\n' + block);
    }
    const readme = '# ' + (work.title || '作品') + '\n\n作者：' + (work.author || '匿名创作者') +
      (work.summary ? '\n\n' + work.summary : '') +
      '\n\n## 使用方式\n\n解压后直接双击 `index.html` 用浏览器打开即可运行（无需安装依赖）。\n' +
      '\n来源：LinkSeep 项目页 · 作品编号 ' + work.id + '\n';
    return { combined: doc, files: [{ path: 'index.html', buffer: Buffer.from(doc, 'utf8') }, { path: 'README.md', buffer: Buffer.from(readme, 'utf8') }] };
  }
  async function buildWorkDownload(work, format) {
    if (work.cloudDemo && work.cloudDemo.id) {
      let meta = null;
      try { meta = await metaStore.getProject(work.cloudDemo.id); } catch (e) { meta = null; }
      if (meta) {
        const zip = await projectFilesZip(work.cloudDemo.id, meta);
        if (zip) return { buffer: zip, ext: 'zip', name: work.title || work.id };
      }
    }
    if (work.code && (work.code.html || work.code.css || work.code.js)) {
      const src = codeSourceBundle(work);
      if (format === 'html') {
        return { buffer: Buffer.from(src.combined, 'utf8'), ext: 'html', name: work.title || work.id, type: 'text/html; charset=utf-8' };
      }
      return { buffer: createZip(src.files), ext: 'zip', name: work.title || work.id };
    }
    return null;
  }
  async function handleWorkDownload(req, res, id, ip) {
    if (!/^[a-z0-9_-]{1,40}$/i.test(id)) { json(res, 400, { ok: false, error: '作品编号不合法', code: 'BAD_ID' }); return; }
    let work = null;
    try {
      const list = await metaStore.listWorks();
      work = (list || []).find((w) => w && w.id === id) || null;
    } catch (e) { work = null; }
    const format = String(queryOf(req).get('format') || '').toLowerCase();
    const visitor = queryOf(req).get('v') || '';
    if (!work) {
      /* 也允许直接按托管项目编号下载（作品 id 与 cloudDemo 项目 id 一致时可省略作品记录） */
      let meta = null;
      try { meta = await metaStore.getProject(id); } catch (e) { meta = null; }
      if (meta) {
        const zip = await projectFilesZip(id, meta);
        if (zip) {
          sendDownload(req, res, zip, { ext: 'zip', name: id });
          if (req.method === 'GET') { try { await stats.record(id, 'download', visitor, ip); } catch (e) {} }
          return;
        }
      }
      json(res, 404, { ok: false, error: '这件作品没有可下载的文件', code: 'NO_DOWNLOAD' });
      return;
    }
    let out = null;
    try { out = await buildWorkDownload(work, format); } catch (e) { out = null; }
    if (!out) { json(res, 404, { ok: false, error: '这件作品没有可下载的文件（作者未上传文件包或源代码）', code: 'NO_DOWNLOAD' }); return; }
    sendDownload(req, res, out.buffer, out);
    if (req.method === 'GET') {
      try { await stats.record(work.id, 'download', visitor, ip); } catch (e) {}
    }
  }
  async function handleProjectDownload(req, res, id, ip) {
    if (!ID_RE.test(id)) { json(res, 400, { ok: false, error: '项目编号不合法', code: 'BAD_ID' }); return; }
    let meta = null;
    try { meta = await metaStore.getProject(id); } catch (e) { meta = null; }
    if (!meta) { json(res, 404, { ok: false, error: '项目不存在或已过期', code: 'NOT_FOUND' }); return; }
    const zip = await projectFilesZip(id, meta);
    if (!zip) { json(res, 404, { ok: false, error: '项目里没有可打包的文件', code: 'NO_DOWNLOAD' }); return; }
    sendDownload(req, res, zip, { ext: 'zip', name: id });
    if (req.method === 'GET') {
      try { await stats.record(id, 'download', queryOf(req).get('v') || '', ip); } catch (e) {}
    }
  }

  async function handleApi(req, res, pathname) {
    apiHeaders(req, res, config);
    const method = req.method || 'GET';
    if (method === 'OPTIONS') { res.writeHead(204); res.end(); return; }
    const ip = clientIp(req, config);

    if (pathname === '/api/health' && method === 'GET') {
      json(res, 200, {
        ok: true,
        name: 'linkseep-cloud',
        storage: store.name,
        meta: metaStore.name || 'local',
        auth: authStore.name || 'local',
        maxUploadBytes: config.maxUploadBytes,
        maxExtractedBytes: config.maxExtractedBytes,
        maxEntryBytes: config.maxEntryBytes,
        maxFiles: config.maxFiles,
        maxWorks: config.maxWorks,
        maxUsers: config.maxUsers,
        authRequired: !!config.uploadToken,
        previewMode: config.previewBaseUrl ? (config.previewBaseUrl.indexOf('{id}') >= 0 ? 'subdomain' : 'custom') : (config.previewRootDomain ? 'subdomain' : (store.driver && typeof store.driver.projectBaseUrl === 'function' && store.driver.projectBaseUrl('probe') ? 'object-storage' : 'path'))
      });
      return;
    }

    if (pathname === '/api/auth' || pathname.startsWith('/api/auth/')) {
      await handleAuthApi(req, res, pathname, ip);
      return;
    }

    if (method === 'GET' || method === 'HEAD') {
      if (!allowApiRead(ip)) {
        fail(res, 429, '请求过于频繁，请稍后再试', 'RATE_LIMITED');
        return;
      }
    }

    /* 周榜统计与作品下载：公开接口（访客可点赞 / 收藏 / 下载），单独限流，不要求上传口令 */
    if (pathname === '/api/stats') {
      await handleStatsApi(req, res, method, ip);
      return;
    }
    const workDl = /^\/api\/works\/([a-z0-9_-]+)\/download$/i.exec(pathname);
    if (workDl) {
      if (method !== 'GET' && method !== 'HEAD') { json(res, 405, { ok: false, error: '不支持的请求方法', code: 'METHOD_NOT_ALLOWED' }); return; }
      await handleWorkDownload(req, res, workDl[1], ip);
      return;
    }
    const projDl = /^\/api\/projects\/([a-z0-9_-]+)\/download$/i.exec(pathname);
    if (projDl) {
      if (method !== 'GET' && method !== 'HEAD') { json(res, 405, { ok: false, error: '不支持的请求方法', code: 'METHOD_NOT_ALLOWED' }); return; }
      await handleProjectDownload(req, res, projDl[1], ip);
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
      res.writeHead(405, Object.assign({ 'Content-Type': 'text/plain; charset=utf-8' }, previewBaseHeaders()));
      res.end('Method Not Allowed');
      return;
    }
    if (!allowPreview(clientIp(req, config))) {
      res.writeHead(429, Object.assign({ 'Content-Type': 'text/plain; charset=utf-8', 'Retry-After': '60' }, previewBaseHeaders()));
      res.end('Too Many Requests');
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
      'Referrer-Policy': 'strict-origin-when-cross-origin',
      /* 无论通过 iframe 还是新窗口直接打开，用户上传页面都处于不透明源（opaque origin），
         无法读取本站 localStorage / 会话 token，也无法以本站身份调用 /api */
      'Content-Security-Policy': PREVIEW_CSP
    };
  }
  function sendText(res, status, txt) {
    res.writeHead(status, Object.assign({ 'Content-Type': 'text/plain; charset=utf-8' }, previewBaseHeaders()));
    res.end(txt);
  }
  function sendNotFoundPage(res, msg) {
    const html = '<!doctype html><html lang="zh-CN"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>预览不存在</title><body style="margin:0;padding:40px;font-family:system-ui,sans-serif;background:#0d1526;color:#dbe7ff;line-height:1.8"><h1 style="font-size:19px;color:#7fe2ff;margin:0 0 8px">预览不可用</h1><p style="margin:0;color:#aebdd8">' + String(msg || '没有找到这个预览') + '</p></body></html>';
    res.writeHead(404, Object.assign({
      'Content-Type': 'text/html; charset=utf-8',
      'Cache-Control': 'no-store'
    }, previewBaseHeaders()));
    res.end(html);
  }

  /* ---------- 主站静态文件 ---------- */
  const DENY_TOP = new Set(['server', 'node_modules', '.git', '.workbuddy', 'scripts', 'github-skills']);
  const DENY_FILES = new Set(['render.yaml', 'package.json', 'package-lock.json', 'readme.txt', '.deploy.env', 'composer.json']);
  function serveSite(req, res, pathname) {
    if (req.method !== 'GET' && req.method !== 'HEAD') {
      res.writeHead(405, Object.assign({ 'Content-Type': 'text/plain; charset=utf-8' }, siteSecurityHeaders(req)));
      res.end('Method Not Allowed');
      return;
    }
    let decoded;
    try { decoded = decodeURIComponent(pathname); } catch (e) { res.writeHead(400); res.end('Bad Request'); return; }
    if (decoded.indexOf('\0') >= 0 || decoded.includes('\\') || decoded.includes('..')) { res.writeHead(400); res.end('Bad Request'); return; }
    const segs = decoded.split('/').filter(Boolean);
    if (segs.length && (DENY_TOP.has(segs[0].toLowerCase()) || (segs[0].startsWith('.') && segs[0] !== '.well-known'))) {
      notFound(req, res);
      return;
    }
    if (segs.length === 1 && DENY_FILES.has(segs[0].toLowerCase())) { notFound(req, res); return; }
    if (segs.some((s) => s.startsWith('.') && !(segs[0] === '.well-known'))) { notFound(req, res); return; }
    const rootResolved = path.resolve(config.root);
    let file = path.resolve(rootResolved, segs.join('/'));
    if (file !== rootResolved && !file.startsWith(rootResolved + path.sep)) { notFound(req, res); return; }
    fs.stat(file, (err, st) => {
      if (!err && st.isDirectory()) { file = path.join(file, 'index.html'); return sendFile(file); }
      if (err) return notFound(req, res);
      sendFile(file);
      function sendFile(f) {
        fs.stat(f, (e2, s2) => {
          if (e2 || !s2.isFile()) return notFound(req, res);
          const ext = path.extname(f).toLowerCase();
          const relName = path.basename(f).toLowerCase();
          const headers = Object.assign({
            'Content-Type': mimeOf(f),
            'Content-Length': s2.size,
            'Cache-Control': (ext === '.html' || relName === 'sw.js') ? 'no-cache' : 'public, max-age=3600'
          }, siteSecurityHeaders(req));
          res.writeHead(200, headers);
          if (req.method === 'HEAD') { res.end(); return; }
          fs.createReadStream(f).on('error', () => { try { res.destroy(); } catch (e3) {} }).pipe(res);
        });
      }
    });
  }
  function notFound(req, res) {
    const custom = path.join(config.root, '404.html');
    fs.readFile(custom, (e, buf) => {
      if (e) { res.writeHead(404, Object.assign({ 'Content-Type': 'text/plain; charset=utf-8' }, siteSecurityHeaders(req))); res.end('404 Not Found'); return; }
      res.writeHead(404, Object.assign({ 'Content-Type': 'text/html; charset=utf-8', 'Content-Length': buf.length, 'Cache-Control': 'no-cache' }, siteSecurityHeaders(req)));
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
        if (!pid) { notFound(req, res); return; }
        if (slash < 0 && req.method === 'GET') {
          res.writeHead(302, { Location: '/p/' + pid + '/' });
          res.end();
          return;
        }
        await servePreview(req, res, pid, subPath);
        return;
      }

      if (!allowSite(clientIp(req, config))) {
        res.writeHead(429, Object.assign({ 'Content-Type': 'text/plain; charset=utf-8', 'Retry-After': '60' }, siteSecurityHeaders(req)));
        res.end('Too Many Requests');
        return;
      }
      serveSite(req, res, pathname);
    } catch (err) {
      if (res.headersSent) { try { res.destroy(); } catch (e) {} return; }
      if (err instanceof UploadError) {
        apiHeaders(req, res, config);
        json(res, err.status || 400, { ok: false, error: err.message, code: err.code || 'BAD_UPLOAD' });
        return;
      }
      console.error('[cloud] 未处理错误:', err && err.stack || err);
      apiHeaders(req, res, config);
      json(res, 500, { ok: false, error: '服务器内部错误', code: 'INTERNAL' });
    }
  }

  return { handler, config, store, metaStore, authStore };
}

function createServer(env, deps) {
  const app = createApp(env, deps);
  const server = http.createServer({
    maxHeaderSize: 16 * 1024,
    headersTimeout: 20000,
    requestTimeout: 300000,
    keepAliveTimeout: 65000
  }, app.handler);
  server.app = app;
  return server;
}

if (require.main === module) {
  const server = createServer(process.env);
  const c = server.app.config;
  server.listen(c.port, c.host, () => {
    console.log('[cloud] LinkSeep Cloud 已启动');
    console.log('        站点目录 : ' + c.root);
    console.log('        数据目录 : ' + c.dataDir + '（文件驱动：' + server.app.store.name + ' / 元数据驱动：' + (server.app.metaStore.name || 'local') + ' / 账号存储：' + (server.app.authStore.name || 'local') + '）');
    console.log('        访问地址 : http://localhost:' + c.port + '/');
    console.log('        站点来源 : ' + (c.publicOrigin || '按请求 Host 推导') + '（CORS 白名单：' + (c.corsOrigins.length ? c.corsOrigins.join(', ') : '仅同源') + '）');
    console.log('        预览模式 : ' + (c.previewBaseUrl ? c.previewBaseUrl + '（自定义/子域名）' : (c.previewRootDomain ? '<id>.' + c.previewRootDomain + '（独立子域名）' : '路径 /p/<id>/')));
    console.log('        安全防护 : 安全响应头已启用 / 预览 sandbox / 分维度限流 / 账号 ' + (server.app.authStore.name === 'neon' ? 'Neon 持久化' : '本地文件持久化'));
    console.log('        上传口令 : ' + (c.uploadToken ? '已启用' : '未启用（公开可上传，公网部署建议设置 UPLOAD_TOKEN）'));
    console.log('        限额     : 单次上传 ' + Math.round(c.maxUploadBytes / MB) + 'MB / 解压后 ' + Math.round(c.maxExtractedBytes / MB) + 'MB / 单文件 ' + Math.round(c.maxEntryBytes / MB) + 'MB / ' + c.maxFiles + ' 个文件 / 账号上限 ' + c.maxUsers);
  });
}

module.exports = { createServer, createApp, loadConfig, cleanWork };
