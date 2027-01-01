/* 云端：取消私密，把对象从 priv/ 复制回公开前缀 photos/，前台恢复公开直链 */
import { json, authed, readSiteFull, writeSite, makeLog, pushLog } from '../../../_lib.js';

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
async function signURL(env, method, key, headers, expire) {
  const now = Math.floor(Date.now() / 1000);
  const keyTime = (now - 60) + ';' + (now - 60 + (expire || 600));
  const pathname = '/' + String(key).split('/').map(qsEnc).join('/');
  const hostName = String(env.COS_HOST).replace(/^https?:\/\//, '').replace(/\/+$/, '');
  const all = { host: hostName };
  Object.keys(headers || {}).forEach(function (k) { all[k.toLowerCase()] = headers[k]; });
  const hk = Object.keys(all).sort();
  const headersStr = hk.map(function (k) { return k + '=' + qsEnc(all[k]); }).join('&');
  const httpString = String(method).toLowerCase() + '\n' + pathname + '\n\n' + headersStr + '\n';
  const signKey = hex(await hmacSha1(enc.encode(env.COS_SECRET_KEY), keyTime));
  const stringToSign = 'sha1\n' + keyTime + '\n' + (await sha1hex(httpString)) + '\n';
  const sig = hex(await hmacSha1(enc.encode(signKey), stringToSign));
  const q = [
    'q-sign-algorithm=sha1',
    'q-ak=' + env.COS_SECRET_ID,
    'q-sign-time=' + keyTime,
    'q-key-time=' + keyTime,
    'q-header-list=' + hk.join(';'),
    'q-url-param-list=',
    'q-signature=' + sig
  ].join('&');
  return String(env.COS_HOST).replace(/\/+$/, '') + pathname + '?' + q;
}
function cut(s) { const v = String(s || '').trim(); return v ? (v.length > 24 ? v.slice(0, 24) + '…' : v) : '未命名'; }

export async function onRequestPost(context) {
  if (!(await authed(context))) return json({ ok: false, msg: '请先登录' }, 401);
  const env = context.env;
  if (!env.COS_SECRET_ID || !env.COS_SECRET_KEY || !env.COS_HOST) return json({ ok: false, msg: '云端没配 COS 环境变量' }, 503);
  let b = {};
  try { b = await context.request.json(); } catch (e) { return json({ ok: false, msg: '请求格式不对' }, 400); }
  try {
    const { sha, data } = await readSiteFull(env);
    const it = data.photos.find(function (x) { return x.id === b.id; });
    if (!it) return json({ ok: false, msg: '照片不存在' }, 404);
    const base = String(env.COS_HOST).replace(/\/+$/, '');
    const host = base.replace(/^https?:\/\//, '');
    const f = String(it.f || '');
    const key = (function () {
      if (f.indexOf(base + '/priv/') === 0) return f.slice(base.length + 1);
      if (/^priv\/[A-Za-z0-9._\/-]{1,200}$/.test(f)) return f;
      return '';
    })();
    if (!key) {
      if (it.priv) delete it.priv;
      pushLog(data, makeLog(context, '取消私密', '「' + cut(it.title) + '」'));
      await writeSite(env, sha, data, '取消私密：' + it.id);
      return json({ ok: true, moved: false, photos: data.photos });
    }
    const ext = ('.' + (key.split('.').pop() || 'jpg')).toLowerCase();
    const dstKey = 'photos/' + it.id + '-' + Math.random().toString(36).slice(2, 8) + ext;
    const hdrs = { 'x-cos-copy-source': host + '/' + key };
    const r = await fetch(await signURL(env, 'PUT', dstKey, hdrs), { method: 'PUT', headers: hdrs });
    if (!r.ok) return json({ ok: false, msg: '复制回公开区失败：HTTP ' + r.status }, 502);
    it.f = base + '/' + dstKey;
    delete it.priv;
    pushLog(data, makeLog(context, '取消私密', '「' + cut(it.title) + '」（已移回公开区）'));
    await writeSite(env, sha, data, '取消私密：' + it.id);
    /* 私有对象删掉，免得留副本 */
    try {
      const delSign = await signURL(env, 'DELETE', key, {});
      await fetch(delSign, { method: 'DELETE' });
    } catch (e) { }
    return json({ ok: true, moved: true, photos: data.photos });
  } catch (e) {
    return json({ ok: false, msg: '服务端错误：' + e.message }, 500);
  }
}
