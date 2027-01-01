/* 相册实时数据：前台刷新时先拉这里，拿到的是 COS 上的 live.json（刚存的照片立刻在）
   静态重建要一两分钟，照片不该被拖着等 */
import { json } from '../_lib.js';

export async function onRequestGet(context) {
  const env = context.env;
  if (!env || !env.COS_HOST) return json({ ok: false, msg: '没配 COS' }, 404);
  const base = String(env.COS_HOST).replace(/\/+$/, '');
  try {
    const r = await fetch(base + '/site/live.json?t=' + Date.now(), {
      headers: { 'Cache-Control': 'no-cache' }
    });
    if (!r.ok) return json({ ok: false, msg: 'HTTP ' + r.status }, 404);
    const d = await r.json();
    const all = Array.isArray(d.photos) ? d.photos : [];
    return json({
      ok: true,
      ts: Number(d.ts) || 0,
      /* live.json 是公开对象：旧版本里可能还带着私密条目，这里一律剔掉 */
      photos: all.filter(function (p) { return !(p && p.priv); }),
      cats: Array.isArray(d.cats) ? d.cats : []
    }, 200, { 'Cache-Control': 'no-store' });
  } catch (e) {
    return json({ ok: false, msg: e && e.message ? e.message : '读不到 live.json' }, 500);
  }
}
