/* 个人主页 · 后��� */
(function () {
  'use strict';
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => Array.prototype.slice.call((r || document).querySelectorAll(s));

  let site = {}, photos = [], notes = [], projects = [], cats = [];
  const toastEl = $('#toast');
  let tt = 0;
  function toast(m, bad) {
    toastEl.textContent = m;
    toastEl.style.borderColor = bad ? 'rgba(224,163,163,.45)' : '';
    toastEl.classList.add('on');
    clearTimeout(tt); tt = setTimeout(() => toastEl.classList.remove('on'), 2000);
  }
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c])); }
  function state(txt, cls) { const el = $('#saveState'); el.textContent = txt; el.className = 'save-state ' + (cls || ''); }

  async function api(path, body) {
    const opt = body === undefined ? { method: 'GET' } : {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body)
    };
    const r = await fetch(path, opt);
    if (r.status === 401) { gate(); throw new Error('未登录'); }
    const d = await r.json().catch(() => ({}));
    if (!r.ok || d.ok === false) throw new Error(d.msg || '请求失败');
    return d;
  }

  function gate() {
    $('#shell').hidden = true;
    $('#gate').hidden = false;
    try {
      const last = localStorage.getItem('psUser');
      if (last) $('#usr').value = last;
    } catch (e) { }
  }

  /* ---------- 基本信息 ---------- */
  const F = ['name', 'en', 'role', 'tagline', 'location', 'since', 'email', 'wechat', 'about', 'signature', 'footer'];
  function fillSite(s) {
    site = s || {};
    F.forEach(k => {
      const el = $('#f_' + k); if (!el) return;
      el.value = k === 'about' ? (Array.isArray(s[k]) ? s[k].join('\n') : (s[k] || '')) : (s[k] || '');
    });
  }
  function collectSite() {
    const o = {};
    F.forEach(k => {
      const el = $('#f_' + k); if (!el) return;
      o[k] = k === 'about' ? el.value.split(/\n+/).map(x => x.trim()).filter(Boolean) : el.value.trim();
    });
    return o;
  }
  $('#saveSite').addEventListener('click', async () => {
    state('保存中…');
    try {
      const d = await api('/api/admin/site', { site: collectSite() });
      fillSite(d.site); state('已保存 ✓', 'ok'); toast('基本信息已更新');
    } catch (e) { state('保存失败', 'err'); toast(e.message, true); }
  });

  /* ---------- 相册 ---------- */
  function mediaSrc(f, isV) {
    const s = String(f || '');
    if (/^https?:\/\//.test(s)) return esc(s);
    return (isV ? 'videos/' : 'photos/') + esc(s);
  }

  function catOptions(cur) {
    const seen = {}, list = cats.slice();
    if (cur) { cats.forEach(c => { seen[c] = 1; }); if (!seen[cur]) list.push(cur); }
    return '<option value="">未分类</option>' + list.map(c =>
      '<option value="' + esc(c) + '"' + (c === cur ? ' selected' : '') + '>' + esc(c) + '</option>').join('');
  }

  const BLANK_SRC = 'data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7';
  function renderPhotos() {
    const box = $('#photoList');
    box.innerHTML = photos.map((p, i) => {
      const isV = p.type === 'video';
      /* 私密对象是私有读：后台也得先换签名，否则缩略图就是一片 403 空白 */
      const needSign = !!(p.priv && /^https?:\/\//.test(String(p.f || '')));
      const src = needSign ? BLANK_SRC : mediaSrc(p.f, isV);
      const sf = needSign ? ` data-sf="${esc(p.f)}"` : '';
      return `
      <div class="pcard" data-id="${esc(p.id)}">
        <div class="thumb">
          ${isV ? `<video src="${src}"${sf} preload="metadata" muted playsinline></video><span class="vtag">视频</span>`
        : `<img src="${src}"${sf} alt="" loading="lazy">`}
          <span class="ord">${String(i + 1).padStart(2, '0')}</span>
          <div class="acts">
            <button data-act="up" title="前移">↑</button>
            <button data-act="down" title="后移">↓</button>
            <button data-act="del" class="del" title="删除">✕</button>
          </div>
        </div>
        <div class="body">
          <input data-k="title" value="${esc(p.title)}" placeholder="标题">
          <input data-k="note" value="${esc(p.note)}" placeholder="一句话（可空）">
          <select data-k="cat" title="分类">${catOptions(String(p.cat || ''))}</select>
          <label class="pvt${p.priv ? ' on' : ''}"><input type="checkbox" data-k="priv"${p.priv ? ' checked' : ''}><span>私密（相册里要输密码才能看）</span></label>
          <div class="meta"><span>${esc(p.date)}</span><span>${isV ? '视频 ' : ''}${p.w}×${p.h}</span></div>
        </div>
      </div>`;
    }).join('');
    Array.prototype.forEach.call(box.querySelectorAll('[data-sf]'), function (el) {
      const f = el.getAttribute('data-sf');
      fetch('/api/admin/photo/sign?f=' + encodeURIComponent(f), { credentials: 'same-origin' })
        .then(function (r) { return r.json(); })
        .then(function (d) {
          if (!d || !d.ok) return;
          el.setAttribute('src', d.url);
          if (el.tagName === 'VIDEO') { try { el.load(); } catch (e) { } }
          el.removeAttribute('data-sf');
        })
        .catch(function () { });
    });
  }

  /* ---------- 分类管理 ---------- */
  function renderCats() {
    const box = $('#catChips');
    if (box) {
      box.innerHTML = cats.length
        ? cats.map(c => {
          const n = photos.filter(p => String(p.cat || '') === c).length;
          /* 名字包一层 .cname：太长的分类名在胶囊里省略成「…」，不换行、不把胶囊撑变形 */
          return '<span class="cchip" data-cat="' + esc(c) + '" title="' + esc(c) + ' · 双击改名">'
            + '<span class="cname">' + esc(c) + '</span>'
            + '<i class="cn">' + n + '</i><b class="cx" title="删除这个分类">×</b></span>';
        }).join('')
        : '<span class="cempty">还没有分类，右边写个名字点「添加」</span>';
    }
    const sel = $('#upCat');
    if (sel) {
      const cur = sel.value;
      sel.innerHTML = '<option value="">未分类</option>' + cats.map(c =>
        '<option value="' + esc(c) + '">' + esc(c) + '</option>').join('');
      sel.value = (cur && cats.indexOf(cur) >= 0) ? cur : '';
    }
    /* 待上传队列里的「统一归到」也跟着分类表走，别留下已经不存在的分类 */
    const qsel = $('#qCat');
    if (qsel) {
      const qcur = qsel.value;
      qsel.innerHTML = '<option value="">未分类</option>' + cats.map(c =>
        '<option value="' + esc(c) + '">' + esc(c) + '</option>').join('');
      qsel.value = (qcur && cats.indexOf(qcur) >= 0) ? qcur : '';
    }
  }

  async function saveCats(next, msg, rename) {
    const body = { cats: next };
    if (rename) body.rename = rename;
    const d = await api('/api/admin/cats', body);
    cats = d.cats || [];
    photos = d.photos || photos;
    renderCats(); renderPhotos();
    state('已保存 ✓', 'ok'); toast(msg || '分类已更新');
  }

  async function addCat() {
    const el = $('#catNew');
    const v = el.value.trim();
    if (!v) { toast('先写个分类名', true); el.focus(); return; }
    if (cats.indexOf(v) >= 0) { toast('已经有这个分类了', true); return; }
    try { await saveCats(cats.concat([v]), '分类「' + v + '」已添加'); el.value = ''; }
    catch (err) { toast(err.message, true); }
  }

  /* 双击分类名 → 就地改名，里面的内容跟着换到新名字（不会打回未分类） */
  function startRename(chip) {
    if (chip.dataset.editing) return;
    const old = chip.dataset.cat;
    const n = photos.filter(p => String(p.cat || '') === old).length;
    chip.dataset.editing = '1';
    chip.classList.add('editing');
    chip.innerHTML = '<input class="cinput" value="' + esc(old) + '"><i class="cn">' + n + '</i>';
    const inp = chip.querySelector('.cinput');
    inp.focus(); inp.select();
    let done = false;
    const commit = async (doSave) => {
      if (done) return;
      done = true;
      const v = inp.value.trim();
      if (!doSave || !v || v === old) { renderCats(); return; }
      if (cats.indexOf(v) >= 0) { toast('已经有这个分类了', true); renderCats(); return; }
      if (v.length > 20) { toast('分类名最多 20 个字', true); renderCats(); return; }
      const next = cats.map(c => (c === old ? v : c));
      try {
        await saveCats(next, '「' + old + '」已改名为「' + v + '」（' + n + ' 个内容跟着走）', { from: old, to: v });
      } catch (err) { toast(err.message, true); renderCats(); }
    };
    inp.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') { e.preventDefault(); commit(true); }
      else if (e.key === 'Escape') { e.preventDefault(); commit(false); }
    });
    inp.addEventListener('blur', () => { commit(true); });
  }

  if ($('#catAdd')) {
    $('#catAdd').addEventListener('click', addCat);
    $('#catNew').addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); addCat(); } });
    $('#catChips').addEventListener('dblclick', (e) => {
      const chip = e.target.closest('.cchip');
      if (!chip || e.target.closest('.cx') || e.target.classList.contains('cinput')) return;
      e.preventDefault();
      startRename(chip);
    });
    $('#catChips').addEventListener('click', async (e) => {
      const x = e.target.closest('.cx'); if (!x) return;
      const chip = x.closest('.cchip');
      const name = chip.dataset.cat;
      if (!confirm('删除分类「' + name + '」？\n里面的照片会变成未分类，文件不会删。')) return;
      try { await saveCats(cats.filter(c => c !== name), '分类「' + name + '」已删除'); }
      catch (err) { toast(err.message, true); }
    });
  }

  $('#photoList').addEventListener('change', async (e) => {
    const inp = e.target;
    if (!inp.dataset.k) return;
    if (inp.tagName !== 'INPUT' && inp.tagName !== 'SELECT') return;
    const card = inp.closest('.pcard');
    const id = card.dataset.id;
    const p = photos.find(x => x.id === id); if (!p) return;
    const val = inp.type === 'checkbox' ? !!inp.checked : inp.value;
    p[inp.dataset.k] = val;
    try {
      /* 私密不是改个标记：文件要真的搬进 COS 私有区，公开地址才算失效 */
      if (inp.dataset.k === 'priv') {
        state(val ? '正在搬进私有区…' : '正在搬回公开区…');
        const d = await api(val ? '/api/admin/photo/privatize' : '/api/admin/photo/unprivatize', { id });
        photos = d.photos; renderPhotos(); renderCats();
        state('已保存 ✓', 'ok');
        toast(val ? '已设为私密：文件已搬进私有区，原来的公开地址失效了' : '已取消私密：文件已回到公开区');
        return;
      }
      await api('/api/admin/photo/save', { id, [inp.dataset.k]: val });
      state('已保存 ✓', 'ok');
      if (inp.dataset.k === 'cat') { renderCats(); toast(inp.value ? '已归到「' + inp.value + '」' : '已设为未分类'); }
    } catch (err) { state('保存失败', 'err'); toast(err.message, true); }
  });

  $('#photoList').addEventListener('click', async (e) => {
    const b = e.target.closest('button[data-act]'); if (!b) return;
    const card = b.closest('.pcard');
    const id = card.dataset.id;
    const act = b.dataset.act;
    if (act === 'del') {
      if (!confirm('删除这张照片？文件也会一起删掉。')) return;
      try {
        const d = await api('/api/admin/photo/del', { id });
        photos = d.photos; renderPhotos(); renderCats(); toast('已删除');
      } catch (err) { toast(err.message, true); }
      return;
    }
    const i = photos.findIndex(x => x.id === id);
    const j = act === 'up' ? i - 1 : i + 1;
    if (j < 0 || j >= photos.length) return;
    const ids = photos.map(x => x.id);
    const tmp = ids[i]; ids[i] = ids[j]; ids[j] = tmp;
    const moved = photos[i]; photos[i] = photos[j]; photos[j] = moved;
    renderPhotos();
    try { await api('/api/admin/photo/order', { ids }); }
    catch (err) { toast(err.message, true); }
  });

  /* ---------- 上传 ---------- */
  /* 手机原图动辄 3~5MB，先缩到长边 1600 的 jpg 再传，公网后台更快也省仓库 */
  async function shrink(file, maxSide = 1600, quality = 0.86) {
    try {
      if (!/^image\//.test(file.type) || file.type === 'image/gif') return { file, w: 0, h: 0 };
      const bmp = await createImageBitmap(file);
      const k = Math.min(1, maxSide / Math.max(bmp.width, bmp.height));
      const tw = Math.max(1, Math.round(bmp.width * k)), th = Math.max(1, Math.round(bmp.height * k));
      const cv = document.createElement('canvas');
      cv.width = tw; cv.height = th;
      cv.getContext('2d').drawImage(bmp, 0, 0, tw, th);
      const blob = await new Promise(res => cv.toBlob(res, 'image/jpeg', quality));
      if (!blob || blob.size >= file.size * 0.92) return { file, w: bmp.width, h: bmp.height };
      const named = new File([blob], file.name.replace(/\.[^.]+$/, '') + '.jpg', { type: 'image/jpeg' });
      return { file: named, w: tw, h: th };
    } catch (e) {
      return { file, w: 0, h: 0 };
    }
  }

  /* ---------- 腾讯云 COS 直传：大视频原样上传，不压缩、不转码 ---------- */
  const COS = { enabled: false, host: '' };
  const COS_PART = 8 * 1024 * 1024;

  async function cosStatus() {
    try {
      const d = await api('/api/admin/cos?op=status', {});
      COS.enabled = !!d.enabled;
      COS.host = d.host || '';
    } catch (e) { COS.enabled = false; }
  }

  function putChunk(url, blob, headers, onBytes) {
    return new Promise((ok, no) => {
      const xhr = new XMLHttpRequest();
      xhr.open('PUT', url);
      Object.keys(headers || {}).forEach((k) => xhr.setRequestHeader(k, headers[k]));
      xhr.upload.onprogress = (e) => { if (e.lengthComputable && onBytes) onBytes(e.loaded); };
      xhr.onload = () => {
        if (xhr.status >= 200 && xhr.status < 300) ok({ etag: xhr.getResponseHeader('ETag') || '' });
        else no(new Error('上传失败 HTTP ' + xhr.status + (xhr.status === 403 ? '（签名或权限不对）' : '')));
      };
      xhr.onerror = () => no(new Error('网络中断，重新上传会接着传'));
      xhr.send(blob);
    });
  }

  function cosExt(name, type) {
    const m = /\.([A-Za-z0-9]{2,5})$/.exec(String(name || ''));
    const e = (m ? m[1] : '').toLowerCase();
    if (['mp4', 'webm', 'mov', 'm4v'].indexOf(e) >= 0) return e;
    if (/webm/.test(String(type))) return 'webm';
    return 'mp4';
  }

  function imgExt(name, type) {
    const m = /\.([A-Za-z0-9]{2,5})$/.exec(String(name || ''));
    const e = (m ? m[1] : '').toLowerCase();
    if (e === 'png' || e === 'webp') return e;
    if (e === 'jpg' || e === 'jpeg') return 'jpg';
    if (/png/.test(String(type))) return 'png';
    if (/webp/.test(String(type))) return 'webp';
    return 'jpg';
  }

  /* 照片也走 COS 直传：一次 PUT 到广州，不再绕后台中转，传完马上能看 */
  async function cosPutImage(file, onProg) {
    const total = file.size;
    const ext = imgExt(file.name, file.type);
    const type = file.type || 'image/jpeg';
    const key = 'photos/i' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6) + '.' + ext;
    const d = await api('/api/admin/cos?op=put-sign', { key: key, size: total, type: type });
    await putChunk(d.url, file, { 'Content-Type': d.contentType || type }, (n) => { if (onProg) onProg(n / total); });
    return { f: d.publicUrl, key: key };
  }

  async function cosUpload(file, onProg) {
    const total = file.size;
    const ext = cosExt(file.name, file.type);
    const type = file.type || (ext === 'webm' ? 'video/webm' : 'video/mp4');
    const key = 'videos/v' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6) + '.' + ext;

    if (total <= COS_PART) {
      const d = await api('/api/admin/cos?op=put-sign', { key: key, size: total, type: type });
      await putChunk(d.url, file, { 'Content-Type': d.contentType || type }, (n) => { if (onProg) onProg(n / total); });
      return { f: d.publicUrl };
    }

    const fp = [file.name, total, file.lastModified].join('|');
    const LS = 'cos_up_' + fp;
    let st = null;
    try { st = JSON.parse(localStorage.getItem(LS) || 'null'); } catch (e) { st = null; }
    if (st && (st.size !== total || !st.key || !st.uploadId)) st = null;
    if (st) {
      let b = 0;
      (st.parts || []).forEach((p) => { b += Math.min(COS_PART, total - (p.n - 1) * COS_PART); });
      st.doneBytes = b;
      if (b > 0) {
        const go = window.confirm('这个视频上次传到 ' + Math.round((b / total) * 100) + '%，接着传吗？点「取消」会从头重传。');
        if (!go) st = null;
      }
    }
    if (!st) {
      const d = await api('/api/admin/cos?op=mpu-create', { key: key, size: total, type: type });
      st = { key: d.key, uploadId: d.uploadId, size: total, parts: [], publicUrl: d.publicUrl, doneBytes: 0 };
    }

    const nParts = Math.ceil(total / COS_PART);
    const have = {};
    (st.parts || []).forEach((p) => { have[p.n] = 1; });
    let doneBytes = Number(st.doneBytes || 0);

    for (let n = 1; n <= nParts; n++) {
      if (have[n]) continue;
      const start = (n - 1) * COS_PART;
      const end = Math.min(start + COS_PART, total);
      const s = await api('/api/admin/cos?op=mpu-sign', { key: st.key, uploadId: st.uploadId, part: n });
      const r = await putChunk(s.url, file.slice(start, end), null, (x) => {
        if (onProg) onProg(Math.min(1, (doneBytes + x) / total));
      });
      if (!r.etag) throw new Error('读不到 ETag：请在 COS 控制台把 ETag 加进 CORS 的「暴露 Headers」');
      st.parts.push({ n: n, etag: r.etag });
      doneBytes += (end - start);
      st.doneBytes = doneBytes;
      try { localStorage.setItem(LS, JSON.stringify(st)); } catch (e) { }
      if (onProg) onProg(Math.min(1, doneBytes / total));
    }

    st.parts.sort((a, b) => a.n - b.n);
    const c = await api('/api/admin/cos?op=mpu-complete', { key: st.key, uploadId: st.uploadId, parts: st.parts, size: total });
    try { localStorage.removeItem(LS); } catch (e) { }
    return { f: c.publicUrl };
  }

  function upOne(file, w, h, onProg, kind) {
    const isV = kind === 'video';
    if (COS.enabled) {
      const p = isV ? cosUpload(file, onProg) : cosPutImage(file, onProg);
      return p.then((r) => ({
        ok: true, f: r.f, type: isV ? 'video' : 'image',
        w: w || (isV ? 1000 : 1000), h: h || (isV ? 560 : 1250),
        kb: Math.round(file.size / 1024), remote: true
      }));
    }
    return new Promise((ok, no) => {
      const xhr = new XMLHttpRequest();
      xhr.open('POST', '/api/admin/upload?w=' + (w || 0) + '&h=' + (h || 0) + (kind === 'video' ? '&kind=video' : ''));
      xhr.setRequestHeader('Content-Type', file.type || 'application/octet-stream');
      xhr.upload.onprogress = (e) => { if (e.lengthComputable) onProg(e.loaded / e.total); };
      xhr.onload = () => {
        try {
          const d = JSON.parse(xhr.responseText || '{}');
          if (xhr.status === 401) { gate(); return no(new Error('登录已过期')); }
          if (xhr.status === 200 && d.ok) ok(d);
          else no(new Error(d.msg || '上传失败'));
        } catch (e) { no(new Error('上传失败')); }
      };
      xhr.onerror = () => no(new Error('网络错误'));
      xhr.send(file);
    });
  }

  /* 视频尺寸：用来在前台占位，读不到就按 16:9 */
  function videoSize(file) {
    return new Promise((ok) => {
      let done = false;
      const fin = (w, h) => { if (done) return; done = true; try { URL.revokeObjectURL(u); } catch (e) { } ok({ w: w || 1000, h: h || 560 }); };
      let u = '';
      try {
        const v = document.createElement('video');
        v.preload = 'metadata';
        u = URL.createObjectURL(file);
        v.onloadedmetadata = () => fin(v.videoWidth, v.videoHeight);
        v.onerror = () => fin(0, 0);
        v.src = u;
        setTimeout(() => fin(0, 0), 6000);
      } catch (e) { fin(0, 0); }
    });
  }

  const MAXV = 20 * 1024 * 1024;

  function upCat() { const el = $('#upCat'); return el ? el.value : ''; }

  /* ---------- 待上传队列：一次多选照片+视频，先归类、再统一上传 ---------- */
  const Q = [];
  let uploading = false;

  function fmtSize(n) {
    n = Number(n) || 0;
    return n >= 1048576 ? (n / 1048576).toFixed(1) + ' MB' : Math.max(1, Math.round(n / 1024)) + ' KB';
  }

  function catOptions(val) {
    return '<option value="">未分类</option>' + cats.map(c =>
      '<option value="' + esc(c) + '"' + (c === val ? ' selected' : '') + '>' + esc(c) + '</option>').join('');
  }

  function renderQueue() {
    const box = $('#qbox');
    if (!box) return;
    box.hidden = !Q.length;
    if (!Q.length) {
      const l = $('#qlist'); if (l) l.innerHTML = '';
      const sp = $('#qSkip'); if (sp) sp.textContent = '';
      return;
    }
    $('#qN').textContent = Q.length;
    $('#qSz').textContent = fmtSize(Q.reduce((s, x) => s + (x.f.size || 0), 0));
    const list = $('#qlist');
    list.innerHTML = Q.map((x, i) => {
      const isV = /^video\//.test(x.f.type);
      let thumb;
      if (isV) thumb = '<span class="qico">▶</span>';
      else {
        try { x.url = x.url || URL.createObjectURL(x.f); thumb = '<img src="' + x.url + '" alt="">'; }
        catch (e) { thumb = ''; }
      }
      return '<div class="qrow' + (x.bad ? ' bad' : '') + '" data-i="' + i + '">'
        + '<span class="qthumb">' + thumb + '</span>'
        + '<span class="qname" title="' + esc(x.f.name) + '">' + esc(x.f.name) + '<em>' + fmtSize(x.f.size) + '</em></span>'
        + '<select class="catsel qcat" data-i="' + i + '">' + catOptions(x.cat) + '</select>'
        + '<button class="qx" data-i="' + i + '" title="从队列里移除">×</button>'
        + '</div>';
    }).join('');
  }

  function queueFiles(files) {
    const arr = Array.prototype.slice.call(files || []);
    if (!arr.length) return;
    const ok = arr.filter(f => /^image\//.test(f.type) || /^video\//.test(f.type));
    if (!ok.length) { toast('只收图片或视频，别的类型没加进来', true); return; }
    const skipEl = $('#qSkip');
    if (skipEl) skipEl.textContent = ok.length < arr.length ? ('另有 ' + (arr.length - ok.length) + ' 个不是图片/视频，已跳过') : '';
    const cat = upCat();
    ok.forEach(f => Q.push({ f: f, cat: cat, ok: false, bad: false }));
    renderQueue();
    const box = $('#qbox');
    if (box && box.scrollIntoView) box.scrollIntoView({ block: 'nearest' });
  }

  async function startQueue() {
    if (uploading || !Q.length) return;
    uploading = true;
    const go = $('#qGo');
    if (go) { go.disabled = true; go.textContent = '上传中…'; }
    const bar = $('#bar'), fill = $('#bar i'), lab = $('#bar em');
    bar.hidden = false; fill.style.width = '0';
    const today = new Date();
    const date = today.getFullYear() + '.' + String(today.getMonth() + 1).padStart(2, '0') + '.' + String(today.getDate()).padStart(2, '0');
    const items = [], failed = [];
    const total = Q.length;
    let done = 0;
    for (const x of Q) {
      const f = x.f, isV = /^video\//.test(f.type);
      x.bad = false;
      if (isV && !COS.enabled && f.size > MAXV) { x.bad = true; failed.push(f.name + '：视频超过 20MB'); done++; continue; }
      lab.textContent = '上传 ' + (done + 1) + '/' + total + ' · ' + f.name + ' · 0%';
      fill.style.width = Math.round((done / total) * 100) + '%';
      try {
        let up = f, w = 0, h = 0, kind = 'image';
        if (isV) { const s = await videoSize(f); w = s.w; h = s.h; kind = 'video'; }
        else { const s = await shrink(f); up = s.file; w = s.w; h = s.h; }
        const d = await upOne(up, w, h, (p) => {
          fill.style.width = Math.round(((done + p) / total) * 100) + '%';
          lab.textContent = '上传 ' + (done + 1) + '/' + total + ' · ' + f.name + ' · ' + Math.round(p * 100) + '%';
        }, kind);
        items.push({
          f: d.f, w: d.w || w, h: d.h || h, type: kind,
          title: f.name.replace(/\.[^.]+$/, '').slice(0, 30), date, note: '', cat: x.cat || ''
        });
        x.ok = true;
      } catch (e) { x.bad = true; failed.push(f.name + '：' + e.message); }
      done++;
      fill.style.width = Math.round((done / total) * 100) + '%';
    }
    /* 一批只提交一次：少一轮往返，也少一次公网重建 */
    if (items.length) {
      lab.textContent = '保存中 · ' + items.length + ' 个';
      try {
        const r = await api('/api/admin/photo/save', { items: items });
        photos = r.photos; renderPhotos(); renderCats();
      } catch (e) { toast('保存失败：' + e.message, true); }
    }
    /* 成功的出队，失败的留在列表里能直接重试 */
    for (let i = Q.length - 1; i >= 0; i--) {
      if (Q[i].ok) { try { if (Q[i].url) URL.revokeObjectURL(Q[i].url); } catch (e) { } Q.splice(i, 1); }
    }
    renderQueue();
    fill.style.width = '100%';
    lab.textContent = items.length
      ? ('完成 ' + items.length + ' 个' + (failed.length ? '，' + failed.length + ' 个失败' : ''))
      : '没传成功';
    setTimeout(() => { bar.hidden = true; fill.style.width = '0'; }, 1600);
    uploading = false;
    if (go) { go.disabled = false; go.textContent = '开始上传'; }
    if (failed.length) toast('有 ' + failed.length + ' 个没成功，留在列表里可以重试', true);
    else if (items.length) toast('已上传 ' + items.length + ' 个');
  }

  const drop = $('#drop'), fileInp = $('#file');
  drop.addEventListener('click', () => fileInp.click());
  fileInp.addEventListener('change', () => { queueFiles(fileInp.files); fileInp.value = ''; });
  ['dragenter', 'dragover'].forEach(t => drop.addEventListener(t, (e) => { e.preventDefault(); drop.classList.add('over'); }));
  ['dragleave', 'drop'].forEach(t => drop.addEventListener(t, (e) => { e.preventDefault(); drop.classList.remove('over'); }));
  drop.addEventListener('drop', (e) => { if (e.dataTransfer && e.dataTransfer.files) queueFiles(e.dataTransfer.files); });
  if ($('#qGo')) $('#qGo').addEventListener('click', startQueue);
  if ($('#qClear')) $('#qClear').addEventListener('click', () => {
    Q.forEach(x => { try { if (x.url) URL.revokeObjectURL(x.url); } catch (e) { } });
    Q.length = 0; renderQueue();
  });
  if ($('#qCat')) $('#qCat').addEventListener('change', (e) => {
    const v = e.target.value;
    Q.forEach(x => { x.cat = v; });
    renderQueue();
  });
  if ($('#qlist')) {
    $('#qlist').addEventListener('change', (e) => {
      const sel = e.target.closest('.qcat'); if (!sel) return;
      const i = +sel.dataset.i; if (Q[i]) { Q[i].cat = sel.value; Q[i].bad = false; }
    });
    $('#qlist').addEventListener('click', (e) => {
      const b = e.target.closest('.qx'); if (!b) return;
      const i = +b.dataset.i;
      if (Q[i]) { try { if (Q[i].url) URL.revokeObjectURL(Q[i].url); } catch (err) { } Q.splice(i, 1); }
      renderQueue();
    });
  }
  document.addEventListener('paste', (e) => {
    if (!photos.length && $('#panel-photos').classList.contains('on') === false) return;
    const items = (e.clipboardData || {}).items || [];
    const files = [];
    for (const it of items) if (it.kind === 'file') { const f = it.getAsFile(); if (f) files.push(f); }
    if (files.length) queueFiles(files);
  });

  /* ---------- 项目 ---------- */
  let nCoverFile = null, nVideoFile = null;

  function renderProjects() {
    const box = $('#projList'); if (!box) return;
    if (!projects.length) { box.innerHTML = '<p class="tip">还没有项目，用上面表单加一个。</p>'; return; }
    box.innerHTML = projects.map((p, i) => {
      const media = p.video
        ? `<video src="${mediaSrc(p.video, true)}" preload="metadata" muted playsinline></video><span class="vtag">视频</span>`
        : (p.cover ? `<img src="${mediaSrc(p.cover, false)}" alt="" loading="lazy">` : '<span class="pjno">无封面</span>');
      return `
      <div class="pcard pj" data-id="${esc(p.id)}">
        <div class="thumb">
          ${media}
          <span class="ord">${String(i + 1).padStart(2, '0')}</span>
          <div class="acts">
            <button data-act="up" title="前移">↑</button>
            <button data-act="down" title="后移">↓</button>
            <button data-act="del" class="del" title="删除">✕</button>
          </div>
        </div>
        <div class="body">
          <input data-k="name" value="${esc(p.name)}" placeholder="项目名称">
          <textarea data-k="desc" rows="3" placeholder="简介（可空）">${esc(p.desc)}</textarea>
          <input data-k="link" value="${esc(p.link)}" placeholder="外链（可空，https://…）">
          <div class="meta"><span>${esc(p.date || '')}</span><span>${p.video ? '视频' : (p.cover ? '封面' : '无媒体')}</span></div>
          <div class="pj-media">
            <button class="mini" data-act="cover">换封面</button>
            <button class="mini" data-act="video">换视频</button>
            <input type="file" accept="image/*" hidden data-role="cover">
            <input type="file" accept="video/*" hidden data-role="video">
          </div>
        </div>
      </div>`;
    }).join('');
  }

  $('#projList').addEventListener('change', async (e) => {
    const el = e.target;
    const card = el.closest('.pcard'); if (!card) return;
    const id = card.dataset.id;

    if (el.type === 'file' && el.dataset.role) {
      const file = el.files && el.files[0];
      el.value = '';
      if (!file) return;
      const role = el.dataset.role;
      try {
        state('上传中…');
        if (role === 'video') {
          if (!COS.enabled && file.size > MAXV) { toast('视频超过 20MB，先压缩一下再传', true); return; }
          const s = await videoSize(file);
          state('上传中…（大视频走 COS，原样上传）');
          const u = await upOne(file, s.w, s.h, (p) => { state('上传中 ' + Math.round(p * 100) + '%'); }, 'video');
          const d = await api('/api/admin/project/save', { id, video: u.f, cover: '' });
          projects = d.projects;
        } else {
          const s = await shrink(file);
          const u = await upOne(s.file, s.w, s.h, () => { });
          const d = await api('/api/admin/project/save', { id, cover: u.f });
          projects = d.projects;
        }
        renderProjects(); state('已更新 ✓', 'ok'); toast('已更新');
      } catch (err) { state('上传失败', 'err'); toast(err.message, true); }
      return;
    }

    if (!el.dataset.k) return;
    try {
      const d = await api('/api/admin/project/save', { id, [el.dataset.k]: el.value });
      projects = d.projects; state('已保存 ✓', 'ok');
    } catch (err) { state('保存失败', 'err'); toast(err.message, true); }
  });

  $('#projList').addEventListener('click', async (e) => {
    const b = e.target.closest('button[data-act]'); if (!b) return;
    const card = b.closest('.pcard');
    const id = card.dataset.id, act = b.dataset.act;

    if (act === 'cover' || act === 'video') {
      const inp = card.querySelector('input[data-role="' + act + '"]');
      if (inp) inp.click();
      return;
    }
    if (act === 'del') {
      if (!confirm('删除这个项目？封面/视频文件会一起删掉。')) return;
      try { const d = await api('/api/admin/project/del', { id }); projects = d.projects; renderProjects(); toast('已删除'); }
      catch (err) { toast(err.message, true); }
      return;
    }
    const i = projects.findIndex(x => x.id === id);
    const j = act === 'up' ? i - 1 : i + 1;
    if (j < 0 || j >= projects.length) return;
    const ids = projects.map(x => x.id);
    const t = ids[i]; ids[i] = ids[j]; ids[j] = t;
    const mv = projects[i]; projects[i] = projects[j]; projects[j] = mv;
    renderProjects();
    try { await api('/api/admin/project/order', { ids }); } catch (err) { toast(err.message, true); }
  });

  function resetProject() {
    ['#pj_name', '#pj_date', '#pj_desc', '#pj_link'].forEach(s => { const el = $(s); if (el) el.value = ''; });
    nCoverFile = null; nVideoFile = null;
    if ($('#pjCoverPrev')) $('#pjCoverPrev').innerHTML = '';
    if ($('#pjVideoPrev')) $('#pjVideoPrev').innerHTML = '';
  }

  if ($('#pjCoverBox')) {
    const ci = $('#pjCover'), vi = $('#pjVideo');
    $('#pjCoverBox').addEventListener('click', () => ci.click());
    $('#pjVideoBox').addEventListener('click', () => vi.click());
    ci.addEventListener('change', () => {
      const f = ci.files && ci.files[0]; ci.value = '';
      if (!f) return;
      nCoverFile = f;
      $('#pjCoverPrev').innerHTML = `<img src="${URL.createObjectURL(f)}" alt="">`;
    });
    vi.addEventListener('change', () => {
      const f = vi.files && vi.files[0]; vi.value = '';
      if (!f) return;
      if (!COS.enabled && f.size > MAXV) { toast('视频超过 20MB，先压缩一下再传', true); return; }
      nVideoFile = f;
      $('#pjVideoPrev').innerHTML = `<video src="${URL.createObjectURL(f)}" preload="metadata" muted playsinline></video>`;
    });

    $('#resetProject').addEventListener('click', resetProject);

    $('#addProject').addEventListener('click', async () => {
      const name = $('#pj_name').value.trim();
      if (!name) { toast('先填项目名称', true); $('#pj_name').focus(); return; }
      try {
        state('添加中…');
        let last = await api('/api/admin/project/save', {
          name,
          desc: $('#pj_desc').value.trim(),
          link: $('#pj_link').value.trim(),
          date: $('#pj_date').value.trim()
        });
        const id = last.id;
        if (id && nCoverFile) {
          const s = await shrink(nCoverFile);
          const u = await upOne(s.file, s.w, s.h, () => { });
          last = await api('/api/admin/project/save', { id, cover: u.f });
        }
        if (id && nVideoFile) {
          const s = await videoSize(nVideoFile);
          const u = await upOne(nVideoFile, s.w, s.h, () => { }, 'video');
          last = await api('/api/admin/project/save', { id, video: u.f });
        }
        projects = last.projects || projects;
        renderProjects(); resetProject();
        state('已添加 ✓', 'ok'); toast('项目已添加，前台「项目」菜单里会出现');
      } catch (err) { state('添加失败', 'err'); toast(err.message, true); }
    });
  }

  /* ---------- 手记 ---------- */
  function renderNotes() {
    const box = $('#noteList');
    box.innerHTML = notes.map(n => `
      <div class="ncard" data-id="${esc(n.id)}">
        <div class="row">
          <input class="date" data-k="date" value="${esc(n.date)}" placeholder="2026.12.29">
          <input class="ttl" data-k="title" value="${esc(n.title)}" placeholder="标题（可空）">
          <button class="del" data-act="del">删除</button>
        </div>
        <textarea data-k="text" placeholder="内容">${esc(n.text)}</textarea>
      </div>`).join('');
    if (!notes.length) box.innerHTML = '<p class="tip">还没有手记。</p>';
  }

  $('#noteList').addEventListener('change', async (e) => {
    const el = e.target; if (!el.dataset.k) return;
    const id = el.closest('.ncard').dataset.id;
    const n = notes.find(x => x.id === id); if (!n) return;
    n[el.dataset.k] = el.value;
    try { await api('/api/admin/note/save', { id, [el.dataset.k]: el.value }); state('已保存 ✓', 'ok'); }
    catch (err) { state('保存失败', 'err'); toast(err.message, true); }
  });
  $('#noteList').addEventListener('click', async (e) => {
    if (!e.target.closest('button[data-act="del"]')) return;
    if (!confirm('删除这条手记？')) return;
    const id = e.target.closest('.ncard').dataset.id;
    try { const d = await api('/api/admin/note/del', { id }); notes = d.notes; renderNotes(); toast('已删除'); }
    catch (err) { toast(err.message, true); }
  });

  $('#addNote').addEventListener('click', async () => {
    const text = $('#n_text').value.trim();
    if (!text) { toast('内容不能为空', true); return; }
    const t = new Date();
    const date = $('#n_date').value.trim() || (t.getFullYear() + '.' + String(t.getMonth() + 1).padStart(2, '0') + '.' + String(t.getDate()).padStart(2, '0'));
    try {
      const d = await api('/api/admin/note/save', { date, title: $('#n_title').value.trim(), text });
      notes = d.notes; renderNotes();
      $('#n_text').value = ''; $('#n_title').value = ''; $('#n_date').value = '';
      toast('已添加');
    } catch (err) { toast(err.message, true); }
  });

  /* ---------- 打开记录 ---------- */
  let logDays = 1;
  function fmtTime(t) {
    const d = new Date(t), p = n => (n < 10 ? '0' + n : '' + n);
    return p(d.getMonth() + 1) + '-' + p(d.getDate()) + ' ' + p(d.getHours()) + ':' + p(d.getMinutes()) + ':' + p(d.getSeconds());
  }
  function actCls(a) {
    if (/失败/.test(a)) return 'bad';
    if (/删除/.test(a)) return 'del';
    if (/新增|登录|打开后台/.test(a)) return 'add';
    return '';
  }
  async function loadLogs() {
    const box = $('#logList');
    if (!box) return;
    box.innerHTML = '<p class="log-empty">正在读取…</p>';
    try {
      const d = await api('/api/admin/logs?days=' + logDays);
      const list = d.logs || [];
      if ($('#logTip')) {
        $('#logTip').textContent = d.mode === 'cloud'
          ? '公网后台只记改动（新增 / 修改 / 删除 / 排序 / 分类）：登录和单纯打开不单独记录，避免每打开一次就多触发一次云端构建。地点由 Cloudflare 直接给出。最多留最近 300 条。'
          : '这里记的是从后台进来的每一次打开和改动：谁、什么时间、从哪里（IP / 地点 / 设备）、做了什么。最多留最近 600 条。';
      }
      if ($('#logSum')) $('#logSum').textContent = '共 ' + (d.total || 0) + ' 条 · 本屏 ' + list.length + ' 条';
      if (!list.length) { box.innerHTML = '<p class="log-empty">这个时间段还没有记录。</p>'; return; }
      box.innerHTML = list.map(x =>
        '<div class="lrow ' + actCls(x.act) + '">'
        + '<div class="lt">' + fmtTime(x.t) + '</div>'
        + '<div class="lwho">' + esc(x.who) + '</div>'
        + '<div class="lwhere"><b>' + esc(x.loc || '查询中…') + '</b><span>' + esc(x.ip || '') + (x.dev ? ' · ' + esc(x.dev) : '') + '</span></div>'
        + '<div class="lact">' + esc(x.act) + '</div>'
        + '<div class="ltar">' + esc(x.target || '') + '</div>'
        + '</div>').join('');
    } catch (err) {
      box.innerHTML = '<p class="log-empty">读取失败：' + esc(err.message) + '</p>';
    }
  }
  if ($('#logTabs')) {
    $$('#logTabs button').forEach(b => b.addEventListener('click', () => {
      $$('#logTabs button').forEach(x => x.classList.toggle('on', x === b));
      logDays = Number(b.dataset.days) || 0;
      loadLogs();
    }));
    $('#logReload').addEventListener('click', () => { loadLogs(); toast('已刷新'); });
  }

  /* ---------- 背景音乐设置 ---------- */
  function fillMusic(m) {
    m = m || {};
    if ($('#m_title')) $('#m_title').value = m.title || '';
    if ($('#m_vol')) $('#m_vol').value = (m.vol === undefined ? 40 : m.vol);
    if ($('#m_on')) $('#m_on').value = (m.on === false ? '0' : '1');
    if ($('#m_entry')) $('#m_entry').checked = (m.entry !== false);
    if ($('#m_file')) {
      $('#m_file').textContent = m.f
        ? ('当前音频：' + m.f + (m.size ? ' · ' + (m.size / 1048576).toFixed(2) + ' MB' : ''))
        : '还没有音频文件（前台不会出现播放胶囊）';
    }
  }
  function musicPayload() {
    return {
      title: ($('#m_title').value || '').trim(),
      vol: Number($('#m_vol').value) || 0,
      on: $('#m_on').value === '1',
      entry: $('#m_entry') ? $('#m_entry').checked : true
    };
  }
  if ($('#mSave')) {
    $('#mSave').addEventListener('click', async () => {
      try {
        const d = await api('/api/admin/music/save', musicPayload());
        fillMusic(d.music); state('已保存 ✓', 'ok'); toast('音乐设置已保存');
      } catch (err) { toast(err.message, true); }
    });
    $('#m_upload').addEventListener('click', () => $('#mInp').click());
    $('#mInp').addEventListener('change', async () => {
      const f = $('#mInp').files[0]; if (!f) return;
      if (f.size > 30 * 1048576) { toast('单曲上限 30 MB', true); $('#mInp').value = ''; return; }
      state('上传中…', '');
      try {
        const r = await fetch('/api/admin/music/upload', { method: 'POST', body: f, headers: { 'Content-Type': f.type || 'application/octet-stream' } });
        const d = await r.json();
        if (!d.ok) throw new Error(d.msg || '上传失败');
        await api('/api/admin/music/save', Object.assign(musicPayload(), { title: musicPayload().title || f.name.replace(/\.[^.]+$/, '') }));
        const d2 = await api('/api/admin/all');
        fillMusic(d2.site && d2.site.music);
        state('已保存 ✓', 'ok'); toast('已加上「' + f.name + '」');
      } catch (err) { state('上传失败', 'err'); toast(err.message, true); }
      $('#mInp').value = '';
    });
    $('#m_del').addEventListener('click', async () => {
      if (!confirm('删除背景音乐文件？前台将不再出现播放胶囊。')) return;
      try {
        const d = await api('/api/admin/music/del', {});
        fillMusic(d.music); toast('已删除');
      } catch (err) { toast(err.message, true); }
    });
  }

  /* ---------- 面板切换 ---------- */
  const titles = { site: ['基本信息', '改完点保存就生效'], projects: ['项目', '新增并命名项目，前台导航里会自动出现二级菜单'], photos: ['相册', '拖拽或粘贴上传照片/视频，排序即前台顺序'], notes: ['手记', '点开就能直接改，失焦自动保存'], logs: ['打开记录', '谁、什么时候、从哪里打开和改了什么'] };
  $$('.side-nav button').forEach(b => b.addEventListener('click', () => {
    $$('.side-nav button').forEach(x => x.classList.toggle('on', x === b));
    $$('.panel').forEach(p => p.classList.toggle('on', p.id === 'panel-' + b.dataset.panel));
    const t = titles[b.dataset.panel];
    $('#panelTitle').textContent = t[0]; $('#panelSub').textContent = t[1];
    if (b.dataset.panel === 'logs') loadLogs();
  }));

  $('#logout').addEventListener('click', async () => {
    try { await fetch('/api/logout', { method: 'POST' }); } catch (e) { }
    gate();
  });
  $('#reload').addEventListener('click', () => load());

  /* ---------- 发布到公网 ---------- */
  const pubBtn = $('#publishBtn');
  const pubState = $('#pubState');
  function showPub(rec, busy) {
    if (busy) {
      pubState.className = 'pbtxt';
      pubState.innerHTML = '公网版：<b>正在发布…</b> 导出并上传中，约 20~40 秒';
      pubBtn.disabled = true; pubBtn.textContent = '发布中…';
      return;
    }
    pubBtn.disabled = false; pubBtn.textContent = '发布到公网';
    if (!rec) { pubState.className = 'pbtxt'; pubState.innerHTML = '公网版：<b>还没发布过</b>'; return; }
    pubState.className = 'pbtxt ' + (rec.ok ? 'ok' : 'err');
    pubState.innerHTML = '公网版：<b>' + (rec.ok ? '已发布' : '上次失败') + '</b>'
      + (rec.commit ? ' · ' + esc(rec.commit) : '') + (rec.at ? ' · ' + esc(rec.at) : '')
      + (rec.ok ? '' : '<br>' + esc(rec.msg || ''));
  }
  let pubTimer = 0;
  function pollPub() {
    clearTimeout(pubTimer);
    pubTimer = setTimeout(async () => {
      try {
        const d = await api('/api/admin/publish/status');
        if (d.busy) return pollPub();
        showPub(d.last, false);
        const good = d.last && d.last.ok;
        toast(good ? '发布完成，1~2 分钟后公网更新' : '这次没发布成功，看上方提示', !good);
      } catch (e) { showPub(null, false); }
    }, 2500);
  }
  async function pubStatus() {
    try {
      const d = await api('/api/admin/publish/status');
      if (d.static) {
        /* 公网后台：每次保存就直接提交到仓库，没有单独的发布动作 */
        pubState.className = 'pbtxt';
        pubState.innerHTML = '公网后台：<b>改完保存即提交</b> · 约 1~2 分钟后前台生效，不用再点发布';
        if (pubBtn) pubBtn.style.display = 'none';
        return;
      }
      showPub(d.last, d.busy);
      if (d.busy) pollPub();
    } catch (e) { showPub(null, false); }
  }
  if (pubBtn) {
    pubBtn.addEventListener('click', async () => {
      if (pubBtn.disabled) return;
      showPub(null, true);
      try {
        const r = await fetch('/api/admin/publish', {
          method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{}'
        });
        if (r.status === 401) { gate(); return; }
        const d = await r.json().catch(() => ({}));
        showPub(d, false);
        toast(d.ok ? '发布完成，1~2 分钟后公网更新' : (d.msg || '发布失败'), !d.ok);
      } catch (e) {
        showPub(null, false);
        toast('连不上服务，发布没发出去', true);
        pubStatus();
      }
    });
  }

  /* ---------- 登录 / 启动 ---------- */
  $('#loginForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    const msg = $('#gateMsg'); msg.textContent = '';
    try {
      const r = await fetch('/api/login', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ user: $('#usr').value.trim(), pwd: $('#pwd').value })
      });
      const d = await r.json();
      if (d.ok) {
        $('#pwd').value = '';
        try { localStorage.setItem('psUser', $('#usr').value.trim()); } catch (e2) { }
        boot(true);
      } else {
        msg.textContent = d.msg || '账号或密码不对';
        $('#pwd').value = ''; $('#pwd').focus();
      }
    } catch (err) { msg.textContent = '连不上服务'; }
  });

  async function load() {
    const d = await api('/api/admin/all');
    site = d.site; photos = d.photos; notes = d.notes; projects = d.projects || []; cats = d.cats || [];
    fillSite(site); fillMusic(site && site.music); renderCats(); renderPhotos(); renderProjects(); renderNotes();
    await cosStatus();
  }

  async function boot(force) {
    try {
      const r = await fetch('/api/me', { cache: 'no-store' });
      const d = await r.json();
      if (!d.ok && !force) return gate();
      $('#gate').hidden = true; $('#shell').hidden = false;
      await load();
      state('已连接');
      pubStatus();
    } catch (e) { gate(); }
  }
  boot(false);
})();


