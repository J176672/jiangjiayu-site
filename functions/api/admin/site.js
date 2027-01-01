import { json, authed, readSiteFull, writeSite, makeLog, pushLog } from '../../_lib.js';

export async function onRequestPost(context) {
  if (!(await authed(context))) return json({ ok: false, msg: '请先登录' }, 401);
  let body = {};
  try { body = await context.request.json(); } catch (e) { return json({ ok: false, msg: '请求格式不对' }, 400); }
  try {
    const { sha, data } = await readSiteFull(context.env);
    data.site = Object.assign({}, data.site, body.site || {});
    if (Array.isArray(body.site && body.site.about)) data.site.about = body.site.about.filter(function (x) { return String(x).trim(); });
    pushLog(data, makeLog(context, '修改基本信息', '名字「' + (data.site.name || '未命名') + '」'));
    await writeSite(context.env, sha, data, 'admin: 更新基本信息');
    return json({ ok: true, site: data.site });
  } catch (e) {
    return json({ ok: false, msg: e.message }, 500);
  }
}
