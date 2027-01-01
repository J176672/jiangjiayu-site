/* 个人主页 · 前端 */
(function () {
  'use strict';
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => Array.prototype.slice.call((r || document).querySelectorAll(s));
  const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  /* =========================================================
     一、首屏夜空 / 海面
     ========================================================= */
  const cvs = $('#sky');
  const ctx = cvs.getContext('2d');
  let W = 0, H = 0, DPR = 1, hz = 0, mX = 0, mY = 0, mR = 0;
  let stars = [], gSky = null, gSea = null;
  let tx = 0, ty = 0, cx = 0, cy = 0, t0 = performance.now();
  let meteor = null, nextMeteor = 4 + Math.random() * 6;

  function rnd(a, b) { return a + Math.random() * (b - a); }

  function resize() {
    const r = cvs.getBoundingClientRect();
    W = Math.max(1, r.width); H = Math.max(1, r.height);
    DPR = Math.min(window.devicePixelRatio || 1, 2);
    cvs.width = Math.round(W * DPR); cvs.height = Math.round(H * DPR);
    ctx.setTransform(DPR, 0, 0, DPR, 0, 0);

    const narrow = W < 760;
    hz = H * (narrow ? 0.56 : 0.585);
    mX = W * (narrow ? 0.66 : 0.705);
    mY = H * (narrow ? 0.15 : 0.235);
    mR = Math.max(16, Math.min(H * (narrow ? 0.040 : 0.050), narrow ? 30 : 46));

    stars = [];
    const n = Math.round(Math.min(230, (W * H) / 5200));
    for (let i = 0; i < n; i++) {
      const y = Math.pow(Math.random(), 1.25) * (hz - 20);
      stars.push({
        x: Math.random() * W, y: y,
        r: rnd(0.35, 1.35), a: rnd(0.14, 0.9),
        s: rnd(0.4, 1.7), p: Math.random() * 6.28,
        big: Math.random() > 0.962
      });
    }

    gSky = ctx.createLinearGradient(0, 0, 0, hz);
    gSky.addColorStop(0, '#02060b');
    gSky.addColorStop(0.45, '#04101d');
    gSky.addColorStop(0.8, '#0a2237');
    gSky.addColorStop(1, '#123a56');

    gSea = ctx.createLinearGradient(0, hz, 0, H);
    gSea.addColorStop(0, '#123a56');
    gSea.addColorStop(0.05, '#0f3049');
    gSea.addColorStop(0.30, '#081b2c');
    gSea.addColorStop(1, '#020609');
  }

  function drawSky(t) {
    ctx.fillStyle = gSky;
    ctx.fillRect(0, 0, W, hz + 1);

    // 月亮周围的大气光晕
    const halo = ctx.createRadialGradient(mX, mY, mR * 0.4, mX, mY, Math.max(W, H) * 0.55);
    halo.addColorStop(0, 'rgba(180,212,242,.16)');
    halo.addColorStop(0.22, 'rgba(120,170,215,.07)');
    halo.addColorStop(0.6, 'rgba(40,90,140,.025)');
    halo.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = halo;
    ctx.fillRect(0, 0, W, hz + 1);

    // 星
    for (let i = 0; i < stars.length; i++) {
      const s = stars[i];
      const tw = reduce ? 1 : (0.62 + 0.38 * Math.sin(t * s.s + s.p));
      const a = s.a * tw;
      if (s.big) {
        const g = ctx.createRadialGradient(s.x + cx * 0.4, s.y + cy * 0.4, 0, s.x + cx * 0.4, s.y + cy * 0.4, s.r * 4);
        g.addColorStop(0, 'rgba(226,241,255,' + a * 0.8 + ')');
        g.addColorStop(1, 'rgba(226,241,255,0)');
        ctx.fillStyle = g;
        ctx.beginPath(); ctx.arc(s.x + cx * 0.4, s.y + cy * 0.4, s.r * 4, 0, 6.2832); ctx.fill();
      }
      ctx.fillStyle = 'rgba(226,241,255,' + a + ')';
      ctx.beginPath();
      ctx.arc(s.x + cx * 0.55, s.y + cy * 0.55, s.r, 0, 6.2832);
      ctx.fill();
    }

    // 海平线附近的薄雾（跨越海平线，避免出现硬边）
    const hazeH = H * 0.20;
    const haze = ctx.createLinearGradient(0, hz - hazeH, 0, hz + H * 0.025);
    haze.addColorStop(0, 'rgba(30,70,105,0)');
    haze.addColorStop(0.55, 'rgba(78,126,166,.06)');
    haze.addColorStop(0.9, 'rgba(140,180,215,.12)');
    haze.addColorStop(1, 'rgba(140,180,215,0)');
    ctx.fillStyle = haze;
    ctx.fillRect(0, hz - hazeH, W, hazeH + H * 0.025);

    // 月光落在海平线上的一线亮（横向柔和，两端收拢到透明）
    const t0 = Math.max(0.06, Math.min(0.94, mX / W));
    const eg = ctx.createLinearGradient(0, 0, W, 0);
    eg.addColorStop(Math.max(0, t0 - 0.46), 'rgba(206,228,248,0)');
    eg.addColorStop(Math.max(0, t0 - 0.12), 'rgba(206,228,248,.14)');
    eg.addColorStop(t0, 'rgba(214,234,252,.19)');
    eg.addColorStop(Math.min(1, t0 + 0.14), 'rgba(206,228,248,.12)');
    eg.addColorStop(Math.min(1, t0 + 0.46), 'rgba(206,228,248,0)');
    ctx.fillStyle = eg;
    ctx.fillRect(0, hz - 3, W, 7);

    // 月亮
    const mx = mX + cx, my = mY + cy;
    const glow = ctx.createRadialGradient(mx, my, mR * 0.9, mx, my, mR * 7);
    glow.addColorStop(0, 'rgba(226,240,255,.30)');
    glow.addColorStop(0.35, 'rgba(200,225,250,.10)');
    glow.addColorStop(1, 'rgba(200,225,250,0)');
    ctx.fillStyle = glow;
    ctx.beginPath(); ctx.arc(mx, my, mR * 7, 0, 6.2832); ctx.fill();

    const disc = ctx.createRadialGradient(mx - mR * 0.28, my - mR * 0.3, mR * 0.1, mx, my, mR);
    disc.addColorStop(0, '#ffffff');
    disc.addColorStop(0.78, '#f2f8ff');
    disc.addColorStop(1, '#d8e6f5');
    ctx.fillStyle = disc;
    ctx.beginPath(); ctx.arc(mx, my, mR, 0, 6.2832); ctx.fill();

    // 月面细节：极淡、不规则，避免出现卡通式圆斑
    ctx.save();
    ctx.beginPath(); ctx.arc(mx, my, mR * 0.96, 0, 6.2832); ctx.clip();
    const marks = [
      [-0.32, 0.20, 0.26, 0.055], [0.26, -0.30, 0.19, 0.045],
      [0.05, 0.44, 0.15, 0.040], [-0.14, -0.10, 0.12, 0.030],
      [0.42, 0.16, 0.10, 0.030]
    ];
    for (const m of marks) {
      const g2 = ctx.createRadialGradient(mx + m[0] * mR, my + m[1] * mR, 0, mx + m[0] * mR, my + m[1] * mR, m[2] * mR);
      g2.addColorStop(0, 'rgba(158,183,208,' + m[3] + ')');
      g2.addColorStop(1, 'rgba(158,183,208,0)');
      ctx.fillStyle = g2;
      ctx.beginPath(); ctx.arc(mx + m[0] * mR, my + m[1] * mR, m[2] * mR, 0, 6.2832); ctx.fill();
    }
    // 球面收边
    const rim = ctx.createRadialGradient(mx, my, mR * 0.55, mx, my, mR);
    rim.addColorStop(0, 'rgba(110,140,170,0)');
    rim.addColorStop(1, 'rgba(110,140,170,.16)');
    ctx.fillStyle = rim;
    ctx.beginPath(); ctx.arc(mx, my, mR, 0, 6.2832); ctx.fill();
    ctx.restore();

    // 流星
    if (meteor) {
      const m = meteor;
      const g = ctx.createLinearGradient(m.x, m.y, m.x - m.vx * 8, m.y - m.vy * 8);
      g.addColorStop(0, 'rgba(236,246,255,' + m.a + ')');
      g.addColorStop(1, 'rgba(236,246,255,0)');
      ctx.strokeStyle = g; ctx.lineWidth = 1.2;
      ctx.beginPath(); ctx.moveTo(m.x, m.y); ctx.lineTo(m.x - m.vx * 8, m.y - m.vy * 8); ctx.stroke();
    }
  }

  function drawSea(t) {
    ctx.fillStyle = gSea;
    ctx.fillRect(0, hz, W, H - hz);

    // 月光在近岸处的整体提亮
    const shore = ctx.createLinearGradient(0, hz, 0, H);
    shore.addColorStop(0, 'rgba(120,170,210,.10)');
    shore.addColorStop(0.5, 'rgba(40,80,120,.05)');
    shore.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = shore;
    ctx.fillRect(0, hz, W, H - hz);

    // 月光倒影：柔光斑 + 破碎粼光
    const depth = H - hz;
    const mx = mX + cx * 0.8;
    const narrowS = W < 760;
    const dim = narrowS ? 0.30 : 1;
    ctx.save();
    ctx.beginPath(); ctx.rect(0, hz, W, depth); ctx.clip();
    const pool = ctx.createRadialGradient(mx, hz, 0, mx, hz, depth * 0.92);
    pool.addColorStop(0, 'rgba(176,210,240,' + (W < 760 ? 0.20 : 0.30).toFixed(2) + ')');
    pool.addColorStop(0.18, 'rgba(150,190,225,' + (W < 760 ? 0.09 : 0.14).toFixed(2) + ')');
    pool.addColorStop(0.55, 'rgba(120,165,205,' + (0.05 * dim).toFixed(3) + ')');
    pool.addColorStop(1, 'rgba(120,165,205,0)');
    ctx.fillStyle = pool;
    ctx.fillRect(0, hz, W, depth);
    ctx.restore();

    // 近海平线的一道柔光，让倒影与水线连起来
    ctx.save();
    ctx.translate(mx, hz + 1);
    ctx.scale(1, 0.16);
    const arc = ctx.createRadialGradient(0, 0, 0, 0, 0, mR * 4.6);
    arc.addColorStop(0, 'rgba(222,240,255,' + (W < 760 ? 0.22 : 0.34) + ')');
    arc.addColorStop(0.45, 'rgba(200,226,248,.10)');
    arc.addColorStop(1, 'rgba(200,226,248,0)');
    ctx.fillStyle = arc;
    ctx.beginPath(); ctx.arc(0, 0, mR * 4.6, 0, 6.2832); ctx.fill();
    ctx.restore();

    const pr = (a, b) => { const s = Math.sin(a * 127.1 + b * 311.7) * 43758.5453; return s - Math.floor(s); };
    const rows = Math.max(26, Math.round(depth / 5.5));
    for (let i = 0; dim > 0 && i < rows; i++) {
      const p = i / rows;
      const y = hz + Math.pow(p, 1.35) * depth * 0.995;
      const spread = mR * (1.4 + p * 5.8);
      const fade = Math.pow(1 - p, 1.45);
      const k = 2 + Math.round(p * 2);
      for (let j = 0; j < k; j++) {
        const r1 = pr(i, j), r2 = pr(i + 40, j + 7), r3 = pr(i + 91, j + 3);
        const flick = 0.40 + 0.60 * Math.abs(Math.sin(t * (0.7 + r3 * 1.7) + r1 * 6.28 + i * 0.42));
        let a = fade * flick * 0.7 * dim;
        if (r2 > 0.82) a *= 1.7;
        if (a < 0.015) continue;
        const w = (2 + r2 * 16) * (1 + p * 4.6);
        const x = mx + (r1 - 0.5) * 2 * spread * (0.6 + 0.4 * Math.sin(i * 0.7 + t * 0.85));
        if (narrowS && x < W * 0.56) continue;
        ctx.fillStyle = 'rgba(219,238,255,' + Math.min(a, 0.92).toFixed(3) + ')';
        ctx.fillRect(x - w / 2, y, w, 0.9 + p * 1.6);
      }
    }

    // 波浪线
    for (let i = 1; i <= 7; i++) {
      const p = i / 7;
      const y0 = hz + Math.pow(p, 1.5) * depth;
      const amp = 0.7 + p * 2.6;
      const a = 0.045 * (1 - p * 0.5);
      ctx.strokeStyle = 'rgba(196,222,244,' + a + ')';
      ctx.lineWidth = 1;
      ctx.beginPath();
      for (let x = 0; x <= W; x += 8) {
        const y = y0 + Math.sin(x * 0.006 * (1 + p) + t * (0.55 + p * 0.5) + i) * amp
          + Math.sin(x * 0.013 + t * 0.9 + i * 2) * amp * 0.35;
        x === 0 ? ctx.moveTo(x, y) : ctx.lineTo(x, y);
      }
      ctx.stroke();
    }

    // 岸边极淡的浪花
    const foam = ctx.createLinearGradient(0, H - 40, 0, H);
    foam.addColorStop(0, 'rgba(200,225,245,0)');
    foam.addColorStop(1, 'rgba(200,225,245,.05)');
    ctx.fillStyle = foam;
    ctx.fillRect(0, H - 40, W, 40);
  }

  let raf = 0;
  function frame(now) {
    const t = (now - t0) / 1000;
    cx += (tx - cx) * 0.045;
    cy += (ty - cy) * 0.045;

    if (!reduce) {
      if (!meteor && t > nextMeteor) {
        meteor = {
          x: rnd(W * 0.1, W * 0.85), y: rnd(10, hz * 0.5),
          vx: rnd(90, 190), vy: rnd(28, 60), a: 0.85, life: 0
        };
      }
      if (meteor) {
        meteor.life += 1 / 60;
        meteor.x += meteor.vx / 60; meteor.y += meteor.vy / 60;
        meteor.a = Math.max(0, 0.85 * (1 - meteor.life / 1.1));
        if (meteor.life > 1.1) { meteor = null; nextMeteor = t + 6 + Math.random() * 9; }
      }
    }

    ctx.clearRect(0, 0, W, H);
    drawSky(t);
    drawSea(t);
    raf = requestAnimationFrame(frame);
  }

  if (cvs && ctx) {
    resize();
    let rt = 0;
    window.addEventListener('resize', () => { clearTimeout(rt); rt = setTimeout(resize, 160); });
    window.addEventListener('pointermove', (e) => {
      const nx = (e.clientX / window.innerWidth - 0.5) * 2;
      const ny = (e.clientY / window.innerHeight - 0.5) * 2;
      tx = nx * 10; ty = ny * 6;
    }, { passive: true });
    if (reduce) { drawSky(0); drawSea(0); }
    else raf = requestAnimationFrame(frame);

    // 页面不可见时省电
    document.addEventListener('visibilitychange', () => {
      if (document.hidden) { cancelAnimationFrame(raf); }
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
  /* 列表用的缩略图：COS 上的 jpg/png 走图片处理（720 宽 webp），体积约省七成；
     视频、外链、已带查询串的签名地址一律原样返回，别去改人家的 URL */
  function thumbURL(p) {
    const u = anyURL(p && p.f, 'image');
    if (!/^https?:\/\/[^\s]+\.(?:jpe?g|png|webp|bmp)$/i.test(u)) return u;
    if (u.indexOf('cos.ap-guangzhou.myqcloud.com') < 0) return u;
    if (u.indexOf('?') >= 0) return u;
    return u + '?imageView2/2/w/720/format/webp/q/80';
  }
  const toastEl = $('#toast');
  let toastTimer = 0;
  function toast(msg) {
    if (!toastEl) return;
    toastEl.textContent = msg;
    toastEl.classList.add('on');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => toastEl.classList.remove('on'), 2200);
  }
  window.__toast = toast;

  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c])); }

  /* ---------- 首页实时时间 ----------
     读访客自己的系统时钟、按北京时间显示，每秒刷一次；首屏小字和「关于」里的 INFO 共用同一个定时器 */
  function startClock() {
    const fm = new Intl.DateTimeFormat('zh-CN', {
      timeZone: 'Asia/Shanghai', hour12: false,
      hour: '2-digit', minute: '2-digit', second: '2-digit'
    });
    const a = document.getElementById('siteClock');
    const b = document.getElementById('metaClock');
    const tick = () => {
      const t = fm.format(new Date());
      if (a) a.textContent = t;
      if (b) b.textContent = t;
    };
    tick();
    setInterval(tick, 1000);
  }
  startClock();

  function fillSite(site) {
    const set = (id, v) => { const el = document.getElementById(id); if (el && v != null && v !== '') el.textContent = v; };
    set('siteName', site.name); set('navName', site.name);
    set('siteEn', site.en); set('navEn', site.en);
    set('siteRole', site.role); set('siteTagline', site.tagline);
    set('siteLoc', site.location); set('metaLoc', site.location);
    /* since 现在存生日：首屏那串竖字只取年份，元信息显示 2001.05.25；没填全日期就不显示生日这一行 */
    const bd = String(site.since || '');
    const by = (bd.match(/^(\d{4})/) || [])[1] || bd;
    const bmd = bd.match(/^(\d{4})-(\d{2})-(\d{2})$/);
    set('siteSince', by);
    if (bmd) {
      set('metaSince', bmd[1] + '.' + bmd[2] + '.' + bmd[3]);
    } else {
      const row = document.getElementById('metaSince');
      if (row && row.parentElement) row.parentElement.style.display = 'none';
    }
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

  function cardHTML(p, i) {
    const isV = p.type === 'video';
    /* 私密且存在 COS 私有区的对象：先不写死地址，等解锁换到签名再填，否则匿名拿到的只是 403 */
    const needSign = !!(p && p.priv && /^https?:\/\//.test(String(p.f || '')));
    /* 可以直接跳的网址：优先用作者填的外链（p.link），没有才走 COS 签名原图 */
    const direct = /^https?:\/\//.test(String((p && p.link) || '')) ? String(p.link) : '';
    const pf = needSign ? ` data-pf="${esc(p.f)}"` : '';
    const media = isV
      ? `<video class="ph-vid"${needSign ? '' : ` src="${esc(mediaURL(p))}"`}${pf} preload="metadata" muted playsinline></video><span class="play" aria-hidden="true"><i></i></span>`
      : `<img src="${needSign ? PRIV_BLANK : esc(thumbURL(p))}"${pf} width="${p.w || 1000}" height="${p.h || 1250}"
             alt="${esc(p.title || '')}" loading="${i < 5 ? 'eager' : 'lazy'}" decoding="async">`;
    return `
      <figure class="ph${isV ? ' is-vid' : ''}${needSign ? ' wait' : ''}" data-i="${i}" tabindex="0" role="button" aria-label="${esc(p.title || (isV ? '短片' : '照片'))}">
        ${media}
        <span class="no">${String(i + 1).padStart(2, '0')}</span>
        ${needSign ? `<a class="glink" href="${direct ? esc(direct) : '#'}"${direct ? '' : ` data-f="${esc(p.f)}" data-n="${esc(p.title || '')}"`} target="_blank" rel="noopener" title="${direct ? '在新标签页打开对应网址' : '在新标签页打开这张的原图（30 分钟内有效）'}">直链 ↗</a>` : ''}
        <div class="ov"><b>${esc(p.title || '')}</b><em>${esc(p.date || '')}</em></div>
      </figure>`;
  }

  /* 卡片上的「直链」落到一个自己的看图页：COS 这些对象一路带着 attachment 响应头，
     直接开签名地址会变成下载；先过一层看图页，就能在浏览器里原样看图/看视频，也顺带显示当前时间 */
  function viewURL(u, name) {
    var q = 'v.html?u=' + encodeURIComponent(u);
    if (name) q += '&n=' + encodeURIComponent(name);
    return q;
  }

  /* 把带 data-pf 的私密媒体换成签名直链 */
  let privTimeoutOnce = 0;
  function hydratePriv(root) {
    if (!root) return;
    /* 卡片上的直链先把地址签好，点下去就是浏览器自己的跳转，不经过任何异步等待 */
    Array.prototype.forEach.call(root.querySelectorAll('.glink[data-f]'), function (a) {
      var f = a.getAttribute('data-f');
      privLinkOne(f).then(function (u) { if (u) a.setAttribute('href', viewURL(u, a.getAttribute('data-n') || '')); });
    });
    Array.prototype.forEach.call(root.querySelectorAll('[data-pf]'), function (el) {
      var f = el.getAttribute('data-pf');
      privSignOne(f).then(function (u) {
        if (!u) {
          el.removeAttribute('data-pf');
          /* 凭证过期或被拒：清掉解锁状态，让用户重新输一次，别留一片空白 */
          if (privTokGet() && !privTimeoutOnce) {
            privTimeoutOnce = 1;
            privSet(false);
            toast('私密相册已超时，重新输入密码');
            privOpen();
            setTimeout(function () { privTimeoutOnce = 0; }, 4000);
          }
          return;
        }
        el.setAttribute('src', u);
        if (el.tagName === 'VIDEO') { try { el.load(); } catch (e) { } }
        el.removeAttribute('data-pf');
        var ph = el.closest('.ph'); if (ph) { ph.classList.remove('wait'); ph.classList.add('ready'); }
      });
    });
  }

  /* 视频在瀑布流里按 16:9 估算高度，避免排出来一列特别长 */
  function aspect(p) {
    if (p.type === 'video') return (p.h || 560) / (p.w || 1000);
    return (p.h || 1250) / (p.w || 1000);
  }

  /* 相册排法：等高「整行铺满」（justified）——每行高度统一、宽度按原图比例分，
     画面不裁切，照片再多也只是几行，不再一条长龙往下滑 */
  let mzKey = '';
  let lastBuildW = 0, settleT = 0;
  /* 首屏的布局宽度有时会在数据到达后才定下来：排完 350ms 再量一次容器，
     宽度和刚才用的不一样就按新的再排一遍，避免行宽停留在旧值上撑出横向滚动 */
  function scheduleSettle() {
    clearTimeout(settleT);
    settleT = setTimeout(function () {
      const el = $('#masonry');
      const w = el ? Math.round(el.clientWidth || 0) : 0;
      if (w && Math.abs(w - lastBuildW) > 1) buildGallery();
    }, 350);
  }
  function buildGallery() {
    const box = $('#masonry');
    if (!box) return;
    if (!photos.length) {
      box.className = 'masonry';
      box.innerHTML = '<p class="gempty">' + (filter.type === 'priv'
        ? '私密相册还是空的：后台上传照片时勾上「私密」，就会放到这里。'
        : '这一类里还没有内容。') + '</p>';
      mzKey = '';
      return;
    }
    const W = box.clientWidth || 900;
    lastBuildW = Math.round(W);
    const vw = window.innerWidth;
    const G = vw < 620 ? 10 : (vw < 1080 ? 13 : 15);
    const target = vw < 620 ? 132 : (vw < 1080 ? 176 : 235);
    mzKey = photos.length + '|' + Math.round(W);
    box.className = 'masonry' + (photos.length === 1 ? ' solo' : '');
    /* 宽/高比：视频按 16:9，其余按真实尺寸 */
    const ratios = photos.map(p => {
      const a = aspect(p);
      return (a > 0.05 && a < 5) ? 1 / a : 0.8;
    });
    /* 分行：先按「铺满整宽」 greedy 切，再处理孤图——
       中间某行只剩 1 张时从上一行借一张过来，避免一行只放一张、右边空一大块 */
    const groups = [];
    /* 一行最多几张：手机上别把 4 张挤成 80px 的小方块，桌面也别一排放到 7 张 */
    const maxN = vw < 620 ? 3 : (vw < 1080 ? 4 : 6);
    let i = 0;
    while (i < photos.length) {
      let sum = 0, n = 0;
      while (i + n < photos.length) {
        sum += ratios[i + n]; n++;
        if (sum * target + G * (n - 1) >= W) break;
        /* 到了张数上限：只有按这个张数排出来的高度还看得过去才截断，
           否则继续多吃一张（避免一排全是超宽图时高度被压成条） */
        if (n >= maxN && (W - G * (n - 1)) / sum >= target * 0.86) break;
        if (n >= maxN + 3) break;
      }
      const g = [];
      for (let k = 0; k < n; k++) g.push(i + k);
      groups.push(g);
      i += n;
    }
    for (let r = 1; r < groups.length; r++) {
      let k = r;
      while (groups[k].length === 1 && groups[k - 1] && groups[k - 1].length >= 2) {
        groups[k].unshift(groups[k - 1].pop());
        k--;
      }
    }
    const rows = groups.map((g, gi) => {
      let s = 0;
      g.forEach(k => { s += ratios[k]; });
      let h = (W - G * (g.length - 1)) / s;
      if (g.length === 1) h = Math.min(h, target * 1.2);   /* 全站只有一张时别拉成一整行 */
      h = Math.max(target * 0.8, Math.min(h, target * 1.25));
      if (gi === groups.length - 1) h = Math.min(h, target * 1.12);  /* 收尾那行别比上面大一圈 */
      const items = g.map(k => ({ i: k, w: Math.round(ratios[k] * h) }));
      /* 兜底：万一量到的容器宽度是旧的（手机首屏布局还没稳住），
         把这一行按现有宽度等比压回去，绝不撑出横向滚动 */
      const gapAll = G * (items.length - 1);
      const sumW = items.reduce((a, o) => a + o.w, 0) + gapAll;
      if (sumW > W + 1 && items.length) {
        const k = (W - gapAll) / (sumW - gapAll);
        items.forEach(o => { o.w = Math.max(24, Math.floor(o.w * k)); });
      }
      return { h: Math.round(h), items };
    });
    box.innerHTML = rows.map(r => '<div class="mz-row" style="height:' + r.h + 'px;gap:' + G + 'px">'
      + r.items.map(o => cardHTML(photos[o.i], o.i)
        .replace('<figure class="ph', '<figure style="width:' + o.w + 'px" class="ph')).join('')
      + '</div>').join('');
    hydratePriv(box);

    const io = new IntersectionObserver((es) => {
      es.forEach((e) => {
        if (e.isIntersecting) {
          const el = e.target;
          const i = +el.dataset.i;
          setTimeout(() => el.classList.add('on'), Math.min(i, 8) * 55);
          io.unobserve(el);
        }
      });
    }, { rootMargin: '0px 0px -8% 0px', threshold: 0.02 });
    $$('.ph', box).forEach(el => {
      io.observe(el);
      el.addEventListener('click', () => openLB(+el.dataset.i));
      el.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); openLB(+el.dataset.i); } });
    });
    /* 私密卡片的「直链」：地址已签好就直接交给浏览器跳转（真链接、不弹占位窗）；还没签回来才异步补 */
    $$('.glink', box).forEach(b => b.addEventListener('click', (e) => {
      e.stopPropagation();
      const href = b.getAttribute('href') || '';
      if (href && href !== '#') return;
      e.preventDefault();
      privOpenLink(b.dataset.f || '', b);
    }));
    scheduleSettle();
  }

  function renderGallery(list, list2) {
    const arr = list || [];
    /* 标了 priv 的照片不进公开列表，只在私密相册里出现。
       现在公开接口（/api/site、/api/live）本身就不带私密条目了，
       私密清单由 /api/priv/list 凭凭证单独拉；这里的兜底是给旧接口/旧缓存用的 */
    allPhotos = arr.filter(p => p && !p.priv);
    const inPub = arr.filter(p => p && p.priv);
    if (!privUnlocked()) privPhotos = inPub;
    else if (!privPhotos.length) privPhotos = inPub;
    cats = Array.isArray(list2) ? list2 : [];
    applyFilter();
  }

  /* 私密清单：凭证在手才拉得到，锁定状态下拉不到也就不占内存 */
  function privLoad() {
    const tk = privTokGet();
    if (!tk) { privPhotos = []; renderCatBar(); return Promise.resolve(false); }
    return fetch('/api/priv/list?token=' + encodeURIComponent(tk), { cache: 'no-store' })
      .then(function (r) { return r.json(); })
      .then(function (d) {
        if (d && d.ok && Array.isArray(d.photos)) {
          privPhotos = d.photos;
          renderCatBar();
          if (filter.type === 'priv') applyFilter();
          return true;
        }
        privPhotos = [];
        if (d && !d.ok && /过期|无效|先输入/.test(String(d.msg || ''))) privSet(false);
        renderCatBar();
        return false;
      })
      .catch(function () { privPhotos = []; renderCatBar(); return false; });
  }

  /* 分类筛选：全部 / 照片 / 视频 / 自定义分类 / 私密 */
  let allPhotos = [];
  let privPhotos = [];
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
    /* 私密相册：一直在，点它先要密码 */
    parts.push(
      '<button class="gcat priv' + (filter.type === 'priv' ? ' on' : '') + '" data-type="priv"'
      + ' title="' + (privUnlocked() ? '私密相册' : '需要密码') + '">'
      + '<i class="lk" aria-hidden="true"></i>私密<i class="n">' + privPhotos.length + '</i></button>'
    );
    if (filter.type === 'priv') parts.push('<button class="gcat lockbtn" data-act="lock" title="退出并重新加锁">锁定</button>');
    box.innerHTML = parts.join('');
    box.hidden = parts.length <= 1;
    $$('.gcat', box).forEach(b => b.addEventListener('click', () => {
      if (b.dataset.act === 'lock') { privLockNow(); return; }
      const t = b.dataset.type;
      if (t === 'priv') {
        if (!privUnlocked()) { privOpen(); return; }
        filter = { type: 'priv', cat: '' };
        applyFilter();
        return;
      }
      filter = t === 'cat' ? { type: 'all', cat: b.dataset.cat } : { type: t, cat: '' };
      applyFilter();
    }));
  }

  function applyFilter() {
    let list = allPhotos;
    if (filter.type === 'priv') list = privPhotos.slice();
    else if (filter.type === 'image') list = list.filter(p => p.type !== 'video');
    else if (filter.type === 'video') list = list.filter(p => p.type === 'video');
    if (filter.cat) list = list.filter(p => catOf(p) === filter.cat);
    photos = list;
    const cnt = $('#gCount'); if (cnt) cnt.textContent = photos.length;
    buildGallery();
    renderCatBar();
  }

  function layoutMasonry() {
    /* 行高按容器宽算，窗口一变就重排（去抖在 resize 里） */
    if (photos.length) buildGallery();
  }

  /* ---------- 私密相册：密码换凭证，凭证换签名直链 ----------
     密码与派生值都不在源码里：校验交给服务端，前端只拿一个 10 分钟的临时凭证。
     COS 上私密对象是私有读，没有签名的人拿到路径也只是 403。 */
  var PRIV_BLANK = 'data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7';
  var privBusy = false;
  var privSignCache = {};

  function privTokGet() { try { return sessionStorage.getItem('jj_privtok') || ''; } catch (e) { return ''; } }
  function privTokSet(v) { try { v ? sessionStorage.setItem('jj_privtok', v) : sessionStorage.removeItem('jj_privtok'); } catch (e) { } }
  function privUnlocked() { return !!privTokGet(); }
  function privSet(on) { if (!on) { privTokSet(''); privSignCache = {}; privLinkCache = {}; } }

  function privSignOne(f) {
    var tk = privTokGet();
    if (!tk) return Promise.resolve('');
    var now = Date.now();
    var c = privSignCache[f];
    if (c && c.exp > now + 60000) return Promise.resolve(c.url);
    return fetch('/api/priv/sign?token=' + encodeURIComponent(tk) + '&f=' + encodeURIComponent(f))
      .then(function (r) { return r.json(); })
      .then(function (d) {
        if (!d || !d.ok) return '';
        privSignCache[f] = { url: d.url, exp: now + (d.ttl || 600) * 1000 };
        return d.url;
      })
      .catch(function () { return ''; });
  }

  /* 直链：有效期给长一点（30 分钟），够发给别人当下看，又不会长期挂着 */
  var privLinkCache = {};
  function privLinkOne(f) {
    var tk = privTokGet();
    if (!tk) return Promise.resolve('');
    var now = Date.now(), c = privLinkCache[f];
    if (c && c.exp > now + 30000) return Promise.resolve(c.url);
    return fetch('/api/priv/sign?token=' + encodeURIComponent(tk) + '&ttl=1800&f=' + encodeURIComponent(f))
      .then(function (r) { return r.json(); })
      .then(function (d) {
        if (!d || !d.ok || !d.url) return '';
        privLinkCache[f] = { url: d.url, exp: now + (d.ttl || 1800) * 1000 };
        return d.url;
      })
      .catch(function () { return ''; });
  }

  /* 兜底：地址还没签回来就被点了，才临时开一个窗口，取到之后立刻换成看图页（不复制、不留空白页） */
  function privOpenLink(f, el) {
    var w = null;
    try { w = window.open('', '_blank'); } catch (e) { w = null; }
    var name = el ? (el.getAttribute('data-n') || '') : '';
    privLinkOne(f).then(function (u) {
      if (!u) {
        if (w) { try { w.close(); } catch (e) { } }
        toast('直链取不到，重新输入一次密码再试');
        privSet(false);
        return;
      }
      var t = viewURL(u, name);
      if (el) el.setAttribute('href', t);
      if (w && !w.closed) { try { w.location.replace(t); return; } catch (e) { } }
      var a = document.createElement('a');
      a.href = t; a.target = '_blank'; a.rel = 'noopener';
      a.style.cssText = 'position:fixed;left:-9999px;top:0';
      document.body.appendChild(a);
      try { a.click(); } catch (e) { }
      setTimeout(function () { if (a.parentNode) a.parentNode.removeChild(a); }, 500);
    });
  }

  function privBox() {
    var m = $('#privMask');
    if (m) return m;
    m = document.createElement('div');
    m.id = 'privMask';
    m.className = 'priv-mask';
    m.hidden = true;
    m.innerHTML = '<div class="priv-card" role="dialog" aria-modal="true" aria-labelledby="privTitle">'
      + '<button class="priv-x" type="button" aria-label="关闭">&times;</button>'
      + '<p class="priv-kicker">PRIVATE ALBUM</p>'
      + '<h3 id="privTitle">私密相册</h3>'
      + '<input id="privPwd" class="priv-input" type="password" inputmode="numeric" autocomplete="off" placeholder="输入密码">'
      + '<p class="priv-err" id="privErr" hidden></p>'
      + '<button class="priv-go" id="privGo" type="button">进入</button>'
      + '</div>';
    document.body.appendChild(m);
    m.addEventListener('click', function (e) { if (e.target === m) privClose(); });
    $('.priv-x', m).addEventListener('click', privClose);
    $('#privGo', m).addEventListener('click', privSubmit);
    $('#privPwd', m).addEventListener('keydown', function (e) {
      if (e.key === 'Enter') { e.preventDefault(); privSubmit(); }
    });
    return m;
  }

  function privShowErr(msg) {
    var e = $('#privErr');
    if (!e) return;
    e.textContent = msg || '';
    e.hidden = !msg;
  }

  function privOpen() {
    var m = privBox();
    privShowErr('');
    var inp = $('#privPwd');
    if (inp) inp.value = '';
    var btn = $('#privGo');
    if (btn) { btn.disabled = false; btn.textContent = '进入'; }
    m.hidden = false;
    requestAnimationFrame(function () {
      m.classList.add('on');
      setTimeout(function () { var i = $('#privPwd'); if (i) i.focus(); }, 80);
    });
  }

  function privClose() {
    var m = $('#privMask');
    if (!m) return;
    m.classList.remove('on');
    setTimeout(function () { m.hidden = true; }, 200);
  }

  function privSubmit() {
    if (privBusy) return;
    var inp = $('#privPwd'), btn = $('#privGo');
    var v = String((inp && inp.value) || '').trim();
    if (!v) { privShowErr('请输入密码'); return; }
    privBusy = true;
    if (btn) { btn.disabled = true; btn.textContent = '校验中…'; }
    privShowErr('');
    var done = function () { privBusy = false; if (btn) { btn.disabled = false; btn.textContent = '进入'; } };
    fetch('/api/priv/unlock', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ pwd: v })
    }).then(function (r) {
      return r.json().then(function (d) { return { status: r.status, d: d }; }, function () { return { status: r.status, d: null }; });
    }).then(function (x) {
      done();
      if (x.d && x.d.ok && x.d.token) {
        privTokSet(x.d.token);
        privClose();
        filter = { type: 'priv', cat: '' };
        privPhotos = [];
        renderCatBar();
        /* 拉清单要一个来回，拉回来再铺图（privLoad 内部会重排）；失败就按空相册提示 */
        privLoad().then(function (ok) { if (!ok) applyFilter(); });
        var g = $('#gallery');
        if (g) g.scrollIntoView({ behavior: reduce ? 'auto' : 'smooth', block: 'start' });
      } else {
        privShowErr((x.d && x.d.msg) || '密码不对，再试一次');
        if (inp) { inp.select(); inp.focus(); }
      }
    }).catch(function () {
      done();
      privShowErr('服务暂时连不上，稍后再试');
    });
  }

  function privLockNow() {
    privSet(false);
    /* 锁定就把私密清单从内存里清掉，别让它在后台一直留着 */
    privPhotos = [];
    if (filter.type === 'priv') { filter = { type: 'all', cat: '' }; applyFilter(); }
    else { renderCatBar(); }
  }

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
      const vid = p.video ? `<div class="vwrap"><video src="${esc(anyURL(p.video, 'video'))}" controls playsinline preload="metadata"></video><button class="fs-btn v-fs" type="button" aria-label="全屏播放" title="全屏（手机上会转成横屏）">⛶</button></div>` : '';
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
  /* ---------- 视频全屏 + 手机横屏 ---------- */
  const IS_PHONE = /Android|iPhone|iPod|iPad|Mobile|HarmonyOS/i.test(navigator.userAgent);
  function lockLandscape() {
    const o = screen.orientation;
    if (o && typeof o.lock === 'function') return o.lock('landscape').then(() => true).catch(() => false);
    return Promise.resolve(false);
  }
  function unlockLandscape() {
    try { if (screen.orientation && screen.orientation.unlock) screen.orientation.unlock(); } catch (e) { }
  }
  /* 能全屏就全屏，进全屏后再把手机掰成横屏；iOS 走原生播放器，系统自带横屏 */
  function goFull(v) {
    if (!v) return;
    let p = null;
    try {
      if (v.requestFullscreen) p = v.requestFullscreen();
      else if (v.webkitRequestFullscreen) { v.webkitRequestFullscreen(); p = Promise.resolve(); }
      else if (v.msRequestFullscreen) { v.msRequestFullscreen(); p = Promise.resolve(); }
      else if (v.webkitEnterFullscreen) { v.webkitEnterFullscreen(); return; }
    } catch (e) { p = null; }
    if (!p) { toast('这个浏览器不支持全屏播放'); return; }
    p.then(() => {
      if (!IS_PHONE) return;
      lockLandscape().then((ok) => { if (!ok) toast('全屏了，把手机横过来就是横屏'); });
    }).catch(() => { });
  }
  document.addEventListener('fullscreenchange', () => { if (!document.fullscreenElement) unlockLandscape(); });
  document.addEventListener('webkitfullscreenchange', () => { if (!document.webkitFullscreenElement) unlockLandscape(); });
  /* 项目区视频上的全屏键（内容是动态渲染的，用事件委托） */
  document.addEventListener('click', (e) => {
    const b = e.target && e.target.closest ? e.target.closest('.v-fs') : null;
    if (!b) return;
    e.preventDefault(); e.stopPropagation();
    goFull(b.parentNode ? b.parentNode.querySelector('video') : null);
  });

  const lb = $('#lb'), lbImg = $('#lbImg'), lbVid = $('#lbVid'), lbFs = $('#lbFs');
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
    /* 私密对象要现换签名地址，换不到就空着，别把 403 的请求打出去 */
    const needSign = !!(p.priv && /^https?:\/\//.test(String(p.f || '')));
    const setSrc = (url) => {
      if (isV) {
        lbImg.hidden = true; lbImg.removeAttribute('src');
        lbVid.hidden = false;
        lbVid.src = url;
        /* 先静音自动播（浏览器策略只放静音自动播放），播放器上的音量键可以随时打开声音 */
        lbVid.muted = true;
        const pr = lbVid.play();
        if (pr && pr.catch) pr.catch(() => { });
      } else {
        try { lbVid.pause(); } catch (e) { }
        lbVid.hidden = true; lbVid.removeAttribute('src');
        lbImg.hidden = false; lbImg.src = url;
      }
    };
    if (needSign) {
      setSrc(PRIV_BLANK);
      privSignOne(p.f).then((u) => { if (u && photos[cur] === p) setSrc(u); });
    } else {
      setSrc(mediaURL(p));
    }
    lbImg.alt = p.title || '';
    $('#lbTitle').textContent = p.title || (isV ? '短片' : '');
    const bits = [];
    if (p.note) bits.push(p.note);
    if (catOf(p)) bits.push(catOf(p));
    $('#lbNote').textContent = bits.length ? bits.join(' · ') : (p.date || '');
    $('#lbIdx').textContent = cur + 1;
    $('#lbTot').textContent = photos.length;
    if (lbFs) lbFs.hidden = !isV;
  }
  function closeLB() {
    if (document.fullscreenElement && document.exitFullscreen) document.exitFullscreen().catch(() => { });
    lb.classList.remove('on');
    document.body.style.overflow = '';
    setTimeout(() => {
      try { lbVid.pause(); } catch (e) { }
      lb.hidden = true;
      lbImg.removeAttribute('src');
      lbVid.removeAttribute('src');
    }, 420);
  }
  function step(d) {
    /* 全屏里翻页会切到图片，先退全屏再说 */
    if (document.fullscreenElement && document.exitFullscreen) { document.exitFullscreen().catch(() => { }); }
    cur = (cur + d + photos.length) % photos.length; paintLB();
  }

  if (lb) {
    $('#lbClose').addEventListener('click', closeLB);
    $('#lbPrev').addEventListener('click', () => step(-1));
    $('#lbNext').addEventListener('click', () => step(1));
    if (lbFs) lbFs.addEventListener('click', (e) => { e.stopPropagation(); goFull(lbVid); });
    lbVid.addEventListener('dblclick', (e) => { e.stopPropagation(); goFull(lbVid); });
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
  /* 手机首屏有时先按 980 的布局宽度算了一遍，再被 viewport 收到 390：
     除了 resize 事件，再盯住相册容器本身的宽度变化，变了就重排一次 */
  if (window.ResizeObserver) {
    const mzEl = document.getElementById('masonry');
    if (mzEl) {
      let lastW = Math.round(mzEl.clientWidth || 0);
      const ro = new ResizeObserver(() => {
        const w = Math.round(mzEl.clientWidth || 0);
        if (w && Math.abs(w - lastW) > 1) { lastW = w; buildGallery(); }
      });
      ro.observe(mzEl);
    }
  }
  onScroll();

  const burger = $('#burger');
  if (burger && nav) {
    burger.addEventListener('click', (e) => {
      e.stopPropagation();
      nav.classList.toggle('open');
    });
    $$('#navLinks a').forEach(a => a.addEventListener('click', () => nav.classList.remove('open')));
    /* 点菜单外面的地方就收起（手机上不再整屏铺开，点空白即退出） */
    document.addEventListener('click', (e) => {
      if (!nav.classList.contains('open')) return;
      const links = document.getElementById('navLinks');
      if (links && (links.contains(e.target) || burger.contains(e.target))) return;
      nav.classList.remove('open');
    });
    window.addEventListener('resize', () => nav.classList.remove('open'));
    /* 页面往下滚也收起，免得卡片一直悬在正文上 */
    window.addEventListener('scroll', () => {
      if (nav.classList.contains('open') && window.scrollY > 40) nav.classList.remove('open');
    }, { passive: true });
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
    const ICON_PLAY = '<svg viewBox="0 0 10 10"><path d="M2.2 1.1l6.6 3.9-6.6 3.9z"/></svg>';
    const ICON_PAUSE = '<svg viewBox="0 0 10 10"><rect x="2" y="1.4" width="2" height="7.2"/><rect x="6" y="1.4" width="2" height="7.2"/></svg>';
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
    box.innerHTML = '<button class="bgm-main" type="button" title="播放器">'
      + '<i class="bgm-i" aria-hidden="true"><span></span><span></span><span></span></i>'
      + '<span class="bgm-t">' + esc(m.title || '背景音乐') + '</span>'
      + '<span class="bgm-note" aria-live="polite"></span>'
      + '</button><button class="bgm-x" type="button" title="关掉音乐" aria-label="关掉音乐">×</button>'
      + '<span class="bgm-line" aria-hidden="true"><i></i></span>'
      + '<div class="bgm-pop">'
      +   '<div class="bgm-lyr"><b class="l-cur">—</b><em class="l-next"></em></div>'
      +   '<div class="bgm-bar" role="slider" aria-label="播放进度"><i></i><u></u></div>'
      +   '<div class="bgm-row"><span class="t-cur">0:00</span><span class="t-dur">--:--</span></div>'
      +   '<div class="bgm-tools">'
      +     '<button class="bgm-ib pp" type="button" aria-label="播放/暂停">' + ICON_PLAY + '</button>'
      +     '<button class="bgm-cal" type="button">校准歌词</button>'
      +   '</div>'
      +   '<div class="bgm-list" hidden></div>'
      + '</div>';
    /* 放进导航条里（面包屑右侧），而不是浮在页面右下角 */
    const navEl = document.getElementById('nav');
    const burgerEl = document.getElementById('burger');
    if (navEl) navEl.insertBefore(box, burgerEl || null); else document.body.appendChild(box);
    /* 面板单独挂在 body 上：父级有 backdrop-filter 会把 fixed 变成相对父级，
       挂 body 才能按视口算位置，手机上也才不会挤成一条竖线 */
    const popEl = box.querySelector('.bgm-pop');
    box.removeChild(popEl);
    document.body.appendChild(popEl);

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

    /* ---------- 展开面板：进度条 / 时间 / 歌词 ---------- */
    const pop = popEl;
    const barEl = pop.querySelector('.bgm-bar');
    const barFill = pop.querySelector('.bgm-bar i');
    const barDot = pop.querySelector('.bgm-bar u');
    const lineEl = box.querySelector('.bgm-line i');
    const tCur = pop.querySelector('.t-cur');
    const tDur = pop.querySelector('.t-dur');
    const lCur = pop.querySelector('.l-cur');
    const lNext = pop.querySelector('.l-next');
    const ppBtn = pop.querySelector('.bgm-ib.pp');
    const calBtn = pop.querySelector('.bgm-cal');
    const listEl = pop.querySelector('.bgm-list');

    function parseLrc(txt) {
      const out = [];
      String(txt || '').split(/\r?\n/).forEach((line) => {
        const mm = line.match(/^\[(\d{1,2}):(\d{2})(?:[.:](\d{1,3}))?\](.*)$/);
        if (!mm) return;
        const frac = mm[3] ? Number('0.' + mm[3]) : 0;
        const t = Number(mm[1]) * 60 + Number(mm[2]) + frac;
        const s = mm[4].replace(/\[[^\]]*\]/g, '').trim();
        if (!s) return;
        if (/^(作词|作曲|编曲|制作|词|曲)/.test(s)) return;
        out.push({ t: t, s: s });
      });
      out.sort((a, b) => a.t - b.t);
      return out;
    }
    const lrc = parseLrc(m.lrc);
    let anchors = [];
    try { anchors = JSON.parse(localStorage.getItem('bgm_anchors') || '[]') || []; } catch (e) { anchors = []; }
    if (!Array.isArray(anchors)) anchors = [];

    function offFor(idx) {
      let best = null;
      for (let k = 0; k < anchors.length; k++) {
        const a = anchors[k];
        if (!a || typeof a.i !== 'number') continue;
        if (a.i <= idx && (!best || a.i > best.i)) best = a;
      }
      return best ? Number(best.off) || 0 : 0;
    }
    function lineIdxAt(cur) {
      let best = -1;
      for (let k = 0; k < lrc.length; k++) {
        if (lrc[k].t + offFor(k) <= cur + 0.12) best = k;
      }
      return best;
    }
    function fmtT(t) {
      if (!isFinite(t) || t < 0) t = 0;
      const mm = Math.floor(t / 60), ss = Math.floor(t % 60);
      return mm + ':' + (ss < 10 ? '0' : '') + ss;
    }
    function paintLyric(cur) {
      if (!lrc.length) {
        lCur.textContent = '这首歌还没配歌词';
        lCur.classList.add('dim');
        lNext.textContent = '';
        lNext.classList.add('nolyr');
        return;
      }
      const i = lineIdxAt(cur);
      const curL = i >= 0 ? lrc[i] : null;
      const nextL = i + 1 < lrc.length ? lrc[i + 1] : null;
      lCur.textContent = curL ? curL.s : lrc[0].s;
      lCur.classList.toggle('dim', !curL);
      lNext.textContent = curL ? (nextL ? nextL.s : '') : '';
    }
    function tick() {
      const dur = isFinite(audio.duration) ? audio.duration : 0;
      const cur = audio.currentTime || 0;
      const p = dur ? Math.min(1, cur / dur) : 0;
      const w = (p * 100).toFixed(3) + '%';
      barFill.style.width = w;
      barDot.style.left = w;
      lineEl.style.width = w;
      tCur.textContent = fmtT(cur);
      tDur.textContent = dur ? fmtT(dur) : '--:--';
      paintLyric(cur);
      ppBtn.innerHTML = playing ? ICON_PAUSE : ICON_PLAY;
    }

    audio.addEventListener('timeupdate', tick);
    audio.addEventListener('loadedmetadata', tick);
    audio.addEventListener('durationchange', tick);
    audio.addEventListener('play', tick);
    audio.addEventListener('pause', tick);

    /* 拖动进度 */
    let seeking = false;
    function seekTo(ev) {
      if (!isFinite(audio.duration) || !audio.duration) return;
      const r = barEl.getBoundingClientRect();
      const p = Math.max(0, Math.min(1, (ev.clientX - r.left) / Math.max(1, r.width)));
      audio.currentTime = p * audio.duration;
      tick();
    }
    barEl.addEventListener('pointerdown', (e) => {
      seeking = true;
      try { barEl.setPointerCapture(e.pointerId); } catch (e2) { }
      seekTo(e);
    });
    barEl.addEventListener('pointermove', (e) => { if (seeking) seekTo(e); });
    barEl.addEventListener('pointerup', () => { seeking = false; });
    barEl.addEventListener('pointercancel', () => { seeking = false; });

    function openPop(v) {
      if (v) placePop();
      pop.classList.toggle('open', !!v);
      box.classList.toggle('open', !!v);
      if (v) tick();
    }

    /* 面板按视口定位：右边缘对齐胶囊，顶端贴导航条下方 */
    function placePop() {
      const r = box.getBoundingClientRect();
      const vw = window.innerWidth || document.documentElement.clientWidth;
      const w = Math.min(vw < 760 ? vw - 20 : 340, 360);
      pop.style.width = w + 'px';
      let left = r.right - w;
      left = Math.max(10, Math.min(vw - w - 10, left));
      pop.style.left = Math.round(left) + 'px';
      pop.style.top = Math.round(r.bottom + 12) + 'px';
      pop.style.setProperty('--arrow-x', Math.round(r.left + r.width / 2 - left) + 'px');
    }
    window.addEventListener('resize', () => { if (pop.classList.contains('open')) placePop(); });
    window.addEventListener('scroll', () => { if (pop.classList.contains('open')) placePop(); }, { passive: true });

    /* 音量固定在后台设的初始音量（默认 40%），不提供调节；浏览器静音自动播放的那一下也按这个音量放出来 */

    /* 校准：点一句就对上，多句可分段对齐 */
    calBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      if (!listEl.hidden) {
        listEl.hidden = true;
        calBtn.classList.remove('on');
        return;
      }
      if (!lrc.length) {
        lCur.textContent = '这首歌还没配歌词';
        return;
      }
      listEl.hidden = false;
      calBtn.classList.add('on');
      listEl.innerHTML = '';
      const tip = document.createElement('p');
      tip.innerHTML = '<span>唱到哪句点哪句</span>';
      const rst = document.createElement('button');
      rst.type = 'button';
      rst.className = 'rst';
      rst.textContent = '重置';
      rst.addEventListener('click', (ev) => {
        ev.stopPropagation();
        anchors = [];
        try { localStorage.removeItem('bgm_anchors'); } catch (e2) { }
        listEl.hidden = true;
        calBtn.classList.remove('on');
        tick();
        if (window.__toast) window.__toast('歌词时间轴已重置');
      });
      tip.appendChild(rst);
      listEl.appendChild(tip);
      lrc.forEach((L, idx) => {
        const b = document.createElement('button');
        b.type = 'button';
        b.innerHTML = '<s>' + fmtT(L.t) + '</s>' + esc(L.s);
        b.addEventListener('click', (ev) => {
          ev.stopPropagation();
          anchors = anchors.filter((a) => a && a.i !== idx).concat([{ i: idx, off: (audio.currentTime || 0) - L.t }]);
          anchors.sort((a, b2) => a.i - b2.i);
          try { localStorage.setItem('bgm_anchors', JSON.stringify(anchors)); } catch (e2) { }
          listEl.hidden = true;
          calBtn.classList.remove('on');
          tick();
          if (window.__toast) window.__toast('歌词已对齐到这一句');
        });
        listEl.appendChild(b);
      });
      /* 列表打开时把当前行滚到眼前 */
      const iNow = lineIdxAt(audio.currentTime || 0);
      if (iNow > 0 && listEl.children[iNow + 1]) {
        listEl.scrollTop = Math.max(0, listEl.children[iNow + 1].offsetTop - 34);
      }
    });

    main.addEventListener('click', () => {
      try { localStorage.removeItem('bgm_off'); } catch (e) { }
      const wasOff = box.classList.contains('off');
      box.classList.remove('off');
      if (!playing) {
        /* 用户亲手点＝一次手势，直接把声音放出来 */
        audio.muted = false;
        audio.volume = 0;
        play();
        openPop(true);
        return;
      }
      openPop(!box.classList.contains('open') || wasOff);
    });
    ppBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      if (playing) return pause();
      audio.muted = false;
      audio.volume = 0;
      play();
    });
    /* 点面板以外的地方就收起来，别一直悬在正文上 */
    document.addEventListener('click', (e) => {
      if (!pop.classList.contains('open')) return;
      if (pop.contains(e.target) || box.contains(e.target)) return;
      openPop(false);
    });
    box.querySelector('.bgm-x').addEventListener('click', (e) => {
      e.stopPropagation();
      pause();
      openPop(false);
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

  /* 后台刚存下的照片不必等公网重新构建：
     多拉一次 /api/live（云函数读 COS 上的 live.json），有变化就重排相册 */
  let liveKey = '', lastLiveAt = 0;
  function liveFP(list) {
    return JSON.stringify((list || []).map(function (p) {
      return [p.id, p.f, p.title, p.date, p.note, p.cat, p.priv ? 1 : 0, p.w, p.h];
    }));
  }
  function pullLive() {
    lastLiveAt = Date.now();
    return fetch('/api/live?t=' + lastLiveAt, { cache: 'no-store' })
      .then(function (r) { return r.ok ? r.json() : null; })
      .then(function (d) {
        if (!d || !d.ok || !Array.isArray(d.photos) || !d.photos.length) return;
        const key = liveFP(d.photos);
        if (key === liveKey) return;
        liveKey = key;
        renderGallery(d.photos, Array.isArray(d.cats) ? d.cats : cats);
      })
      .catch(function () { });
  }

  /* 网络慢时的兜底：1.2 秒还没拿到数据也先把遮罩撤掉，
     静态文案和首屏动画已经在 HTML 里，先让用户看见内容，数据到了再填相册。
     跨境到 Cloudflare 一次往返就要 200ms 以上，不能把「看见东西」钉死在数据上 */
  setTimeout(function () {
    const ldx = $('#loading');
    if (ldx && !ldx.classList.contains('out')) {
      ldx.classList.add('out');
      setTimeout(function () { if (ldx.parentNode) ldx.remove(); }, 900);
    }
  }, 1200);

  readData()
    .then((d) => {
      if (!d) throw new Error('没有拿到内容');
      fillSite(d.site || {});
      initEntry(d.site || {}, (d.site && d.site.music) || null);
      initBgm((d.site && d.site.music) || null);
      renderGallery(d.photos || [], d.cats || []);
      /* 刷新页面后凭证还在的话，顺手把私密清单补回来 */
      if (privUnlocked()) privLoad();
      liveKey = liveFP(d.photos || []);
      renderProjects(d.projects || []);
      renderNotes(d.notes || []);
      observeRv();
      const ld = $('#loading');
      if (ld) { ld.classList.add('out'); setTimeout(() => ld.remove(), 900); }
      pullLive();
      document.addEventListener('visibilitychange', function () {
        if (!document.hidden && Date.now() - lastLiveAt > 15000) pullLive();
      });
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




