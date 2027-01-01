import { json, makeToken } from '../_lib.js';

export async function onRequestPost(context) {
  const env = context.env;
  let body = {};
  try { body = await context.request.json(); } catch (e) { return json({ ok: false, msg: '请求格式不对' }, 400); }
  const user = String(body.user == null ? '' : body.user).trim();
  const pwd = String(body.pwd || '');
  const U = env.ADMIN_USER || '江家宇';
  const P = env.ADMIN_PASS || '';
  if (!P) return json({ ok: false, msg: '后台密码还没在 Cloudflare 里设置' }, 500);
  if ((user === U || user === 'admin') && pwd === P) {
    const t = await makeToken(env, 7);
    return json({ ok: true, user: U }, 200, {
      'Set-Cookie': 'psid=' + t + '; Path=/; HttpOnly; SameSite=Lax; Secure; Max-Age=' + (7 * 86400)
    });
  }
  return json({ ok: false, msg: '账号或密码不对' }, 401);
}
