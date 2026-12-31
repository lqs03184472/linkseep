/* =========================================================
   MIME 与上传文件白名单（静态托管后端）
   ---------------------------------------------------------
   · 只允许浏览器可直接展示/运行的静态资源类型
   · 明确拒绝服务端可执行脚本与隐藏配置文件
   ========================================================= */
'use strict';

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.htm': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.cjs': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.map': 'application/json; charset=utf-8',
  '.txt': 'text/plain; charset=utf-8',
  '.md': 'text/markdown; charset=utf-8',
  '.xml': 'application/xml; charset=utf-8',
  '.csv': 'text/csv; charset=utf-8',
  '.webmanifest': 'application/manifest+json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.gif': 'image/gif',
  '.webp': 'image/webp',
  '.avif': 'image/avif',
  '.ico': 'image/x-icon',
  '.bmp': 'image/bmp',
  '.woff': 'font/woff',
  '.woff2': 'font/woff2',
  '.ttf': 'font/ttf',
  '.otf': 'font/otf',
  '.eot': 'application/vnd.ms-fontobject',
  '.mp3': 'audio/mpeg',
  '.m4a': 'audio/mp4',
  '.wav': 'audio/wav',
  '.ogg': 'audio/ogg',
  '.mp4': 'video/mp4',
  '.webm': 'video/webm',
  '.ogv': 'video/ogg',
  '.mov': 'video/quicktime',
  '.wasm': 'application/wasm',
  '.pdf': 'application/pdf',
  '.glb': 'model/gltf-binary',
  '.gltf': 'model/gltf+json',
  '.obj': 'text/plain; charset=utf-8',
  '.mpd': 'application/dash+xml',
  '.m3u8': 'application/vnd.apple.mpegurl',
  '.ts': 'video/mp2t',
  '.zip': 'application/zip',
  '.yml': 'text/yaml; charset=utf-8',
  '.yaml': 'text/yaml; charset=utf-8'
};

/* 允许上传的扩展名（与 MIME 表一致的静态资源 + 少量常见文本）；下载型文件不进入上传白名单 */
const ALLOWED_EXT = new Set(Object.keys(MIME));
['.zip', '.yml', '.yaml'].forEach((e) => ALLOWED_EXT.delete(e));

/* 明确拒绝的危险类型（即便被误加入 MIME 表也先拦截） */
const BLOCKED_EXT = new Set([
  '.php', '.phtml', '.php3', '.php4', '.php5', '.phar',
  '.jsp', '.jspx', '.asp', '.aspx', '.ashx', '.asmx', '.cshtml', '.vbhtml',
  '.cgi', '.pl', '.py', '.rb', '.lua', '.sh', '.bash', '.zsh', '.bat', '.cmd', '.ps1', '.vbs', '.wsf',
  '.exe', '.dll', '.so', '.dylib', '.com', '.msi', '.scr',
  '.html.hta', '.hta', '.reg', '.lnk',
  '.htaccess', '.htpasswd', '.env', '.ini', '.conf', '.config'
]);

/* 自动忽略的目录与文件（与前端 project-files.js 保持一致） */
const SKIP_DIRS = new Set([
  'node_modules', '.git', '.svn', '.hg', '__MACOSX',
  '.cache', '.parcel-cache', '.next', '.nuxt', '.turbo',
  '.idea', '.vscode', 'coverage'
]);
const SKIP_FILES = new Set(['.DS_Store', 'Thumbs.db', 'desktop.ini', 'package-lock.json', 'pnpm-lock.yaml', 'yarn.lock']);

function extOf(p) {
  const s = String(p || '');
  const base = s.slice(s.lastIndexOf('/') + 1);
  const i = base.lastIndexOf('.');
  return i <= 0 ? '' : base.slice(i).toLowerCase();
}

function mimeOf(p) {
  return MIME[extOf(p)] || 'application/octet-stream';
}

function isAllowedExt(p) {
  const base = String(p || '').slice(String(p || '').lastIndexOf('/') + 1);
  if (!base || base.startsWith('.')) return false;
  const lower = base.toLowerCase();
  if (BLOCKED_EXT.has(lower)) return false;
  if (lower.endsWith('.php') || lower.endsWith('.asp') || lower.endsWith('.jsp')) return false;
  const ext = extOf(p);
  if (!ext) return false;
  return ALLOWED_EXT.has(ext) && !BLOCKED_EXT.has(ext);
}

module.exports = { MIME, ALLOWED_EXT, BLOCKED_EXT, SKIP_DIRS, SKIP_FILES, extOf, mimeOf, isAllowedExt };
