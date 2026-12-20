/*
 * The opening: one full-screen GPU scene behind the loading screen and the entrance.
 * Plain WebGL with no library, so it runs before the app bundle has arrived.
 *
 *  loading   hidden behind the poster loader (index.html: her magenta painting, one big number)
 *  burst     when the poster lifts, the star field behind it gets a push
 *  entrance  light rays from behind the eye painting, a crimson glow around it,
 *            drifting stars that follow the pointer
 *  enter     warp: stars stretch into streaks, light pours out of the painting, fade to black
 *
 * The app reports progress through window.__loader and drives the end through window.__opening.
 */
(function () {
  "use strict";
  var loaderEl = document.getElementById("loader");
  var pctEl = document.getElementById("loaderPct");
  var reduced = matchMedia("(prefers-reduced-motion: reduce)").matches;
  var root = document.documentElement;

  var canvas = document.createElement("canvas");
  canvas.id = "opening";
  canvas.setAttribute("aria-hidden", "true");
  document.body.insertBefore(canvas, document.body.firstChild);

  var VERT = "attribute vec2 p; void main(){ gl_Position = vec4(p, 0.0, 1.0); }";
  var FRAG = [
    "precision highp float;",
    "uniform vec2 uRes; uniform float uTime; uniform float uLoad; uniform float uBurst; uniform float uEnter;",
    "uniform float uTravel; uniform float uStretch; uniform vec4 uBand; uniform vec2 uPointer; uniform float uFade;",
    "const vec3 CRIMSON = vec3(0.79, 0.24, 0.40);",
    "const vec3 ROSE = vec3(1.0, 0.55, 0.68);",
    "const vec3 SILVER = vec3(0.86, 0.86, 0.9);",
    "float hash(vec2 p){ p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }",
    "float noise(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);",
    "  return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), f.x), mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), f.x), f.y); }",
    "float fbm(vec2 p){ float v = 0.0, a = 0.5; mat2 m = mat2(1.6, 1.2, -1.2, 1.6);",
    "  for (int i = 0; i < 5; i++){ v += a * noise(p); p = m * p; a *= 0.5; } return v; }",
    // concave four-point star (astroid) with a bright core
    "float star4(vec2 q){ q = abs(q); float s = 1.0 - (sqrt(q.x) + sqrt(q.y)); return max(s, 0.0) * 1.3 + exp(-dot(q, q) * 60.0) * 0.8; }",
    "float line(float d, float w){ return exp(-(d * d) / (w * w)); }",
    "vec3 stars(vec2 uv, float stretch, float density){ vec3 col = vec3(0.0); vec2 dir = normalize(uv + 1e-4); vec2 tang = vec2(-dir.y, dir.x);",
    "  for (int i = 0; i < 6; i++){ float fi = float(i);",
    "    float depth = fract(fi / 6.0 + uTravel);",
    "    float scale = mix(22.0, 0.9, depth);",
    "    vec2 g = uv * scale + vec2(fi * 31.7, fi * 17.3); vec2 id = floor(g); vec2 f = fract(g) - 0.5;",
    "    float h = hash(id + fi * 7.0); if (h > density) continue;",
    "    vec2 off = vec2(hash(id + 3.1), hash(id + 9.7)) - 0.5; vec2 q = f - off * 0.6;",
    "    float qr = dot(q, dir) / (1.0 + stretch * depth * depth * 3.0); float qt = dot(q, tang);",
    "    float size = mix(0.05, 0.11, hash(id + 5.5));",
    "    float s = star4(vec2(qr, qt) / size);",
    "    float fade = smoothstep(0.0, 0.35, depth) * smoothstep(1.0, 0.82, depth);",
    "    float tw = 0.55 + 0.45 * sin(uTime * (2.0 + h * 9.0) + h * 40.0);",
    "    vec3 tint = hash(id + 2.2) < 0.25 ? ROSE : SILVER;",
    "    col += tint * s * fade * tw; } return col; }",
    "float sdBox(vec2 p, vec2 b){ vec2 d = abs(p) - b; return length(max(d, 0.0)) + min(max(d.x, d.y), 0.0); }",
    "void main(){",
    "  vec2 px = gl_FragCoord.xy; float H = uRes.y;",
    "  vec2 c = (px - uRes * 0.5) / H;",
    "  float tb = uBurst; float te = uEnter;",
    "  float em = tb < 0.0 ? 0.0 : smoothstep(0.3, 1.3, tb);",           // 0 loading .. 1 entrance
    "  vec2 bandC = uBand.xy + uBand.zw * 0.5;",
    "  vec2 origin = mix(uRes * 0.5, bandC, em) + uPointer * H * 0.02;",
    "  vec2 rc = (px - origin) / H; float rr = length(rc); vec2 rdir = rc / max(rr, 1e-4);",
    // smoke
    "  vec2 sp = c * 1.7 + vec2(uTime * 0.02, -uTime * 0.015);",
    "  float smoke = fbm(sp + fbm(sp * 1.3 + uTime * 0.03) * 1.4);",
    "  float smokeAmt = mix(0.14 + uLoad * 0.22, 0.26, em);",
    "  vec3 col = vec3(0.043, 0.039, 0.047) + CRIMSON * pow(smoke, 2.2) * smokeAmt * (1.2 - rr * 0.6);",
    // light rays
    "  float rayN = noise(rdir * 3.2 + vec2(uTime * 0.09, -uTime * 0.07)) * 0.65 + noise(rdir * 9.0 - uTime * 0.12) * 0.35;",
    "  vec2 rcE = rc * vec2(0.62, 1.25);",
    "  float rayFall = exp(-mix(rr, length(rcE), em) * mix(3.2, 2.2, em));",
    "  float rayAmt = mix(0.12 + uLoad * 0.5, 0.42 + 0.06 * sin(uTime * 0.7), em);",
    "  if (te >= 0.0) rayAmt += smoothstep(0.0, 0.6, te) * 0.45;",
    "  col += mix(CRIMSON, ROSE, 0.35) * pow(rayN, 3.0) * rayFall * rayAmt * 2.2;",
    // the star tunnel
    "  vec2 suv = c + uPointer * 0.03 * em;",
    "  col += stars(suv, uStretch, mix(0.32, 0.22, em)) * mix(0.55 + uLoad * 0.45, 0.7, em);",
    // the loader: wire ring, HUD rings, centre star
    // the entrance: the painting glows from behind, barbed wires circle it
    "  if (em > 0.001 && uBand.z > 1.0){",
    "    vec2 bp = (px - bandC) / H; vec2 bh = uBand.zw * 0.5 / H;",
    "    float d = sdBox(bp, bh);",
    "    float halo = exp(-max(d, 0.0) * 15.0) * (0.55 + 0.1 * sin(uTime * 0.9));",
    "    col += CRIMSON * halo * 0.45 * em;",
    "    col += ROSE * line(d, 0.0025) * 0.5 * em;",
    "  }",
    // the warp out: light pours from the painting, rings rush outward
    "  if (te >= 0.0){",
    "    vec2 bp = (px - bandC) / H; vec2 bh = uBand.zw * 0.5 / H;",
    "    float d = sdBox(bp, bh * vec2(0.96, 0.5 + te * 0.5));",
    "    float pour = exp(-max(d, 0.0) * 34.0) * smoothstep(0.05, 0.35, te) * (1.0 - smoothstep(0.7, 1.2, te));",
    "    col = mix(col, mix(CRIMSON, vec3(1.0, 0.88, 0.92), 0.45 * pour), min(pour, 1.0) * 0.8);",
    "    for (int k = 0; k < 3; k++){ float ph = fract(te * 1.1 - float(k) * 0.33); float rk = ph * 1.6;",
    "      col += CRIMSON * line(length(rc * vec2(0.8, 1.2)) - rk, 0.012 + ph * 0.02) * (1.0 - ph) * smoothstep(0.0, 0.2, te) * 0.55; }",
    "  }",
    // grain, vignette, fade
    "  col *= 1.0 - 0.45 * dot(c * vec2(0.8, 1.1), c * vec2(0.8, 1.1));",
    "  col += (hash(px + fract(uTime) * 100.0) - 0.5) * 0.025;",
    "  col = min(col, vec3(1.0)) * uFade;",
    "  gl_FragColor = vec4(col, 1.0);",
    "}",
  ].join("\n");

  var gl = null, prog = null, U = {};
  try {
    gl = canvas.getContext("webgl", { antialias: false, alpha: false, depth: false, stencil: false, powerPreference: "high-performance" });
    if (gl) {
      var sh = function (type, src) {
        var s = gl.createShader(type);
        gl.shaderSource(s, src);
        gl.compileShader(s);
        if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s));
        return s;
      };
      prog = gl.createProgram();
      gl.attachShader(prog, sh(gl.VERTEX_SHADER, VERT));
      gl.attachShader(prog, sh(gl.FRAGMENT_SHADER, FRAG));
      gl.linkProgram(prog);
      if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(prog));
      gl.useProgram(prog);
      var buf = gl.createBuffer();
      gl.bindBuffer(gl.ARRAY_BUFFER, buf);
      gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
      var loc = gl.getAttribLocation(prog, "p");
      gl.enableVertexAttribArray(loc);
      gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);
      ["uRes", "uTime", "uLoad", "uBurst", "uEnter", "uTravel", "uStretch", "uBand", "uPointer", "uFade"].forEach(function (n) {
        U[n] = gl.getUniformLocation(prog, n);
      });
    }
  } catch (err) {
    console.warn("opening scene unavailable", err);
    gl = null;
  }

  // the shader runs at reduced resolution; smoke, rays and glow are soft, and this keeps phones cool
  var scale = 1;
  function resize() {
    scale = (innerWidth < 761 ? 0.6 : 0.72) * Math.min(devicePixelRatio || 1, 1.5);
    canvas.width = Math.max(2, Math.round(innerWidth * scale));
    canvas.height = Math.max(2, Math.round(innerHeight * scale));
    if (gl) gl.viewport(0, 0, canvas.width, canvas.height);
  }
  resize();
  addEventListener("resize", resize);

  var pointer = { x: 0, y: 0, tx: 0, ty: 0 };
  addEventListener("pointermove", function (e) {
    pointer.tx = (e.clientX / innerWidth) * 2 - 1;
    pointer.ty = -((e.clientY / innerHeight) * 2 - 1);
  });

  var shown = 0, target = 0.04, finished = false, opened = false, minMs = reduced ? 0 : 2600;
  var t0 = performance.now(), last = t0, time = 0, travel = 0, speed = 0.05;
  var burstAt = -1, enterAt = -1, fade = 1, fadeTo = 1, running = true, raf = 0;
  var band = [0, 0, 0, 0], bandEl = null;

  window.__loader = {
    set: function (p) { target = Math.max(target, Math.min(1, p)); },
    done: function () {
      if (finished) return;
      target = 1;
      finished = true;
      // frames can be throttled (background tab, low-power mode): open on a timer if they never get there
      setTimeout(function () { if (!opened) open(); }, 2500);
    },
  };
  setTimeout(function () { window.__loader.done(); }, 15000); // never trap the visitor

  window.__opening = {
    /** the warp out; returns how long it takes */
    enter: function () { enterAt = time; return reduced ? 0 : 1100; },
    fadeOut: function () {
      fadeTo = 0;
      canvas.classList.add("is-out");
      setTimeout(function () { running = false; cancelAnimationFrame(raf); canvas.remove(); removeEventListener("resize", resize); }, 900);
    },
  };

  function open() {
    if (opened) return;
    opened = true;
    if (pctEl) pctEl.textContent = "100";
    if (loaderEl) loaderEl.style.setProperty("--p", "1");
    burstAt = time;
    if (loaderEl) loaderEl.classList.add("is-done");
    setTimeout(function () {
      root.classList.add("is-loaded");
      window.dispatchEvent(new Event("loader:open"));
    }, reduced ? 0 : 600);
    setTimeout(function () { if (loaderEl) loaderEl.remove(); }, reduced ? 400 : 1600);
  }

  function readBand() {
    if (!bandEl) bandEl = document.querySelector(".entrance__art");
    if (!bandEl) return;
    var r = bandEl.getBoundingClientRect();
    band[0] = r.left * scale;
    band[1] = (innerHeight - r.bottom) * scale;
    band[2] = r.width * scale;
    band[3] = r.height * scale;
  }

  function frame(now) {
    if (!running) return;
    raf = requestAnimationFrame(frame);
    var dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    time += reduced ? dt * 0.15 : dt;

    if (!opened) {
      if (!finished) target = Math.max(target, Math.min(0.85, ((now - t0) / 6000) * 0.85));
      shown += (target - shown) * Math.min(1, dt * 6);
      if (finished && target - shown < 0.005) shown = 1;
      if (pctEl) pctEl.textContent = String(Math.round(shown * 100)).padStart(2, "0");
      if (loaderEl) loaderEl.style.setProperty("--p", shown.toFixed(3));
      if (shown >= 1 && now - t0 >= minMs) open();
    }

    // how fast the star tunnel travels: creeps while loading, sucks in, bursts, drifts, then warps out
    var goal;
    var tb = burstAt < 0 ? -1 : time - burstAt;
    var te = enterAt < 0 ? -1 : time - enterAt;
    if (te >= 0) goal = 0.06 + Math.pow(Math.min(te / 1.0, 1), 2) * 3.2;
    else if (tb < 0) goal = 0.035 + shown * 0.16;
    else if (tb < 0.22) goal = -0.5;
    else goal = 0.02 + 1.4 * Math.exp(-(tb - 0.22) * 2.2);
    if (reduced) goal = 0.01;
    speed += (goal - speed) * Math.min(1, dt * (te >= 0 || (tb >= 0 && tb < 0.6) ? 14 : 3));
    travel += speed * dt;

    pointer.x += (pointer.tx - pointer.x) * Math.min(1, dt * 3);
    pointer.y += (pointer.ty - pointer.y) * Math.min(1, dt * 3);
    fade += (fadeTo - fade) * Math.min(1, dt * 5);
    if (te > 0.85 && !reduced) fade = Math.min(fade, 1 - Math.min(1, (te - 0.85) / 0.4));

    if (!gl) return;
    readBand();
    gl.uniform2f(U.uRes, canvas.width, canvas.height);
    gl.uniform1f(U.uTime, time);
    gl.uniform1f(U.uLoad, shown);
    gl.uniform1f(U.uBurst, reduced && tb >= 0 ? 2 : tb);
    gl.uniform1f(U.uEnter, te);
    gl.uniform1f(U.uTravel, travel);
    gl.uniform1f(U.uStretch, Math.max(0, Math.abs(speed) - 0.08) * 6);
    gl.uniform4f(U.uBand, band[0], band[1], band[2], band[3]);
    gl.uniform2f(U.uPointer, pointer.x, pointer.y);
    gl.uniform1f(U.uFade, fade);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  }
  raf = requestAnimationFrame(frame);
})();
