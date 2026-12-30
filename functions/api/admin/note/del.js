import { json, authed, readSite, writeSite } from '../../../_lib.js';

export async function onRequestPost(context) {
  if (!(await authed(context))) return json({ ok: false, msg: '请先登录' }, 401);
  let b = {};
  try { b = await context.request.json(); } catch (e) { return json({ ok: false, msg: '请求格式不对' }, 400); }
  try {
    const { sha, data } = await readSite(context.env);
    data.notes = data.notes.filter(function (x) { return x.id !== b.id; });
    await writeSite(context.env, sha, data, 'admin: 删除手记');
    return json({ ok: true, notes: data.notes });
  } catch (e) {
    return json({ ok: false, msg: e.message }, 500);
  }
}
