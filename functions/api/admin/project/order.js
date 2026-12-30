import { json, authed, readSite, writeSite } from '../../../_lib.js';

export async function onRequestPost(context) {
  if (!(await authed(context))) return json({ ok: false, msg: '请先登录' }, 401);
  let b = {};
  try { b = await context.request.json(); } catch (e) { return json({ ok: false, msg: '请求格式不对' }, 400); }
  try {
    const { sha, data } = await readSite(context.env);
    data.projects = Array.isArray(data.projects) ? data.projects : [];
    const ids = Array.isArray(b.ids) ? b.ids : [];
    data.projects.sort(function (x, y) {
      const ix = ids.indexOf(x.id), iy = ids.indexOf(y.id);
      return (ix < 0 ? 999 : ix) - (iy < 0 ? 999 : iy);
    });
    await writeSite(context.env, sha, data, 'admin: 项目排序');
    return json({ ok: true, projects: data.projects });
  } catch (e) {
    return json({ ok: false, msg: e.message }, 500);
  }
}
