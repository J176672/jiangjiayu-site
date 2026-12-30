/* 腾讯云 COS 直传通道：给后台生成预签名 URL（浏览器直连 COS，不经 Worker 中转大流量）
   op=status        查是否已配置
   op=put-sign      小文件单次 PUT 预签名
   op=mpu-create    大文件分片：创建
   op=mpu-sign      大文件分片：签第 N 片
   op=mpu-complete  大文件分片：完成
   op=mpu-abort     大文件分片：放弃
   op=del           删对象
   op=cors          一次性给 bucket 配 CORS
   环境变量：COS_SECRET_ID / COS_SECRET_KEY / COS_BUCKET / COS_REGION / COS_HOST */

import { json, authed } from '../../_lib.js';

const MAX_SINGLE = 200 * 1024 * 1024;
const MAX_MPU = 40 * 1024 * 1024 * 1024;

const enc = new TextEncoder();
const hex = (buf) => Array.from(new Uint8Array(buf)).map((b) => b.toString(16).padStart(2, '0')).join('');

async function sha1hex(s) {
  return hex(await crypto.subtle.digest('SHA-1', enc.encode(s)));
}

async function hmacSha1(keyBytes, msg) {
  const k = await crypto.subtle.importKey('raw', keyBytes, { name: 'HMAC', hash: 'SHA-1' }, false, ['sign']);
  return new Uint8Array(await crypto.subtle.sign('HMAC', k, enc.encode(msg)));
}

