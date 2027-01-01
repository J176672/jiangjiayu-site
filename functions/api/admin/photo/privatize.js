/* 云端：把照片搬进 COS 私有区 priv/（原图从站内取，绝不经过明文外链） */
import { json, authed, readSiteFull, writeSite, makeLog, pushLog, delFile } from '../../../_lib.js';
import { cosDeleteByURL } from '../cos.js';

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
  /* COS 要求 host 必须参与签名，其余自定义头（如 x-cos-acl）也要一并对上 */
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
function privKeyOf(f, base) {
  const s = String(f || '');
  if (base && s.indexOf(base + '/priv/') === 0) return s.slice(base.length + 1);
  if (/^priv\/[A-Za-z0-9._\/-]{1,200}$/.test(s)) return s;
  return '';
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
    let dstKey = '';
    let moved = true;

    if (privKeyOf(f, base)) {
      moved = false;
    } else if (/^https?:\/\//.test(f)) {
      if (f.indexOf(base + '/') !== 0) return json({ ok: false, msg: '这张不在本站 COS 里' }, 400);
      const srcKey = f.slice(base.length + 1);
      dstKey = 'priv/' + srcKey.split('/').pop();
      const hdrs = { 'x-cos-copy-source': host + '/' + srcKey, 'x-cos-acl': 'private' };
      const r = await fetch(await signURL(env, 'PUT', dstKey, hdrs), { method: 'PUT', headers: hdrs });
      if (!r.ok) return json({ ok: false, msg: '复制到私有区失败：HTTP ' + r.status }, 502);
      /* 复制成功就把公开区那份删掉，否则原地址还能匿名看 */
      try { await cosDeleteByURL(env, f); } catch (e) { }
    } else {
      const origin = new URL(context.request.url).origin;
      const name = f.split('/').pop();
      const dir = it.type === 'video' ? '/videos/' : '/photos/';
      const src = await fetch(origin + dir + encodeURIComponent(name));
      if (!src.ok) return json({ ok: false, msg: '取原图失败：HTTP ' + src.status }, 502);
      const buf = await src.arrayBuffer();
      const ct = src.headers.get('content-type') || 'image/jpeg';
      const ext = ('.' + (name.split('.').pop() || 'jpg')).toLowerCase();
      dstKey = 'priv/' + it.id + '-' + Math.random().toString(36).slice(2, 8) + ext;
      const hdrs = { 'content-type': ct, 'x-cos-acl': 'private' };
      const r = await fetch(await signURL(env, 'PUT', dstKey, hdrs), {
        method: 'PUT',
        headers: { 'Content-Type': ct, 'x-cos-acl': 'private' },
        body: buf
      });
      if (!r.ok) return json({ ok: false, msg: '上传私有区失败：HTTP ' + r.status }, 502);
      /* 站内那份公开副本也删掉，别留在仓库里被匿名访问 */
      try { await delFile(env, dir.slice(1) + '/' + name); } catch (e) { }
    }

    if (dstKey) it.f = base + '/' + dstKey;
    it.priv = true;
    pushLog(data, makeLog(context, '设为私密', '「' + cut(it.title) + '」' + (moved ? '（已搬进私有区，公开地址失效）' : '（已在私有区）')));
    await writeSite(env, sha, data, '设为私密：' + it.id);
    return json({ ok: true, moved: moved, photos: data.photos });
  } catch (e) {
    return json({ ok: false, msg: '服务端错误：' + e.message }, 500);
  }
}
