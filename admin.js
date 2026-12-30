/* 个人主页 · 后��� */
(function () {
  'use strict';
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => Array.prototype.slice.call((r || document).querySelectorAll(s));

  let site = {}, photos = [], notes = [];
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
  function renderPhotos() {
    const box = $('#photoList');
    box.innerHTML = photos.map((p, i) => `
      <div class="pcard" data-id="${esc(p.id)}">
        <div class="thumb">
          <img src="/uploads/${esc(p.f)}" alt="" loading="lazy">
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
          <div class="meta"><span>${esc(p.date)}</span><span>${p.w}×${p.h}</span></div>
        </div>
      </div>`).join('');
  }

  $('#photoList').addEventListener('change', async (e) => {
    const inp = e.target;
    if (inp.tagName !== 'INPUT' || !inp.dataset.k) return;
    const card = inp.closest('.pcard');
    const id = card.dataset.id;
    const p = photos.find(x => x.id === id); if (!p) return;
    p[inp.dataset.k] = inp.value;
    try {
      await api('/api/admin/photo/save', { id, [inp.dataset.k]: inp.value });
      state('已保存 ✓', 'ok');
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
        photos = d.photos; renderPhotos(); toast('已删除');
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

  function upOne(file, w, h, onProg) {
    return new Promise((ok, no) => {
      const xhr = new XMLHttpRequest();
      xhr.open('POST', '/api/admin/upload?w=' + (w || 0) + '&h=' + (h || 0));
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

  async function uploadFiles(files) {
    const list = Array.prototype.slice.call(files).filter(f => /^image\//.test(f.type));
    if (!list.length) { toast('只支持图片', true); return; }
    const bar = $('#bar'), fill = $('#bar i'), lab = $('#bar em');
    bar.hidden = false;
    let done = 0;
    for (const f of list) {
      try {
        const s = await shrink(f);
        const d = await upOne(s.file, s.w, s.h, (p) => {
          fill.style.width = Math.round(((done + p) / list.length) * 100) + '%';
          lab.textContent = `上传中 ${done + 1}/${list.length} · ${f.name}`;
        });
        const today = new Date();
        const date = today.getFullYear() + '.' + String(today.getMonth() + 1).padStart(2, '0') + '.' + String(today.getDate()).padStart(2, '0');
        const r = await api('/api/admin/photo/save', { f: d.f, w: d.w, h: d.h, title: f.name.replace(/\.[^.]+$/, '').slice(0, 30), date, note: '' });
        photos = r.photos;
      } catch (e) { toast(f.name + '：' + e.message, true); }
      done++;
    }
    fill.style.width = '100%';
    lab.textContent = `完成 ${list.length} 张`;
    renderPhotos();
    setTimeout(() => { bar.hidden = true; fill.style.width = '0'; }, 1400);
  }

  const drop = $('#drop'), fileInp = $('#file');
  drop.addEventListener('click', () => fileInp.click());
  fileInp.addEventListener('change', () => { uploadFiles(fileInp.files); fileInp.value = ''; });
  ['dragenter', 'dragover'].forEach(t => drop.addEventListener(t, (e) => { e.preventDefault(); drop.classList.add('over'); }));
  ['dragleave', 'drop'].forEach(t => drop.addEventListener(t, (e) => { e.preventDefault(); drop.classList.remove('over'); }));
  drop.addEventListener('drop', (e) => { if (e.dataTransfer && e.dataTransfer.files) uploadFiles(e.dataTransfer.files); });
  document.addEventListener('paste', (e) => {
    if (!photos.length && $('#panel-photos').classList.contains('on') === false) return;
    const items = (e.clipboardData || {}).items || [];
    const files = [];
    for (const it of items) if (it.kind === 'file') { const f = it.getAsFile(); if (f) files.push(f); }
    if (files.length) uploadFiles(files);
  });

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

  /* ---------- 面板切换 ---------- */
  const titles = { site: ['基本信息', '改完点保存就生效'], photos: ['相册', '拖拽或粘贴上传，排序即前台顺序'], notes: ['手记', '点开就能直接改，失焦自动保存'] };
  $$('.side-nav button').forEach(b => b.addEventListener('click', () => {
    $$('.side-nav button').forEach(x => x.classList.toggle('on', x === b));
    $$('.panel').forEach(p => p.classList.toggle('on', p.id === 'panel-' + b.dataset.panel));
    const t = titles[b.dataset.panel];
    $('#panelTitle').textContent = t[0]; $('#panelSub').textContent = t[1];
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
    site = d.site; photos = d.photos; notes = d.notes;
    fillSite(site); renderPhotos(); renderNotes();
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
