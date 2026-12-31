/* =========================================================
   LinkSeep Cloud 部署配置（前端放 Filebase、后端放 Render 时使用）
   ---------------------------------------------------------
   · 同源部署（本地 node server/index.js 或纯静态 + 同域后端）：
     保持 apiBase 为空字符串即可，project-cloud.js 会请求同源 /api/*
   · 前端在 Filebase、后端在 Render（当前部署）：主站前端由 Render 直接托管，
     与 /api 同源，保持 apiBase 为空即可，无需改写此文件
   · 当前同源部署（前端与 /api 均由 https://linkseep-cloud.onrender.com 提供）：
     保持 apiBase 为空字符串即可，project-cloud.js 与 auth.js 都会请求同源 /api/*
   · 若以后把前端放到别的静态空间（需跨源访问 Render 后端）：
     手工把 apiBase 改成后端地址，并同步在 Render 设置 CORS_ORIGINS 白名单：
     apiBase: 'https://linkseep-cloud.onrender.com'
   ========================================================= */
window.LS_CLOUD_CONFIG = window.LS_CLOUD_CONFIG || { apiBase: '', token: '' };
