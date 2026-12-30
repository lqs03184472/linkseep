/* =========================================================
   LinkSeep Cloud 部署配置（前端放 Filebase、后端放 Render 时使用）
   ---------------------------------------------------------
   · 同源部署（本地 node server/index.js 或纯静态 + 同域后端）：
     保持 apiBase 为空字符串即可，project-cloud.js 会请求同源 /api/*
   · 前端在 Filebase（S3 兼容静态桶）、后端在 Render：
     scripts/s3-sync.mjs 上传时会根据环境变量 LS_CLOUD_API_BASE
     自动生成此文件并上传为 https://<桶>.s3.filebase.io/cloud-config.js
     也可以手工把 apiBase 改成 Render 服务地址，例如：
     apiBase: 'https://linkseep-cloud.onrender.com'
   ========================================================= */
window.LS_CLOUD_CONFIG = window.LS_CLOUD_CONFIG || { apiBase: '', token: '' };
