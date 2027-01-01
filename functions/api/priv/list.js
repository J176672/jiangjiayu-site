/* 私密相册清单：凭证有效才下发条目。
   清单本身不进 GitHub / 静态包（site.json 是人人可下载的），
   只存在 COS 私有区 priv/list.json（private-audit，非凭证读不到），
   这里凭 token 换一条 60 秒的签名地址把它读回来转给前台。
   注意：导出脚本 export-static.js 重建 deploy 时不会带出这个文件，
   所以它由 tools/publish.js 认在 cloud/ 目录里一起提交（见该脚本注释）。 */
import { json } from '../../_lib.js';
import { signURL, cosReady } from '../../_cos.js';

const enc = new TextEncoder();
const hex = (buf) => Array.from(new Uint8Array(buf)).map((b) => b.toString(16).padStart(2, '0')).join('');

async function hmacHex(text, msg) {
  const k = await crypto.subtle.importKey('raw', enc.encode(text), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  return hex(await crypto.subtle.sign('HMAC', k, enc.encode(msg)));
}

export async function onRequestGet(context) {
  const env = context.env;
  const u = new URL(context.request.url);
  const token = String(u.searchParams.get('token') || '');
  const i = token.indexOf('.');
  if (i < 0) return json({ ok: false, msg: '请先输入密码' }, 403);
  const exp = Number(token.slice(0, i));
  const sig = token.slice(i + 1);
  if (!exp || exp * 1000 < Date.now()) return json({ ok: false, msg: '凭证过期，重新输入密码' }, 403);
  const secret = String(env.COS_SECRET_KEY || 'jj-priv-2026');
  const want = (await hmacHex(secret, 'priv-token-v1|' + exp)).slice(0, 40);
  if (sig !== want) return json({ ok: false, msg: '凭证无效' }, 403);

  if (!cosReady(env)) return json({ ok: false, msg: '存储没配好，读不到私密清单' }, 500);
  try {
    const signed = await signURL(env, 'GET', 'priv/list.json', {}, {}, 60);
    const r = await fetch(signed, { headers: { 'Cache-Control': 'no-cache' } });
    if (!r.ok) return json({ ok: false, msg: '私密清单还没生成（HTTP ' + r.status + '）' }, 500);
    const d = await r.json();
    const photos = Array.isArray(d.photos) ? d.photos.filter((x) => x && x.priv).map((x) => ({
      id: x.id,
      title: x.title || '',
      date: x.date || '',
      note: x.note || '',
      cat: x.cat || '',
      f: x.f,
      w: x.w,
      h: x.h,
      type: x.type || 'image',
      priv: true
    })) : [];
    return json({ ok: true, photos: photos, cats: Array.isArray(d.cats) ? d.cats : [] });
  } catch (e) {
    return json({ ok: false, msg: '清单读取失败：' + e.message }, 500);
  }
}
