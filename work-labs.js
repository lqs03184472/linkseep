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
