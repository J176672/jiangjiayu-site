import { json, authed, readSiteFull, writeSite, delFile, makeLog, pushLog } from '../../../_lib.js';
import { cosDeleteByURL } from '../cos.js';

export async function onRequestPost(context) {
  if (!(await authed(context))) return json({ ok: false, msg: '请先登录' }, 401);
  let b = {};
  try { b = await context.request.json(); } catch (e) { return json({ ok: false, msg: '请求格式不对' }, 400); }
  try {
    const { sha, data } = await readSiteFull(context.env);
    data.projects = Array.isArray(data.projects) ? data.projects : [];
    const KEYS = ['name', 'desc', 'date', 'link', 'cover', 'video'];

    if (b.id) {
      const it = data.projects.find(function (x) { return x.id === b.id; });
      if (!it) return json({ ok: false, msg: '项目不存在' }, 404);
      const oldCover = it.cover || '', oldVideo = it.video || '';
      KEYS.forEach(function (k) { if (b[k] !== undefined) it[k] = String(b[k]).slice(0, 400); });
      if (!String(it.name || '').trim()) it.name = '未命名项目';
      pushLog(data, makeLog(context, '修改项目', '「' + String(it.name).slice(0, 24) + '」'));
      await writeSite(context.env, sha, data, 'admin: 更新项目 ' + it.name);
      if (oldCover && oldCover !== it.cover) {
        if (/^https?:\/\//.test(oldCover)) { try { await cosDeleteByURL(context.env, oldCover); } catch (e) { } }
        else { try { await delFile(context.env, 'photos/' + oldCover); } catch (e) { } }
      }
      if (oldVideo && oldVideo !== it.video) {
        if (/^https?:\/\//.test(oldVideo)) { try { await cosDeleteByURL(context.env, oldVideo); } catch (e) { } }
        else { try { await delFile(context.env, 'videos/' + oldVideo); } catch (e) { } }
      }
      return json({ ok: true, id: it.id, projects: data.projects });
    }

    const name = String(b.name || '').trim();
    if (!name) return json({ ok: false, msg: '项目名称不能为空' }, 400);
    const it = {
      id: 'j' + Date.now().toString(36) + Math.random().toString(36).slice(2, 5),
      name: name.slice(0, 60),
      desc: String(b.desc || '').slice(0, 400),
      date: String(b.date || '').slice(0, 40),
      link: String(b.link || '').slice(0, 400),
      cover: String(b.cover || ''),
      video: String(b.video || '')
    };
    data.projects.push(it);
    pushLog(data, makeLog(context, '新增项目', '「' + String(it.name).slice(0, 24) + '」'));
    await writeSite(context.env, sha, data, 'admin: 新增项目 ' + it.name);
    return json({ ok: true, id: it.id, projects: data.projects });
  } catch (e) {
    return json({ ok: false, msg: e.message }, 500);
  }
}
