import { json, readSite } from '../_lib.js';

/* 公网首页的数据接口：前台 /api/site 读这里，返回与 site.json 同结构的内容
   （以前缺这个函数，前台拿了 404，页面只能停在"正在铺开夜色…"） */
export async function onRequestGet(context) {
  try {
    const { data } = await readSite(context.env);
    /* 双保险：万一 site.json 还是旧的（里面带着私密条目），也不往公开接口下发 */
    const photos = (data.photos || []).filter(function (p) { return !(p && p.priv); });
    return json({
      site: data.site || {},
      photos: photos,
      notes: data.notes || [],
      projects: data.projects || [],
      cats: data.cats || []
    }, 200, { 'Cache-Control': 'no-store' });
  } catch (e) {
    /* 读不到也返回一份空骨架，前台会再退回静态 site.json */
    return json({
      ok: false, msg: e.message,
      site: {}, photos: [], notes: [], projects: [], cats: []
    }, 500);
  }
}
