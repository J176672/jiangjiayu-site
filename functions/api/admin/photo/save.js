import { json, authed, readSite, writeSite } from '../../../_lib.js';

export async function onRequestPost(context) {
  if (!(await authed(context))) return json({ ok: false, msg: '请先登录' }, 401);
  let b = {};
  try { b = await context.request.json(); } catch (e) { return json({ ok: false, msg: '请求格式不对' }, 400); }
  try {
    const { sha, data } = await readSite(context.env);
    if (b.id) {
      const it = data.photos.find(function (x) { return x.id === b.id; });
      if (!it) return json({ ok: false, msg: '照片不存在' }, 404);
      ['title', 'date', 'note', 'cat'].forEach(function (k) { if (b[k] !== undefined) it[k] = String(b[k]).slice(0, 200); });
    } else {
      if (!b.f) return json({ ok: false, msg: '缺少文件名' }, 400);
      data.photos.unshift({
        id: 'p' + Date.now().toString(36) + Math.random().toString(36).slice(2, 5),
        f: b.f, w: b.w || 1000, h: b.h || 1250,
        type: b.type === 'video' ? 'video' : 'image',
        title: String(b.title || '').slice(0, 80), date: b.date || '', note: b.note || '',
        cat: String(b.cat || '').slice(0, 40)
      });
    }
    await writeSite(context.env, sha, data, 'admin: 保存照片信息');
    return json({ ok: true, photos: data.photos });
  } catch (e) {
    return json({ ok: false, msg: e.message }, 500);
  }
}

