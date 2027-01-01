import { json, authed, readSiteFull, writeSite, makeLog, pushLog } from '../../../_lib.js';

export async function onRequestPost(context) {
  if (!(await authed(context))) return json({ ok: false, msg: '请先登录' }, 401);
  let b = {};
  try { b = await context.request.json(); } catch (e) { return json({ ok: false, msg: '请求格式不对' }, 400); }
  try {
    const { sha, data } = await readSiteFull(context.env);
    const FIELD_CN = { title: '标题', date: '日期', note: '一句话', cat: '分类' };
    const cut = function (s) { const v = String(s || '').trim(); return v ? (v.length > 24 ? v.slice(0, 24) + '…' : v) : '未命名'; };

    if (b.id) {
      const it = data.photos.find(function (x) { return x.id === b.id; });
      if (!it) return json({ ok: false, msg: '照片不存在' }, 404);
      const changed = Object.keys(FIELD_CN).filter(function (k) { return b[k] !== undefined && String(b[k]) !== String(it[k]); });
      ['title', 'date', 'note', 'cat'].forEach(function (k) { if (b[k] !== undefined) it[k] = String(b[k]).slice(0, 200); });
      /* 私密：布尔开关，勾上就只在「私密相册」里出现（要密码才看得到） */
      let privChanged = false;
      if (b.priv !== undefined) {
        const v = !!b.priv;
        if (!!it.priv !== v) { if (v) it.priv = true; else delete it.priv; privChanged = true; if (!changed.length) changed.push('priv'); }
      }
      if (changed.length || privChanged) {
        pushLog(data, makeLog(context, '修改' + (it.type === 'video' ? '视频' : '照片'),
          '「' + cut(it.title) + '」' + changed.map(function (k) { return FIELD_CN[k] || '私密'; }).join('、')
          + (privChanged ? '（' + (it.priv ? '改为私密' : '改回公开') + '）' : '')
          + (changed.indexOf('cat') >= 0 ? '（分类 → ' + (it.cat || '未分类') + '）' : '')));
      }
    } else if (Array.isArray(b.items) && b.items.length) {
      /* 一次传多张：一批只提交一次，公网也只重建一次 */
      const made = [];
      b.items.slice().reverse().forEach(function (x) {
        if (!x || !x.f) return;
        const np = {
          id: 'p' + Date.now().toString(36) + Math.random().toString(36).slice(2, 5),
          f: x.f, w: x.w || 1000, h: x.h || 1250,
          type: x.type === 'video' ? 'video' : 'image',
          title: String(x.title || '').slice(0, 80), date: String(x.date || '').slice(0, 40),
          note: String(x.note || '').slice(0, 200), cat: String(x.cat || '').slice(0, 40)
        };
        data.photos.unshift(np);
        made.push(np);
      });
      if (!made.length) return json({ ok: false, msg: '没有可保存的内容' }, 400);
      pushLog(data, makeLog(context, made.length > 1 ? '批量新增内容' : (made[0].type === 'video' ? '新增视频' : '新增照片'),
        made.length > 1
          ? ('一次传了 ' + made.length + ' 个，第一张「' + cut(made[0].title) + '」')
          : ('「' + cut(made[0].title) + '」' + (made[0].cat ? '分类 ' + made[0].cat : '未分类'))));
    } else {
      if (!b.f) return json({ ok: false, msg: '缺少文件名' }, 400);
      const np = {
        id: 'p' + Date.now().toString(36) + Math.random().toString(36).slice(2, 5),
        f: b.f, w: b.w || 1000, h: b.h || 1250,
        type: b.type === 'video' ? 'video' : 'image',
        title: String(b.title || '').slice(0, 80), date: b.date || '', note: b.note || '',
        cat: String(b.cat || '').slice(0, 40)
      };
      if (b.priv) np.priv = true;
      data.photos.unshift(np);
      pushLog(data, makeLog(context, np.type === 'video' ? '新增视频' : '新增照片',
        '「' + cut(np.title) + '」' + (np.cat ? '分类 ' + np.cat : '未分类') + (np.priv ? '（私密）' : '')));
    }
    await writeSite(context.env, sha, data, 'admin: 保存照片信息');
    return json({ ok: true, photos: data.photos });
  } catch (e) {
    return json({ ok: false, msg: e.message }, 500);
  }
}
