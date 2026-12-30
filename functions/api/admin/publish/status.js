import { json, authed } from '../../../_lib.js';

/* 公网版：改完直接提交到 GitHub 并触发重建，没有单独的"发布"动作 */
export async function onRequestGet(context) {
  if (!(await authed(context))) return json({ ok: false, msg: '请先登录' }, 401);
  return json({ ok: true, busy: false, static: true, last: null });
}
