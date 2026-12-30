// The language of love — a single white FRANGIPANI (plumeria) in space.
//
// One big flower, formed from thousands of tiny repeated phrases:
//  - Five broad white petals in a pinwheel with a golden star centre,
//    morphing from a furled spiral bud to the open bloom (like the photo).
//  - Every phrase is an instanced quad sampling one canvas text atlas
//    (one draw call for all phrases), laid tangent to the petal surface so
//    the words wrap the flower: from afar it reads as a flower, zoom in and
//    it resolves into the phrases.
//  - It floats in a universe: deep-space gradient, a starfield and soft
//    nebula clouds, with a gentle halo so the white flower glows.
// No ES modules, no fetch, no CDN required when Three.js is bundled locally.
(function () {
  "use strict";
  var TOTAL_SENTENCES = 22186;
  var PETALS = 5;
  var FLOWER_SCALE = 2.45;          // world size of the flower
  // Rainbow-plumeria gradient from the heart of the petal to its tip:
  // golden heart -> warm yellow -> pale cream (the "white") -> soft pink -> rose.
  var PETAL  = ["#ef9f14", "#f7c83a", "#fdeeb8", "#f3a1c0", "#e2517f"];
  var THROAT = ["#ef9f14", "#f4b222", "#f7c83a", "#f9d866", "#fce7a0"]; // deep gold heart (unused ramp)
  var STAGES = { bud: 0.50, bloom: 0.88, quote: 1.0 };
  var DURATION = 16; // seconds, scatter -> quote

  function clamp(v, a, b) { return Math.max(a, Math.min(b, v)); }
  function lerp(a, b, t) { return a + (b - a) * t; }
  function smooth(t) { t = clamp(t, 0, 1); return t * t * (3 - 2 * t); }
  function fmt(n) { return n.toLocaleString("en-US"); }

  function tangentFrame(pointAt) {
    var e = 0.015;
    var p0 = pointAt(0, 0), pU = pointAt(e, 0), pV = pointAt(0, e);
    function sub(a, b) { return { x: a.x - b.x, y: a.y - b.y, z: a.z - b.z }; }
    function norm(a) { var l = Math.hypot(a.x, a.y, a.z) || 1; return { x: a.x / l, y: a.y / l, z: a.z / l }; }
    function cross(a, b) { return { x: a.y * b.z - a.z * b.y, y: a.z * b.x - a.x * b.z, z: a.x * b.y - a.y * b.x }; }
    var right = norm(sub(pU, p0));
    var upRaw = norm(sub(pV, p0));
    var normal = norm(cross(right, upRaw));
    var up = norm(cross(normal, right));
    return { right: right, up: up };
  }

  // One frangipani, centred at the origin, facing +Z (toward the viewer).
  //   pi = petal index (0..4); u = across the petal (0..1, 0.5 = centre vein);
  //   v = from throat (0) to petal tip (1). Returns a scaled world point.
  function flowerPoint(pi, def, u, v, open) {
    var edge = Math.abs(u - 0.5) * 2;             // 0 centre vein -> 1 petal edge
    var Lp = 1.00 * def.lenScale;
    var throat = 0.10;
    // Broad, rounded, overlapping petals (the characteristic pinwheel).
    var r = throat + Lp * Math.pow(v, 0.88) * (1 - 0.13 * Math.pow(edge, 2.6));
    var wprof = Math.pow(Math.sin(Math.PI * (0.16 + 0.76 * v)), 0.42);
    var halfW = 0.56;                             // broad petals, slight notches between the five
    var swirl = 0.52;                             // clear pinwheel twist
    var theta = def.theta + swirl * Math.pow(v, 1.12) + (u - 0.5) * 2 * halfW * wprof;
    var xo = r * Math.cos(theta);
    var yo = r * Math.sin(theta);
    // Out of the face (+Z): a shallow bowl, a scalloped rim ripple, and a
    // raised golden throat tube so the flower reads from the side too.
    var cup = 0.05 * Math.pow(v, 1.4) - 0.03 * Math.pow(edge, 2) * v; // nearly flat, front-facing
    var ripple = 0.018 * Math.sin(u * Math.PI * 3 + def.phase) * Math.pow(v, 2);
    var throatBump = 0.15 * Math.exp(-Math.pow(v / 0.16, 2)); // small golden centre, not a dome
    var zo = cup + ripple + throatBump;
    var ox, oy, oz;
    if (open >= 1) { ox = xo; oy = yo; oz = zo; }
    else {
      // Bud: petals furled into a pointed spiral spindle along +Z.
      var tb = v;
      var thetaBud = def.theta + 2.7 * tb + (u - 0.5) * 0.55;
      var rBud = (0.045 + 0.15 * (1 - tb)) * (0.70 + 0.34 * Math.sin(Math.PI * Math.min(1, tb * 1.05)));
      var bxo = rBud * Math.cos(thetaBud);
      var byo = rBud * Math.sin(thetaBud);
      var bzo = 0.10 + tb * 1.55;
      ox = lerp(bxo, xo, open); oy = lerp(byo, yo, open); oz = lerp(bzo, zo, open);
    }
    return { x: ox * FLOWER_SCALE, y: oy * FLOWER_SCALE, z: oz * FLOWER_SCALE };
  }
  function flowerFrame(pi, def, u, v, open) {
    return tangentFrame(function (du, dv) {
      return flowerPoint(pi, def, clamp(u + du, 0, 1), clamp(v + dv, 0, 1), open);
    });
  }

  window.initFlower = function (root, options) {
    options = options || {};
    var data = options.data || window.LANGUAGE_DATA || [{ lang: "English", text: "I love you" }];
    var ariaLabel = options.ariaLabel || "A single white frangipani flower formed from love phrases in many languages, floating in space";
    var reduced = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    var isMobile = Math.min(window.innerWidth, window.innerHeight) < 700 ||
      (navigator.hardwareConcurrency && navigator.hardwareConcurrency <= 4);
    var PARTICLE_COUNT = isMobile ? 17000 : 28000;

    root.innerHTML =
      '<div class="stage-wrap">' +
        '<div id="flowerCanvas" role="img" aria-label="' + ariaLabel + '"></div>' +
        '<div class="counters">sentences <b data-c="sent">0</b> / ' + fmt(TOTAL_SENTENCES) +
          '<br>languages <b data-c="lang">0</b> / ' + data.length + '</div>' +
        '<h1 class="bouquet-title">Since I couldn\'t give you a real flower, I made one for you.</h1>' +
        '<div class="phrase-pop" data-c="pop"><div class="phrase"></div><div class="lang"></div></div>' +
        '<div class="controls">' +
          '<div class="row">' +
            '<button type="button" data-act="play">\u25B6 Play</button>' +
            '<button type="button" data-act="replay">\u21BA Replay</button>' +
            '<input type="range" min="0" max="1000" value="0" data-act="progress" aria-label="Progress">' +
          '</div>' +
          '<div class="row">' +
            Object.keys(STAGES).map(function (s) {
              return '<button type="button" data-stage="' + s + '">' + s + '</button>';
            }).join("") +
            '<label class="toggle"><input type="checkbox" data-act="rotate"> spin</label>' +
          '</div>' +
          '<div class="row">' +
            '<input type="search" list="langList" placeholder="Search a language\u2026" data-act="search" aria-label="Search a language">' +
            '<datalist id="langList">' + data.map(function (d) {
              return '<option value="' + d.lang.replace(/"/g, "&quot;") + '"></option>';
            }).join("") + '</datalist>' +
            '<button type="button" data-act="random">\uD83D\uDCAC Random phrase</button>' +
          '</div>' +
        '</div>' +
      '</div>';

    var wrap = root.querySelector(".stage-wrap");
    var mount = root.querySelector("#flowerCanvas");
    var sentEl = root.querySelector('[data-c="sent"]');
    var langEl = root.querySelector('[data-c="lang"]');
    var popEl = root.querySelector('[data-c="pop"]');
    var playBtn = root.querySelector('[data-act="play"]');
    var progressEl = root.querySelector('[data-act="progress"]');
    var rotateEl = root.querySelector('[data-act="rotate"]');
    var searchEl = root.querySelector('[data-act="search"]');

    if (!window.THREE) {
      mount.innerHTML = '<p style="padding:120px 24px;text-align:center">\uD83C\uDF3C The 3D flower could not start on this device.</p>';
      return { start: function () {}, randomPhrase: function () {}, setProgress: function () {} };
    }

    var seed = 1234567;
    function rnd() { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; }

    var renderer;
    try {
      renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: "high-performance" });
    } catch (e) {
      mount.innerHTML = '<p style="padding:120px 24px;text-align:center">\uD83C\uDF3C WebGL is not available on this device.</p>';
      return { start: function () {}, randomPhrase: function () {}, setProgress: function () {} };
    }
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    mount.appendChild(renderer.domElement);
    renderer.domElement.style.cssText = "position:absolute;inset:0;width:100%;height:100%;display:block;touch-action:none;cursor:grab";

    var scene = new THREE.Scene();
    scene.fog = new THREE.FogExp2(0x05060f, 0.006);
    var camera = new THREE.PerspectiveCamera(42, 1, 0.1, 200);
    var CAM_TARGET = new THREE.Vector3(0, 0, 0);
    camera.position.set(2.5, 1.2, 12);

    scene.add(new THREE.AmbientLight(0xffffff, 0.85));
    var key = new THREE.DirectionalLight(0xffffff, 1.1); key.position.set(4, 6, 8); scene.add(key);
    var rim = new THREE.DirectionalLight(0xffc9d8, 0.6); rim.position.set(-6, 2, -4); scene.add(rim);

    var flowerGroup = new THREE.Group();
    scene.add(flowerGroup);

    // ---- universe: nebula clouds + starfield -----------------------------
    function softSprite(hex, a0) {
      var c = document.createElement("canvas"); c.width = c.height = 256;
      var g = c.getContext("2d").createRadialGradient(128, 128, 0, 128, 128, 128);
      var col = new THREE.Color(hex);
      var r = Math.round(col.r * 255), gg = Math.round(col.g * 255), b = Math.round(col.b * 255);
      g.addColorStop(0, "rgba(" + r + "," + gg + "," + b + "," + a0 + ")");
      g.addColorStop(0.5, "rgba(" + r + "," + gg + "," + b + "," + (a0 * 0.25) + ")");
      g.addColorStop(1, "rgba(" + r + "," + gg + "," + b + ",0)");
      var cx = c.getContext("2d"); cx.fillStyle = g; cx.fillRect(0, 0, 256, 256);
      return new THREE.CanvasTexture(c);
    }
    var nebulae = [
      { hex: "#d1497f", x: -10, y: 6, z: -26, s: 34, o: 0.40 },  // rose
      { hex: "#e39a2f", x: 12, y: -5, z: -30, s: 40, o: 0.34 },  // amber / gold
      { hex: "#9b3fb0", x: 6, y: 9, z: -22, s: 24, o: 0.28 },    // magenta-violet
      { hex: "#c75fa0", x: -12, y: -7, z: -34, s: 30, o: 0.24 }  // pink
    ];
    var nebulaSprites = [];
    nebulae.forEach(function (n) {
      var sp = new THREE.Sprite(new THREE.SpriteMaterial({
        map: softSprite(n.hex, 0.9), transparent: true, opacity: n.o,
        blending: THREE.AdditiveBlending, depthWrite: false, depthTest: false
      }));
      sp.position.set(n.x, n.y, n.z); sp.scale.set(n.s, n.s, 1); sp.renderOrder = -2;
      scene.add(sp); nebulaSprites.push(sp);
    });

    // Round, glittering star sprite: a soft glowing core with a faint sparkle cross.
    function starTexture() {
      var c = document.createElement("canvas"); c.width = c.height = 64;
      var x = c.getContext("2d");
      var g = x.createRadialGradient(32, 32, 0, 32, 32, 32);
      g.addColorStop(0, "rgba(255,255,255,1)");
      g.addColorStop(0.22, "rgba(255,255,255,0.92)");
      g.addColorStop(0.5, "rgba(255,255,255,0.26)");
      g.addColorStop(1, "rgba(255,255,255,0)");
      x.fillStyle = g; x.fillRect(0, 0, 64, 64);
      x.globalCompositeOperation = "lighter";
      x.strokeStyle = "rgba(255,255,255,0.45)"; x.lineWidth = 1.1;
      x.beginPath(); x.moveTo(32, 5); x.lineTo(32, 59); x.moveTo(5, 32); x.lineTo(59, 32); x.stroke();
      return new THREE.CanvasTexture(c);
    }
    var starUniforms = { uTex: { value: starTexture() }, uTime: { value: 0 }, uPix: { value: renderer.getPixelRatio() } };
    var starMaterial = new THREE.ShaderMaterial({
      uniforms: starUniforms, transparent: true, depthWrite: false, depthTest: false,
      blending: THREE.AdditiveBlending,
      vertexShader: [
        "attribute float aSize;", "attribute float aPhase;", "attribute vec3 aColor;",
        "uniform float uTime;", "uniform float uPix;",
        "varying vec3 vCol;", "varying float vTw;",
        "void main(){",
        "  float tw = 0.30 + 0.70 * (0.5 + 0.5 * sin(uTime * 1.7 + aPhase));",
        "  vTw = tw; vCol = aColor;",
        "  vec4 mv = modelViewMatrix * vec4(position, 1.0);",
        "  gl_PointSize = aSize * uPix * (240.0 / -mv.z) * (0.55 + 0.75 * tw);",
        "  gl_Position = projectionMatrix * mv;",
        "}"
      ].join("\n"),
      fragmentShader: [
        "uniform sampler2D uTex;", "varying vec3 vCol;", "varying float vTw;",
        "void main(){",
        "  vec4 t = texture2D(uTex, gl_PointCoord);",
        "  if (t.a < 0.02) discard;",
        "  gl_FragColor = vec4(vCol * (0.7 + 0.6 * vTw), t.a * (0.45 + 0.55 * vTw));",
        "}"
      ].join("\n")
    });
    function makeStars(count, rMin, rMax, sizeMin, sizeMax) {
      var geo = new THREE.BufferGeometry(), pos = [], col = [], sz = [], ph = [];
      for (var s = 0; s < count; s++) {
        var rr = rMin + rnd() * (rMax - rMin), th = rnd() * Math.PI * 2, phi = Math.acos(2 * rnd() - 1);
        pos.push(rr * Math.sin(phi) * Math.cos(th), rr * Math.cos(phi) * 0.8, rr * Math.sin(phi) * Math.sin(th) - 6);
        var tint = rnd();
        var c = tint < 0.7 ? new THREE.Color(0xffffff) : (tint < 0.85 ? new THREE.Color(0xffd6e2) : new THREE.Color(0xffe6c2));
        col.push(c.r, c.g, c.b);
        sz.push(sizeMin + rnd() * (sizeMax - sizeMin));
        ph.push(rnd() * Math.PI * 2);
      }
      geo.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
      geo.setAttribute("aColor", new THREE.Float32BufferAttribute(col, 3));
      geo.setAttribute("aSize", new THREE.Float32BufferAttribute(sz, 1));
      geo.setAttribute("aPhase", new THREE.Float32BufferAttribute(ph, 1));
      return new THREE.Points(geo, starMaterial);
    }
    var starsFar = makeStars(820, 40, 90, 0.7, 1.7);
    var starsNear = makeStars(300, 16, 40, 1.3, 3.4);
    scene.add(starsFar); scene.add(starsNear);

    // ---- warm aurora: slow waving light curtains behind the flower --------
    var auroraUniforms = { uTime: { value: 0 } };
    var auroraMesh = new THREE.Mesh(new THREE.PlaneGeometry(46, 26), new THREE.ShaderMaterial({
      uniforms: auroraUniforms, transparent: true, depthWrite: false, depthTest: false,
      blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
      vertexShader: "varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }",
      fragmentShader: [
        "precision highp float;",
        "uniform float uTime; varying vec2 vUv;",
        "float ridge(vec2 uv, float t, float f, float ph){",
        "  float w = sin(uv.x*f + sin(uv.y*2.2 + t)*0.9 + ph);",
        "  return pow(max(0.0, w), 3.5);",
        "}",
        "void main(){",
        "  float t = uTime*0.16;",
        "  float inten = ridge(vUv,t,13.0,0.0)*0.6 + ridge(vUv,t*1.25,22.0,2.1)*0.4 + ridge(vUv,t*0.8,7.0,4.0)*0.35;",
        "  inten *= smoothstep(0.06,0.40,vUv.y) * (1.0 - smoothstep(0.80,1.0,vUv.y));",
        "  inten *= 0.82 + 0.18*sin(uTime*0.4);",
        "  vec3 rose = vec3(0.90,0.42,0.62), gold = vec3(0.96,0.74,0.38), viol = vec3(0.60,0.42,0.85);",
        "  vec3 col = mix(rose, gold, smoothstep(0.15,0.55,vUv.x));",
        "  col = mix(col, viol, smoothstep(0.55,0.95,vUv.x));",
        "  float a = inten*0.42;",
        "  if (a < 0.003) discard;",
        "  gl_FragColor = vec4(col*(0.6+inten), a);",
        "}"
      ].join("\n")
    }));
    auroraMesh.position.set(0, 3.0, -13); auroraMesh.renderOrder = -3;
    scene.add(auroraMesh);

    // ---- shooting stars (starfall) ---------------------------------------
    function streakTexture() {
      var c = document.createElement("canvas"); c.width = 128; c.height = 16;
      var x = c.getContext("2d");
      var g = x.createLinearGradient(0, 0, 128, 0);
      g.addColorStop(0.00, "rgba(255,255,255,0)");
      g.addColorStop(0.70, "rgba(255,240,225,0.22)");
      g.addColorStop(0.95, "rgba(255,255,255,0.95)");
      g.addColorStop(1.00, "rgba(255,255,255,1)");
      x.fillStyle = g; x.fillRect(0, 5, 128, 6);
      var hg = x.createRadialGradient(120, 8, 0, 120, 8, 9);
      hg.addColorStop(0, "rgba(255,255,255,1)"); hg.addColorStop(1, "rgba(255,255,255,0)");
      x.fillStyle = hg; x.fillRect(106, 0, 22, 16);
      return new THREE.CanvasTexture(c);
    }
    var streakTex = streakTexture();
    var shooters = [];
    for (var sh = 0; sh < 3; sh++) {
      var ssp = new THREE.Sprite(new THREE.SpriteMaterial({
        map: streakTex, transparent: true, opacity: 0, blending: THREE.AdditiveBlending,
        depthWrite: false, depthTest: false
      }));
      ssp.renderOrder = -1; scene.add(ssp);
      shooters.push({ sprite: ssp, active: false, life: 0, dur: 2, nextIn: 1.0 + rnd() * 5, pos: new THREE.Vector3(), vel: new THREE.Vector3() });
    }
    function spawnShooter(ss) {
      var fromLeft = rnd() < 0.5;
      var y0 = 2.5 + rnd() * 6.5, z0 = -11 - rnd() * 4;
      var speed = 9 + rnd() * 7, slope = -(0.12 + rnd() * 0.24), dirx = fromLeft ? 1 : -1;
      ss.pos.set(fromLeft ? -17 : 17, y0, z0);
      ss.vel.set(dirx * speed, slope * speed, 0);
      var len = 2.4 + rnd() * 2.8;
      ss.dur = 34 / speed; ss.life = 0; ss.active = true;
      ss.sprite.material.rotation = Math.atan2(ss.vel.y, ss.vel.x);
      ss.sprite.scale.set(len, len * 0.13, 1);
    }
    function updateShooters(dt) {
      for (var i = 0; i < shooters.length; i++) {
        var ss = shooters[i];
        if (!ss.active) { ss.nextIn -= dt; if (ss.nextIn <= 0) spawnShooter(ss); continue; }
        ss.life += dt / ss.dur;
        ss.pos.addScaledVector(ss.vel, dt);
        ss.sprite.position.copy(ss.pos);
        ss.sprite.material.opacity = Math.sin(Math.min(ss.life, 1) * Math.PI) * 0.95;
        if (ss.life >= 1) { ss.active = false; ss.sprite.material.opacity = 0; ss.nextIn = 2.5 + rnd() * 6.0; }
      }
    }

    // Soft halo so the white flower glows against space.
    var halo = new THREE.Sprite(new THREE.SpriteMaterial({
      map: softSprite("#ffdcc0", 0.85), transparent: true, opacity: 0,
      blending: THREE.AdditiveBlending, depthWrite: false
    }));
    halo.position.set(0, 0, -1.2); halo.scale.set(9.5, 9.5, 1); halo.renderOrder = -1;
    flowerGroup.add(halo);

    // ---- text atlas ------------------------------------------------------
    var CELL_W = 512, CELL_H = 96, COLS = 8;
    var ROWS = Math.ceil(data.length / COLS);
    var atlasCanvas = document.createElement("canvas");
    atlasCanvas.width = COLS * CELL_W;
    atlasCanvas.height = ROWS * CELL_H;
    var actx = atlasCanvas.getContext("2d");
    actx.clearRect(0, 0, atlasCanvas.width, atlasCanvas.height);
    actx.fillStyle = "#ffffff";
    actx.textAlign = "center";
    actx.textBaseline = "middle";
    data.forEach(function (entry, idx) {
      var cx = (idx % COLS) * CELL_W + CELL_W / 2;
      var cy = Math.floor(idx / COLS) * CELL_H + CELL_H / 2;
      var size = 56;
      actx.font = "700 " + size + "px system-ui, 'Segoe UI', Arial, sans-serif";
      var w = actx.measureText(entry.text).width;
      if (w > CELL_W - 24) {
        size = Math.max(22, Math.floor(size * (CELL_W - 24) / w));
        actx.font = "700 " + size + "px system-ui, 'Segoe UI', Arial, sans-serif";
      }
      actx.fillText(entry.text, cx, cy + 2);
    });
    var atlas = new THREE.CanvasTexture(atlasCanvas);
    atlas.anisotropy = renderer.capabilities.getMaxAnisotropy();
    atlas.minFilter = THREE.LinearMipmapLinearFilter;
    atlas.magFilter = THREE.LinearFilter;

    // ---- petal definitions ----------------------------------------------
    var petalDefs = [];
    for (var k = 0; k < PETALS; k++) {
      petalDefs.push({
        theta: k * (Math.PI * 2 / PETALS) + (rnd() - 0.5) * 0.04,
        phase: rnd() * Math.PI * 2,
        lenScale: 0.97 + rnd() * 0.06
      });
    }

    // ---- phrase particles (instanced quads, one draw call) ---------------
    var aScatter = new Float32Array(PARTICLE_COUNT * 3);
    var aBud = new Float32Array(PARTICLE_COUNT * 3);
    var aBloom = new Float32Array(PARTICLE_COUNT * 3);
    var aData = new Float32Array(PARTICLE_COUNT * 4); // threshold, glyphHeight, langIndex, shadeCode
    var aExtra = new Float32Array(PARTICLE_COUNT * 4); // bloomDelay, angle, phase, brightness
    var aRightBud = new Float32Array(PARTICLE_COUNT * 3);
    var aUpBud = new Float32Array(PARTICLE_COUNT * 3);
    var aRightBloom = new Float32Array(PARTICLE_COUNT * 3);
    var aUpBloom = new Float32Array(PARTICLE_COUNT * 3);

    for (var i = 0; i < PARTICLE_COUNT; i++) {
      var pi = Math.floor(rnd() * PETALS);
      var def = petalDefs[pi];
      var pu = rnd();
      // ~20% concentrate near the centre for a dense golden heart.
      var pv = (rnd() < 0.20) ? rnd() * 0.30 : Math.pow(rnd(), 0.85);
      var bud = flowerPoint(pi, def, pu, pv, 0);
      var bloom = flowerPoint(pi, def, pu, pv, 1);
      var frameBud = flowerFrame(pi, def, pu, pv, 0);
      var frameBloom = flowerFrame(pi, def, pu, pv, 1);
      bloom.z += (rnd() - 0.5) * 0.05 * FLOWER_SCALE; // a little thickness

      // Radial colour: golden heart -> yellow -> cream -> pink -> rose tip.
      // Yellow/cream keep the inner two-thirds; pink rises only near the tips.
      var g = (pv < 0.60) ? (pv / 0.60) * 2.25 : 2.25 + ((pv - 0.60) / 0.40) * 1.74;
      var shadeCode = clamp(g, 0, 3.99);
      var brightness = 1.02 + rnd() * 0.20;
      var glyphH = (0.072 + pv * 0.020) * (0.82 + rnd() * 0.40);
      var threshold = 0.12 + rnd() * 0.18;
      var bloomDelay = pv * 0.06 + rnd() * 0.025; // opens heart-first

      aScatter[i * 3]     = (rnd() - 0.5) * 16.0;
      aScatter[i * 3 + 1] = (rnd() - 0.5) * 11.0;
      aScatter[i * 3 + 2] = (rnd() - 0.5) * 9.0 - 1.0;
      aBud[i * 3] = bud.x; aBud[i * 3 + 1] = bud.y; aBud[i * 3 + 2] = bud.z;
      aBloom[i * 3] = bloom.x; aBloom[i * 3 + 1] = bloom.y; aBloom[i * 3 + 2] = bloom.z;
      aData[i * 4] = threshold;
      aData[i * 4 + 1] = glyphH;
      aData[i * 4 + 2] = i % data.length;
      aData[i * 4 + 3] = shadeCode;
      aExtra[i * 4] = bloomDelay;
      aExtra[i * 4 + 1] = (rnd() - 0.5) * 0.18;
      aExtra[i * 4 + 2] = rnd() * Math.PI * 2;
      aExtra[i * 4 + 3] = brightness;
      aRightBud.set([frameBud.right.x, frameBud.right.y, frameBud.right.z], i * 3);
      aUpBud.set([frameBud.up.x, frameBud.up.y, frameBud.up.z], i * 3);
      aRightBloom.set([frameBloom.right.x, frameBloom.right.y, frameBloom.right.z], i * 3);
      aUpBloom.set([frameBloom.up.x, frameBloom.up.y, frameBloom.up.z], i * 3);
    }

    var quad = new THREE.InstancedBufferGeometry();
    quad.setAttribute("position", new THREE.Float32BufferAttribute(
      [-0.5, -0.5, 0,  0.5, -0.5, 0,  0.5, 0.5, 0,  -0.5, 0.5, 0], 3));
    quad.setAttribute("uv", new THREE.Float32BufferAttribute([0, 0,  1, 0,  1, 1,  0, 1], 2));
    quad.setIndex([0, 1, 2, 0, 2, 3]);
    quad.setAttribute("aScatter", new THREE.InstancedBufferAttribute(aScatter, 3));
    quad.setAttribute("aBud", new THREE.InstancedBufferAttribute(aBud, 3));
    quad.setAttribute("aBloom", new THREE.InstancedBufferAttribute(aBloom, 3));
    quad.setAttribute("aData", new THREE.InstancedBufferAttribute(aData, 4));
    quad.setAttribute("aExtra", new THREE.InstancedBufferAttribute(aExtra, 4));
    quad.setAttribute("aRightBud", new THREE.InstancedBufferAttribute(aRightBud, 3));
    quad.setAttribute("aUpBud", new THREE.InstancedBufferAttribute(aUpBud, 3));
    quad.setAttribute("aRightBloom", new THREE.InstancedBufferAttribute(aRightBloom, 3));
    quad.setAttribute("aUpBloom", new THREE.InstancedBufferAttribute(aUpBloom, 3));
    quad.instanceCount = PARTICLE_COUNT;

    function colorsOf(arr) { return arr.map(function (hex) { return new THREE.Color(hex); }); }
    var phraseUniforms = {
      uAtlas: { value: atlas },
      uProgress: { value: 0 },
      uTime: { value: 0 },
      uCols: { value: COLS },
      uRows: { value: ROWS },
      uHighlight: { value: -1 },
      uPalette: { value: colorsOf(PETAL) },
      uAccentRed: { value: colorsOf(PETAL) },
      uAccentPurple: { value: colorsOf(PETAL) },
      uAccentCream: { value: colorsOf(THROAT) },
      uGreens: { value: colorsOf(PETAL) },
      uPixelRatio: { value: renderer.getPixelRatio() }
    };
    var phraseMaterial = new THREE.ShaderMaterial({
      uniforms: phraseUniforms,
      transparent: true, depthWrite: false, depthTest: true,
      vertexShader: [
        "attribute vec3 aScatter;",
        "attribute vec3 aBud;",
        "attribute vec3 aBloom;",
        "attribute vec4 aData;",
        "attribute vec4 aExtra;",
        "attribute vec3 aRightBud;",
        "attribute vec3 aUpBud;",
        "attribute vec3 aRightBloom;",
        "attribute vec3 aUpBloom;",
        "uniform float uProgress;",
        "uniform float uTime;",
        "uniform float uCols;",
        "uniform float uRows;",
        "uniform float uHighlight;",
        "uniform vec3 uPalette[5];",
        "uniform vec3 uAccentCream[5];",
        "varying vec2 vUv;",
        "varying vec3 vColor;",
        "varying float vAlpha;",
        "float smooth01(float t){ t = clamp(t, 0.0, 1.0); return t*t*(3.0-2.0*t); }",
        "void main(){",
        "  float threshold = aData.x;",
        "  float glyphH = aData.y;",
        "  float lang = aData.z;",
        "  float shade = aData.w;",
        "  float converge = smooth01((uProgress - threshold) / 0.17);",
        "  float bloom = smooth01((uProgress - 0.52 - aExtra.x) / 0.26);",
        "  vec3 target = mix(aBud, aBloom, pow(bloom, 0.7));",
        "  float swirl = (1.0 - converge) * 1.4;",
        "  float cs = cos(swirl), sn = sin(swirl);",
        "  vec3 scatter = aScatter;",
        "  scatter.xy = mat2(cs, -sn, sn, cs) * scatter.xy;",
        "  vec3 pos = mix(scatter, target, converge);",
        "  pos.xy += vec2(sin(uTime*0.6 + aExtra.z), cos(uTime*0.5 + aExtra.z*1.7)) * 0.012 * converge;",
        "  float highlighted = (uHighlight > -0.5 && abs(lang - uHighlight) < 0.5) ? 1.0 : 0.0;",
        "  float dimmed = (uHighlight > -0.5 && highlighted < 0.5) ? 1.0 : 0.0;",
        "  float scale = glyphH * (0.55 + 0.45 * converge) * (1.0 + highlighted * 0.9);",
        "  float col = mod(lang, uCols);",
        "  float row = floor(lang / uCols);",
        "  vUv = vec2((col + uv.x) / uCols, 1.0 - (row + 1.0 - uv.y) / uRows);",
        // white petals (shade 0-4) or golden throat (shade 30-34)
        "  vec3 cA, cB; float sf;",
        "  if (shade > 29.5) { sf = clamp(shade - 30.0, 0.0, 3.999);",
        "    if (sf < 1.0) { cA = uAccentCream[0]; cB = uAccentCream[1]; }",
        "    else if (sf < 2.0) { cA = uAccentCream[1]; cB = uAccentCream[2]; }",
        "    else if (sf < 3.0) { cA = uAccentCream[2]; cB = uAccentCream[3]; }",
        "    else { cA = uAccentCream[3]; cB = uAccentCream[4]; } }",
        "  else { sf = clamp(shade, 0.0, 3.999);",
        "    if (sf < 1.0) { cA = uPalette[0]; cB = uPalette[1]; }",
        "    else if (sf < 2.0) { cA = uPalette[1]; cB = uPalette[2]; }",
        "    else if (sf < 3.0) { cA = uPalette[2]; cB = uPalette[3]; }",
        "    else { cA = uPalette[3]; cB = uPalette[4]; } }",
        "  vColor = mix(cA, cB, fract(sf)) * aExtra.w;",
        "  vAlpha = (0.30 + 0.70 * converge) * mix(1.0, 0.10, dimmed);",
        "  float aspect = " + (CELL_W / CELL_H).toFixed(4) + ";",
        "  vec2 corner = position.xy * vec2(scale * aspect * 0.95, scale * 1.10);",
        "  float ca = cos(aExtra.y), sa = sin(aExtra.y);",
        "  corner = mat2(ca, -sa, sa, ca) * corner;",
        "  vec3 right = normalize(mix(aRightBud, aRightBloom, bloom) + vec3(1e-5));",
        "  vec3 up = normalize(mix(aUpBud, aUpBloom, bloom) + vec3(1e-5));",
        "  vec3 normal = normalize(cross(right, up) + vec3(1e-5));",
        "  vec3 worldPos = (modelMatrix * vec4(pos, 1.0)).xyz;",
        "  float facing = abs(dot(normal, normalize(cameraPosition - worldPos)));",
        "  float tangentAmt = 0.0;", // billboards: words stay readable, flower stays dense
        "  float shadeAmt = mix(1.0, 0.64 + 0.36 * pow(facing, 0.6), tangentAmt);",
        "  vColor *= shadeAmt;",
        "  vAlpha *= mix(1.0, 0.66 + 0.34 * pow(facing, 0.6), tangentAmt);",
        "  vec4 centre = modelViewMatrix * vec4(pos, 1.0);",
        "  vec4 billboardPos = centre + vec4(corner, 0.0, 0.0);",
        "  vec3 tangentWorld = pos + right * corner.x + up * corner.y;",
        "  vec4 tangentPos = modelViewMatrix * vec4(tangentWorld, 1.0);",
        "  gl_Position = projectionMatrix * mix(billboardPos, tangentPos, tangentAmt);",
        "}"
      ].join("\n"),
      fragmentShader: [
        "uniform sampler2D uAtlas;",
        "varying vec2 vUv;",
        "varying vec3 vColor;",
        "varying float vAlpha;",
        "void main(){",
        "  float a = texture2D(uAtlas, vUv).a;",
        "  if (a * vAlpha < 0.015) discard;",
        "  vec3 col = vColor * (0.82 + a * 0.34);",
        "  gl_FragColor = vec4(col, a * vAlpha);",
        "}"
      ].join("\n")
    });
    var phrases = new THREE.Mesh(quad, phraseMaterial);
    phrases.frustumCulled = false;
    phrases.renderOrder = 2;
    flowerGroup.add(phrases);

    // ---- controls ---------------------------------------------------------
    var controls = null;
    if (THREE.OrbitControls) {
      controls = new THREE.OrbitControls(camera, renderer.domElement);
      controls.target.copy(CAM_TARGET);
      controls.enableDamping = true;
      controls.dampingFactor = 0.06;
      controls.enablePan = false;
      controls.minDistance = 3.0;
      controls.maxDistance = 26;
      controls.autoRotateSpeed = 0.7;
    }

    var state = {
      progress: reduced ? STAGES.bloom : 0,
      target: null, playing: false, started: false,
      highlightLang: -1, quoteShown: false, userCam: false
    };
    var params = new URLSearchParams(window.location.search);
    if (params.has("p")) { state.progress = clamp(parseFloat(params.get("p")) || 0, 0, 1); state.started = true; }

    function showPhrase(entry) {
      popEl.querySelector(".phrase").textContent = entry.text;
      popEl.querySelector(".lang").textContent = entry.lang;
      popEl.classList.add("show");
      clearTimeout(showPhrase._t);
      showPhrase._t = setTimeout(function () { popEl.classList.remove("show"); }, 3600);
    }
    function randomPhrase() { showPhrase(data[Math.floor(Math.random() * data.length)]); }
    function setPlaying(on) { state.playing = on; playBtn.textContent = on ? "\u23F8 Pause" : "\u25B6 Play"; }

    playBtn.addEventListener("click", function () {
      if (!state.started) { controller.start(); return; }
      if (state.progress >= 1 && !state.playing) { state.progress = 0; state.userCam = false; }
      state.target = null; setPlaying(!state.playing);
    });
    root.querySelector('[data-act="replay"]').addEventListener("click", function () {
      state.started = true; state.progress = 0; state.target = null;
      state.quoteShown = false; state.userCam = false; setPlaying(true);
    });
    progressEl.addEventListener("input", function () {
      state.started = true; state.progress = progressEl.value / 1000; state.target = null; setPlaying(false);
    });
    root.querySelectorAll("[data-stage]").forEach(function (btn) {
      btn.addEventListener("click", function () {
        state.started = true; state.target = STAGES[btn.getAttribute("data-stage")]; setPlaying(false);
        if (btn.getAttribute("data-stage") === "quote") randomPhrase();
      });
    });
    root.querySelector('[data-act="random"]').addEventListener("click", randomPhrase);
    searchEl.addEventListener("input", function () {
      var q = searchEl.value.trim().toLowerCase();
      if (!q) { state.highlightLang = -1; return; }
      var idx = data.findIndex(function (d) { return d.lang.toLowerCase() === q; });
      if (idx < 0) idx = data.findIndex(function (d) { return d.lang.toLowerCase().indexOf(q) === 0; });
      state.highlightLang = idx;
      if (idx >= 0 && data[idx].lang.toLowerCase() === q) showPhrase(data[idx]);
    });

    if (controls) controls.addEventListener("start", function () { state.userCam = true; });
    var downPos = null, downTime = 0;
    renderer.domElement.addEventListener("pointerdown", function (e) { downPos = { x: e.clientX, y: e.clientY }; downTime = performance.now(); });
    renderer.domElement.addEventListener("pointerup", function (e) {
      if (!downPos) return;
      var moved = Math.hypot(e.clientX - downPos.x, e.clientY - downPos.y);
      if (moved < 7 && performance.now() - downTime < 350) randomPhrase();
      downPos = null;
    });

    var W = 1, H = 1;
    function resize() {
      W = Math.max(1, wrap.clientWidth); H = Math.max(1, wrap.clientHeight);
      renderer.setSize(W, H); camera.aspect = W / H; camera.updateProjectionMatrix();
      phraseUniforms.uPixelRatio.value = renderer.getPixelRatio();
      starUniforms.uPix.value = renderer.getPixelRatio();
    }
    window.addEventListener("resize", resize); resize();

    // Scripted camera: starts wide and a little above (top-ish, like the
    // photo), settles face-on to the open flower, then drifts gently.
    function scriptedCamera(p, outPos, outTarget) {
      var fitDist = (camera.aspect < 0.85 ? 11.3 : 9.0);
      var azimuth, polar, dist;
      if (p < 0.52) {
        var t1 = smooth(p / 0.52);
        azimuth = lerp(-0.55, -0.08, t1);
        polar = lerp(1.14, 1.42, t1);
        dist = fitDist * lerp(1.7, 1.08, t1);
      } else if (p < 0.9) {
        var t2 = smooth((p - 0.52) / 0.38);
        azimuth = lerp(-0.08, 0.02, t2);
        polar = lerp(1.42, 1.5, t2);
        dist = fitDist * lerp(1.08, 1.0, t2);
      } else {
        var t3 = (p - 0.9) / 0.1;
        azimuth = Math.sin(t3 * Math.PI * 1.1) * 0.22;
        polar = 1.5 - Math.sin(t3 * Math.PI) * 0.12;
        dist = fitDist * (1.0 - Math.sin(t3 * Math.PI) * 0.06);
      }
      outPos.set(dist * Math.sin(polar) * Math.sin(azimuth), dist * Math.cos(polar), dist * Math.sin(polar) * Math.cos(azimuth));
      outTarget.set(0, 0, 0);
    }

    var last = performance.now();
    var desiredPos = new THREE.Vector3(), desiredTarget = new THREE.Vector3();
    function frame(now) {
      requestAnimationFrame(frame);
      var dt = Math.min((now - last) / 1000, 0.05); last = now;
      var time = now / 1000;

      if (state.playing) {
        state.progress = clamp(state.progress + dt / DURATION, 0, 1);
        if (state.progress >= 1) { setPlaying(false); if (!state.quoteShown) { state.quoteShown = true; randomPhrase(); } }
      } else if (state.target !== null) {
        var diff = state.target - state.progress;
        state.progress += clamp(diff, -dt / 3.0, dt / 3.0);
        if (Math.abs(state.target - state.progress) < 0.002) { state.progress = state.target; state.target = null; }
      }
      var p = state.progress;
      phraseUniforms.uProgress.value = p;
      phraseUniforms.uTime.value = reduced ? 0 : time;
      phraseUniforms.uHighlight.value = state.highlightLang;

      halo.material.opacity = 0.32 * smooth((p - 0.5) / 0.35);
      starUniforms.uTime.value = reduced ? 0 : time;
      auroraUniforms.uTime.value = reduced ? 0 : time;
      if (!reduced) {
        flowerGroup.rotation.y = Math.sin(time * 0.12) * 0.10;
        flowerGroup.rotation.x = Math.sin(time * 0.09 + 1.0) * 0.04;
        flowerGroup.rotation.z = Math.sin(time * 0.06) * 0.04;
        starsFar.rotation.y = time * 0.004;
        starsNear.rotation.y = -time * 0.006;
        updateShooters(dt);
      }

      if (!state.userCam) {
        scriptedCamera(p, desiredPos, desiredTarget);
        var kk = params.has("p") ? 1 : 1 - Math.pow(0.0018, dt);
        camera.position.lerp(desiredPos, clamp(kk, 0, 1));
        if (controls) controls.target.lerp(desiredTarget, clamp(kk, 0, 1)); else camera.lookAt(desiredTarget);
      }
      if (controls) {
        controls.autoRotate = rotateEl.checked && !reduced;
        controls.update();
      }

      sentEl.textContent = fmt(Math.round(p * TOTAL_SENTENCES));
      langEl.textContent = Math.min(data.length, Math.ceil(p * data.length));
      if (document.activeElement !== progressEl) progressEl.value = Math.round(p * 1000);
      root.querySelectorAll("[data-stage]").forEach(function (btn) {
        btn.classList.toggle("active", Math.abs(STAGES[btn.getAttribute("data-stage")] - p) < 0.03);
      });

      renderer.render(scene, camera);
    }
    requestAnimationFrame(frame);

    var controller = {
      start: function () {
        state.started = true;
        if (reduced) { state.progress = Math.max(state.progress, STAGES.bloom); setPlaying(false); }
        else { state.progress = 0; setPlaying(true); }
      },
      randomPhrase: randomPhrase,
      setProgress: function (v) { state.started = true; state.progress = clamp(v, 0, 1); state.target = null; setPlaying(false); },
      getState: function () { return { progress: state.progress, particles: PARTICLE_COUNT, languages: data.length, drawCalls: renderer.info.render.calls, triangles: renderer.info.render.triangles }; },
      debugView: function (pos, tgt) {
        state.userCam = true; camera.position.set(pos[0], pos[1], pos[2]);
        if (controls) { controls.target.set(tgt[0], tgt[1], tgt[2]); controls.update(); } else { camera.lookAt(tgt[0], tgt[1], tgt[2]); }
      }
    };
    window.__flower = controller;
    return controller;
  };
})();
