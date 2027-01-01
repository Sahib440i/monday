"use strict";
/* The sample building standing up as you scroll: the flat plan first, then its walls to their real height. Plain WebGL, nothing loaded. */
(() => {
  const box = document.querySelector("#rise"), canvas = document.querySelector("#stand"), H = 10, T = .25;
  const CORNERS = [[0, 0], [112, 0], [112, 54], [92, 62], [56, 62], [0, 50]];
  const LF = { 1: 0, 2: 0, 3: 0 };
  PLAN.stand.forEach(([x0, y0, x1, y1, t]) => LF[t] += Math.abs(x1 - x0) + Math.abs(y1 - y0));
  const tell = up => {
    const f = v => Math.round(v).toLocaleString("en-US");
    let all = 0;
    for (const t in LF) { box.querySelector(`[data-w="${t}"]`).textContent = f(LF[t] * up * H); all += LF[t] * up * H; }
    box.querySelector("[data-w=all]").textContent = f(all);
    box.querySelector("[data-high]").textContent = (up * H).toFixed(1);
  };
  const gl = canvas.getContext("webgl", { antialias: true, alpha: true, premultipliedAlpha: true });
  if (!gl) { tell(1); return; }            // the page then shows the picture that is already there

  /* walls as a grid of cells, so corners join cleanly and no two faces share a plane */
  const cuts = k => [...new Set([...PLAN.stand.flatMap(w => [w[k] - T, w[k] + T, w[k + 2] - T, w[k + 2] + T]), ...PLAN.holes.flatMap(h => [h[k], h[k + 2]])])].sort((a, b) => a - b);
  const xs = cuts(0), ys = cuts(1), OPEN = [[[7, H]], [[0, 3], [8, H]]];
  const lo = Math.min, hi = Math.max;
  const cell = (i, j) => {
    if (i < 0 || j < 0 || i >= xs.length - 1 || j >= ys.length - 1) return null;
    const x = (xs[i] + xs[i + 1]) / 2, y = (ys[j] + ys[j + 1]) / 2;
    const w = PLAN.stand.find(([a, b, c, d]) => x > lo(a, c) - T && x < hi(a, c) + T && y > lo(b, d) - T && y < hi(b, d) + T);
    if (!w) return null;
    const h = PLAN.holes.find(([a, b, c, d]) => a === c ? Math.abs(x - a) < T && y > b && y < d : Math.abs(y - b) < T && x > a && x < c);
    return { t: w[4], z: h ? OPEN[h[4]] : [[0, H]] };
  };
  const cells = xs.map((_, i) => ys.map((_, j) => cell(i, j)));
  const rgb = h => [1, 3, 5].map(k => parseInt(h.substr(k, 2), 16) / 255);
  const LOOKS = { 1: rgb("#f26a0a"), 2: rgb("#2a6df4"), 3: rgb("#ced6e3") };           // the program's orange, blue and slate, lit
  const solid = [], quad = (p, n, c) => [0, 1, 2, 0, 2, 3].forEach(k => solid.push(...p[k], ...n, ...c));
  const minus = (a, b) => b.reduce((l, [u, v]) => l.flatMap(([p, q]) => [[p, lo(q, u)], [hi(p, v), q]].filter(r => r[1] - r[0] > .001)), a);
  for (let i = 0; i < xs.length - 1; i++) for (let j = 0; j < ys.length - 1; j++) {
    const c = cells[i][j]; if (!c) continue;
    const [x0, x1, y0, y1] = [xs[i], xs[i + 1], ys[j], ys[j + 1]];
    for (const [a, b] of c.z) {
      quad([[x0, y0, b], [x1, y0, b], [x1, y1, b], [x0, y1, b]], [0, 0, 1], LOOKS[c.t]);
      if (a) quad([[x0, y0, a], [x1, y0, a], [x1, y1, a], [x0, y1, a]], [0, 0, -1], LOOKS[c.t]);
    }
    for (const [di, dj, p, q] of [[-1, 0, [x0, y0], [x0, y1]], [1, 0, [x1, y0], [x1, y1]], [0, -1, [x0, y0], [x1, y0]], [0, 1, [x0, y1], [x1, y1]]])
      for (const [a, b] of minus(c.z, (cells[i + di] || [])[j + dj]?.z || []))
        quad([[...p, a], [...q, a], [...q, b], [...p, b]], [di, dj, 0], LOOKS[c.t]);
  }
  /* the drawing on the floor */
  const thin = [], seg = (a, b) => thin.push(...a, 0, 0, 0, 1, .6, .6, .66, ...b, 0, 0, 0, 1, .6, .6, .66);
  for (const d of PLAN.thin.match(/M[^M]+/g)) {
    let pts = [];
    if (/[Aa]/.test(d)) {
      const p = document.createElementNS("http://www.w3.org/2000/svg", "path"); p.setAttribute("d", d);
      const n = p.getTotalLength(); for (let k = 0; k <= 18; k++) { const q = p.getPointAtLength(n * k / 18); pts.push([q.x, q.y]); }
    } else {
      let x = 0, y = 0;
      for (const [, c, v] of d.matchAll(/([MLHVZ])([^MLHVZ]*)/g)) {
        const n = v.trim().split(/[ ,]+/).map(Number);
        if (c === "Z") { pts.push(pts[0]); continue; }
        if (c === "H") x = n[0]; else if (c === "V") y = n[0]; else [x, y] = n;
        pts.push([x, y]);
      }
    }
    for (let k = 1; k < pts.length; k++) seg(pts[k - 1], pts[k]);
  }
  const paper = []; [[-60, -60], [172, -60], [172, 122], [-60, -60], [172, 122], [-60, 122]].forEach(p => paper.push(...p, 0, 0, 0, 1, .93, .925, .92));

  const shader = (type, src) => { const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s); return s; };
  let u;
  const N = { paper: paper.length / 9, thin: thin.length / 9, solid: solid.length / 9 }, all = new Float32Array([...paper, ...thin, ...solid]);
  function ready() {                         // again after a phone has dropped the picture in the background
  const prog = gl.createProgram();
  gl.attachShader(prog, shader(gl.VERTEX_SHADER, `precision highp float; attribute vec3 p,n,c; uniform mat4 m; uniform float up,mode; varying vec3 col; varying vec2 at;
    void main(){ vec3 q=vec3(p.xy,p.z*up); float s=max(0.,dot(n,normalize(vec3(-.35,.75,.6)))), g=clamp(p.x/224.+(1.-p.y/62.)*.25+p.z/40.,0.,1.);
      col=n.z>.5?mix(c,vec3(1.),.28):mix(c*.5,mix(c,vec3(1.),.1),s*.85+.12)*mix(.66,1.06,p.z/10.)*mix(.86,1.1,g);
      if(mode>.5){ q=vec3(q.xy+vec2(.62,-.4)*q.z,0.); col=vec3(.80,.82,.87); }
      at=q.xy; gl_Position=m*vec4(q.x,-q.y,q.z,1.); }`));
  gl.attachShader(prog, shader(gl.FRAGMENT_SHADER, `precision highp float; varying vec3 col; varying vec2 at; uniform float ground,up;
    void main(){ float a=1.; if(ground>.5){ bool in1=at.x>0.&&at.y>0.&&((at.x<92.&&at.y<50.)||(at.x<112.&&at.y<54.&&at.x>91.)||(at.x<92.&&at.y<62.&&at.x>56.));
      if(!in1){ vec2 d=max(abs(at-vec2(56.,30.))-vec2(56.,30.),0.); a=1.-smoothstep(0.,20.,length(d)); a*=a*.11*up; } } gl_FragColor=vec4(col*a,a); }`));
  gl.linkProgram(prog);
  if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) return false;
  gl.useProgram(prog);
  u = Object.fromEntries(["m", "up", "mode", "ground"].map(k => [k, gl.getUniformLocation(prog, k)]));
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, all, gl.STATIC_DRAW);
  ["p", "n", "c"].forEach((k, i) => { const l = gl.getAttribLocation(prog, k); gl.enableVertexAttribArray(l); gl.vertexAttribPointer(l, 3, gl.FLOAT, false, 36, i * 12); });
  gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA); gl.depthFunc(gl.LEQUAL);
  return true;
  }
  if (!ready()) { tell(1); return; }
  box.classList.add("live");

  const ease = (v, a, b) => { const k = Math.min(1, Math.max(0, (v - a) / (b - a))); return k * k * (3 - 2 * k); };
  const mul = (a, b) => { const o = new Float32Array(16); for (let c = 0; c < 4; c++) for (let r = 0; r < 4; r++) for (let k = 0; k < 4; k++) o[c * 4 + r] += a[k * 4 + r] * b[c * 4 + k]; return o; };
  function draw(v) {
    const dpr = Math.min(devicePixelRatio || 1, 2), w = Math.round(canvas.clientWidth * dpr), h = Math.round(canvas.clientHeight * dpr);
    if (!w || !h) return;
    if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; }
    gl.viewport(0, 0, w, h); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    const tilt = ease(v, .04, .72), up = ease(v, .16, .74), el = (90 - 52 * tilt) * Math.PI / 180, az = (-30 * tilt - 10 * ease(v, .6, 1)) * Math.PI / 180 + turn * tilt;
    const side = w / h, t = Math.tan(13 * Math.PI / 180);
    const [sa, ca, se, ce] = [Math.sin(az), Math.cos(az), Math.sin(el), Math.cos(el)];
    const dir = [sa * ce, -ca * ce, se], U = [-sa * se, ca * se, ce], S = [ca, sa, 0], dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
    /* as close as the whole building fits, and in the middle */
    const pts = CORNERS.flatMap(([x, y]) => [[x, -y, 0], [x, -y, H]]), px = pts.map(p => dot(p, S)), py = pts.map(p => dot(p, U)), pz = pts.map(p => dot(p, dir));
    let D = 300, ox = 0, oy = 0, oz = (Math.max(...pz) + Math.min(...pz)) / 2;
    for (let k = 0; k < 8; k++) {
      const q = (v, o) => v.map((a, i) => (a - o) / (D - pz[i] + oz)), mid = v => (Math.max(...v) + Math.min(...v)) / 2 * D;
      ox += mid(q(px, ox)); oy += mid(q(py, oy));
      D = Math.max(...pts.map((_, i) => Math.max(Math.abs(px[i] - ox) / (side * t), Math.abs(py[i] - oy) / t) / .965 + pz[i] - oz));
    }
    const near = D * .3, far = D * 2.2, eye = [0, 1, 2].map(k => S[k] * ox + U[k] * oy + dir[k] * (oz + D));
    const view = [S[0], U[0], dir[0], 0, S[1], U[1], dir[1], 0, S[2], U[2], dir[2], 0, -dot(S, eye), -dot(U, eye), -dot(dir, eye), 1];
    const proj = [1 / (side * t), 0, 0, 0, 0, 1 / t, 0, 0, 0, 0, (far + near) / (near - far), -1, 0, 0, 2 * far * near / (near - far), 0];
    gl.uniformMatrix4fv(u.m, false, mul(proj, view)); gl.uniform1f(u.up, Math.max(up, .002));
    gl.disable(gl.DEPTH_TEST); gl.uniform1f(u.ground, 1); gl.uniform1f(u.mode, 0);
    gl.drawArrays(gl.TRIANGLES, 0, N.paper);
    gl.uniform1f(u.mode, 1); gl.drawArrays(gl.TRIANGLES, N.paper + N.thin, N.solid);
    gl.uniform1f(u.mode, 0); gl.drawArrays(gl.LINES, N.paper, N.thin);
    gl.enable(gl.DEPTH_TEST); gl.uniform1f(u.ground, 0); gl.drawArrays(gl.TRIANGLES, N.paper + N.thin, N.solid);
    tell(up);
  }
  const calm = matchMedia("(prefers-reduced-motion: reduce)").matches;
  let now = -1, going = false, last = 0, turn = 0, spin = 0, held = null;
  const want = () => { if (calm) return 1; const r = box.getBoundingClientRect(), n = r.height - innerHeight; return n > 0 ? Math.min(1, Math.max(0, -r.top / n)) : 1; };
  function step(t) {
    const to = want(), dt = Math.min(50, t - last || 16); last = t;
    now = now < 0 || Math.abs(to - now) < .0004 ? to : now + (to - now) * (1 - Math.exp(-dt / 90));
    if (held === null) { turn += spin * dt; spin *= Math.exp(-dt / 260); if (Math.abs(spin) < 2e-5) spin = 0; }
    draw(now);
    if (now !== to || spin || held !== null) requestAnimationFrame(step); else going = false;
  }
  const go = () => { const r = box.getBoundingClientRect(); if (!going && r.top < innerHeight * 1.2 && r.bottom > -100) { going = true; last = 0; requestAnimationFrame(step); } };
  addEventListener("scroll", go, { passive: true }); new ResizeObserver(() => { if (now >= 0) draw(now); go(); }).observe(canvas);
  /* turn it with a finger or the mouse; up and down still scrolls the page */
  let seen = 0;
  canvas.addEventListener("pointerdown", e => { held = e.clientX; seen = e.timeStamp; spin = 0; canvas.setPointerCapture(e.pointerId); go(); });
  canvas.addEventListener("pointermove", e => {
    if (held === null) return;
    const by = (e.clientX - held) * 3.2 / Math.max(canvas.clientWidth, 480), dt = Math.max(1, e.timeStamp - seen);
    turn += by; spin = spin * .4 + by / dt * .6; held = e.clientX; seen = e.timeStamp;
  });
  const drop = e => { if (held === null) return; held = null; if (calm || e.type !== "pointerup" || e.timeStamp - seen > 80) spin = 0; go(); };
  ["pointerup", "pointercancel", "lostpointercapture"].forEach(k => canvas.addEventListener(k, drop));
  canvas.addEventListener("keydown", e => { const d = { ArrowLeft: -1, ArrowRight: 1 }[e.key]; if (d) { e.preventDefault(); turn += d * .2; go(); } });
  canvas.addEventListener("webglcontextlost", e => e.preventDefault());
  canvas.addEventListener("webglcontextrestored", () => { if (ready()) { draw(Math.max(now, 0)); go(); } else box.classList.remove("live"); });
  if (calm) box.classList.add("calm");
  tell(0); go();
})();
