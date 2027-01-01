import { json, authed, readSiteFull, writeSite, delFile, makeLog, pushLog } from '../../../_lib.js';
import { cosDeleteByURL } from '../cos.js';

export async function onRequestPost(context) {
  if (!(await authed(context))) return json({ ok: false, msg: '请先登录' }, 401);
  let b = {};
  try { b = await context.request.json(); } catch (e) { return json({ ok: false, msg: '请求格式不对' }, 400); }
  try {
    const { sha, data } = await readSiteFull(context.env);
    const i = data.photos.findIndex(function (x) { return x.id === b.id; });
    if (i < 0) return json({ ok: false, msg: '照片不存在' }, 404);
    const it = data.photos[i];
    const f = it.f;
    const dir = it.type === 'video' ? 'videos/' : 'photos/';
    data.photos.splice(i, 1);
    pushLog(data, makeLog(context, it.type === 'video' ? '删除视频' : '删除照片', '「' + (it.title || '未命名') + '」'));
    await writeSite(context.env, sha, data, 'admin: 删除照片');
    if (f) {
      if (/^https?:\/\//.test(f)) { try { await cosDeleteByURL(context.env, f); } catch (e) { } }
      else { try { await delFile(context.env, dir + f); } catch (e) { } }
    }
    return json({ ok: true, photos: data.photos });
  } catch (e) {
    return json({ ok: false, msg: e.message }, 500);
  }
}

