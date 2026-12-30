import { json, authed, readSite, writeSite, makeLog, pushLog } from '../../../_lib.js';

export async function onRequestPost(context) {
  if (!(await authed(context))) return json({ ok: false, msg: '请先登录' }, 401);
  let b = {};
  try { b = await context.request.json(); } catch (e) { return json({ ok: false, msg: '请求格式不对' }, 400); }
  try {
    const { sha, data } = await readSite(context.env);
    const FIELD_CN = { title: '标题', date: '日期', note: '一句话', cat: '分类' };
    const cut = function (s) { const v = String(s || '').trim(); return v ? (v.length > 24 ? v.slice(0, 24) + '…' : v) : '未命名'; };

    if (b.id) {
      const it = data.photos.find(function (x) { return x.id === b.id; });
      if (!it) return json({ ok: false, msg: '照片不存在' }, 404);
      const changed = Object.keys(FIELD_CN).filter(function (k) { return b[k] !== undefined && String(b[k]) !== String(it[k]); });
      ['title', 'date', 'note', 'cat'].forEach(function (k) { if (b[k] !== undefined) it[k] = String(b[k]).slice(0, 200); });
      if (changed.length) {
        pushLog(data, makeLog(context, '修改' + (it.type === 'video' ? '视频' : '照片'),
          '「' + cut(it.title) + '」' + changed.map(function (k) { return FIELD_CN[k]; }).join('、')
          + (changed.indexOf('cat') >= 0 ? '（分类 → ' + (it.cat || '未分类') + '）' : '')));
      }
    } else {
      if (!b.f) return json({ ok: false, msg: '缺少文件名' }, 400);
      const np = {
        id: 'p' + Date.now().toString(36) + Math.random().toString(36).slice(2, 5),
        f: b.f, w: b.w || 1000, h: b.h || 1250,
        type: b.type === 'video' ? 'video' : 'image',
        title: String(b.title || '').slice(0, 80), date: b.date || '', note: b.note || '',
        cat: String(b.cat || '').slice(0, 40)
      };
      data.photos.unshift(np);
      pushLog(data, makeLog(context, np.type === 'video' ? '新增视频' : '新增照片',
        '「' + cut(np.title) + '」' + (np.cat ? '分类 ' + np.cat : '未分类')));
    }
    await writeSite(context.env, sha, data, 'admin: 保存照片信息');
    return json({ ok: true, photos: data.photos });
  } catch (e) {
    return json({ ok: false, msg: e.message }, 500);
  }
}
