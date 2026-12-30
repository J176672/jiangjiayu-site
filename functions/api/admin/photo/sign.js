/* 后台看私密缩略图：登录态即可签名，不用再输相册密码 */
import { json, authed } from '../../../_lib.js';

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

export async function onRequestGet(context) {
  if (!(await authed(context))) return json({ ok: false, msg: '请先登录' }, 401);
  const env = context.env;
  if (!env.COS_SECRET_ID || !env.COS_SECRET_KEY || !env.COS_HOST) return json({ ok: false, msg: '云端没配 COS 环境变量' }, 503);
  const u = new URL(context.request.url);
  const base = String(env.COS_HOST).replace(/\/+$/, '');
  const f = String(u.searchParams.get('f') || '');
  const key = (function () {
    if (f.indexOf(base + '/priv/') === 0) return f.slice(base.length + 1);
    if (/^priv\/[A-Za-z0-9._\/-]{1,200}$/.test(f)) return f;
    return '';
  })();
  if (!key) return json({ ok: false, msg: '不是私密对象' }, 400);

  const now = Math.floor(Date.now() / 1000);
  const keyTime = (now - 60) + ';' + (now + 540);
  const pathname = '/' + key.split('/').map(qsEnc).join('/');
  const hostName = base.replace(/^https?:\/\//, '');
  const httpString = 'get\n' + pathname + '\n\n' + 'host=' + qsEnc(hostName) + '\n';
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
  return json({ ok: true, url: base + pathname + '?' + q, ttl: 540 });
}
