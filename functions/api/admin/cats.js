import { json, authed, readSiteFull, writeSite, normCats, makeLog, pushLog } from '../../_lib.js';

/* 相册分类：整份列表为准（后台增删改都调这里）。
   - 带 rename:{from,to} 时先把挂旧名的照片挪到新名，再清孤儿，改名不会把照片打回未分类
   - 删掉的分类，里面的照片归到未分类 */
export async function onRequestPost(context) {
  if (!(await authed(context))) return json({ ok: false, msg: '请先登录' }, 401);
  let b = {};
  try { b = await context.request.json(); } catch (e) { return json({ ok: false, msg: '请求格式不对' }, 400); }
  try {
    const { sha, data } = await readSiteFull(context.env);

    const rn = b.rename || {};
    let renamed = '';
    if (rn && typeof rn.from === 'string' && typeof rn.to === 'string'
        && rn.from.trim() && rn.to.trim() && rn.from.trim() !== rn.to.trim()) {
      const from = rn.from.trim(), to = rn.to.trim();
      data.photos.forEach(function (it) { if (it.cat === from) it.cat = to; });
      renamed = from + ' → ' + to;
    }

    data.cats = normCats(b.cats);
    data.photos.forEach(function (it) {
      if (it.cat && data.cats.indexOf(it.cat) < 0) it.cat = '';
    });
    pushLog(data, makeLog(context, '更新分类',
      renamed ? '改名 ' + renamed : ('共 ' + data.cats.length + ' 类：' + data.cats.join('、'))));
    await writeSite(context.env, sha, data, 'admin: 更新相册分类' + (renamed ? '（改名 ' + renamed + '）' : ''));
    return json({ ok: true, cats: data.cats, photos: data.photos, renamed: renamed });
  } catch (e) {
    return json({ ok: false, msg: e.message }, 500);
  }
}
