import { json, authed, readSiteFull } from '../../_lib.js';

export async function onRequestGet(context) {
  if (!(await authed(context))) return json({ ok: false, msg: '请先登录' }, 401);
  try {
    const { data } = await readSiteFull(context.env);
    return json({ ok: true, site: data.site, photos: data.photos, notes: data.notes, projects: data.projects || [], cats: data.cats || [] });
  } catch (e) {
    return json({ ok: false, msg: e.message }, 500);
  }
}
