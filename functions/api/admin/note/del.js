import { json, authed, readSiteFull, writeSite, makeLog, pushLog } from '../../../_lib.js';

export async function onRequestPost(context) {
  if (!(await authed(context))) return json({ ok: false, msg: '请先登录' }, 401);
  let b = {};
  try { b = await context.request.json(); } catch (e) { return json({ ok: false, msg: '请求格式不对' }, 400); }
  try {
    const { sha, data } = await readSiteFull(context.env);
    const old = data.notes.find(function (x) { return x.id === b.id; }) || {};
    data.notes = data.notes.filter(function (x) { return x.id !== b.id; });
    const cut = String(old.title || old.text || '').trim();
    pushLog(data, makeLog(context, '删除手记', '「' + (cut ? (cut.length > 24 ? cut.slice(0, 24) + '…' : cut) : '未命名') + '」'));
    await writeSite(context.env, sha, data, 'admin: 删除手记');
    return json({ ok: true, notes: data.notes });
  } catch (e) {
    return json({ ok: false, msg: e.message }, 500);
  }
}
