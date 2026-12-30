/* 私密相册解锁：密码换 10 分钟临时凭证
   密码不落源码，只比对 PBKDF2 派生值；凭证用 HMAC 签名，云端与本机各自独立校验。 */
import { json } from '../../_lib.js';

const SALT = 'jjpv:cloud:v1';
const ITER = 3000;                 /* 边缘 CPU 预算有限：3000 轮足够挡住在线穷举 */
const HASH = '42e6842de3a317e422057343ad645ab4c8d0c81584a7d9fd9ee1abef070e846f';
const TTL = 600;

const enc = new TextEncoder();
const hex = (buf) => Array.from(new Uint8Array(buf)).map((b) => b.toString(16).padStart(2, '0')).join('');

async function hmacHex(keyText, msg) {
  const k = await crypto.subtle.importKey('raw', enc.encode(keyText), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  return hex(await crypto.subtle.sign('HMAC', k, enc.encode(msg)));
}

export async function onRequestPost(context) {
  let b = {};
  try { b = await context.request.json(); } catch (e) { return json({ ok: false, msg: '请求格式不对' }, 400); }
  const pwd = String(b.pwd || '');
  if (!pwd) return json({ ok: false, msg: '请输入密码' }, 400);
  try {
    const k = await crypto.subtle.importKey('raw', enc.encode(pwd), 'PBKDF2', false, ['deriveBits']);
    const bits = await crypto.subtle.deriveBits({ name: 'PBKDF2', salt: enc.encode(SALT), iterations: ITER, hash: 'SHA-256' }, k, 256);
    if (hex(bits) !== HASH) return json({ ok: false, msg: '密码不对' }, 403);
    const exp = Math.floor(Date.now() / 1000) + TTL;
    const secret = String(context.env.COS_SECRET_KEY || 'jj-priv-2026');
    const sig = (await hmacHex(secret, 'priv-token-v1|' + exp)).slice(0, 40);
    return json({ ok: true, token: exp + '.' + sig, exp: exp });
  } catch (e) {
    return json({ ok: false, msg: '校验失败：' + e.message }, 500);
  }
}
