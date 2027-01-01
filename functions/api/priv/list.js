/* 私密相册清单：凭证有效才下发条目。
   清单本身不进 GitHub / 静态包（site.json 是人人可下载的），
   只存在 COS 私有区 priv/list.json（私有读），这里凭 token 换一条 60 秒的
   签名地址读回来转给前台。签名实现与 priv/sign.js 完全一致：COS 的 GET
   签名要求把 host 放进 httpString，直接用 _cos.js 的 PUT 签名会 403。 */
import { json } from '../../_lib.js';

const enc = new TextEncoder();
const hex = (buf) => Array.from(new Uint8Array(buf)).map((b) => b.toString(16).padStart(2, '0')).join('');
function qsEnc(s) {
  return encodeURIComponent(String(s)).replace(/[!'()*]/g, (c) => '%' + c.charCodeAt(0).toString(16).toUpperCase());
}
async function sha1hex(s) { return hex(await crypto.subtle.digest('SHA-1', enc.encode(s))); }
async function hmacSha1(keyBytes, msg) {
  const k = await crypto.subtle.importKey('raw', keyBytes, { name: 'HMAC', hash: 'SHA-1' }, false, ['sign']);
  return new Uint8Array(await crypto.subtle.sign('HMAC', k, enc.encode(msg)));
}
async function hmacHex(text, msg) {
  const k = await crypto.subtle.importKey('raw', enc.encode(text), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  return hex(await crypto.subtle.sign('HMAC', k, enc.encode(msg)));
}
function pathOf(key) {
  return '/' + String(key).split('/').map((p) => qsEnc(p)).join('/');
}
async function signGet(env, key, ttl) {
  const now = Math.floor(Date.now() / 1000);
  const keyTime = (now - 60) + ';' + (now + (ttl || 600));
  const pathname = pathOf(key);
  const hostClean = String(env.COS_HOST).replace(/^https?:\/\//, '').replace(/\/+$/, '');
  const httpString = 'get\n' + pathname + '\n\n' + 'host=' + qsEnc(hostClean) + '\n';
  const signKey = hex(await hmacSha1(enc.encode(env.COS_SECRET_KEY), keyTime));
  const stringToSign = 'sha1\n' + keyTime + '\n' + (await sha1hex(httpString)) + '\n';
  const sig = hex(await hmacSha1(enc.encode(signKey), stringToSign));
  const q = [
    'q-sign-algorithm=sha1',
    'q-ak=' + env.COS_SECRET_ID,
    'q-sign-time=' + keyTime,
    'q-key-time=' + keyTime,
    'q-header-list=host',
    'q-url-param-list=',
    'q-signature=' + sig
  ].join('&');
  return String(env.COS_HOST).replace(/\/+$/, '') + pathname + '?' + q;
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

  try {
    const signed = await signGet(env, 'priv/list.json', 60);
    const r = await fetch(signed);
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
