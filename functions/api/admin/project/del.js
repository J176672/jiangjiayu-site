import { json, authed, readSiteFull, writeSite, delFile, makeLog, pushLog } from '../../../_lib.js';
import { cosDeleteByURL } from '../cos.js';

export async function onRequestPost(context) {
  if (!(await authed(context))) return json({ ok: false, msg: '请先登录' }, 401);
  let b = {};
  try { b = await context.request.json(); } catch (e) { return json({ ok: false, msg: '请求格式不对' }, 400); }
  try {
    const { sha, data } = await readSiteFull(context.env);
    data.projects = Array.isArray(data.projects) ? data.projects : [];
    const i = data.projects.findIndex(function (x) { return x.id === b.id; });
    if (i < 0) return json({ ok: false, msg: '项目不存在' }, 404);
    const it = data.projects.splice(i, 1)[0];
    pushLog(data, makeLog(context, '删除项目', '「' + String(it.name || '未命名').slice(0, 24) + '」'));
    await writeSite(context.env, sha, data, 'admin: 删除项目 ' + (it.name || ''));
    if (it.cover) {
      if (/^https?:\/\//.test(it.cover)) { try { await cosDeleteByURL(context.env, it.cover); } catch (e) { } }
      else { try { await delFile(context.env, 'photos/' + it.cover); } catch (e) { } }
    }
    if (it.video) {
      if (/^https?:\/\//.test(it.video)) { try { await cosDeleteByURL(context.env, it.video); } catch (e) { } }
      else { try { await delFile(context.env, 'videos/' + it.video); } catch (e) { } }
    }
    return json({ ok: true, projects: data.projects });
  } catch (e) {
    return json({ ok: false, msg: e.message }, 500);
  }
}
