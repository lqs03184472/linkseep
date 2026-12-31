/* =========================================================
   LinkSeep · 精选作品内置互动实验室 work-labs.js
   ---------------------------------------------------------
   1) 为 5 件精选作品提供可离线运行、可查看源码的真实互动 Demo
   2) 提供统一的「在线体验」弹窗与「一键复刻」到演练场的交接
   3) 安全约束：所有用户/演示代码只在 sandbox="allow-scripts" iframe 中运行，
      文档内 CSP 禁用一切网络请求；页面 DOM 展示一律使用 textContent / 转义。
   ========================================================= */
(function () {
  'use strict';

  var HANDOFF_KEY = 'linkseep.play.handoff';
  var BASE_CSS = "html{-webkit-text-size-adjust:100%}*{box-sizing:border-box}body{margin:0;padding:16px;font-family:-apple-system,BlinkMacSystemFont,'PingFang SC','Microsoft YaHei',sans-serif;font-size:14px;line-height:1.6;color:#172033;background:#f8fbff}button,input,select{font:inherit}button{cursor:pointer}button:focus-visible,input:focus-visible{outline:2px solid #2563eb;outline-offset:2px}";

  var LABS = {
    tide: {
      id: 'tide',
      name: '潮汐之后 · 情绪潮汐画廊',
      short: '潮汐之后',
      tagline: '拖动潮位滑杆改变海面的呼吸，切换六幕光影，收藏属于你的那一刻。',
      skills: ['Canvas 波浪', '光影插值', '滑杆交互'],
      html: '<main class="ocean" id="ocean">\n  <canvas id="sea" aria-label="随潮位与场景变化的海浪动画"></canvas>\n  <div class="shade"></div>\n  <div class="hud">\n    <div class="top"><span class="kicker">AFTER THE TIDE</span><span class="count" id="sceneNo">01 / 06</span></div>\n    <div class="poem">\n      <h1 id="sceneTitle">夜航前的一小时</h1>\n      <p id="sceneLine">海把今天没说完的话，一遍遍推回岸边。</p>\n    </div>\n    <div class="dots" id="dots" role="group" aria-label="选择章节"></div>\n    <div class="panel">\n      <label for="mood">潮位强度 <b id="moodVal">42%</b></label>\n      <input id="mood" type="range" min="0" max="100" value="42">\n      <div class="row">\n        <button type="button" id="prev">上一幕</button>\n        <button type="button" id="next" class="primary">下一幕</button>\n        <button type="button" id="keep">收藏此刻</button>\n      </div>\n      <p class="status" id="status" role="status">已收藏 0 个瞬间</p>\n    </div>\n  </div>\n</main>',
      css: 'body{padding:0;background:#06101d;color:#f2f8ff}\n.ocean{position:relative;min-height:400px;height:100vh;max-height:640px;overflow:hidden;background:#0a1b2e}\n#sea{position:absolute;inset:0;width:100%;height:100%}\n.shade{position:absolute;inset:0;background:linear-gradient(180deg,rgba(3,8,18,.45),transparent 32%,rgba(3,8,18,.68));pointer-events:none}\n.hud{position:relative;z-index:1;height:100%;min-height:400px;padding:22px 24px;display:flex;flex-direction:column;justify-content:space-between}\n.top{display:flex;justify-content:space-between;align-items:center;font-size:11px;letter-spacing:.2em;color:rgba(230,244,255,.78)}\n.poem{max-width:460px;margin-top:auto;margin-bottom:18px;text-shadow:0 4px 24px rgba(0,0,0,.45)}\n.poem h1{margin:0 0 8px;font-size:clamp(24px,4.6vw,38px);font-weight:700;letter-spacing:.04em}\n.poem p{margin:0;font-size:15px;color:rgba(232,243,255,.88)}\n.dots{display:flex;gap:7px;margin-bottom:12px}\n.dots button{width:26px;height:5px;padding:0;border:0;border-radius:99px;background:rgba(255,255,255,.26);transition:background .2s,width .2s}\n.dots button.is-on{width:42px;background:#8fe9ff}\n.panel{padding:14px 16px;border-radius:16px;background:rgba(9,20,35,.62);border:1px solid rgba(175,220,255,.2);backdrop-filter:blur(10px)}\n.panel label{display:flex;justify-content:space-between;font-size:12.5px;color:#d5e8ff}\n.panel input{width:100%;margin:6px 0 10px;accent-color:#67e8f9}\n.row{display:grid;grid-template-columns:1fr 1.2fr 1.1fr;gap:8px}\n.row button{padding:8px 6px;border-radius:10px;border:1px solid rgba(190,225,255,.26);background:rgba(255,255,255,.07);color:#eef7ff;font-size:13px;font-weight:600}\n.row button.primary{background:#38bdf8;border-color:#38bdf8;color:#062033}\n.status{margin:8px 0 0;font-size:12px;color:#a9d8f5}',
      js: 'var scenes = [\n  { t: "夜航前的一小时", line: "海把今天没说完的话，一遍遍推回岸边。", hue: 198, bg: "#071a2c" },\n  { t: "月光落在礁石上", line: "潮水退去以后，所有坚硬的轮廓都开始发光。", hue: 218, bg: "#0d1938" },\n  { t: "风的来信", line: "有些抵达不需要声音，只要一阵刚好路过的风。", hue: 176, bg: "#062b2d" },\n  { t: "深蓝色的停顿", line: "允许自己慢下来，是这一天最勇敢的决定。", hue: 242, bg: "#11173a" },\n  { t: "第一束晨光", line: "天色亮起来的时候，昨夜的潮已经走远了。", hue: 24, bg: "#2b1d24" },\n  { t: "回到岸边", line: "把看过的海收进口袋，继续往前走。", hue: 158, bg: "#0a2826" }\n];\n' +
        'var idx = 0, mood = 42, saved = 0, phase = 0;\n' +
        'var canvas = document.getElementById("sea"), ctx = canvas.getContext("2d");\n' +
        'var dotsBox = document.getElementById("dots");\n' +
        'function drawDots() {\n  dotsBox.innerHTML = "";\n  scenes.forEach(function (s, i) {\n    var b = document.createElement("button");\n    b.type = "button";\n    b.className = i === idx ? "is-on" : "";\n    b.setAttribute("aria-label", "第 " + (i + 1) + " 幕：" + s.t);\n    b.setAttribute("aria-pressed", i === idx ? "true" : "false");\n    b.addEventListener("click", function () { go(i); });\n    dotsBox.appendChild(b);\n  });\n}\n' +
        'function go(n) {\n  idx = (n + scenes.length) % scenes.length;\n  document.getElementById("sceneTitle").textContent = scenes[idx].t;\n  document.getElementById("sceneLine").textContent = scenes[idx].line;\n  document.getElementById("sceneNo").textContent = "0" + (idx + 1) + " / 06";\n  drawDots();\n}\n' +
        'document.getElementById("prev").addEventListener("click", function () { go(idx - 1); });\n' +
        'document.getElementById("next").addEventListener("click", function () { go(idx + 1); });\n' +
        'document.getElementById("mood").addEventListener("input", function (e) {\n  mood = Number(e.target.value);\n  document.getElementById("moodVal").textContent = mood + "%";\n});\n' +
        'document.getElementById("keep").addEventListener("click", function () {\n  saved += 1;\n  document.getElementById("status").textContent = "已收藏「" + scenes[idx].t + "」· 共 " + saved + " 个瞬间";\n});\n' +
        'function resize() {\n  var dpr = Math.min(window.devicePixelRatio || 1, 2);\n  canvas.width = canvas.clientWidth * dpr;\n  canvas.height = canvas.clientHeight * dpr;\n  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);\n}\n' +
        'window.addEventListener("resize", resize);\n' +
        'function frame() {\n  var w = canvas.clientWidth, h = canvas.clientHeight;\n  if (w && h) {\n    var s = scenes[idx], amp = 6 + mood * 0.22, speed = 0.012 + mood * 0.00045;\n    phase += speed;\n    var sky = ctx.createLinearGradient(0, 0, 0, h);\n    sky.addColorStop(0, s.bg);\n    sky.addColorStop(0.52, "hsl(" + s.hue + ", 45%, " + (20 + mood * 0.12) + "%)");\n    sky.addColorStop(1, "#040b15");\n    ctx.fillStyle = sky;\n    ctx.fillRect(0, 0, w, h);\n    var glow = ctx.createRadialGradient(w * 0.72, h * 0.32, 4, w * 0.72, h * 0.32, w * 0.36);\n    glow.addColorStop(0, "hsla(" + s.hue + ", 95%, 78%, " + (0.18 + mood * 0.003) + ")");\n    glow.addColorStop(1, "hsla(" + s.hue + ", 90%, 60%, 0)");\n    ctx.fillStyle = glow;\n    ctx.fillRect(0, 0, w, h);\n    for (var l = 0; l < 6; l++) {\n      ctx.beginPath();\n      var base = h * (0.44 + l * 0.085);\n      for (var x = 0; x <= w; x += 8) {\n        var y = base + Math.sin(x * 0.008 + phase * (1 + l * 0.16) + l * 1.7) * amp * (0.5 + l * 0.16)\n          + Math.sin(x * 0.019 - phase * 1.4 + l) * amp * 0.35;\n        if (x === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);\n      }\n      ctx.lineTo(w, h); ctx.lineTo(0, h); ctx.closePath();\n      ctx.fillStyle = "hsla(" + (s.hue + l * 4) + ", 70%, " + (24 + l * 4) + "%, " + (0.28 + l * 0.09) + ")";\n      ctx.fill();\n    }\n  }\n  requestAnimationFrame(frame);\n}\n' +
        'resize(); go(0); requestAnimationFrame(frame);'
    },

    flora: {
      id: 'flora',
      name: '玻璃植物 · 实时生成器',
      short: '玻璃植物',
      tagline: '调参数、换色盘、培育新种子：用 Canvas 实时长出一株半透明的玻璃花。',
      skills: ['Canvas 曲线', '随机种子', '参数化生成'],
      html: '<main class="studio">\n  <div class="stage">\n    <div class="seed" id="seedTag">SEED #4821</div>\n    <canvas id="flower" aria-label="根据参数实时绘制的玻璃花"></canvas>\n    <p class="hint">每次修改参数都会即时重绘</p>\n  </div>\n  <div class="ctrl">\n    <p class="kicker">GLASS FLORA LAB</p>\n    <h1>培育一株玻璃花</h1>\n    <div class="presets" role="group" aria-label="配色方案">\n      <button type="button" data-hue="196" class="is-on">晨雾蓝</button>\n      <button type="button" data-hue="274">极光紫</button>\n      <button type="button" data-hue="338">珊瑚粉</button>\n      <button type="button" data-hue="156">翡翠绿</button>\n    </div>\n    <label for="petals">花瓣数量 <b id="petalsV">7</b></label>\n    <input id="petals" type="range" min="4" max="12" value="7">\n    <label for="layers">花层数 <b id="layersV">4</b></label>\n    <input id="layers" type="range" min="2" max="6" value="4">\n    <label for="curl">花瓣弧度 <b id="curlV">58</b></label>\n    <input id="curl" type="range" min="15" max="95" value="58">\n    <button type="button" id="grow" class="primary">培育新一株</button>\n    <p class="status" id="status" role="status">当前种子 #4821 · 点击「培育新一株」随机生长</p>\n  </div>\n</main>',
      css: 'body{background:#f4f7fc;color:#17233c}\n.studio{display:grid;grid-template-columns:minmax(0,1.15fr) minmax(240px,.85fr);gap:16px;align-items:stretch;min-height:380px}\n.stage{position:relative;display:grid;place-items:center;border-radius:22px;overflow:hidden;background:radial-gradient(circle at 50% 42%,#1b3158,#090f22 76%);box-shadow:inset 0 0 0 1px rgba(130,180,255,.18);height:390px;min-height:390px}\n#flower{position:absolute;inset:0;width:100%;height:100%;min-height:0;display:block}\n.seed{position:absolute;top:14px;left:16px;z-index:2;font:600 11px/1.4 ui-monospace,monospace;letter-spacing:.14em;color:rgba(220,238,255,.78)}\n.hint{position:absolute;bottom:10px;margin:0;font-size:11px;color:rgba(210,228,255,.62)}\n.ctrl{padding:20px;border-radius:22px;background:#fff;border:1px solid #e3eaf6;box-shadow:0 10px 30px rgba(30,60,110,.07)}\n.kicker{margin:0;font-size:11px;font-weight:700;letter-spacing:.18em;color:#3b82f6}\n.ctrl h1{margin:4px 0 14px;font-size:23px;color:#0f1e3a}\n.presets{display:grid;grid-template-columns:repeat(4,1fr);gap:6px;margin-bottom:14px}\n.presets button{padding:7px 2px;font-size:12px;border-radius:9px;border:1px solid #dbe5f5;background:#f7faff;color:#2a3b5c}\n.presets button.is-on{background:#0f1e3a;color:#fff;border-color:#0f1e3a}\n.ctrl label{display:flex;justify-content:space-between;font-size:13px;font-weight:600;color:#334464;margin-top:8px}\n.ctrl input{width:100%;accent-color:#2563eb;margin:4px 0 4px}\n.primary{width:100%;margin-top:12px;padding:11px;border:0;border-radius:12px;background:linear-gradient(135deg,#2563eb,#06b6d4);color:#fff;font-weight:700;font-size:14.5px;box-shadow:0 8px 20px rgba(37,99,235,.24)}\n.status{margin:10px 0 0;font-size:11.5px;color:#64748b}\n@media(max-width:620px){.studio{grid-template-columns:1fr}.stage{height:320px;min-height:320px}}',
      js: 'var seed = 4821, hue = 196;\n' +
        'var cv = document.getElementById("flower"), ctx = cv.getContext("2d");\n' +
        'function rnd(s) { var x = Math.sin(s * 9301 + 49297) * 233280; return x - Math.floor(x); }\n' +
        'function draw() {\n' +
        '  var petals = Number(document.getElementById("petals").value);\n' +
        '  var layers = Number(document.getElementById("layers").value);\n' +
        '  var curl = Number(document.getElementById("curl").value) / 100;\n' +
        '  var w = cv.clientWidth, h = cv.clientHeight, dpr = Math.min(window.devicePixelRatio || 1, 2);\n' +
        '  if (cv.width !== w * dpr || cv.height !== h * dpr) { cv.width = w * dpr; cv.height = h * dpr; }\n' +
        '  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);\n' +
        '  ctx.clearRect(0, 0, w, h);\n' +
        '  var cx = w / 2, cy = h * 0.52, R = Math.min(w, h) * 0.37;\n' +
        '  var halo = ctx.createRadialGradient(cx, cy, 2, cx, cy, R * 1.45);\n' +
        '  halo.addColorStop(0, "hsla(" + hue + ",95%,70%,.34)"); halo.addColorStop(1, "hsla(" + hue + ",90%,60%,0)");\n' +
        '  ctx.fillStyle = halo; ctx.beginPath(); ctx.arc(cx, cy, R * 1.45, 0, Math.PI * 2); ctx.fill();\n' +
        '  for (var l = layers - 1; l >= 0; l--) {\n' +
        '    var lr = R * (0.36 + (l + 1) / layers * 0.72);\n' +
        '    for (var i = 0; i < petals; i++) {\n' +
        '      var a = (Math.PI * 2 * i) / petals + l * 0.42 + rnd(seed + l) * 0.08;\n' +
        '      ctx.save(); ctx.translate(cx, cy); ctx.rotate(a);\n' +
        '      var lg = ctx.createLinearGradient(0, 0, lr, lr * 0.18);\n' +
        '      lg.addColorStop(0, "hsla(" + (hue + l * 7) + ", 100%, 86%, .88)");\n' +
        '      lg.addColorStop(0.55, "hsla(" + (hue + 18) + ", 92%, 68%, .48)");\n' +
        '      lg.addColorStop(1, "hsla(" + (hue + 42) + ", 90%, 76%, .16)");\n' +
        '      ctx.fillStyle = lg;\n' +
        '      ctx.strokeStyle = "hsla(" + (hue + 12) + ", 100%, 92%, .58)";\n' +
        '      ctx.lineWidth = 1.1;\n' +
        '      ctx.beginPath(); ctx.moveTo(0, 0);\n' +
        '      ctx.bezierCurveTo(lr * 0.32, -lr * curl, lr * 0.88, -lr * curl * 0.85, lr, 0);\n' +
        '      ctx.bezierCurveTo(lr * 0.88, lr * curl * 0.85, lr * 0.32, lr * curl, 0, 0);\n' +
        '      ctx.closePath(); ctx.fill(); ctx.stroke(); ctx.restore();\n' +
        '    }\n' +
        '  }\n' +
        '  var core = ctx.createRadialGradient(cx - 4, cy - 4, 1, cx, cy, R * 0.17);\n' +
        '  core.addColorStop(0, "#fff"); core.addColorStop(0.45, "hsl(" + (hue + 20) + ", 100%, 80%)"); core.addColorStop(1, "hsla(" + hue + ", 90%, 50%, 0)");\n' +
        '  ctx.fillStyle = core; ctx.beginPath(); ctx.arc(cx, cy, R * 0.17, 0, Math.PI * 2); ctx.fill();\n' +
        '}\n' +
        '["petals", "layers", "curl"].forEach(function (id) {\n' +
        '  document.getElementById(id).addEventListener("input", function (e) {\n' +
        '    document.getElementById(id + "V").textContent = e.target.value;\n' +
        '    draw();\n' +
        '  });\n' +
        '});\n' +
        'document.querySelectorAll(".presets button").forEach(function (b) {\n' +
        '  b.addEventListener("click", function () {\n' +
        '    hue = Number(b.getAttribute("data-hue"));\n' +
        '    document.querySelectorAll(".presets button").forEach(function (x) { x.classList.toggle("is-on", x === b); });\n' +
        '    draw();\n' +
        '  });\n' +
        '});\n' +
        'document.getElementById("grow").addEventListener("click", function () {\n' +
        '  seed = Math.floor(1000 + Math.random() * 8999);\n' +
        '  document.getElementById("petals").value = String(5 + Math.floor(Math.random() * 7));\n' +
        '  document.getElementById("layers").value = String(3 + Math.floor(Math.random() * 4));\n' +
        '  document.getElementById("curl").value = String(35 + Math.floor(Math.random() * 50));\n' +
        '  ["petals", "layers", "curl"].forEach(function (id) { document.getElementById(id + "V").textContent = document.getElementById(id).value; });\n' +
        '  document.getElementById("seedTag").textContent = "SEED #" + seed;\n' +
        '  document.getElementById("status").textContent = "已培育出新一株 · 种子 #" + seed + "（试试调大花瓣弧度）";\n' +
        '  draw();\n' +
        '});\n' +
        'window.addEventListener("resize", draw);\n' +
        'draw();'
    },

    route: {
      id: 'route',
      name: '夜行航线 · 轨迹回放',
      short: '夜行航线',
      tagline: '回放夜间航线轨迹，暂停、调速、点击城市节点查看航线详情（模拟数据）。',
      skills: ['轨迹动画', '贝塞尔曲线', '状态回放'],
      html: '<main class="map-app">\n  <div class="topbar">\n    <div><p class="kicker">NIGHT ROUTE · 模拟航班数据</p><h1>城市夜航轨迹</h1></div>\n    <span class="clock" id="clock">23:00</span>\n  </div>\n  <div class="map-wrap">\n    <canvas id="map" aria-label="城市夜航路线动画"></canvas>\n    <div class="legend"><span><i class="dot-a"></i>航线节点</span><span><i class="dot-b"></i>飞行轨迹</span></div>\n  </div>\n  <div class="bar">\n    <button type="button" id="play" class="primary" aria-pressed="true">暂停回放</button>\n    <input id="prog" type="range" min="0" max="1000" value="120" aria-label="回放进度">\n    <div class="speeds" role="group" aria-label="播放速度">\n      <button type="button" data-sp="1" class="is-on">1×</button>\n      <button type="button" data-sp="2">2×</button>\n      <button type="button" data-sp="4">4×</button>\n    </div>\n  </div>\n  <div class="cities" id="cities" role="group" aria-label="查看城市航线"></div>\n  <div class="detail" id="detail" aria-live="polite"></div>\n</main>',
      css: 'body{background:#070c19;color:#eaf2ff}\n.map-app{max-width:780px;margin:0 auto}\n.topbar{display:flex;justify-content:space-between;align-items:center;padding:4px 2px 12px}\n.kicker{margin:0;font-size:10.5px;letter-spacing:.16em;color:#67e8f9}\n.topbar h1{margin:3px 0 0;font-size:22px}\n.clock{font:600 22px/1 ui-monospace,monospace;padding:8px 12px;border-radius:12px;background:rgba(103,232,249,.1);border:1px solid rgba(103,232,249,.25);color:#a5f3fc}\n.map-wrap{position:relative;border-radius:20px;overflow:hidden;background:#0a1326;border:1px solid rgba(130,170,240,.2);min-height:270px}\n#map{display:block;width:100%;height:270px}\n.legend{position:absolute;top:12px;right:12px;display:flex;gap:12px;padding:6px 10px;border-radius:99px;background:rgba(6,12,24,.72);font-size:11px;color:#b8c9e6}\n.legend i{display:inline-block;width:7px;height:7px;border-radius:50%;margin-right:4px}\n.dot-a{background:#67e8f9}.dot-b{background:#a78bfa}\n.bar{display:grid;grid-template-columns:auto 1fr auto;gap:12px;align-items:center;padding:14px 0 10px}\n.bar button{border:1px solid rgba(150,190,255,.25);background:rgba(255,255,255,.05);color:#e6f0ff;border-radius:10px;padding:8px 12px;font-weight:600}\n.bar button.primary{background:#22d3ee;border-color:#22d3ee;color:#06202b;min-width:96px}\n.bar input{width:100%;accent-color:#22d3ee}\n.speeds{display:flex;gap:4px}\n.speeds button{padding:7px 9px!important;font-size:12px}\n.speeds button.is-on{background:rgba(34,211,238,.2);border-color:#22d3ee;color:#a5f3fc}\n.cities{display:flex;flex-wrap:wrap;gap:7px;margin-bottom:10px}\n.cities button{padding:6px 11px;border-radius:99px;border:1px solid rgba(150,190,255,.22);background:rgba(255,255,255,.04);color:#cbd8f0;font-size:12.5px}\n.cities button.is-on{border-color:#67e8f9;background:rgba(103,232,249,.16);color:#fff}\n.detail{padding:12px 14px;border-radius:14px;background:rgba(20,32,58,.8);border:1px solid rgba(130,170,240,.16);font-size:13px;color:#d4e2fa;min-height:48px}',
      js: 'var nodes = [\n  { n: "上海", x: .78, y: .42 }, { n: "北京", x: .60, y: .22 },\n  { n: "深圳", x: .63, y: .80 }, { n: "成都", x: .28, y: .58 },\n  { n: "西安", x: .38, y: .38 }, { n: "杭州", x: .80, y: .58 }\n];\n' +
        'var links = [[0,1,1550,"京沪夜航快线"],[0,2,1380,"沪深沿海夜班"],[0,3,1760,"沪蓉跨江航线"],[1,3,1660,"京蓉西部走廊"],[1,4,1160,"京西北干线"],[3,2,1430,"成渝深南向航线"],[4,5,1280,"丝路华东支线"]];\n' +
        'var playing = true, speed = 1, t = 0.12, selected = 0, last = performance.now();\n' +
        'var cv = document.getElementById("map"), ctx = cv.getContext("2d");\n' +
        'var citiesBox = document.getElementById("cities");\n' +
        'function routeDetail(i) {\n' +
        '  var c = nodes[i], out = links.filter(function (l) { return l[0] === i || l[1] === i; });\n' +
        '  var names = out.map(function (l) { return nodes[l[0] === i ? l[1] : l[0]].n; }).join("、");\n' +
        '  document.getElementById("detail").textContent = c.n + " 节点：连接 " + out.length + " 条模拟夜航线路（" + names + "）。点击上方城市可切换高亮；数据为演示用模拟值。";\n' +
        '  Array.prototype.forEach.call(citiesBox.children, function (b, k) { b.classList.toggle("is-on", k === i); b.setAttribute("aria-pressed", k === i ? "true" : "false"); });\n' +
        '}\n' +
        'nodes.forEach(function (c, i) {\n' +
        '  var b = document.createElement("button"); b.type = "button"; b.textContent = c.n;\n' +
        '  b.addEventListener("click", function () { selected = i; routeDetail(i); });\n' +
        '  citiesBox.appendChild(b);\n' +
        '});\n' +
        'document.getElementById("play").addEventListener("click", function () {\n' +
        '  playing = !playing;\n' +
        '  this.textContent = playing ? "暂停回放" : "继续回放";\n' +
        '  this.setAttribute("aria-pressed", playing ? "true" : "false");\n' +
        '});\n' +
        'document.getElementById("prog").addEventListener("input", function (e) { t = Number(e.target.value) / 1000; });\n' +
        'document.querySelectorAll(".speeds button").forEach(function (b) {\n' +
        '  b.addEventListener("click", function () {\n' +
        '    speed = Number(b.getAttribute("data-sp"));\n' +
        '    document.querySelectorAll(".speeds button").forEach(function (x) { x.classList.toggle("is-on", x === b); });\n' +
        '  });\n' +
        '});\n' +
        'function pointOn(a, b, p, lift) {\n' +
        '  var mx = (a.x + b.x) / 2, my = (a.y + b.y) / 2 - lift;\n' +
        '  var u = 1 - p;\n' +
        '  return { x: (u * u * a.x + 2 * u * p * mx + p * p * b.x) * cv.clientWidth, y: (u * u * a.y + 2 * u * p * my + p * p * b.y) * cv.clientHeight };\n' +
        '}\n' +
        'function draw(now) {\n' +
        '  var dt = Math.min(0.05, (now - last) / 1000); last = now;\n' +
        '  if (playing) t = (t + dt * 0.11 * speed) % 1;\n' +
        '  document.getElementById("prog").value = String(Math.round(t * 1000));\n' +
        '  var mins = 23 * 60 + Math.round(t * 120);\n' +
        '  document.getElementById("clock").textContent = String(Math.floor(mins / 60) % 24).padStart(2, "0") + ":" + String(mins % 60).padStart(2, "0");\n' +
        '  var w = cv.clientWidth, h = cv.clientHeight, dpr = Math.min(window.devicePixelRatio || 1, 2);\n' +
        '  if (cv.width !== w * dpr || cv.height !== h * dpr) { cv.width = w * dpr; cv.height = h * dpr; }\n' +
        '  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);\n' +
        '  ctx.fillStyle = "#0a1326"; ctx.fillRect(0, 0, w, h);\n' +
        '  ctx.strokeStyle = "rgba(100,150,230,.07)"; ctx.lineWidth = 1;\n' +
        '  for (var gx = 0; gx < w; gx += 32) { ctx.beginPath(); ctx.moveTo(gx, 0); ctx.lineTo(gx, h); ctx.stroke(); }\n' +
        '  for (var gy = 0; gy < h; gy += 32) { ctx.beginPath(); ctx.moveTo(0, gy); ctx.lineTo(w, gy); ctx.stroke(); }\n' +
        '  links.forEach(function (l, li) {\n' +
        '    var a = nodes[l[0]], b = nodes[l[1]], active = l[0] === selected || l[1] === selected;\n' +
        '    ctx.beginPath();\n' +
        '    for (var s = 0; s <= 32; s++) { var pt = pointOn(a, b, s / 32, 0.12); if (!s) ctx.moveTo(pt.x, pt.y); else ctx.lineTo(pt.x, pt.y); }\n' +
        '    ctx.strokeStyle = active ? "rgba(167,139,250,.8)" : "rgba(103,232,249,.22)";\n' +
        '    ctx.lineWidth = active ? 2 : 1.2; ctx.stroke();\n' +
        '    var pt = pointOn(a, b, (t + li * 0.13) % 1, 0.12);\n' +
        '    ctx.beginPath(); ctx.arc(pt.x, pt.y, active ? 4.5 : 3, 0, Math.PI * 2);\n' +
        '    ctx.fillStyle = active ? "#c4b5fd" : "#67e8f9"; ctx.shadowColor = "#22d3ee"; ctx.shadowBlur = 12; ctx.fill(); ctx.shadowBlur = 0;\n' +
        '  });\n' +
        '  nodes.forEach(function (n, i) {\n' +
        '    var x = n.x * w, y = n.y * h, on = i === selected;\n' +
        '    ctx.beginPath(); ctx.arc(x, y, on ? 8 : 5.5, 0, Math.PI * 2);\n' +
        '    ctx.fillStyle = on ? "#67e8f9" : "#172b4d"; ctx.strokeStyle = "#67e8f9"; ctx.lineWidth = 2; ctx.fill(); ctx.stroke();\n' +
        '    ctx.font = "600 12px sans-serif"; ctx.fillStyle = on ? "#ffffff" : "#b7c8e8";\n' +
        '    ctx.fillText(n.n, x + 9, y + 4);\n' +
        '  });\n' +
        '  requestAnimationFrame(draw);\n' +
        '}\n' +
        'routeDetail(0);\n' +
        'requestAnimationFrame(draw);'
    },

    grove: {
      id: 'grove',
      name: '静默之林 · 声景合成播放器',
      short: '静默之林',
      tagline: '用 Web Audio 实时合成雨声、风声与林间音钵，调一版属于自己的白噪音。',
      skills: ['Web Audio', '滤波白噪音', '频谱可视化'],
      html: '<main class="grove">\n  <div class="hero-g">\n    <canvas id="viz" width="480" height="120" aria-hidden="true"></canvas>\n    <p class="kicker">SILENT GROVE · WEB AUDIO</p>\n    <h1>把森林搬进耳机里</h1>\n    <p class="sub" id="subText">尚未播放 · 点击开始，声音由浏览器本地实时合成</p>\n    <button type="button" id="toggle" class="play-btn" aria-pressed="false">开始聆听</button>\n  </div>\n  <div class="mixer">\n    <div class="presets" role="group" aria-label="场景预设">\n      <button type="button" data-preset="0" class="is-on">雨后清晨</button>\n      <button type="button" data-preset="1">深夜溪流</button>\n      <button type="button" data-preset="2">月下微风</button>\n    </div>\n    <label for="rain">细雨沙沙 <b id="rainV">65%</b></label>\n    <input id="rain" type="range" min="0" max="100" value="65">\n    <label for="wind">林间风声 <b id="windV">40%</b></label>\n    <input id="wind" type="range" min="0" max="100" value="40">\n    <label for="bowl">音钵泛音 <b id="bowlV">35%</b></label>\n    <input id="bowl" type="range" min="0" max="100" value="35">\n    <p class="tip">提示：音频完全本地合成，不下载任何音频文件；关闭页面或暂停即停止发声。</p>\n  </div>\n</main>',
      css: 'body{background:#071310;color:#eafaf3}\n.grove{max-width:760px;margin:0 auto}\n.hero-g{position:relative;text-align:center;padding:20px 20px 22px;border-radius:22px;background:radial-gradient(circle at 50% 20%,rgba(45,212,191,.22),rgba(7,19,16,.9) 70%);border:1px solid rgba(110,231,183,.2);overflow:hidden}\n#viz{width:100%;max-width:420px;height:88px;display:block;margin:0 auto 4px}\n.kicker{margin:0;font-size:10.5px;letter-spacing:.2em;color:#6ee7b7}\n.hero-g h1{margin:6px 0 6px;font-size:26px}\n.sub{margin:0 0 14px;font-size:12.5px;color:#a7d7c5}\n.play-btn{padding:11px 32px;border:0;border-radius:999px;background:linear-gradient(135deg,#34d399,#2dd4bf);color:#04231b;font-weight:700;font-size:15px;box-shadow:0 8px 26px rgba(45,212,191,.28)}\n.play-btn.is-on{background:#134e4a;color:#a7f3d0;box-shadow:none;border:1px solid rgba(110,231,183,.35)}\n.mixer{margin-top:14px;padding:16px 18px;border-radius:20px;background:rgba(16,36,29,.9);border:1px solid rgba(110,231,183,.16)}\n.presets{display:grid;grid-template-columns:repeat(3,1fr);gap:8px;margin-bottom:12px}\n.presets button{padding:9px 4px;border-radius:11px;border:1px solid rgba(110,231,183,.22);background:rgba(255,255,255,.03);color:#cdeee0;font-weight:600;font-size:12.5px}\n.presets button.is-on{background:rgba(52,211,153,.18);border-color:#34d399;color:#ecfdf5}\n.mixer label{display:flex;justify-content:space-between;font-size:13px;color:#d1fae5;margin-top:8px}\n.mixer input{width:100%;accent-color:#34d399}\n.tip{margin:10px 0 0;font-size:11.5px;color:#8cc7b2}',
      js: 'var ctx = null, master = null, analyser = null, gains = {}, timer = null, playing = false;\n' +
        'var presets = [[65, 40, 35], [30, 58, 45], [8, 78, 62]];\n' +
        'function noiseBuffer() {\n' +
        '  var len = ctx.sampleRate * 2, buf = ctx.createBuffer(1, len, ctx.sampleRate), d = buf.getChannelData(0), lastOut = 0;\n' +
        '  for (var i = 0; i < len; i++) { var w = Math.random() * 2 - 1; d[i] = (lastOut + 0.03 * w) / 1.03; lastOut = d[i]; d[i] *= 3.2; }\n' +
        '  return buf;\n' +
        '}\n' +
        'function chime() {\n' +
        '  if (!playing || !ctx || !master) return;\n' +
        '  var notes = [528, 639, 768, 888], f = notes[Math.floor(Math.random() * notes.length)];\n' +
        '  var o = ctx.createOscillator(), g = ctx.createGain(), t = ctx.currentTime;\n' +
        '  o.type = "sine"; o.frequency.value = f;\n' +
        '  g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(Math.max(0.001, gains.bowl.gain.value * 0.22), t + 0.04);\n' +
        '  g.gain.exponentialRampToValueAtTime(0.0001, t + 3.4);\n' +
        '  o.connect(g); g.connect(master); o.start(t); o.stop(t + 3.6);\n' +
        '}\n' +
        'function startAudio() {\n' +
        '  var AC = window.AudioContext || window.webkitAudioContext;\n' +
        '  if (!AC) { document.getElementById("subText").textContent = "当前浏览器不支持 Web Audio，请换新版浏览器"; return; }\n' +
        '  if (!ctx) {\n' +
        '    ctx = new AC(); master = ctx.createGain(); master.gain.value = 0.8;\n' +
        '    analyser = ctx.createAnalyser(); analyser.fftSize = 128;\n' +
        '    master.connect(analyser); analyser.connect(ctx.destination);\n' +
        '    function mkNoise(type, freq) {\n' +
        '      var src = ctx.createBufferSource(); src.buffer = noiseBuffer(); src.loop = true;\n' +
        '      var flt = ctx.createBiquadFilter(); flt.type = type; flt.frequency.value = freq;\n' +
        '      var g = ctx.createGain(); g.gain.value = 0;\n' +
        '      src.connect(flt); flt.connect(g); g.connect(master); src.start();\n' +
        '      return g;\n' +
        '    }\n' +
        '    gains.rain = mkNoise("bandpass", 1800); gains.rain.gain.value = Number(document.getElementById("rain").value) / 100 * 0.55;\n' +
        '    gains.wind = mkNoise("lowpass", 420); gains.wind.gain.value = Number(document.getElementById("wind").value) / 100 * 0.7;\n' +
        '  }\n' +
        '  if (ctx.resume) ctx.resume();\n' +
        '  if (timer) clearInterval(timer);\n' +
        '  timer = setInterval(chime, 2600); chime();\n' +
        '  playing = true;\n' +
        '  document.getElementById("toggle").textContent = "暂停聆听";\n' +
        '  document.getElementById("toggle").classList.add("is-on");\n' +
        '  document.getElementById("toggle").setAttribute("aria-pressed", "true");\n' +
        '  document.getElementById("subText").textContent = "正在播放 · 本地实时合成声景";\n' +
        '}\n' +
        'function stopAudio() {\n' +
        '  playing = false;\n' +
        '  if (timer) { clearInterval(timer); timer = null; }\n' +
        '  if (ctx && ctx.suspend) ctx.suspend();\n' +
        '  document.getElementById("toggle").textContent = "开始聆听";\n' +
        '  document.getElementById("toggle").classList.remove("is-on");\n' +
        '  document.getElementById("toggle").setAttribute("aria-pressed", "false");\n' +
        '  document.getElementById("subText").textContent = "已暂停 · 声音已停止";\n' +
        '}\n' +
        'document.getElementById("toggle").addEventListener("click", function () { if (playing) stopAudio(); else startAudio(); });\n' +
        '["rain", "wind", "bowl"].forEach(function (id) {\n' +
        '  document.getElementById(id).addEventListener("input", function (e) {\n' +
        '    var v = Number(e.target.value);\n' +
        '    document.getElementById(id + "V").textContent = v + "%";\n' +
        '    if (gains[id]) gains[id].gain.value = v / 100 * (id === "bowl" ? 0.6 : id === "rain" ? 0.55 : 0.7);\n' +
        '  });\n' +
        '});\n' +
        'document.querySelectorAll(".presets button").forEach(function (b) {\n' +
        '  b.addEventListener("click", function () {\n' +
        '    var p = presets[Number(b.getAttribute("data-preset"))];\n' +
        '    ["rain", "wind", "bowl"].forEach(function (id, k) {\n' +
        '      document.getElementById(id).value = String(p[k]);\n' +
        '      document.getElementById(id + "V").textContent = p[k] + "%";\n' +
        '      if (gains[id]) gains[id].gain.value = p[k] / 100 * (id === "bowl" ? 0.6 : id === "rain" ? 0.55 : 0.7);\n' +
        '    });\n' +
        '    document.querySelectorAll(".presets button").forEach(function (x) { x.classList.toggle("is-on", x === b); });\n' +
        '  });\n' +
        '});\n' +
        'var viz = document.getElementById("viz"), vctx = viz.getContext("2d");\n' +
        'function loop() {\n' +
        '  vctx.clearRect(0, 0, viz.width, viz.height);\n' +
        '  var bars = 36, bw = viz.width / bars;\n' +
        '  var data = new Uint8Array(64);\n' +
        '  if (analyser && playing) analyser.getByteFrequencyData(data);\n' +
        '  for (var i = 0; i < bars; i++) {\n' +
        '    var v = analyser && playing ? data[i + 2] / 255 : 0.08 + 0.05 * Math.sin(i * 0.6 + Date.now() * 0.0015);\n' +
        '    var bh = Math.max(4, v * viz.height * 1.5);\n' +
        '    vctx.fillStyle = "rgba(110,231,183," + (0.3 + v * 0.65) + ")";\n' +
        '    vctx.beginPath(); vctx.roundRect(i * bw + 2, (viz.height - bh) / 2, bw - 4, bh, 4); vctx.fill();\n' +
        '  }\n' +
        '  requestAnimationFrame(loop);\n' +
        '}\n' +
        'loop();'
    },

    garden: {
      id: 'garden',
      name: '悬浮花园 · 云上种植小程序',
      short: '悬浮花园',
      tagline: '选一颗种子种下、收集晨露浇水，看云上小岛从发芽到开花。',
      skills: ['状态机生长', 'SVG 图形', '小游戏数值循环'],
      html: '<main class="sky" id="sky">\n  <div class="head">\n    <div><p class="kicker">CLOUD GARDEN</p><h1>云上悬浮花园</h1></div>\n    <button type="button" id="modeBtn" class="mode" aria-pressed="false">切换暮色</button>\n  </div>\n  <div class="meters">\n    <span>晨露水滴 <b id="waterN">8</b></span>\n    <span>已开花 <b id="bloomN">0</b> / 6</span>\n    <button type="button" id="dewBtn">收集晨露 +3</button>\n  </div>\n  <div class="seeds" id="seeds" role="group" aria-label="选择种子"></div>\n  <div class="plots" id="plots" aria-label="种植地块"></div>\n  <p class="msg" id="msg" role="status">先选一颗种子，再点一块空地种下它；点已有植物可浇水成长。</p>\n</main>',
      css: 'body{background:#eef7ff;color:#1e293b}\n.sky{max-width:620px;margin:0 auto;padding:18px;border-radius:24px;background:linear-gradient(180deg,#dff2ff,#f5fbff 60%,#e9f7ef);border:1px solid #cde4f7;transition:background .3s,color .3s}\n.sky.dusk{background:linear-gradient(180deg,#1e1b4b,#312e81 58%,#1e293b);color:#eef2ff;border-color:#4c1d95}\n.head{display:flex;justify-content:space-between;align-items:center}\n.kicker{margin:0;font-size:10.5px;letter-spacing:.18em;color:#0ea5e9;font-weight:700}\n.sky.dusk .kicker{color:#c4b5fd}\n.head h1{margin:3px 0 0;font-size:22px}\n.mode{padding:7px 12px;border-radius:99px;border:1px solid rgba(14,165,233,.35);background:rgba(255,255,255,.65);font-size:12px;color:#0369a1;font-weight:600}\n.sky.dusk .mode{background:rgba(255,255,255,.1);color:#e0e7ff;border-color:rgba(196,181,253,.35)}\n.meters{display:flex;align-items:center;gap:10px;flex-wrap:wrap;margin:14px 0 10px;font-size:13px}\n.meters span{padding:6px 11px;border-radius:10px;background:rgba(255,255,255,.72)}\n.sky.dusk .meters span{background:rgba(15,23,42,.45)}\n.meters b{color:#0284c7}\n.sky.dusk .meters b{color:#7dd3fc}\n.meters button{margin-left:auto;padding:6px 11px;border:0;border-radius:10px;background:#0284c7;color:#fff;font-weight:600;font-size:12.5px}\n.seeds{display:flex;gap:7px;flex-wrap:wrap;margin-bottom:12px}\n.seeds button{padding:7px 11px;border-radius:10px;border:1px solid rgba(2,132,199,.25);background:rgba(255,255,255,.8);font-size:12.5px;color:#0f3a5c;font-weight:600}\n.seeds button.is-on{background:#0369a1;color:#fff;border-color:#0369a1}\n.plots{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:10px}\n.plot{position:relative;min-height:118px;border:0;border-radius:18px;background:rgba(255,255,255,.78);box-shadow:0 10px 20px rgba(14,116,144,.1);padding:10px 6px 8px;display:flex;flex-direction:column;align-items:center;justify-content:center;color:#475569}\n.sky.dusk .plot{background:rgba(15,23,42,.55);color:#cbd5e1}\n.plot svg{width:66px;height:66px;transition:transform .25s}\n.plot .nm{font-size:12px;font-weight:600;margin-top:4px}\n.plot .st{font-size:10.5px;opacity:.8}\n.plot.empty{border:2px dashed rgba(14,165,233,.32);background:rgba(255,255,255,.42);box-shadow:none}\n.msg{margin:12px 0 0;font-size:12.5px;color:#0369a1;min-height:20px}\n.sky.dusk .msg{color:#a5f3fc}',
      js: 'var species = [\n  { name: "星光蕨", c: "#10b981" }, { name: "云朵绣球", c: "#6366f1" },\n  { name: "月光薄荷", c: "#06b6d4" }, { name: "晨曦向日葵", c: "#f59e0b" }\n];\n' +
        'var pickIdx = 0, water = 8, plots = [null, null, null, null, null, null];\n' +
        'var stages = ["空地", "种子", "发芽", "长叶", "盛开"];\n' +
        'function svgFor(sp, st) {\n' +
        '  if (st === 1) return "<svg viewBox=\'0 0 80 80\' aria-hidden=\'true\'><ellipse cx=\'40\' cy=\'48\' rx=\'11\' ry=\'13\' fill=\'" + sp.c + "\' opacity=\'.75\'/><ellipse cx=\'40\' cy=\'55\' rx=\'24\' ry=\'6\' fill=\'#94a3b8\' opacity=\'.4\'/></svg>";\n' +
        '  if (st === 2) return "<svg viewBox=\'0 0 80 80\' aria-hidden=\'true\'><path d=\'M40 60 Q38 44 40 32\' stroke=\'#10b981\' stroke-width=\'4\' fill=\'none\' stroke-linecap=\'round\'/><ellipse cx=\'31\' cy=\'36\' rx=\'11\' ry=\'6\' transform=\'rotate(-25 31 36)\' fill=\'#34d399\'/><ellipse cx=\'49\' cy=\'31\' rx=\'11\' ry=\'6\' transform=\'rotate(25 49 31)\' fill=\'#34d399\'/><ellipse cx=\'40\' cy=\'62\' rx=\'22\' ry=\'5\' fill=\'#94a3b8\' opacity=\'.4\'/></svg>";\n' +
        '  var petals = "";\n' +
        '  for (var i = 0; i < 6; i++) petals += "<ellipse cx=\'40\' cy=\'" + (st === 3 ? "25" : "20") + "\' rx=\'" + (st === 3 ? "7" : "10") + "\' ry=\'" + (st === 3 ? "13" : "17") + "\' fill=\'" + sp.c + "\' transform=\'rotate(" + (i * 60) + " 40 30)\' opacity=\'.88\'/>";\n' +
        '  return "<svg viewBox=\'0 0 80 80\' aria-hidden=\'true\'><path d=\'M40 64 L40 32\' stroke=\'#059669\' stroke-width=\'4\' stroke-linecap=\'round\'/><ellipse cx=\'30\' cy=\'50\' rx=\'11\' ry=\'6\' transform=\'rotate(-30 30 50)\' fill=\'#34d399\'/><ellipse cx=\'50\' cy=\'45\' rx=\'11\' ry=\'6\' transform=\'rotate(30 50 45)\' fill=\'#34d399\'/><ellipse cx=\'40\' cy=\'66\' rx=\'23\' ry=\'5\' fill=\'#64748b\' opacity=\'.35\'/>" + petals + "<circle cx=\'40\' cy=\'30\' r=\'" + (st === 3 ? "6" : "8") + "\' fill=\'#fef08a\'/></svg>";\n' +
        '}\n' +
        'function render() {\n' +
        '  var blooms = plots.filter(function (p) { return p && p.stage >= 4; }).length;\n' +
        '  document.getElementById("waterN").textContent = String(water);\n' +
        '  document.getElementById("bloomN").textContent = String(blooms);\n' +
        '  var sb = document.getElementById("seeds"); sb.innerHTML = "";\n' +
        '  species.forEach(function (sp, i) {\n' +
        '    var b = document.createElement("button"); b.type = "button"; b.textContent = sp.name;\n' +
        '    b.className = i === pickIdx ? "is-on" : ""; b.setAttribute("aria-pressed", i === pickIdx ? "true" : "false");\n' +
        '    b.addEventListener("click", function () { pickIdx = i; render(); setMsg("已选中「" + sp.name + "」，点一块空地种下吧"); });\n' +
        '    sb.appendChild(b);\n' +
        '  });\n' +
        '  var pb = document.getElementById("plots"); pb.innerHTML = "";\n' +
        '  plots.forEach(function (p, i) {\n' +
        '    var b = document.createElement("button"); b.type = "button"; b.className = "plot" + (p ? "" : " empty");\n' +
        '    if (!p) {\n' +
        '      b.innerHTML = "<span style=\'font-size:24px;font-weight:300;color:#38bdf8\' aria-hidden=\'true\'>+</span><span class=\'nm\'>空地 " + (i + 1) + "</span><span class=\'st\'>点击种下「" + species[pickIdx].name + "」</span>";\n' +
        '      b.setAttribute("aria-label", "第 " + (i + 1) + " 块空地，点击种下" + species[pickIdx].name);\n' +
        '    } else {\n' +
        '      b.innerHTML = svgFor(p.sp, p.stage) + "<span class=\'nm\'>" + p.sp.name + "</span><span class=\'st\'>" + stages[p.stage] + " · 点击浇水</span>";\n' +
        '      b.setAttribute("aria-label", "第 " + (i + 1) + " 块地的" + p.sp.name + "，当前" + stages[p.stage] + "，点击浇水");\n' +
        '    }\n' +
        '    b.addEventListener("click", function () { tapPlot(i); });\n' +
        '    pb.appendChild(b);\n' +
        '  });\n' +
        '}\n' +
        'function setMsg(t) { document.getElementById("msg").textContent = t; }\n' +
        'function tapPlot(i) {\n' +
        '  if (!plots[i]) {\n' +
        '    plots[i] = { sp: species[pickIdx], stage: 1 };\n' +
        '    setMsg("种下了「" + species[pickIdx].name + "」！再点它浇水，每次消耗 1 滴晨露。");\n' +
        '  } else if (plots[i].stage < 4) {\n' +
        '    if (water <= 0) { setMsg("晨露不够啦！点上方「收集晨露」补充水分。"); return; }\n' +
        '    water -= 1; plots[i].stage += 1;\n' +
        '    setMsg(plots[i].stage >= 4 ? "太棒了！「" + plots[i].sp.name + "」开花了！" : "浇水成功，它长到了「" + stages[plots[i].stage] + "」阶段。");\n' +
        '  } else {\n' +
        '    setMsg("「" + plots[i].sp.name + "」已经盛开，把它留在花园里就好。");\n' +
        '  }\n' +
        '  render();\n' +
        '}\n' +
        'document.getElementById("dewBtn").addEventListener("click", function () { water += 3; render(); setMsg("收集到 3 滴晨露，现有水滴 " + water + " 滴。"); });\n' +
        'document.getElementById("modeBtn").addEventListener("click", function () {\n' +
        '  var dusk = document.getElementById("sky").classList.toggle("dusk");\n' +
        '  this.textContent = dusk ? "切换晨光" : "切换暮色";\n' +
        '  this.setAttribute("aria-pressed", dusk ? "true" : "false");\n' +
        '});\n' +
        'render();'
    },

    beat: {
      id: 'beat',
      name: '心跳节拍 · Beat Lab 步进鼓机',
      short: '心跳节拍',
      tagline: '点亮 16 步格子，四条音轨全部由浏览器实时合成，调一调 BPM 就能编出一段自己的节拍。',
      skills: ['Web Audio', '步进音序', '实时合成'],
      html: `<main class="beat">
  <header class="b-head">
    <div><p class="kicker">BEAT LAB · WEB AUDIO</p><h1>心跳节拍</h1></div>
    <button type="button" id="play" class="play" aria-pressed="false">▶ 播放</button>
  </header>
  <section class="b-ctrl">
    <label for="bpm">速度 <b id="bpmV">104 BPM</b></label>
    <input id="bpm" type="range" min="70" max="160" value="104">
    <div class="presets" role="group" aria-label="节奏预设">
      <button type="button" data-preset="0" class="is-on">四拍心跳</button>
      <button type="button" data-preset="1">切分律动</button>
      <button type="button" data-preset="2">夜航</button>
      <button type="button" data-preset="3">清空</button>
    </div>
  </section>
  <section class="b-seq" aria-label="16 步音序器">
    <div class="b-grid" id="grid"></div>
  </section>
  <p class="b-status" id="status" role="status">点击格子编一段节奏，再按播放 · 全部合成由浏览器实时完成，不加载任何音频文件</p>
</main>`,
      css: `body{background:#0b0f1a;color:#e9eefc;padding:16px;min-height:100%}
.beat{max-width:740px;margin:0 auto}
.b-head{display:flex;align-items:center;justify-content:space-between;gap:12px;margin-bottom:12px}
.kicker{margin:0;font-size:10.5px;letter-spacing:.2em;color:#ff9a8f;font-weight:700}
.b-head h1{margin:3px 0 0;font-size:24px;color:#fff}
.play{padding:11px 22px;border-radius:999px;border:0;background:linear-gradient(135deg,#ff7a6b,#ff4f7e);color:#fff;font-weight:800;font-size:14px;box-shadow:0 10px 24px rgba(255,90,110,.32);cursor:pointer}
.play.is-on{background:#2a1b24;border:1px solid rgba(255,122,107,.5);box-shadow:none;color:#ffd9d3}
.b-ctrl{background:rgba(255,255,255,.04);border:1px solid rgba(255,255,255,.09);border-radius:16px;padding:14px 16px;margin-bottom:12px}
.b-ctrl label{display:flex;justify-content:space-between;font-size:12.5px;color:#c7d2e8;margin-bottom:4px}
.b-ctrl input{width:100%;accent-color:#ff7a6b;margin:0 0 10px;display:block}
.presets{display:grid;grid-template-columns:repeat(4,1fr);gap:7px}
.presets button{padding:8px 4px;border-radius:10px;border:1px solid rgba(255,255,255,.12);background:rgba(255,255,255,.04);color:#cfd8ee;font-size:12px;font-weight:600;cursor:pointer}
.presets button.is-on{background:rgba(255,122,107,.22);border-color:#ff7a6b;color:#fff}
.b-seq{background:rgba(255,255,255,.035);border:1px solid rgba(255,255,255,.09);border-radius:16px;padding:12px 14px}
.b-grid{display:flex;flex-direction:column;gap:7px}
.b-row{display:grid;grid-template-columns:38px 1fr;gap:8px;align-items:center}
.b-lab{font-size:11.5px;color:#93a1bd;font-weight:600}
.b-cells{display:grid;grid-template-columns:repeat(16,1fr);gap:4px}
.cell{height:28px;border-radius:6px;border:1px solid rgba(255,255,255,.1);background:rgba(255,255,255,.05);padding:0;cursor:pointer;transition:transform .1s}
.cell:hover{border-color:rgba(255,255,255,.3)}
.cell.t0.on{background:#ff7a6b;border-color:#ff7a6b;box-shadow:0 0 12px rgba(255,122,107,.5)}
.cell.t1.on{background:#ffb454;border-color:#ffb454;box-shadow:0 0 12px rgba(255,180,84,.45)}
.cell.t2.on{background:#7ad9ff;border-color:#7ad9ff;box-shadow:0 0 12px rgba(122,217,255,.45)}
.cell.t3.on{background:#c08bff;border-color:#c08bff;box-shadow:0 0 12px rgba(192,139,255,.45)}
.cell.is-now{outline:2px solid #fff;outline-offset:1px;transform:scale(1.06)}
.b-status{margin:10px 0 0;font-size:12px;color:#8e9bb7}
@media(max-width:560px){.presets{grid-template-columns:repeat(2,1fr)}.b-row{grid-template-columns:32px 1fr}.cell{height:22px;border-radius:5px}.b-head h1{font-size:20px}}`,
      js: `var AC = window.AudioContext || window.webkitAudioContext;
var tracks = ["底鼓", "军鼓", "踩镲", "贝斯"];
var patterns = [
  [[0, 4, 8, 12], [4, 12], [0, 2, 4, 6, 8, 10, 12, 14], [0, 3, 6, 8, 11, 14]],
  [[0, 3, 6, 10, 12], [4, 12], [1, 3, 5, 7, 9, 11, 13, 15], [0, 3, 6, 10, 12, 14]],
  [[0, 8, 10], [12], [2, 6, 10, 14], [0, 5, 8, 13]],
  [[], [], [], []]
];
function emptyState() { return [[], [], [], []]; }
function fromPattern(list) {
  var s = emptyState();
  list.forEach(function (steps, t) { steps.forEach(function (n) { s[t][n] = true; }); });
  return s;
}
var state = fromPattern(patterns[0]);
var ctx = null, timer = null, nextT = 0, step = 0, playing = false;
var grid = document.getElementById("grid");
var statusEl = document.getElementById("status");
function ensureAudio() {
  if (!ctx) ctx = new AC();
  if (ctx.state === "suspended") ctx.resume();
}
function noiseBuf(dur) {
  var n = Math.max(1, Math.floor(ctx.sampleRate * dur)), b = ctx.createBuffer(1, n, ctx.sampleRate), d = b.getChannelData(0);
  for (var i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / n);
  return b;
}
function kick(t) {
  var o = ctx.createOscillator(), g = ctx.createGain();
  o.type = "sine";
  o.frequency.setValueAtTime(155, t);
  o.frequency.exponentialRampToValueAtTime(44, t + 0.16);
  g.gain.setValueAtTime(0.85, t);
  g.gain.exponentialRampToValueAtTime(0.001, t + 0.3);
  o.connect(g); g.connect(ctx.destination); o.start(t); o.stop(t + 0.32);
}
function snare(t) {
  var s = ctx.createBufferSource(); s.buffer = noiseBuf(0.2);
  var f = ctx.createBiquadFilter(); f.type = "highpass"; f.frequency.value = 1400;
  var g = ctx.createGain(); g.gain.setValueAtTime(0.5, t); g.gain.exponentialRampToValueAtTime(0.001, t + 0.17);
  s.connect(f); f.connect(g); g.connect(ctx.destination); s.start(t);
}
function hat(t) {
  var s = ctx.createBufferSource(); s.buffer = noiseBuf(0.05);
  var f = ctx.createBiquadFilter(); f.type = "highpass"; f.frequency.value = 7000;
  var g = ctx.createGain(); g.gain.setValueAtTime(0.2, t); g.gain.exponentialRampToValueAtTime(0.001, t + 0.045);
  s.connect(f); f.connect(g); g.connect(ctx.destination); s.start(t);
}
function bass(t, i) {
  var o = ctx.createOscillator(), g = ctx.createGain();
  var notes = [55, 55, 65.41, 73.42, 82.41, 73.42, 65.41, 49];
  o.type = "triangle";
  o.frequency.setValueAtTime(notes[i % notes.length], t);
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(0.3, t + 0.02);
  g.gain.exponentialRampToValueAtTime(0.001, t + 0.24);
  o.connect(g); g.connect(ctx.destination); o.start(t); o.stop(t + 0.26);
}
function playStep(i, t) {
  if (state[0][i]) kick(t);
  if (state[1][i]) snare(t);
  if (state[2][i]) hat(t);
  if (state[3][i]) bass(t, i);
}
function highlight(col) {
  var cells = grid.querySelectorAll(".cell");
  for (var i = 0; i < cells.length; i++) {
    cells[i].classList.toggle("is-now", col >= 0 && cells[i].classList.contains("on") && Number(cells[i].getAttribute("data-step")) === col);
  }
}
function tick() {
  var bpm = Number(document.getElementById("bpm").value);
  var stepDur = 60 / bpm / 4;
  var last = step;
  while (nextT < ctx.currentTime + 0.12) {
    playStep(step, nextT);
    last = step;
    nextT += stepDur;
    step = (step + 1) % 16;
  }
  highlight(last);
}
function setPlaying(on) {
  var btn = document.getElementById("play");
  playing = on;
  btn.textContent = on ? "■ 停止" : "▶ 播放";
  btn.setAttribute("aria-pressed", on ? "true" : "false");
  btn.classList.toggle("is-on", on);
  if (on) {
    ensureAudio();
    step = 0; nextT = ctx.currentTime + 0.06;
    timer = setInterval(tick, 25);
    statusEl.textContent = "正在播放 · 可以边播边点亮格子，改动下一拍就生效";
  } else {
    if (timer) clearInterval(timer);
    timer = null;
    highlight(-1);
    statusEl.textContent = "已停止 · 你的节奏会一直留在格子里";
  }
}
function paintCells() {
  var cells = grid.querySelectorAll(".cell");
  for (var i = 0; i < cells.length; i++) {
    var t = Number(cells[i].getAttribute("data-track")), s = Number(cells[i].getAttribute("data-step"));
    cells[i].classList.toggle("on", !!state[t][s]);
    cells[i].setAttribute("aria-pressed", state[t][s] ? "true" : "false");
  }
}
function buildGrid() {
  var html = "";
  for (var t = 0; t < 4; t++) {
    html += "<div class=\\"b-row\\"><span class=\\"b-lab\\">" + tracks[t] + "</span><span class=\\"b-cells\\">";
    for (var s = 0; s < 16; s++) {
      html += "<button type=\\"button\\" class=\\"cell t" + t + (state[t][s] ? " on" : "") + "\\" data-track=\\"" + t + "\\" data-step=\\"" + s + "\\" aria-pressed=\\"" + (state[t][s] ? "true" : "false") + "\\" aria-label=\\"" + tracks[t] + " 第 " + (s + 1) + " 步\\"></button>";
    }
    html += "</span></div>";
  }
  grid.innerHTML = html;
  var cells = grid.querySelectorAll(".cell");
  for (var i = 0; i < cells.length; i++) {
    cells[i].addEventListener("click", function (e) {
      var b = e.currentTarget;
      var tr = Number(b.getAttribute("data-track")), st = Number(b.getAttribute("data-step"));
      state[tr][st] = !state[tr][st];
      b.classList.toggle("on", state[tr][st]);
      b.setAttribute("aria-pressed", state[tr][st] ? "true" : "false");
    });
  }
}
document.getElementById("play").addEventListener("click", function () { setPlaying(!playing); });
document.getElementById("bpm").addEventListener("input", function () {
  document.getElementById("bpmV").textContent = this.value + " BPM";
});
var presetBtns = document.querySelectorAll("[data-preset]");
for (var pi = 0; pi < presetBtns.length; pi++) {
  presetBtns[pi].addEventListener("click", function () {
    var idx = Number(this.getAttribute("data-preset"));
    for (var k = 0; k < presetBtns.length; k++) presetBtns[k].classList.toggle("is-on", k === idx);
    state = fromPattern(patterns[idx]);
    paintCells();
    var names = ["四拍心跳", "切分律动", "夜航", "清空"];
    statusEl.textContent = idx === 3 ? "已清空音序器 · 试着点亮几个格子" : "已载入预设「" + names[idx] + "」";
  });
}
buildGrid();`,
    },

    type: {
      id: 'type',
      name: '字体重力 · 动态排印实验',
      short: '字体重力',
      tagline: '输入一句话，让字粒在重力、弹性与风力中落下、弹跳、堆叠成一张会呼吸的海报。',
      skills: ['Canvas 物理', '动态排印', '导出海报'],
      html: `<main class="tg">
  <div class="tg-stage"><canvas id="stage" aria-label="文字受重力落下的动态海报"></canvas><span class="tg-tag">TYPE GRAVITY · LIVE</span></div>
  <aside class="tg-ctrl">
    <p class="kicker">TYPE GRAVITY</p>
    <h1>让文字落下来</h1>
    <label for="word">海报文字（最多 12 个字）</label>
    <div class="tg-word"><input id="word" type="text" maxlength="12" value="字有重力" autocomplete="off"><button type="button" id="drop" class="drop">落下</button></div>
    <label for="grav">重力 <b id="gravV">0.42</b></label>
    <input id="grav" type="range" min="10" max="90" value="42">
    <label for="bounce">弹性 <b id="bounceV">0.62</b></label>
    <input id="bounce" type="range" min="10" max="95" value="62">
    <label for="wind">风力 <b id="windV">0.30</b></label>
    <input id="wind" type="range" min="0" max="100" value="30">
    <button type="button" id="save" class="save">保存海报 PNG</button>
    <p class="status" id="status" role="status">按「落下」重新开始 · 拖动滑杆可实时改变物理</p>
  </aside>
</main>`,
      css: `body{background:#080c1a;color:#eaf0ff;padding:16px;min-height:100%}
.tg{display:grid;grid-template-columns:minmax(0,1.08fr) minmax(230px,.92fr);gap:14px;max-width:780px;margin:0 auto;align-items:stretch}
.tg-stage{position:relative;height:460px;border-radius:20px;overflow:hidden;border:1px solid rgba(150,170,255,.22);background:#0a1024}
#stage{position:absolute;inset:0;width:100%;height:100%;display:block}
.tg-tag{position:absolute;left:14px;top:12px;font:600 10px/1.4 ui-monospace,Consolas,monospace;letter-spacing:.16em;color:rgba(200,215,255,.6);pointer-events:none}
.tg-ctrl{background:#fff;color:#1f2a44;border-radius:20px;padding:18px;border:1px solid #e3e9fb;box-shadow:0 12px 30px rgba(20,30,80,.16);display:flex;flex-direction:column}
.kicker{margin:0;font-size:10.5px;font-weight:700;letter-spacing:.18em;color:#7184ff}
.tg-ctrl h1{margin:4px 0 12px;font-size:22px;color:#111b36}
.tg-ctrl label{display:block;font-size:12.5px;font-weight:600;color:#3c4a68;margin:9px 0 4px}
.tg-ctrl label b{float:right;font-weight:700;color:#3f51d6}
.tg-word{display:flex;gap:7px}
.tg-word input{flex:1;min-width:0;border:1px solid #dfe5f7;border-radius:10px;padding:9px 11px;font-size:14px;color:#111b36;outline:none}
.tg-word input:focus{border-color:#7184ff;box-shadow:0 0 0 3px rgba(113,132,255,.16)}
.drop{border:0;border-radius:10px;padding:0 16px;background:linear-gradient(135deg,#7184ff,#4f5fe8);color:#fff;font-weight:700;font-size:13px;cursor:pointer}
.tg-ctrl input[type=range]{width:100%;accent-color:#5b6cf0;margin:0}
.save{margin-top:14px;padding:10px;border-radius:11px;border:1px solid #dfe5f7;background:#f6f8ff;color:#3345b8;font-weight:700;font-size:13px;cursor:pointer}
.save:hover{border-color:#7184ff}
.status{margin:10px 0 0;font-size:11.5px;color:#6b7896;line-height:1.5}
@media(max-width:640px){.tg{grid-template-columns:1fr}.tg-stage{height:360px}}`,
      js: `var cv = document.getElementById("stage"), ctx = cv.getContext("2d");
var parts = [], W = 320, H = 460, dpr = 1, t0 = 0;
var statusEl = document.getElementById("status");
function resize() {
  var r = cv.parentNode.getBoundingClientRect();
  dpr = Math.min(window.devicePixelRatio || 1, 2);
  W = Math.max(220, Math.floor(r.width));
  H = Math.max(300, Math.floor(r.height));
  cv.width = Math.floor(W * dpr); cv.height = Math.floor(H * dpr);
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  if (!parts.length) spawn();
}
function spawn() {
  var txt = (document.getElementById("word").value || "字有重力").slice(0, 12);
  var chars = txt.split("");
  parts = [];
  for (var i = 0; i < chars.length; i++) {
    if (!chars[i].trim()) continue;
    var size = 34 + ((i * 17 + 11) % 40);
    parts.push({
      ch: chars[i],
      x: 28 + Math.random() * Math.max(40, W - 56),
      y: -40 - i * 52 - Math.random() * 30,
      vx: (Math.random() - 0.5) * 1.5,
      vy: 0,
      rot: (Math.random() - 0.5) * 0.5,
      vr: (Math.random() - 0.5) * 0.05,
      size: size,
      hue: 212 + ((i * 27) % 92)
    });
  }
  statusEl.textContent = "共 " + parts.length + " 个字粒 · 重力 / 弹性 / 风力可随时调整";
}
function loop(now) {
  if (!t0) t0 = now;
  var time = (now - t0) / 1000;
  var g = 0.08 + Number(document.getElementById("grav").value) / 100 * 0.85;
  var e = Number(document.getElementById("bounce").value) / 100;
  var wind = Number(document.getElementById("wind").value) / 100;
  var wf = (Math.sin(time * 0.9) + Math.sin(time * 2.1 + 1.3) * 0.5) * wind * 0.085;
  var ground = H - 16;
  var bg = ctx.createLinearGradient(0, 0, 0, H);
  bg.addColorStop(0, "#0a1024");
  bg.addColorStop(0.6, "#101a3c");
  bg.addColorStop(1, "#0b1228");
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, W, H);
  var glow = ctx.createRadialGradient(W * 0.5, H * 0.3, 2, W * 0.5, H * 0.3, W * 0.7);
  glow.addColorStop(0, "rgba(96,116,255,.22)");
  glow.addColorStop(1, "rgba(96,116,255,0)");
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, W, H);
  ctx.strokeStyle = "rgba(160,180,255,.26)";
  ctx.lineWidth = 1;
  ctx.beginPath(); ctx.moveTo(16, ground + 8); ctx.lineTo(W - 16, ground + 8); ctx.stroke();
  for (var i = 0; i < parts.length; i++) {
    var p = parts[i];
    var half = p.size / 2;
    p.vy += g * 0.9;
    p.vx += wf;
    p.vx *= 0.995;
    p.x += p.vx; p.y += p.vy; p.rot += p.vr;
    if (p.y + half > ground) {
      p.y = ground - half;
      if (Math.abs(p.vy) > 1.1) { p.vy = -p.vy * e; p.vx *= 0.86; p.vr = -p.vr * 0.8; }
      else { p.vy = 0; p.vx *= 0.82; p.vr *= 0.7; }
    }
    if (p.x - half < 12) { p.x = 12 + half; p.vx = Math.abs(p.vx) * e; }
    if (p.x + half > W - 12) { p.x = W - 12 - half; p.vx = -Math.abs(p.vx) * e; }
    ctx.save();
    ctx.translate(p.x, p.y);
    ctx.rotate(p.rot);
    ctx.font = "800 " + p.size + "px \\"PingFang SC\\", \\"Microsoft YaHei\\", \\"Noto Serif SC\\", serif";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.shadowColor = "hsla(" + p.hue + ", 95%, 70%, .55)";
    ctx.shadowBlur = 14;
    ctx.fillStyle = "hsla(" + p.hue + ", 92%, 78%, .96)";
    ctx.fillText(p.ch, 0, 0);
    ctx.restore();
  }
  requestAnimationFrame(loop);
}
function bindRange(id, outId) {
  var el = document.getElementById(id), out = document.getElementById(outId);
  el.addEventListener("input", function () { out.textContent = (Number(el.value) / 100).toFixed(2); });
}
bindRange("grav", "gravV");
bindRange("bounce", "bounceV");
bindRange("wind", "windV");
document.getElementById("drop").addEventListener("click", spawn);
document.getElementById("word").addEventListener("keydown", function (e) { if (e.key === "Enter") { e.preventDefault(); spawn(); } });
document.getElementById("save").addEventListener("click", function () {
  try {
    var a = document.createElement("a");
    a.href = cv.toDataURL("image/png");
    a.download = "type-gravity.png";
    document.body.appendChild(a); a.click(); a.remove();
    statusEl.textContent = "已生成当前帧海报 PNG · 若浏览器拦截下载请允许下载权限";
  } catch (e) { statusEl.textContent = "当前环境不允许直接下载，可截图保存海报"; }
});
window.addEventListener("resize", function () { resize(); });
resize();
spawn();
requestAnimationFrame(loop);`,
    },

    chroma: {
      id: 'chroma',
      name: '天气色谱 · 一周天空海报',
      short: '天气色谱',
      tagline: '选一座城市、翻到某一周：温度、湿度与天气被翻译成七道色带，一张可以收藏的天气海报就出现了。',
      skills: ['数据映射', 'Canvas 渐变', '色彩系统'],
      html: `<main class="wc">
  <header class="wc-head">
    <div><p class="kicker">WEATHER CHROMA</p><h1>天气色谱</h1></div>
    <div class="wc-pick">
      <label class="sr" for="city" style="position:absolute;width:1px;height:1px;overflow:hidden;clip:rect(0 0 0 0)">选择城市</label>
      <select id="city" aria-label="选择城市"></select>
      <div class="wc-week" role="group" aria-label="选择周次">
        <button type="button" data-w="0" class="is-on">本周</button>
        <button type="button" data-w="1">上周</button>
        <button type="button" data-w="2">前一周</button>
      </div>
    </div>
  </header>
  <div class="wc-stage"><canvas id="poster" width="720" height="960" aria-label="一周天气色谱海报"></canvas></div>
  <div class="wc-legend" id="legend"></div>
  <div class="wc-foot">
    <p class="status" id="status" role="status"></p>
    <button type="button" id="save" class="save">保存海报 PNG</button>
  </div>
</main>`,
      css: `body{background:#0c1018;color:#eef2fb;padding:16px;min-height:100%}
.wc{max-width:760px;margin:0 auto}
.wc-head{display:flex;flex-wrap:wrap;align-items:flex-end;justify-content:space-between;gap:10px;margin-bottom:12px}
.kicker{margin:0;font-size:10.5px;letter-spacing:.2em;color:#ffb07d;font-weight:700}
.wc-head h1{margin:3px 0 0;font-size:24px;color:#fff}
.wc-pick{display:flex;flex-wrap:wrap;gap:8px;align-items:center}
#city{background:#151c2b;color:#eef2fb;border:1px solid rgba(255,255,255,.16);border-radius:10px;padding:8px 10px;font-size:13px}
.wc-week{display:flex;gap:5px}
.wc-week button{padding:7px 11px;border-radius:9px;border:1px solid rgba(255,255,255,.14);background:rgba(255,255,255,.04);color:#cbd5ea;font-size:12px;cursor:pointer}
.wc-week button.is-on{background:rgba(255,176,125,.2);border-color:#ffb07d;color:#fff;font-weight:700}
.wc-stage{display:flex;justify-content:center;background:radial-gradient(420px 300px at 50% 0%,rgba(255,154,98,.16),transparent 70%),#0a0e16;border:1px solid rgba(255,255,255,.08);border-radius:20px;padding:16px}
#poster{width:min(100%,340px);height:auto;border-radius:14px;box-shadow:0 24px 50px rgba(0,0,0,.45);display:block}
.wc-legend{display:grid;grid-template-columns:repeat(7,1fr);gap:6px;margin-top:12px}
.wc-leg{border-radius:11px;padding:8px 6px;border:1px solid rgba(255,255,255,.1);background:rgba(255,255,255,.035);text-align:center}
.wc-leg i{display:block;height:26px;border-radius:7px;margin-bottom:5px}
.wc-leg b{display:block;font-size:11px;color:#eef2fb}
.wc-leg span{display:block;font-size:10.5px;color:#93a0b9;margin-top:1px}
.wc-foot{display:flex;align-items:center;justify-content:space-between;gap:10px;margin-top:10px;flex-wrap:wrap}
.status{margin:0;font-size:12px;color:#9aa7bf}
.save{padding:9px 14px;border-radius:10px;border:1px solid rgba(255,176,125,.45);background:rgba(255,154,98,.14);color:#ffd6bd;font-weight:700;font-size:12.5px;cursor:pointer}
@media(max-width:560px){.wc-legend{grid-template-columns:repeat(4,1fr)}.wc-head h1{font-size:20px}}`,
      js: `var CITIES = [
  { name: "北京", hi: 3, lo: -6, w: ["sun", "sun", "cloud", "wind", "sun", "cloud", "sun"], hum: 38 },
  { name: "上海", hi: 11, lo: 4, w: ["cloud", "rain", "rain", "cloud", "sun", "cloud", "sun"], hum: 66 },
  { name: "成都", hi: 10, lo: 5, w: ["fog", "cloud", "cloud", "rain", "cloud", "fog", "sun"], hum: 74 },
  { name: "广州", hi: 22, lo: 14, w: ["sun", "cloud", "sun", "sun", "rain", "cloud", "sun"], hum: 62 },
  { name: "哈尔滨", hi: -10, lo: -20, w: ["snow", "snow", "cloud", "sun", "cloud", "snow", "sun"], hum: 52 },
  { name: "拉萨", hi: 7, lo: -8, w: ["sun", "sun", "sun", "wind", "sun", "cloud", "sun"], hum: 24 },
  { name: "杭州", hi: 13, lo: 6, w: ["rain", "cloud", "sun", "sun", "cloud", "rain", "cloud"], hum: 68 },
  { name: "昆明", hi: 17, lo: 5, w: ["sun", "sun", "cloud", "sun", "rain", "sun", "cloud"], hum: 46 }
];
var WNAMES = { sun: "晴", cloud: "多云", rain: "雨", snow: "雪", fog: "雾", wind: "风" };
var DAYS = ["周一", "周二", "周三", "周四", "周五", "周六", "周日"];
var WEEK_LABELS = ["本周", "上周", "前一周"];
var cv = document.getElementById("poster"), ctx = cv.getContext("2d");
var cityEl = document.getElementById("city"), statusEl = document.getElementById("status");
var week = 0;
for (var i = 0; i < CITIES.length; i++) {
  var op = document.createElement("option");
  op.value = String(i); op.textContent = CITIES[i].name;
  cityEl.appendChild(op);
}
function weekData(ci, wi) {
  var c = CITIES[ci], out = [];
  for (var d = 0; d < 7; d++) {
    var delta = ((ci * 7 + wi * 13 + d * 5) % 9) - 4;
    var hi = c.hi + delta + (wi === 2 ? -2 : 0);
    var lo = Math.min(hi - 2, c.lo + delta);
    var wx = c.w[(d + wi * 2) % 7];
    out.push({ hi: hi, lo: lo, w: wx, hum: Math.max(15, Math.min(95, c.hum + ((d * 7 + wi * 11) % 17) - 8)) });
  }
  return out;
}
function hueOf(t) {
  var c = Math.max(-20, Math.min(35, t));
  return (252 - ((c + 20) / 55) * 242 + 360) % 360;
}
function colOf(t, l, a) {
  return "hsla(" + hueOf(t).toFixed(0) + ", 66%, " + l + "%, " + (a === undefined ? 1 : a) + ")";
}
function roundRect(x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}
function drawWeather(wx, x, top, w, h, rnd) {
  var cx = x + w / 2;
  if (wx === "sun") {
    var sx = cx, sy = top + 70 + rnd * 30;
    var g = ctx.createRadialGradient(sx, sy, 4, sx, sy, 72);
    g.addColorStop(0, "rgba(255,244,214,.95)");
    g.addColorStop(0.32, "rgba(255,220,150,.55)");
    g.addColorStop(1, "rgba(255,200,120,0)");
    ctx.fillStyle = g;
    ctx.beginPath(); ctx.arc(sx, sy, 72, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = "rgba(255,250,235,.92)";
    ctx.beginPath(); ctx.arc(sx, sy, 17, 0, Math.PI * 2); ctx.fill();
  } else if (wx === "cloud") {
    ctx.fillStyle = "rgba(255,255,255,.30)";
    for (var k = 0; k < 3; k++) {
      ctx.beginPath();
      ctx.ellipse(cx + (k - 1) * 16, top + 84 + k * 10, 24, 10, 0, 0, Math.PI * 2);
      ctx.fill();
    }
  } else if (wx === "rain") {
    ctx.strokeStyle = "rgba(225,240,255,.62)";
    ctx.lineWidth = 2;
    for (var r = 0; r < 10; r++) {
      var rx = x + 12 + ((r * 37 + Math.floor(rnd * 40)) % (w - 24));
      var ry = top + 46 + ((r * 53) % 210);
      ctx.beginPath(); ctx.moveTo(rx, ry); ctx.lineTo(rx - 4, ry + 16); ctx.stroke();
    }
  } else if (wx === "snow") {
    ctx.fillStyle = "rgba(255,255,255,.85)";
    for (var s = 0; s < 18; s++) {
      var nx = x + 10 + ((s * 41 + Math.floor(rnd * 60)) % (w - 20));
      var ny = top + 42 + ((s * 61) % 230);
      ctx.beginPath(); ctx.arc(nx, ny, 2 + (s % 2), 0, Math.PI * 2); ctx.fill();
    }
  } else if (wx === "fog") {
    ctx.fillStyle = "rgba(255,255,255,.10)";
    for (var f = 0; f < 5; f++) ctx.fillRect(x + 6, top + 60 + f * 42, w - 12, 16);
  } else if (wx === "wind") {
    ctx.strokeStyle = "rgba(255,255,255,.5)";
    ctx.lineWidth = 2;
    for (var v = 0; v < 5; v++) {
      var wy = top + 60 + v * 42;
      ctx.beginPath();
      ctx.moveTo(x + 8, wy);
      ctx.bezierCurveTo(x + w * 0.35, wy - 18, x + w * 0.65, wy + 18, x + w - 8, wy - 4);
      ctx.stroke();
    }
  }
}
function render() {
  var ci = Number(cityEl.value || 0);
  var city = CITIES[ci], data = weekData(ci, week);
  var rnd = ((ci * 7 + week * 13) % 17) / 17;
  ctx.clearRect(0, 0, 720, 960);
  var bg = ctx.createLinearGradient(0, 0, 0, 960);
  bg.addColorStop(0, "#0b101a"); bg.addColorStop(1, "#070a12");
  ctx.fillStyle = bg; ctx.fillRect(0, 0, 720, 960);
  ctx.textBaseline = "alphabetic";
  ctx.fillStyle = "rgba(255,255,255,.5)";
  ctx.font = "600 15px ui-monospace, Consolas, monospace";
  ctx.fillText("WEATHER CHROMA · 7 DAYS", 52, 66);
  ctx.fillStyle = "#fff";
  ctx.font = "800 46px \\"PingFang SC\\", \\"Microsoft YaHei\\", sans-serif";
  ctx.fillText(city.name + " · " + WEEK_LABELS[week], 50, 126);
  ctx.fillStyle = "rgba(255,255,255,.55)";
  ctx.font = "500 17px \\"PingFang SC\\", \\"Microsoft YaHei\\", sans-serif";
  ctx.fillText("温度是底色，湿度是雾度，天气是纹理", 52, 162);
  var top = 204, h = 588, x0 = 44, gap = 8, w = (720 - x0 * 2 - gap * 6) / 7;
  for (var d = 0; d < 7; d++) {
    var it = data[d];
    var x = x0 + d * (w + gap);
    var g = ctx.createLinearGradient(0, top, 0, top + h);
    g.addColorStop(0, colOf(it.hi, 64));
    g.addColorStop(0.55, colOf((it.hi + it.lo) / 2, 52));
    g.addColorStop(1, colOf(it.lo, 40));
    ctx.fillStyle = g;
    roundRect(x, top, w, h, 14);
    ctx.fill();
    var fogA = Math.max(0, Math.min(0.3, (it.hum - 45) / 150));
    if (fogA > 0) { ctx.fillStyle = "rgba(255,255,255," + fogA.toFixed(2) + ")"; roundRect(x, top, w, h, 14); ctx.fill(); }
    ctx.save();
    ctx.beginPath(); roundRect(x, top, w, h, 14); ctx.clip();
    drawWeather(it.w, x, top, w, h, rnd + d * 0.13);
    ctx.restore();
    ctx.fillStyle = "rgba(255,255,255,.9)";
    ctx.font = "700 14px \\"PingFang SC\\", \\"Microsoft YaHei\\", sans-serif";
    ctx.textAlign = "center";
    ctx.fillText(DAYS[d], x + w / 2, top + h + 26);
    ctx.fillStyle = "rgba(255,255,255,.72)";
    ctx.font = "600 13px ui-monospace, Consolas, monospace";
    ctx.fillText(Math.round(it.hi) + "° / " + Math.round(it.lo) + "°", x + w / 2, top + h + 46);
    ctx.fillStyle = "rgba(255,255,255,.92)";
    ctx.font = "600 13px \\"PingFang SC\\", \\"Microsoft YaHei\\", sans-serif";
    ctx.fillText(WNAMES[it.w], x + w / 2, top + 26);
    ctx.textAlign = "left";
  }
  ctx.fillStyle = "rgba(255,255,255,.34)";
  ctx.font = "500 13px ui-monospace, Consolas, monospace";
  ctx.fillText("DATA ART · TEMP / HUMIDITY / WEATHER   ·   LINKSEEP TEAM", 52, 922);
  var ws = {}, hiSum = 0, loSum = 0;
  for (var k = 0; k < 7; k++) { ws[data[k].w] = (ws[data[k].w] || 0) + 1; hiSum += data[k].hi; loSum += data[k].lo; }
  var parts = [];
  for (var key in ws) { if (ws[key]) parts.push(WNAMES[key] + " " + ws[key] + " 天"); }
  statusEl.textContent = city.name + " · " + WEEK_LABELS[week] + " · 平均 " + Math.round((hiSum + loSum) / 14) + "°C · " + parts.join(" / ");
  var legend = document.getElementById("legend");
  var lh = "";
  for (var j = 0; j < 7; j++) {
    var it2 = data[j];
    lh += "<div class=\\"wc-leg\\"><i style=\\"background:linear-gradient(180deg," + colOf(it2.hi, 62) + "," + colOf(it2.lo, 42) + ")\\"></i><b>" + DAYS[j] + "</b><span>" + Math.round(it2.hi) + "° " + WNAMES[it2.w] + "</span></div>";
  }
  legend.innerHTML = lh;
}
cityEl.addEventListener("change", render);
var wb = document.querySelectorAll(".wc-week button");
for (var wbi = 0; wbi < wb.length; wbi++) {
  wb[wbi].addEventListener("click", function () {
    week = Number(this.getAttribute("data-w"));
    for (var k = 0; k < wb.length; k++) wb[k].classList.toggle("is-on", k === week);
    render();
  });
}
document.getElementById("save").addEventListener("click", function () {
  try {
    var a = document.createElement("a");
    a.href = cv.toDataURL("image/png");
    a.download = "weather-chroma.png";
    document.body.appendChild(a); a.click(); a.remove();
    statusEl.textContent = "已生成当前海报 PNG · 若浏览器拦截下载请允许下载权限";
  } catch (e) { statusEl.textContent = "当前环境不允许直接下载，可截图保存海报"; }
});
render();`,
    },

    plotter: {
      id: 'plotter',
      name: '线稿工坊 · 流场绘图仪',
      short: '线稿工坊',
      tagline: '换一个种子，流场、等高线与星轨就会在画布上重新生长，每一张都是可以打印的 SVG 线稿。',
      skills: ['SVG 路径', '流场算法', '生成艺术'],
      html: `<main class="pl">
  <header class="pl-head">
    <div><p class="kicker">PLOTTER STUDIO · SVG</p><h1>线稿工坊</h1></div>
    <div class="pl-modes" role="group" aria-label="生成母题">
      <button type="button" data-mode="flow" class="is-on">流场</button>
      <button type="button" data-mode="contour">等高线</button>
      <button type="button" data-mode="orbit">星轨</button>
    </div>
  </header>
  <div class="pl-stage">
    <svg id="art" viewBox="0 0 720 480" role="img" aria-label="生成的 SVG 线稿"></svg>
    <span class="pl-seed" id="seedTag">SEED 4821</span>
  </div>
  <div class="pl-ctrl">
    <label for="density">线条密度 <b id="densityV">64</b></label>
    <input id="density" type="range" min="16" max="120" value="64">
    <label for="curl">弯曲程度 <b id="curlV">52</b></label>
    <input id="curl" type="range" min="10" max="90" value="52">
    <button type="button" id="reroll" class="reroll">换一张线稿</button>
    <button type="button" id="save" class="save">保存 SVG</button>
  </div>
  <p class="status" id="status" role="status">每换一次种子，都会得到一张永不重复的线稿</p>
</main>`,
      css: `body{background:#070b14;color:#e6f1ff;padding:16px;min-height:100%}
.pl{max-width:760px;margin:0 auto}
.pl-head{display:flex;flex-wrap:wrap;align-items:flex-end;justify-content:space-between;gap:10px;margin-bottom:12px}
.kicker{margin:0;font-size:10.5px;letter-spacing:.2em;color:#69d9ff;font-weight:700}
.pl-head h1{margin:3px 0 0;font-size:24px;color:#fff}
.pl-modes{display:flex;gap:6px}
.pl-modes button{padding:8px 13px;border-radius:999px;border:1px solid rgba(105,217,255,.24);background:rgba(105,217,255,.06);color:#b9e9ff;font-size:12.5px;font-weight:600;cursor:pointer}
.pl-modes button.is-on{background:#69d9ff;border-color:#69d9ff;color:#042334}
.pl-stage{position:relative;border-radius:18px;overflow:hidden;border:1px solid rgba(105,217,255,.22);background:#060b16;box-shadow:0 18px 40px rgba(0,0,0,.4)}
#art{display:block;width:100%;height:auto;aspect-ratio:3/2}
.pl-seed{position:absolute;top:10px;left:12px;font:600 10.5px/1.4 ui-monospace,Consolas,monospace;letter-spacing:.14em;color:rgba(160,220,255,.72);pointer-events:none}
.pl-ctrl{display:grid;grid-template-columns:1fr 1fr auto auto;gap:12px;align-items:end;margin-top:12px;background:rgba(255,255,255,.04);border:1px solid rgba(255,255,255,.09);border-radius:16px;padding:12px 14px}
.pl-ctrl label{display:flex;justify-content:space-between;font-size:11.5px;color:#a9bdd6;margin-bottom:4px}
.pl-ctrl label b{color:#e6f1ff}
.pl-ctrl input{width:100%;accent-color:#69d9ff;margin:0;display:block}
.reroll,.save{padding:9px 13px;border-radius:10px;font-size:12.5px;font-weight:700;cursor:pointer;white-space:nowrap}
.reroll{border:0;background:linear-gradient(135deg,#45c8f5,#3f8cff);color:#04202f}
.save{border:1px solid rgba(105,217,255,.4);background:rgba(105,217,255,.1);color:#bfeaff}
.status{margin:10px 0 0;font-size:12px;color:#8ea3bd}
@media(max-width:600px){.pl-ctrl{grid-template-columns:1fr 1fr}.pl-modes button{padding:7px 10px;font-size:12px}}`,
      js: `var NS = "http://www.w3.org/2000/svg";
var svg = document.getElementById("art");
var seed = 4821, mode = "flow";
var statusEl = document.getElementById("status"), seedTag = document.getElementById("seedTag");
function makeRng(s) {
  var x = s >>> 0;
  return function () { x = (x * 1664525 + 1013904223) >>> 0; return x / 4294967296; };
}
function addPath(d, stroke, width, opacity) {
  var p = document.createElementNS(NS, "path");
  p.setAttribute("d", d);
  p.setAttribute("fill", "none");
  p.setAttribute("stroke", stroke);
  p.setAttribute("stroke-width", width);
  p.setAttribute("stroke-opacity", opacity);
  p.setAttribute("stroke-linecap", "round");
  p.setAttribute("stroke-linejoin", "round");
  svg.appendChild(p);
}
function clearSvg() {
  while (svg.firstChild) svg.removeChild(svg.firstChild);
  var bg = document.createElementNS(NS, "rect");
  bg.setAttribute("width", "720"); bg.setAttribute("height", "480"); bg.setAttribute("fill", "#060b16");
  svg.appendChild(bg);
}
function fieldAngle(x, y, t) {
  return Math.sin(x * 0.011 + t) * Math.cos(y * 0.014 - t * 0.7) * Math.PI * 1.35 + Math.sin((x + y) * 0.006 + t * 1.7) * 0.8;
}
function renderFlow(rnd, density, curl) {
  var t = rnd() * 6.28 + curl * 0.02;
  var steps = 70;
  for (var i = 0; i < density; i++) {
    var x = rnd() * 720, y = rnd() * 480, d = "M " + x.toFixed(1) + " " + y.toFixed(1);
    for (var s = 0; s < steps; s++) {
      var a = fieldAngle(x, y, t);
      x += Math.cos(a) * 6.4;
      y += Math.sin(a) * 6.4;
      if (x < -20 || x > 740 || y < -20 || y > 500) break;
      d += " L " + x.toFixed(1) + " " + y.toFixed(1);
    }
    var cyan = i % 4 === 0;
    addPath(d, cyan ? "#7de6ff" : "#eaf8ff", cyan ? 1.5 : 1.05, cyan ? 0.82 : 0.62);
  }
}
function renderContour(rnd, density, curl) {
  var centers = [];
  for (var c = 0; c < 2; c++) centers.push({ x: 160 + rnd() * 400, y: 130 + rnd() * 220, f: 2 + rnd() * 2, p: rnd() * 6.28 });
  var rings = Math.max(10, Math.round(density * 0.55));
  for (var i = 0; i < rings; i++) {
    var ctr = centers[i % centers.length];
    var base = 16 + i * (6.4 - curl * 0.03);
    var pts = 64;
    var d = "";
    for (var k = 0; k <= pts; k++) {
      var ang = (k / pts) * Math.PI * 2;
      var wob = 1 + Math.sin(ang * ctr.f + ctr.p + i * 0.18) * (0.16 + curl * 0.0022) + Math.sin(ang * (ctr.f * 2.3) - i * 0.12) * 0.07;
      var x = ctr.x + Math.cos(ang) * base * wob;
      var y = ctr.y + Math.sin(ang) * base * wob * 0.72;
      d += (k === 0 ? "M " : " L ") + x.toFixed(1) + " " + y.toFixed(1);
    }
    d += " Z";
    addPath(d, i % 3 === 0 ? "#7de6ff" : "#dff6ff", i % 3 === 0 ? 1.45 : 0.95, 0.6 + (i % 5) * 0.06);
  }
}
function renderOrbit(rnd, density, curl) {
  var cx = 360, cy = 240;
  var n = Math.round(density * 1.1);
  for (var i = 0; i < n; i++) {
    var rx = 40 + rnd() * 320;
    var ry = rx * (0.18 + rnd() * 0.5);
    var rot = rnd() * Math.PI;
    var tilt = 0.32 + curl * 0.004;
    var pts = 72;
    var d = "";
    for (var k = 0; k <= pts; k++) {
      var ang = (k / pts) * Math.PI * 2;
      var px = Math.cos(ang) * rx, py = Math.sin(ang) * ry;
      var x = cx + px * Math.cos(rot) - py * Math.sin(rot) * tilt;
      var y = cy + px * Math.sin(rot) + py * Math.cos(rot);
      d += (k === 0 ? "M " : " L ") + x.toFixed(1) + " " + y.toFixed(1);
    }
    d += " Z";
    addPath(d, i % 5 === 0 ? "#7de6ff" : "#eaf8ff", i % 5 === 0 ? 1.35 : 0.9, 0.34 + rnd() * 0.4);
  }
}
function render() {
  clearSvg();
  var rnd = makeRng(seed);
  var density = Number(document.getElementById("density").value);
  var curl = Number(document.getElementById("curl").value);
  if (mode === "flow") renderFlow(rnd, density, curl);
  else if (mode === "contour") renderContour(rnd, density, curl);
  else renderOrbit(rnd, density, curl);
  var count = svg.querySelectorAll("path").length;
  seedTag.textContent = "SEED " + seed;
  statusEl.textContent = "共 " + count + " 条路径 · SEED " + seed + " · 同一组参数与种子会得到完全相同的一张图";
}
document.getElementById("density").addEventListener("input", function () {
  document.getElementById("densityV").textContent = this.value;
  render();
});
document.getElementById("curl").addEventListener("input", function () {
  document.getElementById("curlV").textContent = this.value;
  render();
});
document.getElementById("reroll").addEventListener("click", function () {
  seed = 1000 + Math.floor(Math.random() * 8999);
  render();
});
var modeBtns = document.querySelectorAll("[data-mode]");
for (var mi = 0; mi < modeBtns.length; mi++) {
  modeBtns[mi].addEventListener("click", function () {
    mode = this.getAttribute("data-mode");
    for (var k = 0; k < modeBtns.length; k++) modeBtns[k].classList.toggle("is-on", modeBtns[k] === this);
    render();
  });
}
document.getElementById("save").addEventListener("click", function () {
  try {
    var xml = new XMLSerializer().serializeToString(svg);
    var blob = new Blob([xml], { type: "image/svg+xml" });
    var url = URL.createObjectURL(blob);
    var a = document.createElement("a");
    a.href = url; a.download = "plotter-" + mode + "-" + seed + ".svg";
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(function () { URL.revokeObjectURL(url); }, 2000);
    statusEl.textContent = "已导出 SVG（" + mode + " · SEED " + seed + "）";
  } catch (e) { statusEl.textContent = "当前环境不允许直接下载，可右键保存 SVG"; }
});
render();`,
    },

    onepager: {
      id: 'onepager',
      name: '一页纸 · 长文提纯器',
      short: '一页纸',
      tagline: '把长文粘贴进来，几秒内抽出三句核心摘要、关键词与压缩比，全程本地计算。',
      skills: ['抽取式摘要', '关键词加权', '信息设计'],
      html: `<main class="op">
  <header class="op-head">
    <div><p class="kicker">ONE PAGER · 本地摘要</p><h1>一页纸</h1></div>
    <button type="button" id="sample" class="ghost">载入示例</button>
  </header>
  <section class="op-input">
    <label for="src">粘贴一段长文（不会上传，全部在本机计算）</label>
    <textarea id="src" rows="6" placeholder="把文章或会议记录粘贴到这里…"></textarea>
    <div class="op-row"><button type="button" id="run" class="run">提纯成一页纸</button><span class="op-hint" id="hint">支持中文 / 英文段落 · 建议 200 字以上</span></div>
  </section>
  <section class="op-sheet" id="sheet" aria-live="polite">
    <div class="op-empty" id="empty">提纯结果会显示在这里：三句核心摘要、关键词与压缩比。</div>
  </section>
</main>`,
      css: `body{background:#0f1117;color:#eef0f6;padding:16px;min-height:100%}
.op{max-width:740px;margin:0 auto}
.op-head{display:flex;align-items:flex-end;justify-content:space-between;gap:10px;margin-bottom:10px}
.kicker{margin:0;font-size:10.5px;letter-spacing:.2em;color:#f3c768;font-weight:700}
.op-head h1{margin:3px 0 0;font-size:24px;color:#fff}
.ghost{padding:8px 13px;border-radius:10px;border:1px solid rgba(243,199,104,.4);background:rgba(243,199,104,.08);color:#f6d68e;font-size:12.5px;font-weight:600;cursor:pointer}
.op-input{background:rgba(255,255,255,.04);border:1px solid rgba(255,255,255,.09);border-radius:16px;padding:13px 14px;margin-bottom:12px}
.op-input label{display:block;font-size:12.5px;color:#c3c9d8;margin-bottom:6px}
#src{width:100%;box-sizing:border-box;border-radius:11px;border:1px solid rgba(255,255,255,.12);background:#0a0d14;color:#eef0f6;padding:10px 12px;font:13px/1.65 inherit;resize:vertical;min-height:120px;outline:none}
#src:focus{border-color:#f3c768;box-shadow:0 0 0 3px rgba(243,199,104,.12)}
.op-row{display:flex;align-items:center;justify-content:space-between;gap:10px;margin-top:9px;flex-wrap:wrap}
.run{padding:10px 18px;border-radius:11px;border:0;background:linear-gradient(135deg,#f3c768,#f0a84a);color:#2c1c05;font-weight:800;font-size:13.5px;cursor:pointer;box-shadow:0 8px 20px rgba(240,168,74,.24)}
.op-hint{font-size:11.5px;color:#8b93a7}
.op-sheet{background:linear-gradient(180deg,#171a22,#12151c);border:1px solid rgba(243,199,104,.22);border-radius:18px;padding:16px 18px;min-height:120px;box-shadow:0 16px 36px rgba(0,0,0,.32)}
.op-empty{font-size:12.5px;color:#8b93a7;text-align:center;padding:22px 6px}
.op-top{display:flex;align-items:center;justify-content:space-between;gap:10px;border-bottom:1px dashed rgba(255,255,255,.12);padding-bottom:10px;margin-bottom:10px}
.op-top b{font-size:15px;color:#fff;letter-spacing:.02em}
.op-top span{font-size:11px;color:#8b93a7}
.op-metrics{display:grid;grid-template-columns:repeat(4,1fr);gap:8px;margin-bottom:12px}
.op-met{background:rgba(255,255,255,.04);border:1px solid rgba(255,255,255,.08);border-radius:11px;padding:9px 10px}
.op-met small{display:block;font-size:10.5px;color:#8b93a7;margin-bottom:3px}
.op-met b{font-size:16px;color:#f6d68e}
.op-sec-t{font-size:11px;letter-spacing:.14em;color:#f3c768;font-weight:700;margin:12px 0 7px}
.op-list{list-style:none;margin:0;padding:0;display:flex;flex-direction:column;gap:8px}
.op-list li{display:flex;gap:9px;font-size:13.5px;line-height:1.65;color:#e3e7f0}
.op-list li i{flex:none;width:22px;height:22px;border-radius:7px;background:rgba(243,199,104,.16);border:1px solid rgba(243,199,104,.4);color:#f6d68e;font-style:normal;font-size:11.5px;font-weight:800;display:flex;align-items:center;justify-content:center;margin-top:1px}
.op-keys{display:flex;flex-wrap:wrap;gap:7px}
.op-key{font-size:12px;padding:5px 10px;border-radius:999px;background:rgba(243,199,104,.1);border:1px solid rgba(243,199,104,.32);color:#f6d68e}
@media(max-width:560px){.op-metrics{grid-template-columns:repeat(2,1fr)}.op-head h1{font-size:20px}}`,
      js: `var SAMPLE = "远程团队最浪费时间的，往往不是写代码，而是信息在传递过程中不断失真。需求从产品经理传到设计，再传到开发，每经过一次转述，就会丢失一部分上下文。我们复盘了过去半年的 24 个迭代，发现有三分之一的返工并不是能力问题，而是目标没有对齐。为此团队做了三件事：第一，把每次需求评审写成一页纸，只保留目标、约束和验收标准；第二，所有决策都在同一个文档里留痕，口头结论必须 24 小时内补记录；第三，每个迭代结束做一次十五分钟的复盘，只讨论可以立刻改的一件小事。三个月后，返工率从 31% 降到了 12%，会议时长也缩短了近一半。工具本身不会让团队变好，但清晰的记录会让协作变得可追溯，让新成员也能快速理解为什么事情是这样决定的。";
var STOP = "的了是在和与及也就都而但我你这那个们着过把被让给对为以等中上下里有不说会能要到用可很非常还又再才只把从向于之其或并且";
var srcEl = document.getElementById("src"), sheet = document.getElementById("sheet");
var hint = document.getElementById("hint");
function splitSentences(text) {
  var out = [], buf = "", marks = "。！？!?；;.\\n";
  for (var i = 0; i < text.length; i++) {
    var c = text.charAt(i);
    buf += c;
    if (marks.indexOf(c) >= 0) {
      var t = buf.trim();
      if (t.replace(/[。！？!?；;.\\n]/g, "").length >= 4) out.push(t);
      buf = "";
    }
  }
  var rest = buf.trim();
  if (rest.replace(/[。！？!?；;.\\n]/g, "").length >= 4) out.push(rest);
  return out;
}
function keywordsOf(text, sentences) {
  var freq = {}, latin = {};
  for (var s = 0; s < sentences.length; s++) {
    var st = sentences[s];
    for (var i = 0; i < st.length - 1; i++) {
      var a = st.charAt(i), b = st.charAt(i + 1);
      if (/[\\u4e00-\\u9fa5]/.test(a) && /[\\u4e00-\\u9fa5]/.test(b) && STOP.indexOf(a) < 0 && STOP.indexOf(b) < 0) {
        var bg = a + b;
        freq[bg] = (freq[bg] || 0) + 1;
      }
    }
    var words = st.toLowerCase().match(/[a-z][a-z-]{2,}/g) || [];
    for (var w = 0; w < words.length; w++) latin[words[w]] = (latin[words[w]] || 0) + 1;
  }
  var list = [];
  for (var k in freq) if (freq[k] >= 2) list.push({ w: k, n: freq[k] });
  for (var lw in latin) if (latin[lw] >= 1) list.push({ w: lw, n: latin[lw] + 0.5 });
  list.sort(function (x, y) { return y.n - x.n || y.w.length - x.w.length; });
  var picked = [];
  for (var j = 0; j < list.length && picked.length < 6; j++) {
    var cand = list[j].w, dup = false;
    for (var p = 0; p < picked.length; p++) {
      if (picked[p].indexOf(cand) >= 0 || cand.indexOf(picked[p]) >= 0) { dup = true; break; }
    }
    if (!dup) picked.push(cand);
  }
  return picked;
}
function scoreSentences(sentences, keys) {
  var scored = [];
  for (var i = 0; i < sentences.length; i++) {
    var st = sentences[i], sc = 0;
    for (var k = 0; k < keys.length; k++) if (st.indexOf(keys[k]) >= 0) sc += 3;
    for (var c = 0; c < st.length - 1; c++) {
      var bg = st.substr(c, 2);
      if (keys.indexOf(bg) >= 0) sc += 1;
    }
    if (i === 0) sc += 3;
    if (i === sentences.length - 1) sc += 1;
    var len = st.length;
    if (len > 70) sc -= (len - 70) * 0.04;
    if (len < 14) sc -= 2;
    scored.push({ i: i, s: st, score: sc });
  }
  var top = scored.slice().sort(function (a, b) { return b.score - a.score; }).slice(0, Math.min(3, scored.length));
  top.sort(function (a, b) { return a.i - b.i; });
  return top;
}
function el(tag, cls, text) {
  var e = document.createElement(tag);
  if (cls) e.className = cls;
  if (text !== undefined) e.textContent = text;
  return e;
}
function summarize() {
  var raw = srcEl.value.replace(/\\r/g, "");
  var text = raw.replace(/[ \\t]+/g, " ").trim();
  sheet.innerHTML = "";
  if (text.length < 40) {
    var emp = el("div", "op-empty", "内容太短了：至少粘贴 40 个字再提纯。");
    sheet.appendChild(emp);
    return;
  }
  var sentences = splitSentences(text);
  var keys = keywordsOf(text, sentences);
  var top = scoreSentences(sentences, keys);
  var sumText = "";
  for (var i = 0; i < top.length; i++) sumText += top[i].s;
  var ratio = Math.max(1, Math.round(sumText.length / text.length * 100));
  var readSec = Math.max(1, Math.round(text.length / 400 * 60));
  var wrap = el("div");
  var head = el("div", "op-top");
  head.appendChild(el("b", "", "一页纸 · 摘要卡"));
  head.appendChild(el("span", "", "本地生成 · 不上传任何内容"));
  wrap.appendChild(head);
  var mets = el("div", "op-metrics");
  var cols = [["原文", text.length + " 字"], ["摘要", sumText.length + " 字"], ["压缩比", ratio + "%"], ["原阅读", "约 " + Math.max(1, Math.round(readSec / 60)) + " 分钟"]];
  for (var m = 0; m < cols.length; m++) {
    var met = el("div", "op-met");
    met.appendChild(el("small", "", cols[m][0]));
    met.appendChild(el("b", "", cols[m][1]));
    mets.appendChild(met);
  }
  wrap.appendChild(mets);
  wrap.appendChild(el("p", "op-sec-t", "核心摘要 · 三句话"));
  var ol = el("ol", "op-list");
  for (var t = 0; t < top.length; t++) {
    var li = el("li");
    li.appendChild(el("i", "", String(t + 1)));
    li.appendChild(el("span", "", top[t].s));
    ol.appendChild(li);
  }
  wrap.appendChild(ol);
  wrap.appendChild(el("p", "op-sec-t", "关键词"));
  var kw = el("div", "op-keys");
  if (!keys.length) kw.appendChild(el("span", "op-key", "内容较短，暂无高频关键词"));
  for (var k = 0; k < keys.length; k++) kw.appendChild(el("span", "op-key", keys[k]));
  wrap.appendChild(kw);
  sheet.appendChild(wrap);
  hint.textContent = "已提纯：" + text.length + " 字 → " + sumText.length + " 字（" + ratio + "%）";
}
document.getElementById("run").addEventListener("click", summarize);
srcEl.addEventListener("keydown", function (e) { if ((e.ctrlKey || e.metaKey) && e.key === "Enter") { e.preventDefault(); summarize(); } });
document.getElementById("sample").addEventListener("click", function () {
  srcEl.value = SAMPLE;
  hint.textContent = "已载入示例长文 · 点击「提纯成一页纸」试试";
  summarize();
});
srcEl.value = SAMPLE;
summarize();`,
    }
  };

  /* ---------- 首页「即写即看」三个小示例 ---------- */
  var HOME_PRESETS = {
    card: {
      name: '个人名片',
      html: '<main class="card">\n  <span class="tag">HELLO, I AM</span>\n  <h2 id="name">林小满</h2>\n  <p>正在 LinkSeep 学前端，今天做出了我的第一张互动名片。</p>\n  <button id="btn" type="button">跟我打招呼</button>\n  <p id="out" class="out"></p>\n</main>',
      css: 'body{display:grid;place-items:center;min-height:230px;background:linear-gradient(135deg,#e0f2fe,#ede9fe)}\n.card{width:230px;padding:18px;border-radius:18px;background:#fff;box-shadow:0 12px 30px rgba(37,99,235,.15);text-align:center}\n.tag{font-size:10px;letter-spacing:.16em;color:#2563eb;font-weight:700}\n.card h2{margin:6px 0;font-size:24px;color:#0f172a}\n.card p{font-size:12.5px;color:#475569;margin:4px 0 12px}\n#btn{width:100%;padding:9px;border:0;border-radius:10px;background:#2563eb;color:#fff;font-weight:600}\n.out{color:#0ea5e9!important;font-weight:700;min-height:20px;margin:8px 0 0!important}',
      js: 'var n = 0;\ndocument.getElementById("btn").addEventListener("click", function () {\n  n++;\n  document.getElementById("out").textContent = "你好呀！这是第 " + n + " 次问候";\n});'
    },
    counter: {
      name: '计数器',
      html: '<main class="box">\n  <p class="label">今日代码练习</p>\n  <div class="num" id="num">0</div>\n  <div class="row"><button id="sub" type="button">-1</button><button id="add" type="button" class="add">+1 次</button></div>\n</main>',
      css: 'body{display:grid;place-items:center;min-height:230px;background:#f0fdf4}\n.box{text-align:center;padding:20px 28px;background:#fff;border-radius:20px;box-shadow:0 10px 26px rgba(16,185,129,.14)}\n.label{margin:0;color:#64748b;font-size:13px}\n.num{font-size:54px;font-weight:800;color:#059669;line-height:1.2;margin:6px 0 12px}\n.row{display:flex;gap:8px}\n.row button{flex:1;padding:8px 14px;border-radius:10px;border:1px solid #d1fae5;background:#fff;color:#047857;font-weight:700}\n.row button.add{background:#10b981;border-color:#10b981;color:#fff}',
      js: 'var n = 0, el = document.getElementById("num");\nfunction show() { el.textContent = n; }\ndocument.getElementById("add").addEventListener("click", function () { n++; show(); });\ndocument.getElementById("sub").addEventListener("click", function () { n = Math.max(0, n - 1); show(); });\nshow();'
    }
  };

  /* ---------- 工具与沙箱文档 ---------- */
  function cloneCode(c) {
    c = c || {};
    return { html: String(c.html || ''), css: String(c.css || ''), js: String(c.js || '') };
  }
  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }
  function get(id) { return LABS[id] || null; }

  function applyToProjects() {
    var ps = window.EXHIBITION && window.EXHIBITION.projects;
    if (!Array.isArray(ps)) return 0;
    var n = 0;
    ps.forEach(function (p) {
      var lab = p && LABS[p.id];
      if (!lab) return;
      if (!p.code || (!p.code.html && !p.code.css && !p.code.js)) p.code = cloneCode(lab);
      p.demo = p.demo || {};
      p.demo.builtin = true;
      p.demo.label = lab.name;
      p.demo.cta = '立即在线体验';
      p.demo.note = lab.tagline;
      p.demo.desc = lab.skills.join(' · ');
      n++;
    });
    return n;
  }
  applyToProjects();

  function findProject(pOrId) {
    if (pOrId && typeof pOrId === 'object') return pOrId;
    var id = String(pOrId || '');
    var ps = window.EXHIBITION && window.EXHIBITION.projects;
    if (Array.isArray(ps)) {
      for (var i = 0; i < ps.length; i++) if (ps[i] && String(ps[i].id) === id) return ps[i];
    }
    return null;
  }

  function codeFor(pOrId) {
    var p = findProject(pOrId);
    if (p && p.code && (p.code.html || p.code.css || p.code.js)) return cloneCode(p.code);
    var lab = get(p && p.id || pOrId);
    return lab ? cloneCode(lab) : null;
  }

  function buildSrcdoc(code) {
    code = cloneCode(code);
    return '<!doctype html><html lang="zh-CN"><head><meta charset="utf-8">' +
      '<meta http-equiv="Content-Security-Policy" content="default-src \'none\'; img-src data: blob:; media-src data: blob:; style-src \'unsafe-inline\'; script-src \'unsafe-inline\'; font-src data:">' +
      '<meta name="viewport" content="width=device-width, initial-scale=1">' +
      '<style>' + BASE_CSS + '\n' + code.css + '</style>' +
      '</head><body>' + code.html +
      (code.js ? '<script>' + code.js + '</' + 'script>' : '') +
      '</body></html>';
  }

  function remixMetaFor(p) {
    if (!p) return null;
    return {
      id: String(p.id || '').slice(0, 40),
      title: String(p.title || '').slice(0, 40),
      author: String(p.community ? (p.author || '匿名创作者') : 'LinkSeep Team').slice(0, 24),
      category: String(p.category || '').slice(0, 30),
      cover: /^assets\/[a-z0-9_.-]+\.(webp|jpe?g|png)$/i.test(p.cover || '') ? p.cover : ''
    };
  }

  function remix(pOrId) {
    var p = findProject(pOrId);
    var code = codeFor(pOrId);
    if (!code) { if (window.LSToast) window.LSToast('这件作品暂未公开源代码'); return false; }
    var meta = remixMetaFor(p) || { id: '', title: '精选作品', author: 'LinkSeep Team', category: '', cover: '' };
    try {
      window.localStorage.setItem(HANDOFF_KEY, JSON.stringify({
        html: code.html, css: code.css, js: code.js,
        title: (meta.title + ' · 我的改编').slice(0, 40),
        remix: meta, at: Date.now()
      }));
    } catch (e) {
      if (window.LSToast) window.LSToast('浏览器存储空间不足，请改用「在演练场打开」或先清理部分草稿');
      return false;
    }
    window.location.href = 'playground.html';
    return true;
  }

  /* ---------- 全站共享「在线体验」弹窗 ---------- */
  var dlg = null, curDlgP = null, dlgMode = 'desktop';

  function paintDialogSrcdoc() {
    if (!dlg || !curDlgP) return;
    var f = dlg.querySelector('#wlabFrame');
    var code = codeFor(curDlgP);
    if (code) f.srcdoc = buildSrcdoc(code);
  }

  function setDlgMode(mode) {
    if (!dlg) return;
    dlgMode = mode === 'phone' ? 'phone' : 'desktop';
    var wrap = dlg.querySelector('.wlab-stage');
    wrap.classList.toggle('is-phone', dlgMode === 'phone');
    Array.prototype.forEach.call(dlg.querySelectorAll('[data-wlab-device]'), function (b) {
      var on = b.getAttribute('data-wlab-device') === dlgMode;
      b.classList.toggle('is-on', on);
      b.setAttribute('aria-pressed', on ? 'true' : 'false');
    });
  }

  function ensureDialog() {
    if (dlg && document.body.contains(dlg)) return dlg;
    dlg = document.createElement('dialog');
    dlg.className = 'wlab-dialog';
    dlg.id = 'workLabDialog';
    dlg.setAttribute('aria-labelledby', 'wlabTitle');
    dlg.innerHTML =
      '<div class="wlab-box">' +
        '<div class="wlab-head">' +
          '<div class="wlab-title-wrap"><p class="wlab-kicker">LIVE SANDBOX · 实时沙箱运行</p><h2 id="wlabTitle">互动 Demo</h2><p class="wlab-tag" id="wlabTagline"></p></div>' +
          '<button type="button" class="wlab-close" id="wlabClose">关闭 Esc</button>' +
        '</div>' +
        '<div class="wlab-bar">' +
          '<div class="wlab-devices" role="group" aria-label="预览设备尺寸">' +
            '<button type="button" data-wlab-device="desktop" aria-pressed="true" class="is-on">桌面宽度</button>' +
            '<button type="button" data-wlab-device="phone" aria-pressed="false">手机宽度</button>' +
          '</div>' +
          '<div class="wlab-acts">' +
            '<button type="button" class="btn btn-ghost btn-sm" id="wlabReload">重新运行</button>' +
            '<a class="btn btn-ghost btn-sm" id="wlabDetail" href="work.html">源码与档案</a>' +
            '<button type="button" class="btn btn-primary btn-sm" id="wlabRemix">一键复刻改编 ↗</button>' +
          '</div>' +
        '</div>' +
        '<div class="wlab-stage"><iframe id="wlabFrame" title="作品实时互动预览" sandbox="allow-scripts" referrerpolicy="no-referrer"></iframe></div>' +
        '<p class="wlab-foot">代码在隔离沙箱中运行，不会读取你的账号或本地数据。复刻后代码会载入代码演练场，你可以自由修改并发布。</p>' +
      '</div>';
    document.body.appendChild(dlg);
    dlg.querySelector('#wlabClose').addEventListener('click', function () { dlg.close(); });
    dlg.addEventListener('click', function (e) { if (e.target === dlg) dlg.close(); });
    dlg.addEventListener('close', function () {
      var f = dlg.querySelector('#wlabFrame');
      if (f) { try { f.srcdoc = ''; } catch (e) { f.removeAttribute('srcdoc'); } }
      curDlgP = null;
    });
    dlg.addEventListener('cancel', function () { curDlgP = null; });
    Array.prototype.forEach.call(dlg.querySelectorAll('[data-wlab-device]'), function (b) {
      b.addEventListener('click', function () { setDlgMode(b.getAttribute('data-wlab-device')); });
    });
    dlg.querySelector('#wlabReload').addEventListener('click', paintDialogSrcdoc);
    dlg.querySelector('#wlabRemix').addEventListener('click', function () {
      if (!curDlgP) return;
      var id = curDlgP.id;
      try { dlg.close(); } catch (e) {}
      remix(id);
    });
    return dlg;
  }

  function openDemo(pOrId) {
    var p = findProject(pOrId);
    var code = codeFor(pOrId);
    if (!code) { if (window.LSToast) window.LSToast('这件作品暂未提供可在线运行的代码'); return false; }
    if (p && window.LSWorkLabs) applyToProjects();
    curDlgP = p || { id: String(pOrId), title: '互动体验' };
    var d = ensureDialog();
    Array.prototype.forEach.call(document.querySelectorAll('dialog[open]'), function (other) {
      if (other !== d) { try { other.close(); } catch (e) {} }
    });
    var gm = document.querySelector('.search-modal.is-open');
    if (gm) gm.classList.remove('is-open');
    d.querySelector('#wlabTitle').textContent = (curDlgP.title || '互动 Demo') + ' · 在线体验';
    d.querySelector('#wlabTagline').textContent = (curDlgP.demo && curDlgP.demo.desc) || '';
    d.querySelector('#wlabDetail').href = 'work.html#' + encodeURIComponent(curDlgP.id || '');
    setDlgMode('desktop');
    if (typeof d.showModal === 'function') { if (!d.open) d.showModal(); }
    else d.setAttribute('open', '');
    paintDialogSrcdoc();
    return true;
  }

  /* ---------- 首页「即写即看」体验台 ---------- */
  function initHomeLab() {
    var box = document.getElementById('homeLive');
    if (!box) return;
    var editor = document.getElementById('hlEditor');
    var frame = document.getElementById('hlFrame');
    var status = document.getElementById('hlStatus');
    var sel = document.getElementById('hlLabSelect');
    var code = { html: HOME_PRESETS.card.html, css: HOME_PRESETS.card.css, js: HOME_PRESETS.card.js };
    var curTab = 'html';
    var timer = null, dirty = false, presetKey = 'card', labKey = '';

    var labNames = Object.keys(LABS);
    if (sel) {
      labNames.forEach(function (id) {
        var opt = document.createElement('option');
        opt.value = id;
        opt.textContent = '精选 Demo：' + LABS[id].short;
        sel.appendChild(opt);
      });
    }

    function syncTabs() {
      Array.prototype.forEach.call(box.querySelectorAll('[data-hl-tab]'), function (b) {
        var on = b.getAttribute('data-hl-tab') === curTab;
        b.classList.toggle('is-on', on);
        b.setAttribute('aria-pressed', on ? 'true' : 'false');
        b.tabIndex = 0;
      });
      Array.prototype.forEach.call(box.querySelectorAll('[data-hl-preset]'), function (b) {
        var on = b.getAttribute('data-hl-preset') === presetKey && !labKey;
        b.classList.toggle('is-on', on);
        b.setAttribute('aria-pressed', on ? 'true' : 'false');
      });
      if (sel) sel.value = labKey || '';
    }

    function homeSrcdoc(c) {
      var base = buildSrcdoc(c);
      var guard = '<script>window.addEventListener("error",function(e){e.preventDefault();try{parent.postMessage({source:"ls-home-lab",type:"error",text:e.message},"*")}catch(_){}return true;});window.addEventListener("unhandledrejection",function(e){e.preventDefault();try{parent.postMessage({source:"ls-home-lab",type:"error",text:String(e.reason&&e.reason.message||e.reason)},"*")}catch(_){}});</scr' + 'ipt>';
      return base.replace('<meta name="viewport" content="width=device-width, initial-scale=1">', '<meta name="viewport" content="width=device-width, initial-scale=1">' + guard);
    }
    function render(runStatus) {
      editor.value = code[curTab] || '';
      frame.srcdoc = homeSrcdoc(code);
      dirty = false;
      if (status) status.textContent = runStatus || '预览已更新 · 在左侧改代码试试';
      syncTabs();
    }

    function flushEditor() {
      code[curTab] = editor.value;
    }

    function scheduleRun() {
      flushEditor();
      dirty = true;
      if (status) status.textContent = '代码已修改，正在实时预览…';
      if (timer) clearTimeout(timer);
      timer = setTimeout(function () {
        render('已自动更新预览');
        if (window.LSActivity) window.LSActivity.log('code');
      }, 850);
    }

    window.addEventListener('message', function (e) {
      if (e.source !== frame.contentWindow || !e.data || e.data.source !== 'ls-home-lab') return;
      if (e.data.type === 'error' && status) {
        var msg = String(e.data.text || '').replace(/^Uncaught\s+/, '');
        var friendly = /null|undefined/i.test(msg) && /addEventListener|innerHTML|textContent/.test(msg)
          ? '找不到对应的 HTML 元素：检查按钮的 id 是否和 getElementById 里写的一样'
          : msg.slice(0, 46);
        status.textContent = '小提示：' + friendly + '（修正后自动重新运行）';
      }
    });

    editor.addEventListener('input', scheduleRun);
    editor.addEventListener('keydown', function (e) {
      if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') {
        e.preventDefault();
        if (timer) clearTimeout(timer);
        flushEditor();
        render('已运行最新代码');
        if (window.LSActivity) window.LSActivity.log('code');
      }
    });

    Array.prototype.forEach.call(box.querySelectorAll('[data-hl-tab]'), function (b, idx, arr) {
      b.addEventListener('click', function () {
        if (curTab !== b.getAttribute('data-hl-tab')) { flushEditor(); curTab = b.getAttribute('data-hl-tab'); render(); editor.focus(); }
      });
      b.addEventListener('keydown', function (e) {
        if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return;
        e.preventDefault();
        var next = arr[(idx + (e.key === 'ArrowRight' ? 1 : arr.length - 1)) % arr.length];
        next.click(); next.focus();
      });
    });

    Array.prototype.forEach.call(box.querySelectorAll('[data-hl-preset]'), function (b) {
      b.addEventListener('click', function () {
        var id = b.getAttribute('data-hl-preset');
        if (!HOME_PRESETS[id]) return;
        presetKey = id; labKey = '';
        code = { html: HOME_PRESETS[id].html, css: HOME_PRESETS[id].css, js: HOME_PRESETS[id].js };
        render('已载入「' + HOME_PRESETS[id].name + '」示例，可直接修改');
      });
    });

    if (sel) sel.addEventListener('change', function () {
      var id = sel.value;
      if (!LABS[id]) return;
      labKey = id;
      presetKey = '';
      code = cloneCode(LABS[id]);
      render('已载入精选 Demo「' + LABS[id].short + '」，试试改改它的代码');
      if (window.LSToast) window.LSToast('已把精选 Demo 载入首屏体验台');
    });

    var runBtn = document.getElementById('hlRun');
    if (runBtn) runBtn.addEventListener('click', function () {
      if (timer) clearTimeout(timer);
      flushEditor();
      render('已运行最新代码');
      if (window.LSActivity) window.LSActivity.log('code');
    });

    var openBtn = document.getElementById('hlOpenPlay');
    if (openBtn) openBtn.addEventListener('click', function () {
      if (timer) clearTimeout(timer);
      flushEditor();
      try {
        window.localStorage.setItem(HANDOFF_KEY, JSON.stringify({ html: code.html, css: code.css, js: code.js }));
      } catch (e) {}
      window.location.href = 'playground.html';
    });

    var tryLink = document.getElementById('heroTryBtn');
    if (tryLink) tryLink.addEventListener('click', function () {
      setTimeout(function () { try { editor.focus({ preventScroll: true }); } catch (e) { editor.focus(); } }, 250);
    });

    render('预览已就绪 · 点按钮或改代码立即看到效果');
  }

  window.LSWorkLabs = {
    LABS: LABS,
    HOME_PRESETS: HOME_PRESETS,
    get: get,
    applyToProjects: applyToProjects,
    codeFor: codeFor,
    buildSrcdoc: buildSrcdoc,
    remixMetaFor: remixMetaFor,
    remix: remix,
    openDemo: openDemo
  };

  function boot() {
    applyToProjects();
    initHomeLab();
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();
})();
