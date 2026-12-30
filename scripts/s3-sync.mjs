#!/usr/bin/env node
/* =========================================================
   LinkSeep · 把静态前端同步到 S3 兼容对象存储（默认 Filebase：s3.filebase.io）
   ---------------------------------------------------------
   用法：
     S3_ACCESS_KEY_ID=xxx S3_SECRET_ACCESS_KEY=xxx \
     LS_CLOUD_API_BASE=https://linkseep-cloud.onrender.com \
     node scripts/s3-sync.mjs

   环境变量：
     S3_ENDPOINT          端点（默认 https://s3.filebase.io）
     S3_REGION            区域（默认 auto，Filebase 固定用 auto）
     S3_ACCESS_KEY_ID / S3_SECRET_ACCESS_KEY    Filebase Access Key / Secret Key
                          （兼容 FILEBASE_KEY / FILEBASE_SECRET 别名）
     S3_WEB_BUCKET        前端桶名（也可用 WEB_BUCKET；默认 linkseep-web）
     S3_PREFIX            上传前缀（默认空，即桶根目录；如 web/）
     S3_ACL               上传对象 ACL（Filebase 默认 public-read；桶需为 Public）
     S3_PUBLIC_BASE_URL   前端公开地址（默认按 Filebase 端点推导为
                          https://<桶名>.s3.filebase.io，仅用于打印验证地址）
     LS_CLOUD_API_BASE    Render 后端地址（如 https://linkseep-cloud.onrender.com）
                          提供时会生成 cloud-config.js 一并上传，让 Filebase 上的页面请求 Render 的 /api/*
     DRY_RUN=1 或 --dry-run   只列出将上传的文件，不发起网络请求

   上传内容：根目录下的 *.html / *.js / *.css、feed.xml、robots.txt、sitemap.xml、
             site.webmanifest 以及 assets/ 目录下全部文件；server/、scripts/、node_modules/、
             隐藏目录与 README/package 等开发文件不会上传。
   ========================================================= */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { S3Driver } = require('../server/lib/storage.js');

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const argv = process.argv.slice(2);
const dryRun = argv.includes('--dry-run') || process.env.DRY_RUN === '1';

const ROOT_EXT = /\.(html|js|css)$/i;
const ROOT_EXTRA = new Set(['site.webmanifest', 'feed.xml', 'robots.txt', 'sitemap.xml', 'favicon.ico']);
const SKIP_ROOT = new Set(['README.txt', 'cloud-config.js']);

function collectFiles() {
  const out = [];
  for (const name of fs.readdirSync(ROOT)) {
    const p = path.join(ROOT, name);
    const st = fs.statSync(p);
    if (st.isDirectory()) continue;
    if (SKIP_ROOT.has(name)) continue;
    if (!ROOT_EXT.test(name) && !ROOT_EXTRA.has(name)) continue;
    out.push({ rel: name, file: p });
  }
  const assetsDir = path.join(ROOT, 'assets');
  if (fs.existsSync(assetsDir)) {
    (function walk(dir, relBase) {
      for (const name of fs.readdirSync(dir)) {
        if (name.startsWith('.') || name.startsWith('_')) continue;
        const p = path.join(dir, name);
        const rel = relBase + '/' + name;
        const st = fs.statSync(p);
        if (st.isDirectory()) walk(p, rel);
        else if (st.isFile()) out.push({ rel, file: p });
      }
    })(assetsDir, 'assets');
  }
  out.sort((a, b) => a.rel.localeCompare(b.rel));
  return out;
}

function cloudConfigContent(apiBase) {
  return '/* 自动生成：Filebase 静态前端 → Render 后端 API 地址 */\n' +
    'window.LS_CLOUD_CONFIG = window.LS_CLOUD_CONFIG || { apiBase: ' + JSON.stringify(apiBase) + ', token: \'\' };\n';
}

