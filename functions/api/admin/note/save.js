import { json, authed, readSiteFull, writeSite, makeLog, pushLog } from '../../../_lib.js';

export async function onRequestPost(context) {
  if (!(await authed(context))) return json({ ok: false, msg: '请先登录' }, 401);
  let b = {};
  try { b = await context.request.json(); } catch (e) { return json({ ok: false, msg: '请求格式不对' }, 400); }
  try {
    const { sha, data } = await readSiteFull(context.env);
    const cut = function (s) { const v = String(s || '').trim(); return v ? (v.length > 24 ? v.slice(0, 24) + '…' : v) : '未命名'; };
    if (b.id) {
      const it = data.notes.find(function (x) { return x.id === b.id; });
      if (!it) return json({ ok: false, msg: '手记不存在' }, 404);
      ['date', 'title', 'text'].forEach(function (k) { if (b[k] !== undefined) it[k] = String(b[k]).slice(0, 4000); });
      pushLog(data, makeLog(context, '修改手记', '「' + cut(it.title || it.text) + '」'));
    } else {
      if (!String(b.text || '').trim()) return json({ ok: false, msg: '内容不能为空' }, 400);
      const nn = {
        id: 'n' + Date.now().toString(36) + Math.random().toString(36).slice(2, 5),
        date: b.date || new Date().toISOString().slice(0, 10).replace(/-/g, '.'),
        title: b.title || '', text: b.text
      };
      data.notes.unshift(nn);
      pushLog(data, makeLog(context, '新增手记', '「' + cut(nn.title || nn.text) + '」'));
    }
    await writeSite(context.env, sha, data, 'admin: 保存手记');
    return json({ ok: true, notes: data.notes });
  } catch (e) {
    return json({ ok: false, msg: e.message }, 500);
  }
}

