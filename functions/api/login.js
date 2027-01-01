import { json, makeToken } from '../_lib.js';

/* 恒定时间比较：不再按字符逐个短路，避免靠响应耗时猜密码 */
function eqConst(a, b) {
  const A = String(a || ''), B = String(b || '');
  if (A.length !== B.length) return false;
  let r = 0;
  for (let i = 0; i < A.length; i++) r |= A.charCodeAt(i) ^ B.charCodeAt(i);
  return r === 0;
}

/* 只认同源请求：别的站点从浏览器里发 POST 过来对不上 Origin 就直接拒 */
function sameOrigin(request) {
  const o = request.headers.get('Origin');
  if (!o) return true;                       /* 非浏览器客户端可能不带 Origin */
  try {
    const oh = new URL(o).host.toLowerCase();
    const host = String(request.headers.get('Host') || '').toLowerCase();
    return !!host && oh === host;
  } catch (e) {
    return false;
  }
}

export async function onRequestPost(context) {
  const env = context.env;
  const request = context.request;
  if (!sameOrigin(request)) return json({ ok: false, msg: '请求来源不对，已拒绝' }, 403);

  let body = {};
  try { body = await request.json(); } catch (e) { return json({ ok: false, msg: '请求格式不对' }, 400); }
  const user = String(body.user == null ? '' : body.user).trim();
  const pwd = String(body.pwd || '');
  const U = env.ADMIN_USER || '江家宇';
  const P = env.ADMIN_PASS || '';
  if (!P) return json({ ok: false, msg: '后台密码还没在 Cloudflare 里设置' }, 500);

  const nameOK = (user === U || user === 'admin');
  const pwdOK = eqConst(pwd, P);
  if (nameOK && pwdOK) {
    let t;
    try {
      t = await makeToken(env, 7);
    } catch (e) {
      /* SESSION_SECRET 没配就绝不签发：否则等于发给对方一个谁都能伪造的登录凭证 */
      return json({ ok: false, msg: '服务器没配置 SESSION_SECRET，无法创建登录态' }, 500);
    }
    return json({ ok: true, user: U }, 200, {
      'Set-Cookie': 'psid=' + t + '; Path=/; HttpOnly; SameSite=Lax; Secure; Max-Age=' + (7 * 86400)
    });
  }

  /* 失败固定慢 600ms 再回：脚本批量猜密码的吞吐被压到约 1.6 次/秒 */
  await new Promise(function (r) { setTimeout(r, 600); });
  return json({ ok: false, msg: '账号或密码不对' }, 401);
}
