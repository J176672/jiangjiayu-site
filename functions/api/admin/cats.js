import { json, authed, readSite, writeSite, normCats } from '../../../_lib.js';

/* 相册分类：整份列表为准（后台增删都调这里），删掉的分类会把照片归到未分类 */
export async function onRequestPost(context) {
  if (!(await authed(context))) return json({ ok: false, msg: '请先登录' }, 401);
  let b = {};
  try { b = await context.request.json(); } catch (e) { return json({ ok: false, msg: '请求格式不对' }, 400); }
  try {
    const { sha, data } = await readSite(context.env);
    data.cats = normCats(b.cats);
    data.photos.forEach(function (it) {
      if (it.cat && data.cats.indexOf(it.cat) < 0) it.cat = '';
    });
    await writeSite(context.env, sha, data, 'admin: 更新相册分类');
    return json({ ok: true, cats: data.cats, photos: data.photos });
  } catch (e) {
    return json({ ok: false, msg: e.message }, 500);
  }
}
