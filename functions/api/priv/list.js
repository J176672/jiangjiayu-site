/* 私密相册清单：凭密码换到的凭证才下发条目（标题、备注、COS 私有 key）
   清单文件在 COS 私有区 priv/list.json，公开的 site.json / live.json 里一个字都没有。 */
import { json, checkPrivToken, readPrivList } from '../../_lib.js';

export async function onRequestGet(context) {
  const env = context.env;
  const u = new URL(context.request.url);
  const chk = await checkPrivToken(env, String(u.searchParams.get('token') || ''));
  if (!chk.ok) return json({ ok: false, msg: chk.msg || '凭证无效' }, 403, { 'Cache-Control': 'no-store' });

  try {
    const priv = await readPrivList(env);
    /* 只下发前台画图需要的字段，别的（比如上传者、内部标记）不外带 */
    const photos = (priv.photos || []).map(function (p) {
      return {
        id: p.id, type: p.type, title: p.title, date: p.date, note: p.note,
        cat: p.cat, f: p.f, w: p.w, h: p.h, priv: true
      };
    });
    return json({ ok: true, photos: photos, cats: priv.cats || [], exp: chk.exp || 0 }, 200, { 'Cache-Control': 'no-store' });
  } catch (e) {
    return json({ ok: false, msg: '读不到私密清单' }, 500, { 'Cache-Control': 'no-store' });
  }
}
