/* Pixel space: sky, planet, text effects, reveals, sprites, screenshots, route, header. */
(() => {
  'use strict';
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const finePointer = matchMedia('(hover: hover) and (pointer: fine)').matches;
  const narrow = matchMedia('(max-width: 820px)');
  const TAU = Math.PI * 2;
  const rand = (a, b) => a + Math.random() * (b - a);
  const pick = a => a[(Math.random() * a.length) | 0];
  const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);

  /* ---------- tiny noise + dither helpers ---------- */
  const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5].map(v => (v + .5) / 16);
  const bayer = (x, y) => BAYER[(y & 3) * 4 + (x & 3)];
  const hash = (x, y, z) => {
    let h = (x * 374761393 + y * 668265263 + z * 2147483647) | 0;
    h = Math.imul(h ^ (h >>> 13), 1274126177);
    return ((h ^ (h >>> 16)) >>> 0) / 4294967295;
  };
  const fade = t => t * t * (3 - 2 * t);
  const lerp = (a, b, t) => a + (b - a) * t;
  function noise3(x, y, z) {
    const xi = Math.floor(x), yi = Math.floor(y), zi = Math.floor(z);
    const xf = fade(x - xi), yf = fade(y - yi), zf = fade(z - zi);
    const c = (i, j, k) => hash(xi + i, yi + j, zi + k);
    return lerp(
      lerp(lerp(c(0, 0, 0), c(1, 0, 0), xf), lerp(c(0, 1, 0), c(1, 1, 0), xf), yf),
      lerp(lerp(c(0, 0, 1), c(1, 0, 1), xf), lerp(c(0, 1, 1), c(1, 1, 1), xf), yf), zf);
  }
  const fbm = (x, y, z) => noise3(x, y, z) * .55 + noise3(x * 2.1, y * 2.1, z * 2.1) * .3 + noise3(x * 4.3, y * 4.3, z * 4.3) * .15;
  const hex = h => [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)];

  const bar = document.querySelector('.bar');

  /* =====================================================================
     SKY: nebula, galaxies, stars (warp streaks on scroll), shining stars,
     drifting rocks, comets, shooting stars and meteor showers, sparks.
     ===================================================================== */
  const sky = document.getElementById('sky');
  const sctx = sky.getContext('2d');
  const SCALE = 3, NEB = 2; // sky pixel = 3 css px; nebula pixel = 6 css px
  const neb = document.createElement('canvas');
  const nctx = neb.getContext('2d');
  const STAR_COLS = ['#eef0ff', '#eef0ff', '#7fe3ff', '#b894ff', '#8fb0ff'];
  const SPEED = [.08, .2, .38];
  const SPARK_COLS = ['#9d6bff', '#4d7cff', '#7fe3ff', '#eef0ff'];
  const ROCK_COLS = ['#191b45', '#3b3f8f', '#8790dc'];
  let W = 0, H = 0, stars = [], glints = [], galaxies = [], rocks = [];
  let shots = [], queue = [], nextShot = 900, nextShower = 16000;
  let comet = null, dust = [], nextComet = 3500;
  let sparks = [], lastNeb = -1, lastSY = scrollY / SCALE, vel = 0;

  function makeGalaxy(fx, wy, R, tilt, rot, spin) {
    const pts = [], n = Math.round(R * 14);
    for (let i = 0; i < n; i++) {
      const f = .12 + Math.pow(Math.random(), .9) * .88;
      pts.push({
        r: f * R, a: (i & 1) * Math.PI + Math.log(1 + f * 7) * 2.3 + (Math.random() - .5) * (.22 + f * .3),
        c: f < .3 ? pick(['#eef0ff', '#d9ccff']) : f < .55 ? pick(['#b894ff', '#9d6bff', '#7fe3ff']) : pick(['#9d6bff', '#4d7cff', '#4d7cff', '#7fe3ff']),
        al: 1 - f * .6
      });
    }
    for (let i = 0; i < n * .35; i++) pts.push({ r: Math.sqrt(Math.random()) * R * .9, a: Math.random() * TAU, c: '#4a4fa8', al: .35 });
    for (let i = 0; i < R * 3; i++) {
      const f = Math.pow(Math.random(), 1.6) * .22;
      pts.push({ r: f * R, a: Math.random() * TAU, c: f < .1 ? '#ffffff' : '#d9ccff', al: .9 });
    }
    pts.forEach(p => { p.ca = Math.cos(p.a); p.sa = Math.sin(p.a); });
    return { fx, wy, R, tilt, rot, spin, pts, ph: Math.random() * TAU };
  }

  function makeRock() {
    const rr = rand(1.6, 3.4), cells = [];
    for (let y = -4; y <= 4; y++) for (let x = -4; x <= 4; x++) {
      if (Math.hypot(x, y) + Math.random() * 1.1 - .4 <= rr) cells.push([x, y]);
    }
    const rots = [0, 1, 2, 3].map(q => cells.map(([x, y]) => {
      let X = x, Y = y;
      for (let k = 0; k < q; k++) [X, Y] = [-Y, X];
      const s = -X - Y;
      return [X, Y, s > rr * .6 ? 2 : s < -rr * .5 ? 0 : 1];
    }));
    return { x: Math.random() * W, y: Math.random() * H * 2.4, vx: rand(-.004, .004), sp: rand(.5, .75), rots, ph: rand(0, 4000), per: rand(500, 1100) };
  }

  function sizeSky() {
    W = Math.ceil(innerWidth / SCALE); H = Math.ceil((sky.clientHeight || innerHeight) / SCALE);
    sky.width = W; sky.height = H;
    neb.width = Math.ceil(W / NEB); neb.height = Math.ceil(H / NEB);
    stars = Array.from({ length: Math.round(W * H / 240) }, () => ({
      x: Math.random() * W, y: Math.random() * H * 3,
      layer: Math.random() < .6 ? 0 : Math.random() < .75 ? 1 : 2,
      ph: Math.random() * TAU, sp: .6 + Math.random() * 1.8,
      c: pick(STAR_COLS), big: Math.random() < .045
    }));
    glints = Array.from({ length: Math.max(8, Math.round(W * H / 13000)) }, () => ({
      x: Math.random() * W, y: Math.random() * H * 3, per: rand(2600, 6400), ph: Math.random(),
      c: pick(['#ffffff', '#7fe3ff', '#d9ccff'])
    }));
    const g = Math.min(W, H);
    galaxies = [
      makeGalaxy(.56, H * .2, g * .1, .45, -.45, .00009),
      makeGalaxy(.07, H * .92, g * .13, .58, .35, -.00007),
      makeGalaxy(.9, H * 1.4, g * .15, .42, .9, .00008)
    ];
    rocks = Array.from({ length: W < 200 ? 4 : 7 }, makeRock);
    lastNeb = -1;
  }

  // Nebula: only the rows that scroll into view are computed; the rest is shifted.
  function nebRows(off, y0, y1) {
    const w = neb.width, n = y1 - y0;
    if (n <= 0) return;
    const img = nctx.createImageData(w, n), d = img.data;
    const V = [157, 107, 255], B = [77, 124, 255];
    for (let r = 0; r < n; r++) {
      const wy = (y0 + r + off) / 46;
      for (let x = 0; x < w; x++) {
        const wx = x / 46;
        const v = fbm(wx, wy, 1.7), b = fbm(wx + 9.3, wy * 1.1 + 4.1, 5.2);
        const t = bayer(x, y0 + r + off) * .14, i = (r * w + x) * 4;
        if (v > .6 + t) { d[i] = V[0]; d[i + 1] = V[1]; d[i + 2] = V[2]; d[i + 3] = v > .74 + t ? 66 : v > .67 + t ? 44 : 24; }
        else if (b > .6 + t) { d[i] = B[0]; d[i + 1] = B[1]; d[i + 2] = B[2]; d[i + 3] = b > .74 + t ? 60 : b > .67 + t ? 40 : 22; }
      }
    }
    nctx.putImageData(img, 0, y0);
  }
  function updateNebula(off) {
    const h = neb.height;
    if (lastNeb < 0) { nebRows(off, 0, h); lastNeb = off; return; }
    let d = off - lastNeb;
    if (!d) return;
    if (Math.abs(d) >= h) { nebRows(off, 0, h); lastNeb = off; return; }
    // Cap per-frame 3D noise rows so fast scrolling never stalls the main thread
    const maxStep = narrow.matches ? 2 : 5;
    if (Math.abs(d) > maxStep) d = Math.sign(d) * maxStep;
    const next = lastNeb + d;
    nctx.globalCompositeOperation = 'copy';
    nctx.drawImage(neb, 0, -d);
    nctx.globalCompositeOperation = 'source-over';
    if (d > 0) nebRows(next, h - d, h); else nebRows(next, 0, -d);
    lastNeb = next;
  }

  function spawnShot(t, x, y, a) {
    a = a ?? (Math.random() < .75 ? rand(2.5, 2.85) : rand(.3, .65));
    shots.push({
      x: x ?? rand(W * .15, W * 1.05), y: y ?? rand(-10, H * .5), ux: Math.cos(a), uy: Math.sin(a),
      sp: rand(.14, .26), len: rand(10, 24) | 0, life: rand(650, 1150), t0: t, c: pick(['#7fe3ff', '#b894ff', '#8fb0ff'])
    });
  }
  function spawnComet(t) {
    const left = Math.random() < .5;
    const x0 = left ? -24 : W + 24, x1 = left ? W + 60 : -60;
    const y0 = rand(H * .06, H * .42), y1 = y0 + rand(H * .12, H * .38);
    const len = Math.hypot(x1 - x0, y1 - y0);
    comet = { x0, y0, x1, y1, dur: len / rand(.05, .07), t0: t, ux: (x1 - x0) / len, uy: (y1 - y0) / len, emit: t };
  }

  // Batched pixel pen: pixels are grouped by colour and alpha, then each group is filled once.
  // (Setting fillStyle per pixel was most of the CPU on phones.)
  let pa = 1, pc = '#ffffff';
  const buckets = new Map();
  function px(x, y, w = 1, h = 1) {
    if (pa <= .02) return;
    const q = pa >= .97 ? 16 : Math.round(pa * 16), key = pc + q;
    let b = buckets.get(key);
    if (!b) buckets.set(key, (b = { c: pc, a: q / 16, r: [] }));
    b.r.push(x | 0, y | 0, w, h);
  }
  function flushPx() {
    for (const b of buckets.values()) {
      const r = b.r;
      if (!r.length) continue;
      sctx.globalAlpha = b.a; sctx.fillStyle = b.c;
      sctx.beginPath();
      for (let i = 0; i < r.length; i += 4) sctx.rect(r[i], r[i + 1], r[i + 2], r[i + 3]);
      sctx.fill();
      r.length = 0;
    }
    sctx.globalAlpha = 1;
  }

  function drawSky(t, dt) {
    const sy = scrollY / SCALE;
    const moved = (sy - lastSY) * (16.7 / dt); lastSY = sy;
    vel += (moved - vel) * (1 - Math.pow(.7, dt / 16.7));
    sctx.clearRect(0, 0, W, H);
    sctx.imageSmoothingEnabled = false;

    // nebula, breathing
    updateNebula(Math.round(sy * .12 / NEB + t * .0006));
    sctx.globalAlpha = .82 + .18 * Math.sin(t * .00045);
    sctx.drawImage(neb, 0, 0, neb.width * NEB, neb.height * NEB);

    // galaxies, turning slowly
    const per = H * 1.9;
    for (const g of galaxies) {
      const cy = (((g.wy + H * .2 - sy * .1) % per) + per) % per - H * .2;
      if (cy < -g.R - 4 || cy > H + g.R + 4) continue;
      const cx = g.fx * W, ang = t * g.spin, cr = Math.cos(g.rot), sr = Math.sin(g.rot);
      const cA = Math.cos(ang), sA = Math.sin(ang);
      for (const p of g.pts) {
        const x = (p.ca * cA - p.sa * sA) * p.r, y = (p.sa * cA + p.ca * sA) * p.r * g.tilt;
        pa = p.al * .8;
        pc = p.c;
        px(Math.round(cx + x * cr - y * sr), Math.round(cy + x * sr + y * cr), 1, 1);
      }
      pa = .65 + .35 * Math.sin(t * .0012 + g.ph);
      pc = '#ffffff';
      px(Math.round(cx) - 1, Math.round(cy), 3, 1);
      px(Math.round(cx), Math.round(cy) - 1, 1, 3);
    }

    // stars, with warp streaks while scrolling
    const aw = reduce ? 0 : Math.abs(vel);
    for (const s of stars) {
      const y = ((s.y - sy * SPEED[s.layer]) % (H * 3) + H * 3) % (H * 3);
      if (y >= H) continue;
      const tw = .5 + .5 * Math.sin(t * .001 * s.sp * (reduce ? .5 : 1) + s.ph);
      const lvl = tw > .75 ? 1 : tw > .35 ? .6 : .25;
      const base = lvl * (s.layer === 0 ? .55 : s.layer === 1 ? .8 : 1);
      pa = base;
      pc = s.c;
      const x = s.x | 0, yy = y | 0;
      px(x, yy, 1, 1);
      if (aw > .5) {
        const len = Math.min(16, aw * SPEED[s.layer] * 6) | 0;
        if (len > 0) { pa = base * .45; px(x, vel > 0 ? yy + 1 : yy - len, 1, len); }
      }
      if (s.big && lvl === 1) {
        pa = .55;
        px(x - 1, yy, 1, 1); px(x + 1, yy, 1, 1);
        px(x, yy - 1, 1, 1); px(x, yy + 1, 1, 1);
      }
    }

    // shining stars: a four-point flare now and then
    for (const g of glints) {
      const y = ((g.y - sy * .2) % (H * 3) + H * 3) % (H * 3);
      if (y >= H) continue;
      const x = g.x | 0, yy = y | 0, p = (t / g.per + g.ph) % 1;
      const k = p < .24 ? Math.sin(p / .24 * Math.PI) : 0;
      const arm = Math.round(k * 4);
      pc = g.c;
      pa = .6 + k * .4;
      px(x, yy, 1, 1);
      for (let i = 1; i <= arm; i++) {
        pa = (1 - i / (arm + 1)) * .95;
        px(x - i, yy, 1, 1); px(x + i, yy, 1, 1);
        px(x, yy - i, 1, 1); px(x, yy + i, 1, 1);
      }
      if (arm >= 3) {
        pa = .35;
        px(x - 1, yy - 1, 1, 1); px(x + 1, yy - 1, 1, 1);
        px(x - 1, yy + 1, 1, 1); px(x + 1, yy + 1, 1, 1);
      }
    }

    // rocks: closer than the stars, so they pass faster when you scroll
    pa = .9;
    for (const r of rocks) {
      const x = (((r.x + r.vx * t) % (W + 20)) + W + 20) % (W + 20) - 10;
      const y = (((r.y - sy * r.sp) % (H * 2.4)) + H * 2.4) % (H * 2.4) - 10;
      if (y < -6 || y > H + 6) continue;
      const cells = r.rots[(((t + r.ph) / r.per) | 0) & 3];
      for (const [cx, cy, s] of cells) { pc = ROCK_COLS[s]; px((x | 0) + cx, (y | 0) + cy, 1, 1); }
    }

    if (!reduce) {
      // comet: slow, with a dust tail that lingers
      if (!comet && t > nextComet) { spawnComet(t); nextComet = t + rand(15000, 24000); }
      if (comet) {
        const k = (t - comet.t0) / comet.dur;
        if (k >= 1) comet = null;
        else {
          const hx = lerp(comet.x0, comet.x1, k), hy = lerp(comet.y0, comet.y1, k) - Math.sin(k * Math.PI) * H * .04;
          if (t - comet.emit > 96) comet.emit = t - 96;
          while (comet.emit < t) {
            comet.emit += 24;
            for (let j = 0; j < 2; j++) dust.push({
              x: hx + rand(-1, 1), y: hy + rand(-1, 1), t0: comet.emit, life: rand(1300, 2600),
              vx: -comet.ux * rand(.003, .011) + rand(-.003, .003), vy: -comet.uy * rand(.003, .011) + rand(-.003, .003)
            });
          }
          if (dust.length > 260) dust.splice(0, dust.length - 260);
          // ion tail: straight, dithered
          for (let j = 2; j < 46; j++) {
            const ix = Math.round(hx - comet.ux * j), iy = Math.round(hy - comet.uy * j - j * .12);
            if (bayer(ix, iy) > (1 - j / 46) * .85) continue;
            pa = .7; pc = j < 14 ? '#7fe3ff' : '#4d7cff';
            px(ix, iy, 1, 1);
          }
          // coma + head
          for (let oy = -4; oy <= 4; oy++) for (let ox = -4; ox <= 4; ox++) {
            const q = ox * ox + oy * oy;
            if (q > 16 || bayer(hx + ox | 0, hy + oy | 0) > 1 - q / 18) continue;
            pa = .35; pc = '#7fe3ff';
            px((hx | 0) + ox, (hy | 0) + oy, 1, 1);
          }
          pa = 1; pc = '#ffffff';
          px((hx | 0) - 1, (hy | 0) - 1, 2, 2);
          pa = .8; pc = '#bff4ff';
          px((hx | 0) - 2, (hy | 0) - 1, 1, 2); px((hx | 0) + 1, (hy | 0) - 1, 1, 2);
          px((hx | 0) - 1, (hy | 0) - 2, 2, 1); px((hx | 0) - 1, (hy | 0) + 1, 2, 1);
        }
      }
      for (let i = dust.length - 1; i >= 0; i--) {
        const p = dust[i], age = t - p.t0, k = age / p.life;
        if (k >= 1) { dust.splice(i, 1); continue; }
        pa = k < .5 ? .9 : k < .8 ? .5 : .25;
        pc = k < .12 ? '#ffffff' : k < .32 ? '#7fe3ff' : k < .62 ? '#4d7cff' : '#9d6bff';
        px((p.x + p.vx * age) | 0, (p.y + p.vy * age) | 0, 1, 1);
      }

      // shooting stars, plus a meteor shower every so often
      if (t > nextShot) { spawnShot(t); nextShot = t + rand(1600, 4200); }
      if (t > nextShower) {
        const rx = rand(W * .45, W * .95), ry = rand(-20, H * .15), a = rand(2.45, 2.75);
        for (let i = 0; i < 7; i++) queue.push({ at: t + i * rand(140, 320), x: rx + rand(-40, 40), y: ry + rand(-20, 20), a: a + rand(-.06, .06) });
        nextShower = t + rand(22000, 32000);
      }
      for (let i = queue.length - 1; i >= 0; i--) if (t >= queue[i].at) { const q = queue[i]; spawnShot(t, q.x, q.y, q.a); queue.splice(i, 1); }
      for (let i = shots.length - 1; i >= 0; i--) {
        const s = shots[i], age = t - s.t0, k = age / s.life;
        if (k >= 1) { shots.splice(i, 1); continue; }
        const f = k < .12 ? k / .12 : k > .65 ? (1 - k) / .35 : 1;
        const hx = s.x + s.ux * s.sp * age, hy = s.y + s.uy * s.sp * age;
        for (let j = 0; j < s.len; j++) {
          const a = (1 - j / s.len) * f;
          if (a < .06) break;
          pa = a;
          pc = j < 2 ? '#ffffff' : j < s.len * .45 ? s.c : '#6b5bd6';
          px(Math.round(hx - s.ux * j), Math.round(hy - s.uy * j), 1, 1);
        }
        pa = f * .45; pc = '#ffffff';
        px(Math.round(hx) - 1, Math.round(hy), 3, 1);
        px(Math.round(hx), Math.round(hy) - 1, 1, 3);
      }

      // sparks from the pointer and from clicks
      for (let i = sparks.length - 1; i >= 0; i--) {
        const p = sparks[i], k = (t - p.t0) / p.life;
        if (k >= 1 || k < 0) { if (k >= 1) sparks.splice(i, 1); continue; }
        pa = k < .5 ? 1 : .5;
        pc = p.c;
        px((p.x + p.vx * k) | 0, (p.y + p.vy * k + p.g * k * k) | 0, 1, 1);
      }
    }
    flushPx();
  }

  if (!reduce) {
    if (finePointer) {
      let last = 0;
      addEventListener('pointermove', e => {
        const now = performance.now();
        if (now - last < 40) return;
        last = now;
        sparks.push({ x: e.clientX / SCALE, y: e.clientY / SCALE, t0: now, life: 700, g: 3, vx: rand(-6, 6), vy: rand(-6, 6), c: pick(SPARK_COLS) });
        if (sparks.length > 120) sparks.shift();
      }, { passive: true });
    }
    addEventListener('pointerdown', e => {
      if (FX.off) return;
      const now = performance.now();
      for (let i = 0; i < 16; i++) {
        const a = i / 16 * TAU + rand(-.15, .15), v = rand(8, 18);
        sparks.push({ x: e.clientX / SCALE, y: e.clientY / SCALE, t0: now, life: rand(500, 850), g: 5, vx: Math.cos(a) * v, vy: Math.sin(a) * v, c: pick(SPARK_COLS) });
      }
      if (e.target.closest && e.target.closest('a, button, .probe, #planet')) bits(e.clientX, e.clientY);
    }, { passive: true });
  }

  /* =====================================================================
     PLANET: banded gas giant on a tilted axis, spinning ring with a cast
     shadow, glowing atmosphere, storm, aurora, lightning, two moons and a
     satellite. Geometry is worked out once; each frame is only lookups.
     ===================================================================== */
  const planet = document.getElementById('planet');
  const pctx = planet.getContext('2d');
  const PW = planet.width, PH = planet.height, CX = PW / 2, CY = PH / 2, R = 60;
  const TILT = -.38, RA = 104, RB = 24, SI = RB / RA, CI = Math.sqrt(1 - SI * SI);
  const cosT = Math.cos(TILT), sinT = Math.sin(TILT);
  const LV = (() => { const v = [-.55, -.5, .67], m = Math.hypot(...v); return v.map(c => c / m); })();
  const LXY = Math.hypot(LV[0], LV[1]);
  const AX = [CI * sinT, -CI * cosT, SI], E1 = [cosT, sinT, 0], E2 = [-SI * sinT, SI * cosT, CI];
  const RAMPS = [
    ['#120a2e', '#2a1660', '#4b2ea0', '#7a4dff', '#b894ff'],
    ['#08123a', '#13286e', '#2a4fd0', '#4d7cff', '#9cc0ff'],
    ['#0a1b3a', '#0f3d6e', '#2a84c0', '#62cdf0', '#b4f2ff'],
    ['#1d0b3a', '#4a1e8a', '#8a52ff', '#c9a8ff', '#f2e8ff']
  ].map(r => r.map(hex));
  const RING = ['#141538', '#2b2f72', '#4f58b8', '#7f8af0', '#c1c9ff'].map(hex);
  const ICEc = hex('#7fe3ff'), VIOc = hex('#9d6bff'), BLUc = hex('#4d7cff'), WHT = hex('#ffffff'), LHI = hex('#4a4fa8'), AMB = hex('#ffc95e');
  const MOON1 = ['#e6e9ff', '#9aa3e8', '#3b3f8f'].map(hex);
  const MOON2 = ['#c8f6ff', '#5fb6d8', '#1f3f6e'].map(hex);
  const SAT = ['#eef0ff', '#aab0dc', '#4a4fa8'].map(hex);

  // band texture (longitude x latitude), wraps seamlessly around the planet
  const TW = 256, TH = 128, TEX = new Uint8Array(TW * TH);
  for (let ty = 0; ty < TH; ty++) {
    const lat = ty / (TH - 1) * 2 - 1;
    for (let tx = 0; tx < TW; tx++) {
      const u = tx / TW, a = u * TAU, ca = Math.cos(a), sa = Math.sin(a);
      const sw = noise3(ca * 1.6 + 4, sa * 1.6, lat * 3) * 2.4 + noise3(ca * 3.4 + 9, sa * 3.4, lat * 7 + 2) * .9;
      const band = Math.sin(lat * 11 + sw);
      let v = band > .3 ? 0 : band < -.6 ? 2 : 1;
      let du = u - .3; du -= Math.round(du);
      const sx = du / .075, sl = (lat - .3) / .11, sd = sx * sx + sl * sl;
      if (sd < 1) v = sd > .55 && sd < .75 ? 0 : 3;
      TEX[ty * TW + tx] = v;
    }
  }

  const NPX = PW * PH;
  const BAY = new Float32Array(NPX), LVL = new Uint8Array(NPX), TROW = new Uint16Array(NPX);
  const LON = new Float32Array(NPX), DIF = new Float32Array(NPX), LAT = new Float32Array(NPX), RIM = new Uint8Array(NPX);
  const RE = new Float32Array(NPX), RTH = new Float32Array(NPX), RSH = new Int8Array(NPX);
  const HD = new Float32Array(NPX), HS = new Float32Array(NPX);
  const P_IDX = [], R_IDX = [], H_IDX = [], NIGHT = [];
  const inRing = re => re > .6 && re < 1 && !(re > .775 && re < .815) && !(re > .905 && re < .915);
  const ringBase = re => (re < .7 ? 1 : re < .775 ? 3 : re < .97 ? 2 : 1);
  const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
  const LA = dot(LV, AX);

  for (let y = 0; y < PH; y++) for (let x = 0; x < PW; x++) {
    const i = y * PW + x, dx = x + .5 - CX, dy = y + .5 - CY;
    BAY[i] = bayer(x, y);
    const rx = dx * cosT + dy * sinT, ry = -dx * sinT + dy * cosT;
    const re = Math.hypot(rx / RA, ry / RB), dist = Math.hypot(dx, dy), onP = dist <= R;
    if (inRing(re) && (!onP || ry > 0)) {
      const z = re * RA * (ry / (RB * re)) * CI;
      const b = dx * LV[0] + dy * LV[1] + z * LV[2], c = dx * dx + dy * dy + z * z - R * R;
      RSH[i] = ringBase(re) - (b < 0 && b * b - c > 0 ? 2 : 0) - (BAY[i] > .8 ? 1 : 0);
      RE[i] = re; RTH[i] = (Math.atan2(ry / RB, rx / RA) / TAU + 1) % 1;
      R_IDX.push(i);
    } else if (onP) {
      const n = [dx / R, dy / R, 0];
      n[2] = Math.sqrt(Math.max(0, 1 - n[0] * n[0] - n[1] * n[1]));
      const lam = Math.max(0, dot(n, LV));
      let lvl = Math.floor(Math.pow(lam, .85) * 4.2 + BAY[i] - .2);
      const P = [dx, dy, n[2] * R], s = -dot(P, AX) / LA;
      if (s > 0) {
        const rr = Math.hypot(P[0] + s * LV[0], P[1] + s * LV[1], P[2] + s * LV[2]) / RA;
        if (inRing(rr)) lvl -= rr < .7 ? 1 : 2;
      }
      LVL[i] = clamp(lvl, 0, 4);
      const la = Math.asin(clamp(dot(n, AX), -1, 1)) / (Math.PI / 2);
      LAT[i] = la;
      TROW[i] = Math.round((1 - la) / 2 * (TH - 1));
      LON[i] = Math.atan2(dot(n, E1), dot(n, E2)) / TAU;
      DIF[i] = 1 + .35 * Math.cos(la * 5);
      RIM[i] = dist > R - 1.6 && lam > .3 ? 1 : 0;
      P_IDX.push(i);
      if (LVL[i] === 0 && dist < R - 5) NIGHT.push(i);
    } else if (dist < R + 26) {
      HD[i] = dist - R; HS[i] = (dx * LV[0] + dy * LV[1]) / (dist * LXY);
      H_IDX.push(i);
    }
  }

  const pimg = pctx.createImageData(PW, PH), pd = pimg.data;
  const tiny = document.createElement('canvas'), tctx = tiny.getContext('2d');
  let spinU = 0, boost = 1, boostTo = 1, flare = 0, intro = reduce ? 1 : 0, introT0 = -1;
  let bolt = null, nextBolt = 2600, ringStars = [];
  const put = (i, c, a = 255) => { const j = i * 4; pd[j] = c[0]; pd[j + 1] = c[1]; pd[j + 2] = c[2]; pd[j + 3] = a; };
  const plot = (x, y, c, a = 255) => { x = Math.round(x); y = Math.round(y); if (x >= 0 && y >= 0 && x < PW && y < PH) put(y * PW + x, c, a); };

  function drawOrbit(A, B, tilt, t) {
    const ct = Math.cos(tilt), st = Math.sin(tilt), off = (t / 120) | 0;
    for (let k = 0; k < 150; k++) {
      if ((k + off) % 5) continue;
      const a = k / 150 * TAU, ox = Math.cos(a) * A, oy = Math.sin(a) * B;
      const x = CX + ox * ct - oy * st, y = CY + ox * st + oy * ct;
      if (Math.sin(a) < 0 && (x - CX) ** 2 + (y - CY) ** 2 <= R * R) continue;
      plot(x, y, LHI, 170);
    }
  }
  function drawMoon(ang, A, B, tilt, rad, cols) {
    const ox = Math.cos(ang) * A, oy = Math.sin(ang) * B, ct = Math.cos(tilt), st = Math.sin(tilt);
    const mx = CX + ox * ct - oy * st, my = CY + ox * st + oy * ct, front = Math.sin(ang) > 0;
    for (let y = Math.floor(my - rad); y <= my + rad; y++) for (let x = Math.floor(mx - rad); x <= mx + rad; x++) {
      if (x < 0 || y < 0 || x >= PW || y >= PH) continue;
      const ddx = (x + .5 - mx) / rad, ddy = (y + .5 - my) / rad, q = ddx * ddx + ddy * ddy;
      if (q > 1) continue;
      const pdx = x + .5 - CX, pdy = y + .5 - CY;
      if (!front && pdx * pdx + pdy * pdy <= R * R) continue;
      const l = ddx * LV[0] + ddy * LV[1] + Math.sqrt(1 - q) * LV[2] + BAY[y * PW + x] * .35 - .1;
      put(y * PW + x, cols[l > .55 ? 0 : l > .15 ? 1 : 2]);
    }
    return [mx, my, front];
  }

  function drawPlanet(t, dt) {
    pd.fill(0);
    boost += (boostTo - boost) * (1 - Math.pow(.95, dt / 16.7));
    spinU += dt * .000014 * boost;
    flare = Math.max(0, flare - dt / 1100);

    // atmosphere: a bright rim, then a dithered glow that breathes
    const rim = 2.2 + Math.sin(t * .0017) * .9 + flare * 3, reach = 20 + flare * 12;
    for (const i of H_IDX) {
      const hd = HD[i], side = HS[i];
      if (hd < rim) {
        if (hd < rim * .55 || BAY[i] < .55) put(i, side > -.2 ? ICEc : VIOc, side > -.2 ? 255 : 150);
        continue;
      }
      const f = 1 - (hd - rim) / reach;
      if (f <= 0 || BAY[i] > f * f * .85) continue;
      put(i, side > .1 ? BLUc : VIOc, (40 + f * 90 + flare * 60) | 0);
    }

    // planet body: bands flow at different speeds by latitude
    for (const i of P_IDX) {
      if (RIM[i]) { put(i, ICEc); continue; }
      let u = LON[i] + spinU * DIF[i]; u -= Math.floor(u);
      let v = TEX[TROW[i] * TW + ((u * TW) | 0)], lv = LVL[i];
      if (LAT[i] > .8) {
        const w = Math.sin(u * TAU * 6 + t * .003) + Math.sin(u * TAU * 13 - t * .002) * .5;
        if (w > .7) { v = 2; lv = Math.min(4, lv + 2); }
      }
      put(i, RAMPS[v][lv]);
    }

    // lightning on the night side
    if (!reduce && NIGHT.length) {
      if (!bolt && t > nextBolt) { bolt = { i: NIGHT[(Math.random() * NIGHT.length) | 0], t0: t }; nextBolt = t + rand(1800, 5200); }
      if (bolt) {
        const age = t - bolt.t0;
        if (age > 280) bolt = null;
        else if (((age / 70) | 0) % 2 === 0) {
          const x = bolt.i % PW, y = (bolt.i / PW) | 0;
          plot(x, y, WHT); plot(x + 1, y, ICEc); plot(x - 1, y, ICEc); plot(x, y + 1, ICEc); plot(x, y - 1, ICEc);
          plot(x + 1, y + 1, BLUc, 160); plot(x - 1, y - 1, BLUc, 160);
        }
      }
    }

    // ring: particles orbit, inner ones faster
    for (const i of R_IDX) {
      const re = RE[i];
      let a = RTH[i] + t * .000011 / (re * Math.sqrt(re));
      a -= Math.floor(a);
      const s = hash((a * 150) | 0, (re * 42) | 0, 3);
      const sh = RSH[i] + (s > .84 ? 1 : s < .14 ? -1 : 0);
      put(i, RING[sh < 0 ? 0 : sh > 4 ? 4 : sh]);
    }
    // glints on the ring
    if (!reduce) {
      if (ringStars.length < 3 && Math.random() < dt / 240) ringStars.push({ i: R_IDX[(Math.random() * R_IDX.length) | 0], t0: t });
      for (let k = ringStars.length - 1; k >= 0; k--) {
        const g = ringStars[k], age = (t - g.t0) / 720;
        if (age >= 1) { ringStars.splice(k, 1); continue; }
        const arm = Math.round(Math.sin(age * Math.PI) * 3), x = g.i % PW, y = (g.i / PW) | 0;
        plot(x, y, WHT);
        for (let j = 1; j <= arm; j++) {
          const al = 255 - j * 60;
          plot(x + j, y, WHT, al); plot(x - j, y, WHT, al); plot(x, y + j, ICEc, al); plot(x, y - j, ICEc, al);
        }
      }
    }

    drawOrbit(108, 24, TILT, t);
    drawMoon(t * .00026, 108, 24, TILT, 5.2, MOON1);
    drawMoon(-t * .00041 + 2, 92, 16, -1.12, 3.2, MOON2);
    const s = drawMoon(t * .0009 + 1, 78, 70, .4, 1.3, SAT);
    if (((t / 380) | 0) % 3 === 0 && (s[2] || (s[0] - CX) ** 2 + (s[1] - CY) ** 2 > R * R)) plot(s[0] + 2, s[1], AMB);

    pctx.putImageData(pimg, 0, 0);

    // entrance: the planet resolves from big pixels to sharp
    if (intro < 1) {
      if (introT0 < 0) introT0 = t;
      intro = Math.min(1, (t - introT0) / 1500);
      if (intro < 1) {
        const steps = [24, 16, 12, 8, 6, 4, 3, 2], b = steps[Math.min(steps.length - 1, (intro * steps.length) | 0)];
        const w = PW / b, h = PH / b;
        tiny.width = w; tiny.height = h;
        tctx.imageSmoothingEnabled = true;
        tctx.drawImage(planet, 0, 0, w, h);
        pctx.clearRect(0, 0, PW, PH);
        pctx.imageSmoothingEnabled = false;
        pctx.drawImage(tiny, 0, 0, w, h, 0, 0, PW, PH);
      } else flare = 1;
    }
  }

  planet.addEventListener('pointerenter', () => { boostTo = 6; });
  planet.addEventListener('pointerleave', () => { boostTo = 1; });
  planet.addEventListener('pointerdown', () => { flare = 1; });

  /* =====================================================================
     TEXT EFFECTS: scramble-decode and typing. They only ever change text
     node contents and always restore the exact original text. Edit mode
     calls pixelFX.settle() so nothing is mid-effect while you type.
     ===================================================================== */
  const FX = { off: reduce, jobs: new Set() };
  const GLY = '#$%&*+=?<>/[]{}0123456789ABCDEFGHJKLNOPQRSTUVXYZ';
  const glyphCache = new Map();
  const measureCtx = document.createElement('canvas').getContext('2d');
  // per font: char -> glyphs with the same advance width, so scrambled lines never re-wrap
  function glyphsFor(el) {
    const cs = getComputedStyle(el), upper = cs.textTransform === 'uppercase';
    const font = cs.fontStyle + ' ' + cs.fontWeight + ' ' + cs.fontSize + ' ' + cs.fontFamily;
    let entry = glyphCache.get(font + upper);
    if (!entry) {
      measureCtx.font = font;
      const byW = new Map(), wOf = c => Math.round(measureCtx.measureText(c).width * 4);
      for (const g of GLY) { const w = wOf(g); if (!byW.has(w)) byW.set(w, []); byW.get(w).push(g); }
      const memo = new Map();
      entry = ch => {
        if (!memo.has(ch)) { measureCtx.font = font; memo.set(ch, byW.get(wOf(upper ? ch.toUpperCase() : ch)) || null); }
        return memo.get(ch);
      };
      glyphCache.set(font + upper, entry);
    }
    return entry;
  }
  const textNodes = el => {
    const w = document.createTreeWalker(el, NodeFilter.SHOW_TEXT), out = [];
    while (w.nextNode()) if (w.currentNode.data.trim()) out.push(w.currentNode);
    return out;
  };
  const keepStyle = el => {
    const st = el.getAttribute('style');
    // an empty style="" must never stick: edit mode would save it into index.html
    // Chrome syncs a CSSOM-changed style attribute lazily; removed while still dirty, it comes back later as style="".
    // Reading the attribute forces the sync, so the removal sticks.
    return () => {
      if (st) return el.setAttribute('style', st);
      el.getAttribute('style');
      el.removeAttribute('style');
    };
  };

  function scramble(el, dur = 600, delay = 0) {
    if (!el || FX.off || el._fx) return;
    const nodes = textNodes(el);
    if (!nodes.length) return;
    const orig = nodes.map(n => n.data);
    const same = glyphsFor(el);
    const total = orig.reduce((a, s) => a + s.length, 0) || 1;
    let g = 0;
    const times = orig.map(s => Array.from(s, () => delay + dur * (.12 + .6 * (g++ / total)) + Math.random() * dur * .25));
    const restore = keepStyle(el);
    if (getComputedStyle(el).display !== 'inline') {
      const r = el.getBoundingClientRect();
      el.style.width = r.width + 'px'; el.style.height = r.height + 'px';
    }
    const start = performance.now();
    let raf = 0, last = 0;
    const job = {
      finish() {
        cancelAnimationFrame(raf);
        nodes.forEach((n, i) => { n.data = orig[i]; });
        restore(); FX.jobs.delete(job); el._fx = null;
      }
    };
    el._fx = job; FX.jobs.add(job);
    const tick = now => {
      const e = now - start;
      if (e >= delay + dur) return job.finish();
      if (now - last > 45) {
        last = now;
        nodes.forEach((n, i) => {
          const s = orig[i], ts = times[i];
          let out = '';
          for (let c = 0; c < s.length; c++) {
            const ch = s[c];
            const pool = e >= ts[c] || ch === ' ' || ch === ' ' || ch === '\n' ? null : same(ch);
            out += pool ? pool[(Math.random() * pool.length) | 0] : ch;
          }
          if (n.data !== out) n.data = out;
        });
      }
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
  }

  function typeIn(el, dur = 1000, delay = 0, caretFor = 1400) {
    if (!el || FX.off || el._fx) return;
    const nodes = textNodes(el);
    if (!nodes.length) return;
    const orig = nodes.map(n => n.data);
    const total = orig.reduce((a, s) => a + s.length, 0);
    const restore = keepStyle(el);
    el.style.minHeight = el.getBoundingClientRect().height + 'px';
    nodes.forEach(n => { n.data = ''; });
    el.classList.add('is-typing');
    const start = performance.now();
    let raf = 0, timer = 0;
    const job = {
      finish(natural) {
        cancelAnimationFrame(raf); clearTimeout(timer);
        nodes.forEach((n, i) => { n.data = orig[i]; });
        restore(); FX.jobs.delete(job); el._fx = null;
        if (natural && !FX.off) timer = setTimeout(() => el.classList.remove('is-typing'), caretFor);
        else el.classList.remove('is-typing');
      }
    };
    el._fx = job; FX.jobs.add(job);
    const tick = now => {
      const k = clamp((now - start - delay) / dur, 0, 1);
      if (k >= 1) return job.finish(true);
      let left = Math.round(k * total);
      nodes.forEach((n, i) => {
        const s = orig[i], take = Math.min(s.length, left);
        left -= take;
        const out = s.slice(0, take);
        if (n.data !== out) n.data = out;
      });
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
  }

  window.pixelFX = {
    settle() {
      FX.off = true;
      [...FX.jobs].forEach(j => j.finish());
      document.querySelectorAll('.is-typing').forEach(e => e.classList.remove('is-typing'));
      document.querySelectorAll('.rv, [data-print]').forEach(e => e.classList.add('is-in'));
      document.querySelectorAll('.tw-wait').forEach(e => e.classList.remove('tw-wait'));
      document.querySelectorAll('canvas.develop').forEach(c => c.remove());
    }
  };

  // little pixel bits that fly off whatever you press
  function bits(x, y) {
    for (let i = 0; i < 12; i++) {
      const b = document.createElement('i');
      b.className = 'bit';
      b.style.left = x + 'px'; b.style.top = y + 'px'; b.style.background = pick(SPARK_COLS);
      document.body.appendChild(b);
      const a = i / 12 * TAU + rand(-.2, .2), d = rand(22, 50);
      b.animate([
        { transform: 'translate(-50%, -50%)', opacity: 1 },
        { transform: `translate(calc(-50% + ${(Math.cos(a) * d).toFixed(1)}px), calc(-50% + ${(Math.sin(a) * d).toFixed(1)}px)) scale(.5)`, opacity: 0 }
      ], { duration: rand(420, 650), easing: 'cubic-bezier(.16, 1, .3, 1)' }).onfinish = () => b.remove();
    }
  }

  /* ---------- hero entrance: name decodes as it prints, the line types ---------- */
  // wait for the pixel fonts so measured boxes are the real ones; delays count from page start
  const t0 = performance.now();
  (document.fonts ? document.fonts.ready : Promise.resolve()).then(() => {
    glyphCache.clear();
    const late = performance.now() - t0, at = ms => Math.max(0, ms - late);
    document.querySelectorAll('.hero__name .line').forEach(l => {
      scramble(l, 900, at((parseFloat(l.style.getPropertyValue('--d')) || 0) * 220 + 150));
    });
    // fonts that arrive late: the lead is already on screen, so never erase it to type it again
    if (late < 900) typeIn(document.querySelector('.hero__lead'), 1500, at(1000), 2600);
    document.querySelectorAll('.hero__facts b').forEach((b, i) => scramble(b, 700, at(1500 + i * 150)));
  });

  /* ---------- reveal on scroll: blocks materialize, text decodes or types ---------- */
  const seen = new Map();
  const onSeen = (el, fn) => { if (el) { seen.set(el, fn); seenIO && seenIO.observe(el); } };
  const seenIO = 'IntersectionObserver' in window && !reduce ? new IntersectionObserver(es => es.forEach(e => {
    if (!e.isIntersecting) return;
    const fn = seen.get(e.target);
    seenIO.unobserve(e.target); seen.delete(e.target);
    if (fn) fn(e.target);
  }), { threshold: .15, rootMargin: '0px 0px -6% 0px' }) : null;

  if (seenIO) {
    [['.ships > .ship', 110], ['.probes > .probe', 110], ['.route > .node', 90], ['.loadout', 0],
      ['.about__copy p', 90], ['.log', 0], ['.contact .hero__actions', 0]].forEach(([sel, gap]) => {
      document.querySelectorAll(sel).forEach((el, i) => {
        el.classList.add('rv');
        el.style.setProperty('--rd', Math.min(i * gap, 440) + 'ms');
        onSeen(el, e => e.classList.add('is-in'));
      });
    });
    // watch the heading's parent: a fully clipped heading never counts as visible
    document.querySelectorAll('[data-print]').forEach(h => onSeen(h.parentElement, () => { h.classList.add('is-in'); scramble(h, 900); }));
    // subtitles stay hidden until seen, then type in once, so visible text is never erased
    document.querySelectorAll('.sec-sub').forEach(p => {
      p.classList.add('tw-wait');
      onSeen(p, e => { e.classList.remove('tw-wait'); typeIn(e, Math.min(1400, e.textContent.length * 14), 0); });
    });
    const log = document.querySelector('.log');
    if (log) {
      const prev = seen.get(log);
      seen.set(log, e => { prev(e); e.querySelectorAll('dd').forEach((d, i) => scramble(d, 600, 250 + i * 140)); });
    }
  } else {
    document.querySelectorAll('[data-print]').forEach(h => h.classList.add('is-in'));
  }

  /* ---------- hover: labels decode, cards lock on ---------- */
  if (finePointer && !reduce) {
    const hover = (sel, fn) => document.querySelectorAll(sel).forEach(el => el.addEventListener('pointerenter', () => fn(el)));
    hover('.nav a, .btn, .foot__top, .menu-btn__label', el => scramble(el, 420));
    hover('.logo', el => scramble(el.querySelector('span'), 420));
    hover('.ship__link', el => { scramble(el.querySelector('h3'), 480); scramble(el.querySelector('.go'), 420); });
    hover('.probe', el => scramble(el.querySelector('h3'), 480));
  }

  /* ---------- main loop ---------- */
  const heroArt = document.querySelector('.hero__art'), heroCopy = document.querySelector('.hero__copy');
  const progress = document.createElement('div');
  progress.className = 'progress';
  progress.setAttribute('aria-hidden', 'true');
  progress.innerHTML = '<i></i><b></b>';
  bar.appendChild(progress);
  const pFill = progress.firstChild, pHead = progress.lastChild;
  let lastP = -1, mx = 0, my = 0, tmx = 0, tmy = 0;

  let maxScroll = 0, pWidth = 0;
  const measureMax = () => {
    maxScroll = document.scrollingElement.scrollHeight - innerHeight;
    pWidth = progress.clientWidth;
    lastP = -1;
  };
  if ('ResizeObserver' in window) new ResizeObserver(measureMax).observe(document.body);
  window.visualViewport?.addEventListener('resize', measureMax);
  measureMax();
  function progressFX() {
    const max = maxScroll;
    const p = max > 0 ? (scrollY >= max - 1 ? 1 : clamp(scrollY / max, 0, 1)) : 0;
    if (p === lastP) return;
    lastP = p;
    pFill.style.transform = `scaleX(${p.toFixed(4)})`;
    pHead.style.transform = `translateX(calc(${p * pWidth}px - ${p * 100}%))`;
    progress.classList.toggle('is-on', p > .002);
  }
  if (finePointer && !reduce) addEventListener('pointermove', e => { tmx = e.clientX / innerWidth * 2 - 1; tmy = e.clientY / innerHeight * 2 - 1; }, { passive: true });
  function heroFX(dt) {
    if (reduce) return;
    const vh = heroVH, y = scrollY, k = 1 - Math.pow(.94, dt / 16.7);
    mx += (tmx - mx) * k; my += (tmy - my) * k;
    if (y > vh * 1.4) return;
    const p = Math.min(1, y / vh), drift = narrow.matches ? .1 : .28;
    const art = `translate3d(${(-mx * 16).toFixed(1)}px, ${(p * vh * drift - my * 12).toFixed(1)}px, 0) rotate(${(mx * 2.5 - p * 10).toFixed(2)}deg) scale(${(1 + p * .12).toFixed(3)})`;
    const fadeK = clamp((y - vh * .3) / (vh * .6), 0, 1);
    const copy = `translate3d(0, ${(p * vh * (narrow.matches ? .05 : .16)).toFixed(1)}px, 0)`, op = (1 - fadeK * .85).toFixed(3);
    if (art !== heroCache[0]) heroArt.style.transform = heroCache[0] = art;
    if (copy !== heroCache[1]) heroCopy.style.transform = heroCache[1] = copy;
    if (op !== heroCache[2]) heroCopy.style.opacity = heroCache[2] = op;
  }
  const heroCache = ['', '', ''];
  let heroVH = innerHeight;

  let prevT = 0, lastDraw = 0, planetVisible = true, odd = false, rafId = 0, routeTick = null;
  function frame(t) {
    rafId = 0;
    if (document.hidden) return;
    const frameDt = Math.min(64, prevT ? t - prevT : 16.7);
    const dt = Math.min(64, lastDraw ? t - lastDraw : 16.7);
    if (!lastDraw || t - lastDraw >= 13.5) {
      lastDraw = t;
      drawSky(t, dt);
      // phones: planet at ~30fps (it turns slowly), half the cost
      if (planetVisible && (!narrow.matches || (odd = !odd))) drawPlanet(t, narrow.matches ? dt * 2 : dt);
      if (routeTick) routeTick();
    }
    if (t !== prevT) { prevT = t; progressFX(); heroFX(frameDt); }
    rafId = requestAnimationFrame(frame);
  }
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) {
      if (rafId) { cancelAnimationFrame(rafId); rafId = 0; }
    } else {
      const now = performance.now();
      lastDraw = 0; prevT = 0; lastSY = scrollY / SCALE; vel = 0;
      if (comet) comet.emit = now;
      if (nextShot < now) nextShot = now + rand(1200, 3200);
      if (nextShower < now) nextShower = now + rand(12000, 22000);
      if (nextComet < now) nextComet = now + rand(8000, 16000);
      if (nextBolt < now) nextBolt = now + rand(1800, 4200);
      if (!rafId) rafId = requestAnimationFrame(frame);
    }
  });
  new IntersectionObserver(es => { planetVisible = es[0].isIntersecting; }).observe(planet);
  // CSS loops in sections that are off screen are paused, so the browser stops recalculating them every frame
  const offIO = new IntersectionObserver(es => es.forEach(e => e.target.classList.toggle('is-off', !e.isIntersecting)), { rootMargin: '120px 0px' });
  document.querySelectorAll('main > section, .foot').forEach(el => offIO.observe(el));

  sizeSky();
  let rs;
  let skyW = innerWidth, skyH = innerHeight;
  addEventListener('resize', () => {
    clearTimeout(rs);
    rs = setTimeout(() => {
      // phones fire small height resizes when the address bar slides; rebuild on width change, desktop height change, or large height jump
      if (innerWidth !== skyW || (finePointer && innerHeight !== skyH) || Math.abs(innerHeight - skyH) > 150) {
        skyW = innerWidth; skyH = innerHeight; sizeSky(); heroVH = innerHeight;
      }
      measureMax(); progressFX();
    }, 120);
  });
  // Reduced motion keeps the slow ambient sky and planet; flashes, streaks, parallax and text effects stay off.
  rafId = requestAnimationFrame(frame);

  /* ---------- SPRITES for private builds ---------- */
  const SPR_COL = { a: '#9d6bff', b: '#4d7cff', c: '#7fe3ff', d: '#eef0ff', e: '#4a4fa8', f: '#12143a' };
  const waveA = 'cc....cccc....cc', waveB = '..cccc....cccc..';
  const wave2 = (ch, n) => [waveA, waveB].map(r => (r.slice(-n) + r.slice(0, -n)).replace(/c/g, ch));
  const SPRITES = {
    clip: [
      '................', '.aaaddaaaddaaad.', '.aaaddaaaddaaad.', '................',
      '.eeeeeeeeeeeeee.', '.effffffffffffe.', '.effffcfffffffe.', '.effffccffffffe.',
      '.effffcccfffffe.', '.effffccccffffe.', '.effffcccfffffe.', '.effffccffffffe.',
      '.effffcfffffffe.', '.effffffffffffe.', '.eeeeeeeeeeeeee.', '................'
    ],
    pad: [
      '................', '................', '.............a..', '..eeeeeeeeeeee..',
      '.effffffffffffe.', '.effcfffffffafe.', '.efcccfffffbfae.', '.effcfffffffbfe.',
      '.effffffffffffe.', '.effffeeeeffffe.', '.effe......effe.', '..ee........ee..',
      '................', '................', '................', '................'
    ],
    wave: [
      '................', '................', '................', ...wave2('c', 0), '................',
      '................', ...wave2('a', 2), '................', '................', ...wave2('b', 4),
      '................', '................', '................'
    ]
  };
  document.querySelectorAll('svg[data-sprite]').forEach(svg => {
    const map = SPRITES[svg.dataset.sprite];
    if (!map) return;
    svg.setAttribute('viewBox', '0 0 16 16');
    svg.setAttribute('shape-rendering', 'crispEdges');
    let out = '';
    map.forEach((row, y) => [...row].forEach((ch, x) => {
      if (SPR_COL[ch]) out += `<rect x="${x}" y="${y}" width="1" height="1" fill="${SPR_COL[ch]}"/>`;
    }));
    svg.innerHTML = out;
  });

  /* ---------- SCREENSHOTS develop from big pixels to sharp, once ---------- */
  function develop(view) {
    const img = view.querySelector('img');
    const run = () => {
      const vr = view.getBoundingClientRect(), ir = img.getBoundingClientRect();
      if (!ir.width || !img.naturalWidth) return;
      const dpr = 1; // the effect is blocky by design; full-res canvases only cost time on phones
      const c = document.createElement('canvas');
      c.className = 'develop';
      c.style.cssText = `left:${ir.left - vr.left}px;top:${ir.top - vr.top}px;width:${ir.width}px;height:${ir.height}px`;
      c.width = Math.round(ir.width * dpr); c.height = Math.round(ir.height * dpr);
      const ctx = c.getContext('2d');
      const small = document.createElement('canvas'), sm = small.getContext('2d');
      const fit = getComputedStyle(img).objectFit;
      const sc = fit === 'cover' ? Math.max(c.width / img.naturalWidth, c.height / img.naturalHeight) : Math.min(c.width / img.naturalWidth, c.height / img.naturalHeight);
      const dw = img.naturalWidth * sc, dh = img.naturalHeight * sc;
      view.appendChild(c);
      const steps = [40, 24, 14, 8, 4];
      let k = 0;
      const tick = () => {
        if (k >= steps.length) { c.remove(); return; }
        const b = steps[k++] * dpr;
        small.width = Math.max(1, Math.ceil(c.width / b)); small.height = Math.max(1, Math.ceil(c.height / b));
        sm.imageSmoothingEnabled = true;
        sm.drawImage(img, 0, 0, dw / b, dh / b);
        ctx.imageSmoothingEnabled = false;
        ctx.clearRect(0, 0, c.width, c.height);
        ctx.drawImage(small, 0, 0, small.width * b, small.height * b);
        setTimeout(tick, 110);
      };
      tick();
    };
    img.complete ? run() : img.addEventListener('load', run, { once: true });
  }
  if (!reduce && 'IntersectionObserver' in window) {
    const io = new IntersectionObserver(es => es.forEach(e => {
      if (e.isIntersecting) { develop(e.target); io.unobserve(e.target); }
    }), { threshold: .35 });
    document.querySelectorAll('[data-develop]').forEach(v => io.observe(v));
  }

  /* ---------- METHOD: a packet runs the route, lights each stop, decodes its label ---------- */
  const route = document.querySelector('[data-route]');
  if (route && !reduce) {
    const methodSec = route.closest('section');
    const packet = document.createElement('span');
    packet.className = 'packet';
    packet.setAttribute('aria-hidden', 'true');
    route.appendChild(packet);
    const nodes = [...route.querySelectorAll('.node')];
    let vert = false, runPx = 0, spans = [];
    const measure = () => {
      vert = getComputedStyle(route).gridTemplateColumns.split(' ').length === 1;
      const r = route.getBoundingClientRect();
      runPx = Math.max(0, vert ? r.height - 52 : r.width - 60);
      route.style.setProperty('--run', `${runPx}px`);
      const origin = vert ? r.top + 22 : r.left + 24;
      spans = nodes.map(n => {
        const key = n.querySelector('.node__k'), k = key.getBoundingClientRect();
        return { n, key, a: (vert ? k.top : k.left) - origin, b: (vert ? k.bottom : k.right) - origin };
      });
    };
    measure();
    if ('ResizeObserver' in window) new ResizeObserver(measure).observe(route);
    else addEventListener('resize', measure);
    routeTick = () => {
      if (methodSec && methodSec.classList.contains('is-off')) return;
      const a = packet.getAnimations()[0];
      if (!a || a.currentTime == null) return;
      const p = (a.currentTime % 4000) / 4000;
      const pos = p * runPx + 6;
      const active = p > .02 && p < .97;
      for (const s of spans) {
        const hot = active && pos >= s.a && pos <= s.b;
        if (hot && !s.n.classList.contains('is-hot')) scramble(s.key, 380);
        s.n.classList.toggle('is-hot', hot);
      }
    };
  }

  /* ---------- HEADER: solid once scrolled, current section, phone menu ---------- */
  let scrolled = null;
  const onScroll = () => { const s = scrollY > 12; if (s !== scrolled) bar.classList.toggle('is-scrolled', (scrolled = s)); };
  onScroll(); addEventListener('scroll', onScroll, { passive: true });

  const links = [...document.querySelectorAll('.nav a')];
  const secIO = new IntersectionObserver(es => es.forEach(e => {
    if (!e.isIntersecting) return;
    const id = e.target.id === 'orbit' ? 'builds' : e.target.id;
    links.forEach(a => id && a.getAttribute('href') === '#' + id ? a.setAttribute('aria-current', 'location') : a.removeAttribute('aria-current'));
  }), { rootMargin: '-45% 0px -50% 0px' });
  document.querySelectorAll('main > section').forEach(s => secIO.observe(s));

  const btn = document.querySelector('.menu-btn'), nav = document.getElementById('nav');
  const label = btn.querySelector('.menu-btn__label');
  const setMenu = open => {
    btn.setAttribute('aria-expanded', String(open));
    if (label._fx) label._fx.finish();
    label.textContent = open ? 'Close' : 'Menu';
    nav.classList.toggle('is-open', open);
    bar.classList.toggle('is-open', open);
    document.documentElement.classList.toggle('menu-open', open);
    // keep Tab inside the open drawer: the page behind it can't take focus
    document.querySelectorAll('main, .foot').forEach(el => { el.inert = open; });
  };
  btn.addEventListener('click', () => setMenu(btn.getAttribute('aria-expanded') !== 'true'));
  links.forEach(a => a.addEventListener('click', () => setMenu(false)));
  document.querySelector('.logo')?.addEventListener('click', () => setMenu(false));
  narrow.addEventListener('change', e => { if (!e.matches && nav.classList.contains('is-open')) setMenu(false); });
  addEventListener('keydown', e => { if (e.key === 'Escape' && nav.classList.contains('is-open')) { setMenu(false); btn.focus(); } });

  /* ---------- CONTACT: copy the email in one click; my local time ---------- */
  const copyBtn = document.querySelector('[data-copy]'), copyStatus = document.querySelector('[data-copy-status]');
  if (copyBtn) {
    const addr = copyBtn.dataset.copy, label = copyBtn.textContent;
    let undo = 0;
    const fallback = () => {
      const ta = document.createElement('textarea');
      ta.value = addr; ta.setAttribute('readonly', ''); ta.style.cssText = 'position:fixed;opacity:0;top:0;left:0';
      document.body.appendChild(ta); ta.select();
      let ok = false;
      try { ok = document.execCommand('copy'); } catch { ok = false; }
      ta.remove();
      return ok;
    };
    const say = text => {
      if (copyBtn._fx) copyBtn._fx.finish();
      copyBtn.textContent = text;
      if (copyStatus) copyStatus.textContent = text;
      clearTimeout(undo);
      undo = setTimeout(() => { copyBtn.textContent = label; if (copyStatus) copyStatus.textContent = ''; }, 2200);
    };
    copyBtn.hidden = false;
    copyBtn.addEventListener('click', async () => {
      if (document.documentElement.classList.contains('is-editing')) return;
      let ok = false;
      try { await navigator.clipboard.writeText(addr); ok = true; } catch { ok = fallback(); }
      // if copying is blocked, show the address so it can be typed or selected
      say(ok ? 'Copied!' : addr);
    });
  }

  const clock = document.querySelector('.contact__time');
  if (clock && window.Intl) {
    let fmt;
    try { fmt = new Intl.DateTimeFormat('en-US', { timeZone: 'Asia/Manila', hour: 'numeric', minute: '2-digit', hour12: true }); } catch { fmt = null; }
    if (fmt) {
      const tick = () => {
        const now = new Date(), h = (now.getUTCHours() + 8) % 24;
        const note = h < 7 ? 'probably asleep, I reply in the morning' : h < 23 ? 'usually awake' : 'winding down for the night';
        clock.innerHTML = `My time now: <b>${fmt.format(now)}</b> (${note})`;
      };
      tick();
      clock.hidden = false;
      setInterval(() => { if (!document.hidden) tick(); }, 30000);
    }
  }
})();
