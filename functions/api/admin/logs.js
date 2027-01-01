import { json, authed, readSite, readLogs } from '../../_lib.js';

/* 公网后台的打开/操作记录：存在 COS 私有区 priv/logs.json（最多 300 条），
   不再跟着公开的 site.json 走——那里带 IP、地区、操作对象，公开等于泄露。
   说明：公网侧只记写操作（新增/修改/删除/排序/分类），不单独记"登录/打开"——
   每次多写一次 GitHub 就会多触发一次 Pages 构建，免费额度耗不起。 */
export async function onRequestGet(context) {
  if (!(await authed(context))) return json({ ok: false, msg: '请先登录' }, 401);
  try {
    const days = Number(new URL(context.request.url).searchParams.get('days')) || 0;
    const { data } = await readSite(context.env);
    const lg = await readLogs(context.env);
    /* 还没迁移的旧数据（只在 site.json 里）也照常显示 */
    const all = lg.exists ? lg.logs : (Array.isArray(data.logs) ? data.logs : []);
    let list = all;
    if (days > 0) {
      const d = new Date();
      d.setHours(0, 0, 0, 0);
      const from = days === 1 ? d.getTime() : Date.now() - days * 86400000;
      list = all.filter(function (x) { return x.t >= from; });
    }
    return json({ ok: true, mode: 'cloud', total: all.length, shown: list.length, logs: list.slice(0, 300) });
  } catch (e) {
    return json({ ok: false, msg: e.message }, 500);
  }
}
