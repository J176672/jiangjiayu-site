/* 私密对象取签名直链：凭证有效才签，签出来的地址 10 分钟内可读，且只对 priv/ 前缀生效 */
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
  const httpString = 'get\n' + pathname + '\n\n' + 'host=' + qsEnc(String(env.COS_HOST).replace(/^https?:\/\//, '').replace(/\/+$/, '')) + '\n';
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

function keyOf(f, base) {
  const s = String(f || '');
  if (base && s.indexOf(base + '/priv/') === 0) return s.slice(base.length + 1);
  if (/^priv\/[A-Za-z0-9._\/-]{1,200}$/.test(s)) return s;
  return '';
}

export async function onRequestGet(context) {
  const env = context.env;
  const u = new URL(context.request.url);
  const token = String(u.searchParams.get('token') || '');
  const f = String(u.searchParams.get('f') || '');
  const i = token.indexOf('.');
  if (i < 0) return json({ ok: false, msg: '请先输入密码' }, 403);
  const exp = Number(token.slice(0, i));
  const sig = token.slice(i + 1);
  if (!exp || exp * 1000 < Date.now()) return json({ ok: false, msg: '凭证过期，重新输入密码' }, 403);
  const secret = String(env.COS_SECRET_KEY || 'jj-priv-2026');
  const want = (await hmacHex(secret, 'priv-token-v1|' + exp)).slice(0, 40);
  if (sig !== want) return json({ ok: false, msg: '凭证无效' }, 403);

  const base = String(env.COS_HOST || '').replace(/\/+$/, '');
  const key = keyOf(f, base);
  if (!key) return json({ ok: false, msg: '不是私密对象' }, 400);
  /* 相册加载用 600 秒；「直链」给别人看时最多放宽到 1 小时 */
  const ttlWant = Number(u.searchParams.get('ttl')) || 600;
  const ttl = Math.min(Math.max(ttlWant, 60), 3600);
  const url = await signGet(env, key, ttl);
  return json({ ok: true, url: url, ttl: ttl });
}