function buildEnv() {
  const endpoint = String(process.env.S3_ENDPOINT || 'https://s3.filebase.io').trim().replace(/\/+$/, '');
  let host = '';
  try { host = new URL(endpoint).hostname; } catch (e) { throw new Error('S3_ENDPOINT 不是合法 URL：' + endpoint); }
  const isFilebase = /(^|\.)filebase\.(io|com)$/i.test(host);
  const bucket = String(process.env.S3_WEB_BUCKET || process.env.WEB_BUCKET || process.env.S3_BUCKET || 'linkseep-web').trim();
  let publicBaseUrl = String(process.env.S3_PUBLIC_BASE_URL || process.env.WEB_PUBLIC_BASE_URL || '').trim().replace(/\/+$/, '');
  if (!publicBaseUrl && isFilebase && bucket) publicBaseUrl = 'https://' + bucket + '.' + host;
  let apiBase = String(process.env.LS_CLOUD_API_BASE || '').trim().replace(/\/+$/, '');
  if (apiBase && !/^https?:\/\//i.test(apiBase)) throw new Error('LS_CLOUD_API_BASE 必须是 http(s):// 开头的 Render 服务地址');
  return {
    endpoint,
    region: String(process.env.S3_REGION || 'auto').trim() || 'auto',
    bucket,
    accessKeyId: String(process.env.S3_ACCESS_KEY_ID || process.env.FILEBASE_KEY || '').trim(),
    secretAccessKey: String(process.env.S3_SECRET_ACCESS_KEY || process.env.FILEBASE_SECRET || '').trim(),
    prefix: String(process.env.S3_PREFIX || '').trim(),
    publicBaseUrl,
    acl: process.env.S3_ACL != null ? String(process.env.S3_ACL).trim() : (isFilebase ? 'public-read' : ''),
    isFilebase,
    apiBase
  };
}

async function main() {
  const env = buildEnv();
  const files = collectFiles();
  let total = 0;
  for (const f of files) total += fs.statSync(f.file).size;
  const configContent = env.apiBase ? Buffer.from(cloudConfigContent(env.apiBase), 'utf8') : null;
  const extraBytes = configContent ? configContent.length : 0;

  if (dryRun) {
    console.log('[s3-sync] DRY RUN 共 ' + files.length + ' 个文件，约 ' + ((total + extraBytes) / 1024).toFixed(1) + ' KB');
    console.log('[s3-sync] 目标：' + env.endpoint + ' / 桶 ' + env.bucket + ' → 公开地址 ' + (env.publicBaseUrl || '(未设置)'));
    if (configContent) console.log('[s3-sync] 将生成 cloud-config.js → apiBase = ' + env.apiBase);
    else console.log('[s3-sync] 未设置 LS_CLOUD_API_BASE：沿用仓库里的 cloud-config.js（apiBase 为空，请求同源 /api）');
    console.log(files.slice(0, 12).map((f) => '  ' + f.rel).join('\n') + (files.length > 12 ? '\n  … 其余 ' + (files.length - 12) + ' 个' : ''));
    return;
  }

  if (!env.endpoint || !env.bucket || !env.accessKeyId || !env.secretAccessKey) {
    console.error('[s3-sync] 缺少配置：需要 S3_ENDPOINT、S3_WEB_BUCKET（或 S3_BUCKET）、S3_ACCESS_KEY_ID、S3_SECRET_ACCESS_KEY');
    process.exit(1);
  }

  const driver = new S3Driver({
    endpoint: env.endpoint,
    region: env.region,
    bucket: env.bucket,
    accessKeyId: env.accessKeyId,
    secretAccessKey: env.secretAccessKey,
    prefix: env.prefix,
    publicBaseUrl: env.publicBaseUrl,
    acl: env.acl,
    forcePathStyle: '1'
  });

  let done = 0;
  for (const f of files) {
    const buf = fs.readFileSync(f.file);
    const isSw = f.rel === 'sw.js';
    const cacheControl = /\.html?$/i.test(f.rel) || isSw ? 'no-cache' : 'public, max-age=3600';
    await driver.putObject(f.rel, buf, { cacheControl });
    done++;
    if (done % 10 === 0 || done === files.length) console.log('[s3-sync] 已上传 ' + done + '/' + files.length + '：' + f.rel);
  }
  const cfg = configContent || fs.readFileSync(path.join(ROOT, 'cloud-config.js'));
  await driver.putObject('cloud-config.js', cfg, { contentType: 'text/javascript; charset=utf-8', cacheControl: 'no-cache' });
  console.log('[s3-sync] 已上传 cloud-config.js' + (configContent ? '（apiBase=' + env.apiBase + '）' : '（同源模式）'));

  console.log('[s3-sync] 完成：共 ' + (files.length + 1) + ' 个文件 → ' + (env.publicBaseUrl || '(未推导出公开地址)') + '/');
  console.log('[s3-sync] 提示：Filebase 公开访问不会解析目录默认页，主站入口用 /index.html；上传项目若在另一个公开桶，请给该桶配置 CORS（AllowedOrigins *、AllowedMethods GET/HEAD）。');
}

main().catch((err) => {
  console.error('[s3-sync] 失败：' + (err && err.message ? err.message : err));
  process.exit(1);
});