/* COS 要求 key 小写、按字典序、url 编码 */
function qsEncode(s) {
  return encodeURIComponent(String(s)).replace(/[!'()*]/g, (c) => '%' + c.charCodeAt(0).toString(16).toUpperCase());
}

function buildQueryString(params) {
  return Object.keys(params).sort().map((k) => k.toLowerCase() + '=' + qsEncode(params[k])).join('&');
}

function pathOf(key) {
  return '/' + String(key).split('/').map((p) => qsEncode(p)).join('/');
}

/* 生成 COS 预签名 URL（签名放 query 上，浏览器可直接 PUT） */
async function signURL(env, method, key, params, headers, expire) {
  const now = Math.floor(Date.now() / 1000);
  const start = now - 60;
  const end = start + (expire || 3600);
  const keyTime = start + ';' + end;

  const pathname = pathOf(key);
  const qs = buildQueryString(params || {});
  const headerPairs = Object.keys(headers || {}).map((k) => k.toLowerCase() + '=' + qsEncode(headers[k])).sort();
  const headersStr = headerPairs.join('&');
  const headerList = Object.keys(headers || {}).map((k) => k.toLowerCase()).sort().join(';');
  const paramList = Object.keys(params || {}).map((k) => k.toLowerCase()).sort().join(';');

  const httpString = method.toLowerCase() + '\n' + pathname + '\n' + qs + '\n' + headersStr + '\n';
  const signKey = hex(await hmacSha1(enc.encode(env.COS_SECRET_KEY), keyTime));
  const stringToSign = 'sha1\n' + keyTime + '\n' + (await sha1hex(httpString)) + '\n';
  const signature = hex(await hmacSha1(enc.encode(signKey), stringToSign));

  const authParams = Object.assign({}, params || {}, {
    'q-sign-algorithm': 'sha1',
    'q-ak': env.COS_SECRET_ID,
    'q-sign-time': keyTime,
    'q-key-time': keyTime,
    'q-header-list': headerList,
    'q-url-param-list': paramList,
    'q-signature': signature
  });
  const q = Object.keys(authParams).map((k) => {
    const v = authParams[k];
    const rawSemi = (k === 'q-sign-time' || k === 'q-key-time' || k === 'q-header-list' || k === 'q-url-param-list');
    const val = rawSemi ? qsEncode(v).replace(/%3B/gi, ';') : qsEncode(v);
    return k + '=' + val;
  }).join('&');
  return String(env.COS_HOST).replace(/\/+$/, '') + pathname + '?' + q;
}

function ready(env) {
  return !!(env.COS_SECRET_ID && env.COS_SECRET_KEY && env.COS_BUCKET && env.COS_HOST);
}

/* 供删除接口调用：媒体地址是本 bucket 的 COS 对象时，删掉该对象 */
export async function cosDeleteByURL(env, url) {
  if (!ready(env)) return false;
  const base = String(env.COS_HOST).replace(/\/+$/, '');
  const s = String(url || '');
  if (s.indexOf(base + '/') !== 0) return false;
  const key = s.slice(base.length + 1);
  if (!key) return false;
  try {
    const u = await signURL(env, 'DELETE', key, {}, {}, 600);
    const r = await fetch(u, { method: 'DELETE' });
    return r.ok || r.status === 404;
  } catch (e) { return false; }
}

function pubURL(env, key) {
  return String(env.COS_HOST).replace(/\/+$/, '') + '/' + key;
}

function safeKey(k) {
  const s = String(k || '');
  if (!/^(videos|photos)\/[A-Za-z0-9._-]{1,120}$/.test(s)) return '';
  return s;
}

export async function onRequestPost(context) {
  const env = context.env;
  const url = new URL(context.request.url);
  const op = url.searchParams.get('op') || 'status';

  if (op === 'status') {
    return json({ ok: true, enabled: ready(env), host: env.COS_HOST || '', bucket: env.COS_BUCKET || '', maxSingle: MAX_SINGLE, maxMpu: MAX_MPU });
  }

  if (!(await authed(context))) return json({ ok: false, msg: '请先登录' }, 401);
  if (!ready(env)) return json({ ok: false, msg: 'COS 还没配置（缺 COS_SECRET_ID / COS_SECRET_KEY / COS_BUCKET / COS_HOST）' }, 503);

  let b = {};
  try { b = await context.request.json(); } catch (e) { }

  try {
    if (op === 'put-sign') {
      const key = safeKey(b.key);
      if (!key) return json({ ok: false, msg: '文件名不合法' }, 400);
      const size = Number(b.size) || 0;
      if (!size) return json({ ok: false, msg: '文件是空的' }, 400);
      if (size > MAX_SINGLE) return json({ ok: false, msg: '超过单次上限，改用分片上传' }, 413);
      const ct = String(b.type || 'application/octet-stream');
      const u = await signURL(env, 'PUT', key, {}, { 'content-type': ct }, 3600);
      return json({ ok: true, key: key, url: u, publicUrl: pubURL(env, key), contentType: ct });
    }

    if (op === 'mpu-create') {
      const key = safeKey(b.key);
      if (!key) return json({ ok: false, msg: '文件名不合法' }, 400);
      const size = Number(b.size) || 0;
      if (size > MAX_MPU) return json({ ok: false, msg: '超过 40GB，请先剪短一些' }, 413);
      const ct = String(b.type || 'application/octet-stream');
      const u = await signURL(env, 'POST', key, { uploads: '' }, { 'content-type': ct }, 3600);
      const r = await fetch(u, { method: 'POST', headers: { 'Content-Type': ct } });
      const txt = await r.text();
      if (!r.ok) return json({ ok: false, msg: '创建分片失败：HTTP ' + r.status + ' ' + txt.slice(0, 300) }, 502);
      const m = txt.match(/<UploadId>([^<]+)<\/UploadId>/);
      if (!m) return json({ ok: false, msg: '没拿到 uploadId：' + txt.slice(0, 200) }, 502);
      return json({ ok: true, key: key, uploadId: m[1], publicUrl: pubURL(env, key) });
    }

    if (op === 'mpu-sign') {
      const key = safeKey(b.key);
      if (!key) return json({ ok: false, msg: '文件名不合法' }, 400);
      const n = Number(b.part) || 0;
      const uploadId = String(b.uploadId || '');
      if (!n || !uploadId) return json({ ok: false, msg: '缺分片号或 uploadId' }, 400);
      const u = await signURL(env, 'PUT', key, { partNumber: String(n), uploadId: uploadId }, {}, 3600);
      return json({ ok: true, url: u });
    }

    if (op === 'mpu-complete') {
      const key = safeKey(b.key);
      if (!key) return json({ ok: false, msg: '文件名不合法' }, 400);
      const uploadId = String(b.uploadId || '');
      const parts = Array.isArray(b.parts) ? b.parts : [];
      if (!uploadId || !parts.length) return json({ ok: false, msg: '缺 uploadId 或分片清单' }, 400);
      let xml = '<CompleteMultipartUpload>';
      parts.forEach((p) => {
        const etag = String(p.etag || '').replace(/&/g, '&amp;').replace(/</g, '&lt;');
        xml += '<Part><PartNumber>' + Number(p.n) + '</PartNumber><ETag>' + etag + '</ETag></Part>';
      });
      xml += '</CompleteMultipartUpload>';
      const u = await signURL(env, 'POST', key, { uploadId: uploadId }, {}, 3600);
      const r = await fetch(u, { method: 'POST', body: xml, headers: { 'Content-Type': 'application/xml' } });
      const txt = await r.text();
      if (!r.ok) return json({ ok: false, msg: '合并分片失败：HTTP ' + r.status + ' ' + txt.slice(0, 300) }, 502);
      return json({ ok: true, key: key, publicUrl: pubURL(env, key), size: Number(b.size) || 0 });
    }

    if (op === 'mpu-abort') {
      const key = safeKey(b.key);
      const uploadId = String(b.uploadId || '');
      if (!key || !uploadId) return json({ ok: false, msg: '参数不全' }, 400);
      const u = await signURL(env, 'DELETE', key, { uploadId: uploadId }, {}, 600);
      const r = await fetch(u, { method: 'DELETE' });
      return json({ ok: r.ok, status: r.status });
    }

    if (op === 'del') {
      const key = safeKey(b.key);
      if (!key) return json({ ok: false, msg: '文件名不合法' }, 400);
      const u = await signURL(env, 'DELETE', key, {}, {}, 600);
      const r = await fetch(u, { method: 'DELETE' });
      return json({ ok: r.ok || r.status === 404, status: r.status });
    }

    if (op === 'cors') {
      const origins = Array.isArray(b.origins) && b.origins.length ? b.origins : ['*'];
      let xml = '<CORSConfiguration>';
      origins.forEach((o) => {
        xml += '<CORSRule>' +
          '<AllowedOrigin>' + String(o).replace(/&/g, '&amp;').replace(/</g, '&lt;') + '</AllowedOrigin>' +
          '<AllowedMethod>GET</AllowedMethod><AllowedMethod>HEAD</AllowedMethod><AllowedMethod>PUT</AllowedMethod><AllowedMethod>POST</AllowedMethod><AllowedMethod>DELETE</AllowedMethod>' +
          '<AllowedHeader>*</AllowedHeader><ExposeHeader>ETag</ExposeHeader><ExposeHeader>x-cos-request-id</ExposeHeader><MaxAgeSeconds>3600</MaxAgeSeconds>' +
          '</CORSRule>';
      });
      xml += '</CORSConfiguration>';
      const u = await signURL(env, 'PUT', '', { cors: '' }, { 'content-type': 'application/xml' }, 600);
      const r = await fetch(u, { method: 'PUT', body: xml, headers: { 'Content-Type': 'application/xml' } });
      const txt = await r.text();
      return json({ ok: r.ok, status: r.status, detail: txt.slice(0, 300) });
    }

    return json({ ok: false, msg: '未知操作 ' + op }, 400);
  } catch (e) {
    return json({ ok: false, msg: e && e.message ? e.message : 'COS 操作出错' }, 500);
  }
}
