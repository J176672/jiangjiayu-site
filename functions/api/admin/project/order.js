import { json, authed, readSiteFull, writeSite, makeLog, pushLog } from '../../../_lib.js';

export async function onRequestPost(context) {
  if (!(await authed(context))) return json({ ok: false, msg: '请先登录' }, 401);
  let b = {};
  try { b = await context.request.json(); } catch (e) { return json({ ok: false, msg: '请求格式不对' }, 400); }
  try {
    const { sha, data } = await readSiteFull(context.env);
    data.projects = Array.isArray(data.projects) ? data.projects : [];
    const ids = Array.isArray(b.ids) ? b.ids : [];
    data.projects.sort(function (x, y) {
      const ix = ids.indexOf(x.id), iy = ids.indexOf(y.id);
      return (ix < 0 ? 999 : ix) - (iy < 0 ? 999 : iy);
    });
    const first = data.projects[0] || {};
    pushLog(data, makeLog(context, '调整项目顺序', '把「' + String(first.name || '未命名').slice(0, 24) + '」放到第一位'));
    await writeSite(context.env, sha, data, 'admin: 项目排序');
    return json({ ok: true, projects: data.projects });
  } catch (e) {
    return json({ ok: false, msg: e.message }, 500);
  }
}
