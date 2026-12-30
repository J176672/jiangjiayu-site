/* 个人主页 · 前端 */
(function () {
  'use strict';
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => Array.prototype.slice.call((r || document).querySelectorAll(s));
  const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  /* =========================================================
     一、首屏：从上方倾泻而下的光流（丝线 + 粒子 + 尘埃）
     ========================================================= */
  const cvs = $('#sky');
  const ctx = cvs ? cvs.getContext('2d') : null;
  let W = 0, H = 0, DPR = 1, raf = 0, t0 = performance.now();
  let groups = [], dust = [], motes = [];
  let dimK = 1;
  let mX = 0, mY = 0, cx = 0, cy = 0;

  function rnd(a, b) { return a + Math.random() * (b - a); }

  /* 流束骨架：二次贝塞尔，从画面上方偏右倾泻到下方偏左，末段自然散开 */
  let P0 = { x: 0, y: 0 }, P1 = { x: 0, y: 0 }, P2 = { x: 0, y: 0 };
  function bone() {
    P0 = { x: W * 0.52, y: -H * 0.18 };
    P1 = { x: W * 0.70, y: H * 0.36 };
    P2 = { x: W * 0.345, y: H * 1.04 };
  }
  function ptAt(s) {
    const u = 1 - s;
    return {
      x: u * u * P0.x + 2 * u * s * P1.x + s * s * P2.x,
      y: u * u * P0.y + 2 * u * s * P1.y + s * s * P2.y
    };
  }
  function tanAt(s) {
    const u = 1 - s;
    const dx = 2 * u * (P1.x - P0.x) + 2 * s * (P2.x - P1.x);
    const dy = 2 * u * (P1.y - P0.y) + 2 * s * (P2.y - P1.y);
    const L = Math.hypot(dx, dy) || 1;
    return { x: dx / L, y: dy / L };
  }
  function spread(s) {
    const k = W < 760 ? 0.46 : 1;
    return (7 + 206 * Math.pow(s, 1.72)) * k;
  }

  function resize() {
    if (!cvs || !ctx) return;
    const r = cvs.getBoundingClientRect();
    W = Math.max(1, r.width); H = Math.max(1, r.height);
    DPR = Math.min(window.devicePixelRatio || 1, 1.5);
    cvs.width = Math.round(W * DPR); cvs.height = Math.round(H * DPR);
    ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
    bone();

    const narrow = W < 760;
    dimK = narrow ? 0.62 : 1;
    const NG = narrow ? 62 : 132;
    const NP = narrow ? 16 : 25;
    groups = [];
    for (let g = 0; g < NG; g++) {
      const base = (g / (NG - 1) - 0.5) * 2;
      const pts = [];
      for (let i = 0; i < NP; i++) {
        pts.push({ s: (i + Math.random() * 0.55) / NP, j: rnd(-2.6, 2.6), r: rnd(0.45, 1.7), a: rnd(0.22, 1) });
      }
      groups.push({
        base,
        phase: Math.random() * 6.2832,
        wob: rnd(0.35, 1),
        v: rnd(0.035, 0.075),
        bright: rnd(0.35, 1),
        warm: Math.random() < 0.04,
        pts
      });
    }

    dust = [];
    const nd = Math.round(Math.min(300, (W * H) / 3600));
    for (let i = 0; i < nd; i++) {
      dust.push({ x: Math.random() * W, y: Math.random() * H, r: rnd(0.3, 1.6), a: rnd(0.04, 0.40), vx: rnd(-5, 5), vy: rnd(-11, -2), p: Math.random() * 6.2832 });
    }
    motes = [];
    for (let i = 0; i < (narrow ? 2 : 4); i++) {
      motes.push({ x: rnd(W * 0.2, W * 0.52), y: rnd(H * 0.45, H * 0.94), r: rnd(14, 30), p: Math.random() * 6.2832, f: rnd(0.5, 1.1) });
    }
  }

  function drawFlow(t) {
    ctx.clearRect(0, 0, W, H);
    const narrow = W < 760;

    /* 1. 体积光：沿骨架用极粗描边叠几层，做出流束的“光柱” */
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    ctx.lineCap = 'round';
    const layers = narrow
      ? [[150, 0.012], [66, 0.022], [26, 0.040]]
      : [[260, 0.010], [130, 0.017], [58, 0.030], [22, 0.048]];
    for (let i = 0; i < layers.length; i++) {
      ctx.beginPath();
      ctx.moveTo(P0.x + cx * 0.5, P0.y + cy * 0.5);
      ctx.quadraticCurveTo(P1.x + cx, P1.y + cy, P2.x + cx * 1.3, P2.y + cy * 1.3);
      ctx.strokeStyle = 'rgba(170,202,242,' + layers[i][1] + ')';
      ctx.lineWidth = layers[i][0];
      ctx.stroke();
    }
    ctx.restore();

    /* 2. 丝线：每条丝 = 沿流的一串点，逐点做法线偏移 + 摆动 */
    const pts = [];
    for (let gi = 0; gi < groups.length; gi++) {
      const g = groups[gi];
      for (let i = 0; i < g.pts.length; i++) {
        const p = g.pts[i];
        p.s += g.v / 60;
        if (p.s > 1.004) p.s -= 1.004;
        const s = Math.max(0, Math.min(1, p.s));
        const b = ptAt(s);
        const tg = tanAt(s);
        const wob = Math.sin(s * 5.4 + t * 0.5 + g.phase) * (9 + 74 * s) * g.wob;
        const off = g.base * spread(s) + wob + p.j;
        pts[gi * g.pts.length + i] = {
          x: b.x + (-tg.y) * off + cx * (0.25 + s * 1.2),
          y: b.y + (tg.x) * off + cy * (0.25 + s * 1.2),
          s, g
        };
      }
    }

    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    ctx.lineCap = 'round';
    for (let gi = 0; gi < groups.length; gi++) {
      const g = groups[gi];
      ctx.beginPath();
      let started = false;
      for (let i = 0; i < g.pts.length; i++) {
        const q = pts[gi * g.pts.length + i];
        if (q.s <= 0.001 || q.s >= 0.999) continue;
        if (!started) { ctx.moveTo(q.x, q.y); started = true; } else { ctx.lineTo(q.x, q.y); }
      }
      if (!started) continue;
      const a = (0.038 + 0.072 * g.bright) * dimK;
      ctx.strokeStyle = g.warm ? 'rgba(255,206,150,' + (a * 0.8) + ')' : 'rgba(186,214,250,' + a + ')';
      ctx.lineWidth = 0.5 + g.bright * 0.55;
      ctx.stroke();
    }
    ctx.restore();

    /* 3. 粒子：丝上的亮点，中段最亮，末端散开并变暗 */
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    for (let k = 0; k < pts.length; k++) {
      const q = pts[k];
      if (q.s <= 0.004 || q.s >= 0.985) continue;
      const p = q.g.pts[k % q.g.pts.length];
      const fade = Math.min(1, q.s * 6) * (1 - Math.max(0, q.s - 0.86) / 0.14);
      let a = p.a * q.g.bright * fade * 0.55 * dimK;
      if (a < 0.012) continue;
      if (q.g.warm) {
        a *= 1.15;
        ctx.fillStyle = 'rgba(255,196,132,' + Math.min(a, 0.95).toFixed(3) + ')';
      } else {
        ctx.fillStyle = 'rgba(228,240,255,' + Math.min(a, 0.95).toFixed(3) + ')';
      }
      const rr = p.r * (0.8 + 0.7 * q.s);
      ctx.beginPath();
      ctx.arc(q.x, q.y, rr, 0, 6.2832);
      ctx.fill();
    }
    ctx.restore();

    /* 4. 光斑：流束里偶发的柔和亮团，增加“呼吸” */
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    for (let i = 0; i < motes.length; i++) {
      const m = motes[i];
      const s = 0.55 + 0.3 * Math.sin(t * m.f + m.p);
      const b = ptAt(s);
      const rr = m.r * (1 + 0.22 * Math.sin(t * m.f * 1.7 + m.p));
      const gg = ctx.createRadialGradient(b.x + cx, b.y + cy, 0, b.x + cx, b.y + cy, rr);
      gg.addColorStop(0, 'rgba(214,236,255,' + (0.10 + 0.05 * Math.sin(t * m.f + m.p)).toFixed(3) + ')');
      gg.addColorStop(1, 'rgba(214,236,255,0)');
      ctx.fillStyle = gg;
      ctx.beginPath();
      ctx.arc(b.x + cx, b.y + cy, rr, 0, 6.2832);
      ctx.fill();
    }
    ctx.restore();

    /* 4b. 光流上段的发光核心，让上半部有过曝般的高光 */    const hi = ptAt(0.27);
    const hg = ctx.createRadialGradient(hi.x + cx, hi.y + cy, 0, hi.x + cx, hi.y + cy, W * 0.14);
    hg.addColorStop(0, 'rgba(232,244,255,.085)');
    hg.addColorStop(0.45, 'rgba(205,228,255,.040)');
    hg.addColorStop(1, 'rgba(205,228,255,0)');
    ctx.fillStyle = hg;
    ctx.beginPath();
    ctx.ellipse(hi.x + cx, hi.y + cy, W * 0.14, H * 0.20, 0, 0, 6.2832);
    ctx.fill();

    /* 5. 空气中漂浮的尘埃 */
    ctx.save();
    for (let i = 0; i < dust.length; i++) {
      const d = dust[i];
      d.x += d.vx / 60; d.y += d.vy / 60;
      if (d.y < -10) { d.y = H + 8; d.x = Math.random() * W; }
      if (d.x < -10) d.x = W + 8; else if (d.x > W + 10) d.x = -8;
      const tw = 0.55 + 0.45 * Math.sin(t * 0.8 + d.p);
      ctx.fillStyle = 'rgba(206,228,252,' + (d.a * tw).toFixed(3) + ')';
      ctx.beginPath();
      ctx.arc(d.x + cx * 0.6, d.y + cy * 0.6, d.r, 0, 6.2832);
      ctx.fill();
    }
    ctx.restore();

    /* 6. 底部地面的一线反射 */
    const gy = H * 0.985;
    const gGrad = ctx.createRadialGradient(W * 0.34 + cx, gy, 0, W * 0.34 + cx, gy, W * 0.36);
    gGrad.addColorStop(0, 'rgba(150,190,235,.055)');
    gGrad.addColorStop(1, 'rgba(150,190,235,0)');
    ctx.fillStyle = gGrad;
    ctx.beginPath();
    ctx.ellipse(W * 0.34 + cx, gy, W * 0.36, H * 0.045, 0, 0, 6.2832);
    ctx.fill();
    /* 7. 顶部渐隐：光流从画面上方“长”出来，而不是贴边被切断 */
    const tvg = ctx.createLinearGradient(0, 0, 0, H * 0.17);
    tvg.addColorStop(0, 'rgba(3,6,11,.97)');
    tvg.addColorStop(0.50, 'rgba(3,6,11,.46)');
    tvg.addColorStop(1, 'rgba(3,6,11,0)');
    ctx.fillStyle = tvg;
    ctx.fillRect(0, 0, W, H * 0.17);

    /* 8. 末端雾团：光流散开后落到底部 */
    const e = ptAt(0.99);
    const mist = ctx.createRadialGradient(e.x + cx, e.y + cy, 0, e.x + cx, e.y + cy, W * 0.24);
    mist.addColorStop(0, 'rgba(152,190,234,.075)');
    mist.addColorStop(1, 'rgba(152,190,234,0)');
    ctx.fillStyle = mist;
    ctx.beginPath();
    ctx.ellipse(e.x + cx, e.y + cy, W * 0.24, H * 0.15, 0, 0, 6.2832);
    ctx.fill();
  }

  function frame(now) {
    const t = (now - t0) / 1000;
    cx += (mX - cx) * 0.05;
    cy += (mY - cy) * 0.05;
    drawFlow(t);
    raf = requestAnimationFrame(frame);
  }

  if (cvs && ctx) {
    resize();
    let rt = 0;
    window.addEventListener('resize', () => { clearTimeout(rt); rt = setTimeout(resize, 160); });
    window.addEventListener('pointermove', (e) => {
      const nx = (e.clientX / window.innerWidth - 0.5) * 2;
      const ny = (e.clientY / window.innerHeight - 0.5) * 2;
      mX = nx * 12; mY = ny * 7;
    }, { passive: true });
    if (reduce) { drawFlow(0); } else { raf = requestAnimationFrame(frame); }
    document.addEventListener('visibilitychange', () => {
      if (document.hidden) cancelAnimationFrame(raf);
      else if (!reduce) { t0 = performance.now() - 1000; raf = requestAnimationFrame(frame); }
    });
  }

/* =========================================================
     二、内容
     ========================================================= */
  let photos = [];
  let projects = [];
  const IMG_BASE = 'photos/';
  const VID_BASE = 'videos/';
  function anyURL(f, kind) {
    const s = String(f || '');
    if (/^https?:\/\//.test(s)) return s;
    return (kind === 'video' ? VID_BASE : IMG_BASE) + s;
  }
  function mediaURL(p) { return anyURL(p && p.f, p && p.type === 'video' ? 'video' : 'image'); }
  const toastEl = $('#toast');
  let toastTimer = 0;
  function toast(msg) {
    if (!toastEl) return;
    toastEl.textContent = msg;
    toastEl.classList.add('on');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => toastEl.classList.remove('on'), 2200);
  }

  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c])); }

  function fillSite(site) {
    const set = (id, v) => { const el = document.getElementById(id); if (el && v != null && v !== '') el.textContent = v; };
    set('siteName', site.name); set('navName', site.name);
    set('siteEn', site.en); set('navEn', site.en);
    set('siteRole', site.role); set('siteTagline', site.tagline);
    set('siteLoc', site.location); set('metaLoc', site.location);
    set('siteSince', site.since); set('metaSince', site.since);
    set('metaWx', site.wechat); set('wxTxt', site.wechat);
    set('siteFooter', site.footer); set('footName', site.name);
    set('metaSign', site.signature);
    const mail = site.email || '';
    const mt = document.getElementById('mailTxt'); if (mt) mt.textContent = mail;
    const mm = document.getElementById('metaMail'); if (mm) { mm.textContent = mail; mm.href = 'mailto:' + mail; }
    document.title = (site.name || '我') + ' · 个人主页';

    const box = $('#aboutTxt');
    if (box) {
      const arr = Array.isArray(site.about) ? site.about : String(site.about || '').split(/\n+/);
      box.innerHTML = arr.filter(Boolean).map(p => '<p>' + esc(p) + '</p>').join('');
    }
  }

  function cardHTML(p, i, a, R) {
    const isV = p.type === 'video';
    const media = isV
      ? `<video src="${esc(mediaURL(p))}" preload="metadata" muted loop playsinline></video><span class="orb-play" aria-hidden="true"><i></i></span>`
      : `<img src="${esc(mediaURL(p))}" width="${p.w || 1000}" height="${p.h || 1250}"
             alt="${esc(p.title || '')}" loading="${i < 6 ? 'eager' : 'lazy'}" decoding="async">`;
    return `
      <figure class="orb${isV ? ' is-vid' : ''}" data-i="${i}" data-a="${(+a).toFixed(3)}" style="--a:${(+a).toFixed(3)}deg;--R:${R}px"
              tabindex="0" role="button" aria-label="${esc(p.title || (isV ? '短片' : '照片'))}">
        <div class="orb-m">
          ${media}
          <span class="orb-no">${String(i + 1).padStart(2, '0')}</span>
        </div>
        <figcaption class="orb-cap"><b>${esc(p.title || '')}</b><em>${esc(p.date || '')}</em></figcaption>
      </figure>`;
  }

  /* 环绕几何：卡片多时围成一圈；只剩两三张时摊成一段弧，别摆成前后重叠 */
  let orbR = 0, orbCW = 0, ry = 0, dragging = null, movedFar = 0, lastTouch = 0;

  function orbSize() {
    const w = window.innerWidth;
    if (w < 420) return Math.min(178, w * 0.46);
    if (w < 760) return Math.min(176, w * 0.30);
    if (w < 1180) return 214;
    return 280;
  }
  function orbGeom(n, cw) {
    if (n >= 5) {
      const gap = window.innerWidth < 760 ? cw * 0.02 : Math.max(32, cw * 0.34);
      return { R: Math.max(cw * 0.95, ((cw + gap) * n) / (2 * Math.PI)), span: 360, turn: true };
    }
    const span = n <= 1 ? 0 : Math.min(150, 30 * (n - 1));
    return { R: Math.max(cw * 1.5, 330), span: span, turn: false };
  }

  function buildGallery() {
    const box = $('#orbitStage');
    if (!box) return;
    if (!photos.length) {
      box.innerHTML = '<p class="gempty">这一类里还没有内容。</p>';
      return;
    }
    const cw = orbSize();
    const n = photos.length;
    const geo = orbGeom(n, cw);
    orbCW = cw; orbR = geo.R;
    box.style.setProperty('--cw', cw + 'px');
    box.classList.toggle('flat', !geo.turn);
    box.innerHTML = photos.map((p, i) => {
      const a = geo.turn ? (360 / n) * i : (n === 1 ? 0 : -geo.span / 2 + geo.span * (i / (n - 1)));
      return cardHTML(p, i, a, Math.round(geo.R));
    }).join('');

    $$('.orb', box).forEach(el => {
      el.addEventListener('click', () => { if (movedFar < 9) openLB(+el.dataset.i); });
      el.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); openLB(+el.dataset.i); } });
    });
    paintOrbit(true);
  }

  /* 每帧只做“深浅”：正前方最实最亮，转到侧后方逐渐压暗、虚化 */
  function paintOrbit(force) {
    const stage = $('#orbitStage');
    if (!stage) return;
    if (stage.classList.contains('flat')) {
      stage.style.transform = 'rotateX(-2deg) rotateY(' + (ry * 0.10).toFixed(2) + 'deg)';
      ('.orb', stage).forEach(el => { el.style.opacity = '1'; el.style.filter = 'none'; el._tier = 1; });
      return;
    }
    stage.style.transform = 'translateY(-2%) rotateX(-3.4deg) rotateY(' + ry.toFixed(2) + 'deg)';
    const els = $$('.orb', stage);
    for (let i = 0; i < els.length; i++) {
      const el = els[i];
      let d = ((+el.dataset.a + ry) % 360 + 360) % 360;
      if (d > 180) d -= 360;
      const k = Math.cos(d * Math.PI / 180);
      const f = Math.max(0, (k + 0.86) / 1.86);
      const tier = Math.round(f * 10) / 10;
      if (!force && el._tier === tier) continue;
      el._tier = tier;
      el.style.opacity = (0.30 + 0.70 * Math.pow(tier, 1.05)).toFixed(3);
      el.style.filter = 'brightness(' + (0.52 + 0.50 * tier).toFixed(3) + ') blur(' + ((1 - tier) * 1.8).toFixed(2) + 'px)';
    }
  }

  let orbRaf = 0;
  function orbLoop() {
    if (!dragging && !reduce && Date.now() - lastTouch > 2400) ry += 0.09;
    paintOrbit(false);
    orbRaf = requestAnimationFrame(orbLoop);
  }

  function bindOrbit() {
    const box = $('#orbit');
    if (!box || box._bound) return;
    box._bound = 1;
    const down = (e) => {
      if (e.pointerType === 'mouse' && e.button !== 0) return;
      dragging = { x: e.clientX, moved: 0 };
      movedFar = 0;
      lastTouch = Date.now();
      box.classList.add('grabbing', 'touched');
      try { box.setPointerCapture(e.pointerId); } catch (err) { }
    };
    const move = (e) => {
      if (!dragging) return;
      const dx = e.clientX - dragging.x;
      dragging.x = e.clientX;
      dragging.moved += Math.abs(dx);
      if (dragging.moved > 9) movedFar = dragging.moved;
      ry += dx * 0.26;
      lastTouch = Date.now();
    };
    const up = () => {
      if (!dragging) return;
      dragging = null;
      lastTouch = Date.now();
      box.classList.remove('grabbing');
      setTimeout(() => { movedFar = 0; }, 60);
    };
    box.addEventListener('pointerdown', down);
    box.addEventListener('pointermove', move);
    box.addEventListener('pointerup', up);
    box.addEventListener('pointercancel', up);
    box.addEventListener('pointerleave', up);
    box.addEventListener('wheel', (e) => {
      const horizon = Math.abs(e.deltaX) > Math.abs(e.deltaY);
      if (!horizon && !e.shiftKey) return;      /* 竖向滚轮留给页面滚动 */
      e.preventDefault();
      ry -= (horizon ? e.deltaX : e.deltaY) * 0.14;
      lastTouch = Date.now();
      box.classList.add('touched');
    }, { passive: false });
    box.addEventListener('keydown', (e) => {
      if (e.key === 'ArrowLeft') { ry -= 18; lastTouch = Date.now(); }
      else if (e.key === 'ArrowRight') { ry += 18; lastTouch = Date.now(); }
    });

    let rt = 0;
    window.addEventListener('resize', () => {
      clearTimeout(rt);
      rt = setTimeout(() => { buildGallery(); }, 200);
    });
    if (!reduce) orbRaf = requestAnimationFrame(orbLoop);
  }

  function renderGallery(list, list2) {
    allPhotos = list || [];
    cats = Array.isArray(list2) ? list2 : [];
    applyFilter();
  }

  /* 分类筛选：全部 / 照片 / 视频 / 自定义分类 */
  let allPhotos = [];
  let cats = [];
  let filter = { type: 'all', cat: '' };
  function catOf(p) { return String((p && p.cat) || '').trim(); }

  function catList() {
    const seen = {}, out = [];
    cats.forEach(c => { const v = String(c || '').trim(); if (v && !seen[v]) { seen[v] = 1; out.push(v); } });
    /* 兜底：照片上写着、但分类表里没有的，也让它能点 */
    allPhotos.forEach(p => { const v = catOf(p); if (v && !seen[v]) { seen[v] = 1; out.push(v); } });
    return out;
  }

  function renderCatBar() {
    const box = $('#gCats'); if (!box) return;
    const list = catList();
    const nAll = allPhotos.length, nVid = allPhotos.filter(p => p.type === 'video').length, nImg = nAll - nVid;
    const chip = (type, cat, label, n, on) =>
      '<button class="gcat' + (on ? ' on' : '') + '" data-type="' + type + '" data-cat="' + esc(cat) + '">'
      + esc(label) + '<i class="n">' + n + '</i></button>';
    const parts = [chip('all', '', '全部', nAll, filter.type === 'all' && !filter.cat)];
    if (nImg) parts.push(chip('image', '', '照片', nImg, filter.type === 'image' && !filter.cat));
    if (nVid) parts.push(chip('video', '', '视频', nVid, filter.type === 'video' && !filter.cat));
    list.forEach(c => {
      const n = allPhotos.filter(p => catOf(p) === c).length;
      if (n) parts.push(chip('cat', c, c, n, filter.cat === c));
    });
    box.innerHTML = parts.join('');
    box.hidden = parts.length <= 1;
    $$('.gcat', box).forEach(b => b.addEventListener('click', () => {
      const t = b.dataset.type;
      filter = t === 'cat' ? { type: 'all', cat: b.dataset.cat } : { type: t, cat: '' };
      applyFilter();
    }));
  }

  function applyFilter() {
    let list = allPhotos;
    if (filter.type === 'image') list = list.filter(p => p.type !== 'video');
    else if (filter.type === 'video') list = list.filter(p => p.type === 'video');
    if (filter.cat) list = list.filter(p => catOf(p) === filter.cat);
    photos = list;
    const cnt = $('#gCount'); if (cnt) cnt.textContent = photos.length;
    buildGallery();
    renderCatBar();
  }

  function layoutMasonry() { paintOrbit(true); }


  function safeLink(u) {
    const s = String(u || '').trim();
    return /^(https?:\/\/|mailto:)/i.test(s) ? s : '';
  }

  /* ---------- 项目（导航二级菜单 + 页面卡片） ---------- */
  function renderProjects(list) {
    projects = list || [];
    const sub = $('#navSub');
    if (sub) {
      sub.innerHTML = projects.length
        ? '<a href="#projects" class="all">全部项目</a>' + projects.map(p => `<a href="#proj-${esc(p.id)}">${esc(p.name || '未命名')}</a>`).join('')
        : '';
      const drop = $('#navDrop');
      if (drop) drop.classList.toggle('no-sub', !projects.length);
    }
    const box = $('#plist');
    if (!box) return;
    if (!projects.length) { box.innerHTML = '<p class="pnone">还没有项目。</p>'; return; }
    box.innerHTML = projects.map((p, i) => {
      const cover = p.cover ? `<img src="${esc(anyURL(p.cover, 'image'))}" alt="${esc(p.name || '')}" loading="lazy" decoding="async">` : '';
      const vid = p.video ? `<video src="${esc(anyURL(p.video, 'video'))}" controls playsinline preload="metadata"></video>` : '';
      const media = vid || cover || '<div class="pblank"><span>PROJECT ' + String(i + 1).padStart(2, '0') + '</span></div>';
      const link = safeLink(p.link);
      return `<article class="pcard rv" id="proj-${esc(p.id)}">
        <div class="pmedia${vid ? ' has-vid' : ''}">${media}</div>
        <div class="ptxt">
          <div class="phead"><h3>${esc(p.name || '未命名项目')}</h3>${p.date ? '<time>' + esc(p.date) + '</time>' : ''}</div>
          ${p.desc ? '<p>' + esc(p.desc).replace(/\n/g, '<br>') + '</p>' : ''}
          ${link ? '<a class="plink" href="' + esc(link) + '" target="_blank" rel="noopener noreferrer">打开 ↗</a>' : ''}
        </div>
      </article>`;
    }).join('');
    if (sub) $$('a', sub).forEach(a => a.addEventListener('click', () => {
      const n = $('#nav'); if (n) n.classList.remove('open');
    }));
    observeRv();
  }

  function renderNotes(list) {
    const box = $('#timeline');
    if (!box) return;
    if (!list || !list.length) { box.innerHTML = '<p style="color:var(--mute);font-size:13px">还没有写。</p>'; return; }
    box.innerHTML = list.map(n => `
      <article class="tl-item rv">
        <div class="tl-date">${esc(n.date || '')}</div>
        <div class="tl-body">
          ${n.title ? '<h3>' + esc(n.title) + '</h3>' : ''}
          <p>${esc(n.text || '').replace(/\n/g, '<br>')}</p>
        </div>
      </article>`).join('');
    observeRv();
  }

  /* =========================================================
     三、灯箱
     ========================================================= */
  const lb = $('#lb'), lbImg = $('#lbImg'), lbVid = $('#lbVid');
  let cur = 0;
  function openLB(i) {
    if (!photos[i]) return;
    cur = i;
    paintLB();
    lb.hidden = false;
    requestAnimationFrame(() => lb.classList.add('on'));
    document.body.style.overflow = 'hidden';
  }
  function paintLB() {
    const p = photos[cur]; if (!p) return;
    const isV = p.type === 'video';
    if (isV) {
      lbImg.hidden = true; lbImg.removeAttribute('src');
      lbVid.hidden = false;
      if (lbVid.getAttribute('src') !== mediaURL(p)) lbVid.src = mediaURL(p);
      /* 先静音自动播（浏览器策略只放静音自动播放），播放器上的音量键可以随时打开声音 */
      lbVid.muted = true;
      const pr = lbVid.play();
      if (pr && pr.catch) pr.catch(() => { });
    } else {
      try { lbVid.pause(); } catch (e) { }
      lbVid.hidden = true; lbVid.removeAttribute('src');
      lbImg.hidden = false; lbImg.src = mediaURL(p);
    }
    lbImg.alt = p.title || '';
    $('#lbTitle').textContent = p.title || (isV ? '短片' : '');
    const bits = [];
    if (p.note) bits.push(p.note);
    if (catOf(p)) bits.push(catOf(p));
    $('#lbNote').textContent = bits.length ? bits.join(' · ') : (p.date || '');
    $('#lbIdx').textContent = cur + 1;
    $('#lbTot').textContent = photos.length;
  }
  function closeLB() {
    lb.classList.remove('on');
    document.body.style.overflow = '';
    setTimeout(() => {
      try { lbVid.pause(); } catch (e) { }
      lb.hidden = true;
      lbImg.removeAttribute('src');
      lbVid.removeAttribute('src');
    }, 420);
  }
  function step(d) { cur = (cur + d + photos.length) % photos.length; paintLB(); }

  if (lb) {
    $('#lbClose').addEventListener('click', closeLB);
    $('#lbPrev').addEventListener('click', () => step(-1));
    $('#lbNext').addEventListener('click', () => step(1));
    lb.addEventListener('click', (e) => { if (e.target === lb) closeLB(); });
    document.addEventListener('keydown', (e) => {
      if (lb.hidden) return;
      if (e.key === 'Escape') closeLB();
      else if (e.key === 'ArrowLeft') step(-1);
      else if (e.key === 'ArrowRight') step(1);
    });
    let sx = 0, sy = 0;
    lb.addEventListener('touchstart', (e) => { sx = e.touches[0].clientX; sy = e.touches[0].clientY; }, { passive: true });
    lb.addEventListener('touchend', (e) => {
      const dx = e.changedTouches[0].clientX - sx, dy = e.changedTouches[0].clientY - sy;
      if (Math.abs(dx) > 48 && Math.abs(dx) > Math.abs(dy)) step(dx < 0 ? 1 : -1);
    }, { passive: true });
  }

  /* =========================================================
     四、交互
     ========================================================= */
  const nav = $('#nav');
  const prog = $('#prog i');
  const secs = ['about', 'gallery', 'projects', 'notes', 'contact'];
  function onScroll() {
    const y = window.scrollY || 0;
    if (nav) nav.classList.toggle('solid', y > 60);
    if (prog) {
      const h = document.documentElement.scrollHeight - window.innerHeight;
      prog.style.width = (h > 0 ? Math.min(1, y / h) * 100 : 0) + '%';
    }
    let active = '';
    for (const id of secs) {
      const el = document.getElementById(id);
      if (el && el.getBoundingClientRect().top <= window.innerHeight * 0.42) active = id;
    }
    $$('#navLinks a[data-sec]').forEach(a => a.classList.toggle('on', a.dataset.sec === active));
  }
  window.addEventListener('scroll', onScroll, { passive: true });
  window.addEventListener('resize', onScroll);
  let mzT = 0;
  window.addEventListener('resize', () => { clearTimeout(mzT); mzT = setTimeout(layoutMasonry, 150); });
  window.addEventListener('load', () => setTimeout(layoutMasonry, 120));
  onScroll();

  const burger = $('#burger');
  if (burger && nav) {
    burger.addEventListener('click', () => nav.classList.toggle('open'));
    $$('#navLinks a').forEach(a => a.addEventListener('click', () => nav.classList.remove('open')));
  }

  function observeRv() {
    const els = $$('.rv:not(.on)');
    if (!els.length) return;
    const io = new IntersectionObserver((es) => {
      es.forEach((e) => {
        if (e.isIntersecting) { e.target.classList.add('on'); io.unobserve(e.target); }
      });
    }, { rootMargin: '0px 0px -10% 0px', threshold: 0.08 });
    els.forEach(el => io.observe(el));
  }

  const mailBtn = $('#mailBtn');
  if (mailBtn) {
    mailBtn.addEventListener('click', async () => {
      const txt = $('#mailTxt').textContent.trim();
      try {
        await navigator.clipboard.writeText(txt);
        toast('邮箱已复制');
      } catch (e) {
        const ta = document.createElement('textarea');
        ta.value = txt; ta.style.position = 'fixed'; ta.style.opacity = '0';
        document.body.appendChild(ta); ta.select();
        try { document.execCommand('copy'); toast('邮箱已复制'); } catch (e2) { toast(txt); }
        document.body.removeChild(ta);
      }
    });
  }

  const yr = $('#yr'); if (yr) yr.textContent = new Date().getFullYear();

  /* =========================================================
     三点五、进入封面：把"点一下"做成开场，顺手拿到播放手势
     ========================================================= */
  function initEntry(site, m) {
    const box = document.getElementById('entry');
    if (!box) return;
    /* 后台可以关掉封面；12 小时内来过的人不再重复挡一次 */
    if (m && m.entry === false) return;
    let seen = 0;
    try { seen = Number(localStorage.getItem('entry_ts') || 0) || 0; } catch (e) { }
    if (seen && Date.now() - seen < 12 * 3600 * 1000) return;

    const tEl = document.getElementById('entryT');
    const sEl = document.getElementById('entryS');
    if (tEl && site.name) tEl.textContent = site.name;
    if (sEl) sEl.textContent = site.tagline || (site.location ? site.location + ' · 海边' : '几张照片，一些零碎的想法');

    box.hidden = false;
    document.body.classList.add('entry-on');

    function go() {
      if (box.classList.contains('out')) return;
      try { localStorage.setItem('entry_ts', String(Date.now())); } catch (e) { }
      box.classList.add('out');
      document.body.classList.remove('entry-on');
      /* 这里仍是同一次用户手势，play() 才会被放行 */
      if (typeof window.__bgmStart === 'function') window.__bgmStart();
      setTimeout(function () { box.hidden = true; }, 1000);
    }
    document.getElementById('entryB').addEventListener('click', go);
    window.addEventListener('keydown', function (e) {
      if (box.hidden || box.classList.contains('out')) return;
      if (e.key === 'Enter' || e.key === ' ' || e.key === 'Escape') { e.preventDefault(); go(); }
    });
  }

  /* =========================================================
     四、背景音乐：打开就自动放，随时能关
     ========================================================= */
  function initBgm(m) {
    if (!m || !m.f) return;
    /* 相对路径：本机 /media/xxx 与公网 media/xxx 都能取到同一个文件 */
    const src = /^https?:\/\//.test(m.f) ? m.f : ('media/' + m.f);
    const vol = Math.max(0, Math.min(100, Number(m.vol) || 40)) / 100;
    let off = false;
    try { off = localStorage.getItem('bgm_off') === '1'; } catch (e) { }

    const audio = new Audio();
    audio.src = src;
    audio.loop = true;
    audio.preload = 'auto';
    audio.volume = 0;
    audio.style.display = 'none';
    document.body.appendChild(audio);

    const box = document.createElement('div');
    box.className = 'bgm' + (off ? ' wait' : '');
    box.innerHTML = '<button class="bgm-main" type="button">'
      + '<i class="bgm-i" aria-hidden="true"><span></span><span></span><span></span></i>'
      + '<span class="bgm-t">' + esc(m.title || '背景音乐') + '</span>'
      + '<span class="bgm-note" aria-live="polite"></span>'
      + '</button><button class="bgm-x" type="button" title="关掉音乐" aria-label="关掉音乐">×</button>';
    /* 放进导航条里（面包屑右侧），而不是浮在页面右下角 */
    const navEl = document.getElementById('nav');
    const burgerEl = document.getElementById('burger');
    if (navEl) navEl.insertBefore(box, burgerEl || null); else document.body.appendChild(box);

    const main = box.querySelector('.bgm-main');
    let playing = false, fadeTimer = 0;

    function fadeTo(target, ms) {
      clearInterval(fadeTimer);
      const from = audio.volume, steps = Math.max(1, Math.round(ms / 40));
      let i = 0;
      fadeTimer = setInterval(() => {
        i++;
        audio.volume = Math.max(0, Math.min(1, from + (target - from) * (i / steps)));
        if (i >= steps) clearInterval(fadeTimer);
      }, 40);
    }
    function paint() {
      box.classList.toggle('on', playing);
      main.title = playing ? '暂停' : '播放';
    }
    function play() {
      audio.play().then(() => {
        playing = true; paint();
        if (audio.muted) {
          /* 浏览器只允许静音自动播放：先放着，等用户碰一下页面就有声 */
          box.classList.add('muted');
        } else {
          box.classList.remove('wait');
          fadeTo(vol, 2400);
        }
      }).catch(() => {
        if (!audio.muted) {
          /* 有声自动播放被拦 → 退一步先静音播，保证"打开就在放" */
          audio.muted = true;
          play();
        } else {
          box.classList.add('wait');
          paint();
        }
      });
    }
    function pause() { audio.pause(); playing = false; paint(); }

    /* 用户任何一次交互：把声音放出来（浏览器只认用户手势） */
    function unlock() {
      if (!playing || box.classList.contains('off')) return;
      if (audio.muted) {
        audio.muted = false;
        audio.volume = 0;
        fadeTo(vol, 1400);
      }
      box.classList.remove('wait', 'muted');
    }
    ['pointerdown', 'keydown', 'touchstart', 'wheel', 'scroll'].forEach(ev => {
      window.addEventListener(ev, unlock, { passive: true });
    });

    main.addEventListener('click', () => {
      if (playing) return pause();
      try { localStorage.removeItem('bgm_off'); } catch (e) { }
      box.classList.remove('off');
      /* 用户亲手点＝一次手势，直接把声音放出来 */
      audio.muted = false;
      audio.volume = 0;
      play();
    });
    box.querySelector('.bgm-x').addEventListener('click', (e) => {
      e.stopPropagation();
      pause();
      try { localStorage.setItem('bgm_off', '1'); } catch (e2) { }
      box.classList.add('off');
    });

    if (m.on !== false && !off) {
      /* 有进入封面时，别急着自动播——等封面上那一次真实点击，一次就够 */
      if (document.body.classList.contains('entry-on')) {
        box.classList.add('wait');
        window.__bgmStart = function () {
          try { localStorage.removeItem('bgm_off'); } catch (e) { }
          box.classList.remove('off', 'wait', 'muted');
          audio.muted = false;
          audio.volume = 0;
          play();
        };
        return;
      }
      play();
      /* 被拦时：用户第一次碰页面就补一次播放尝试 */
      ['pointerdown', 'keydown', 'touchstart'].forEach(ev => {
        document.addEventListener(ev, function once() {
          if (!playing) play();
          document.removeEventListener(ev, once);
        }, { passive: true });
      });
    }
  }

  /* =========================================================
     五、加载数据
     ========================================================= */
  /* 先问接口；接口不可用（公网函数缺失/报错）就退回静态 site.json，
     保证页面至少能显示内容，而不是停在"正在铺开夜色…" */
  function readData() {
    return fetch('site.json')
      .then(function (r) { return r.ok ? r.json() : Promise.reject(new Error('api ' + r.status)); })
      .catch(function () {
        return fetch('site.json', { cache: 'no-store' })
          .then(function (r) { return r.ok ? r.json() : null; })
          .catch(function () { return null; });
      });
  }

  readData()
    .then((d) => {
      if (!d) throw new Error('没有拿到内容');
      fillSite(d.site || {});
      initEntry(d.site || {}, (d.site && d.site.music) || null);
      initBgm((d.site && d.site.music) || null);
      bindOrbit();
      renderGallery(d.photos || [], d.cats || []);
      renderProjects(d.projects || []);
      renderNotes(d.notes || []);
      observeRv();
      const ld = $('#loading');
      if (ld) { ld.classList.add('out'); setTimeout(() => ld.remove(), 900); }
    })
    .catch((err) => {
      console.error(err);
      const ld = $('#loading');
      if (ld) ld.innerHTML = '<em>内容没加载出来，刷新试试</em>';
    });

  // 首屏锚点
  if (location.hash) {
    const el = document.querySelector(location.hash);
    if (el) setTimeout(() => el.scrollIntoView({ behavior: reduce ? 'auto' : 'smooth' }), 260);
  }
})();




