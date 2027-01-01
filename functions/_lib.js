/* Cloudflare Pages Functions 共用工具：读写 GitHub 上的 site.json / photos，登录态用签名 cookie */

import { signURL, cosReady } from './_cos.js';

export const OWNER = 'J176672';
export const REPO = 'jiangjiayu-site';
export const BRANCH = 'main';
export const API = 'https://api.github.com/repos/' + OWNER + '/' + REPO;

export function ghHeaders(env) {
  return {
    'Authorization': 'Bearer ' + (env.GH_TOKEN || ''),
    'Accept': 'application/vnd.github+json',
    'X-GitHub-Api-Version': '2022-11-28',
    'User-Agent': 'jiangjiayu-pages-fn'
  };
}

export function json(obj, code = 200, extra = {}) {
  return new Response(JSON.stringify(obj), {
    status: code || 200,
    headers: Object.assign({
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'no-store'
    }, extra || {})
  });
}

export function textBytes(s) {
  return new TextEncoder().encode(s);
}

export function b64encodeBytes(bytes) {
  let bin = '';
  const CH = 0x8000;
  for (let i = 0; i < bytes.length; i += CH) {
    bin += String.fromCharCode.apply(null, bytes.subarray(i, Math.min(i + CH, bytes.length)));
  }
  return btoa(bin);
}

export function b64encodeText(s) {
  return b64encodeBytes(textBytes(s));
}

export function b64decodeText(b64) {
  const bin = atob(String(b64 || '').replace(/[\r\n]/g, ''));
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  return new TextDecoder().decode(bytes);
}

/* 读 GitHub 上的文件，返回 { sha, text } 或 null */
export async function getFile(env, p) {
  const r = await fetch(API + '/contents/' + p + '?ref=' + BRANCH + '&t=' + Date.now(), { headers: ghHeaders(env) });
  if (r.status === 404) return null;
  if (!r.ok) throw new Error('读取 ' + p + ' 失败：HTTP ' + r.status + (r.status === 401 ? '（令牌无效）' : ''));
  const j = await r.json();
  return { sha: j.sha, text: j.encoding === 'base64' ? b64decodeText(j.content) : '' };
}

/* 写（或新建）GitHub 文件；sha 为空表示新建 */
export async function putFile(env, p, contentB64, message, sha) {
  const body = { message: message || 'update ' + p, content: contentB64, branch: BRANCH };
  if (sha) body.sha = sha;
  const r = await fetch(API + '/contents/' + p, {
    method: 'PUT',
    headers: Object.assign({ 'Content-Type': 'application/json' }, ghHeaders(env)),
    body: JSON.stringify(body)
  });
  if (!r.ok) {
    let msg = '';
    try { msg = (await r.json()).message || ''; } catch (e) { }
    throw new Error('写入 ' + p + ' 失败：HTTP ' + r.status + ' ' + msg);
  }
  return await r.json();
}

/* 删除 GitHub 上的文件（照片删掉时用，避免旧图还挂在公网） */
export async function delFile(env, p) {
  const cur = await getFile(env, p);
  if (!cur) return false;
  const r = await fetch(API + '/contents/' + p, {
    method: 'DELETE',
    headers: Object.assign({ 'Content-Type': 'application/json' }, ghHeaders(env)),
    body: JSON.stringify({ message: 'admin: 删除照片 ' + p, sha: cur.sha, branch: BRANCH })
  });
  return r.ok;
}

/* ---------- 登录态 ---------- */
async function hmacKey(env) {
  /* 会话密钥必须由环境变量给足长度。以前缺省会用写死的 'dev-only-secret'，
     那样任何人拿着源码就能自己签一个 7 天有效的登录 cookie —— 现在直接拒签。
     优先 SESSION_SECRET；没配就退到 COS_SECRET_KEY（同样是只在服务端的环境变量，
     长度也够），避免「忘配一个变量就把自己锁在后台外面」。 */
  const s = String((env && (env.SESSION_SECRET || env.COS_SECRET_KEY)) || '');
  if (s.length < 16) {
    throw new Error('服务器没配置 SESSION_SECRET（或太短），为安全起见拒绝签发/校验登录态');
  }
  return crypto.subtle.importKey('raw', textBytes(s), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
}

/* 恒定时间比较：cookie 签名不再靠字符串 === 的短路比较 */
export function eqConst(a, b) {
  const A = String(a || ''), B = String(b || '');
  if (A.length !== B.length) return false;
  let r = 0;
  for (let i = 0; i < A.length; i++) r |= A.charCodeAt(i) ^ B.charCodeAt(i);
  return r === 0;
}

function b64urlFromBuf(buf) {
  const bytes = new Uint8Array(buf);
  let s = '';
  for (let i = 0; i < bytes.length; i++) s += String.fromCharCode(bytes[i]);
  return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

export async function makeToken(env, days = 7) {
  const exp = String(Date.now() + days * 86400000);
  const sig = await crypto.subtle.sign('HMAC', await hmacKey(env), textBytes(exp));
  return exp + '.' + b64urlFromBuf(sig);
}

export async function checkToken(env, token) {
  if (!token || token.indexOf('.') < 0) return false;
  const parts = token.split('.');
  const exp = Number(parts[0]);
  if (!exp || exp < Date.now()) return false;
  const sig = await crypto.subtle.sign('HMAC', await hmacKey(env), textBytes(parts[0]));
  return eqConst(b64urlFromBuf(sig), parts[1]);
}

export function cookieGet(request, name) {
  const cookie = request.headers.get('Cookie') || '';
  const m = cookie.match(new RegExp('(?:^|;\\s*)' + name + '=([^;]+)'));
  return m ? decodeURIComponent(m[1]) : '';
}

export async function authed(context) {
  return await checkToken(context.env, cookieGet(context.request, 'psid'));
}

/* ---------- 打开 / 操作记录（公网版） ---------- */
export const LOG_MAX = 300;

/* 读当前 site.json 的完整数据 */
export async function readSite(env) {
  const f = await getFile(env, 'site.json');
  if (!f) return { sha: null, data: { site: {}, photos: [], notes: [], projects: [], cats: [], logs: [] } };
  let data = { site: {}, photos: [], notes: [], projects: [], cats: [], logs: [] };
  try {
    const j = JSON.parse(f.text);
    data = {
      site: j.site || {}, photos: j.photos || [], notes: j.notes || [],
      projects: Array.isArray(j.projects) ? j.projects : [],
      cats: Array.isArray(j.cats) ? j.cats.filter(function (x) { return typeof x === 'string' && x.trim(); }) : [],
      logs: Array.isArray(j.logs) ? j.logs.filter(function (x) { return x && x.t; }).slice(0, LOG_MAX) : []
    };
  } catch (e) { }
  return { sha: f.sha, data: data };
}

/* ---------- 打开 / 操作记录（公网版） ---------- */

function uaBrief(ua) {
  const s = String(ua || '');
  let os = '';
  if (/iPhone/.test(s)) os = 'iPhone';
  else if (/iPad/.test(s)) os = 'iPad';
  else if (/Android/.test(s)) os = '安卓';
  else if (/Windows/.test(s)) os = 'Windows';
  else if (/Macintosh|Mac OS X/.test(s)) os = 'Mac';
  else if (/Linux/.test(s)) os = 'Linux';
  let br = '';
  if (/Electron/.test(s)) br = '客户端';
  else if (/Edg\//.test(s)) br = 'Edge';
  else if (/MicroMessenger/.test(s)) br = '微信';
  else if (/Chrome\//.test(s)) br = 'Chrome';
  else if (/Safari\//.test(s)) br = 'Safari';
  else if (/Firefox\//.test(s)) br = 'Firefox';
  return [os, br].filter(Boolean).join(' · ') || '未知设备';
}

/* 生成一条记录：Cloudflare 自带 IP 与国家/省份/城市（request.cf），不用外部查询 */
export function makeLog(context, act, target, who) {
  const req = context.request;
  let cf = {};
  try { cf = req.cf || {}; } catch (e) { }
  const ip = String(req.headers.get('CF-Connecting-IP') || '').replace(/^::ffff:/, '');
  const cc = String(cf.country || '');
  const loc = [cc === 'CN' ? '' : cc, cf.region, cf.city].filter(Boolean).join(' ') || (ip ? '未识别' : '未知');
  return {
    id: 'l' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6),
    t: Date.now(),
    who: String(who || context.env.ADMIN_USER || '管理员'),
    ip: ip,
    dev: uaBrief(req.headers.get('User-Agent')),
    act: String(act || '').slice(0, 40),
    target: String(target || '').slice(0, 200),
    loc: loc
  };
}

/* 把记录塞进 data.logs（与内容同一次提交，不额外触发构建） */
export function pushLog(data, entry) {
  if (!Array.isArray(data.logs)) data.logs = [];
  data.logs.unshift(entry);
  if (data.logs.length > LOG_MAX) data.logs.length = LOG_MAX;
}

/* 分类名规整：去空白、去重、限长、限个数 */
export function normCats(list) {
  const out = [], seen = {};
  (Array.isArray(list) ? list : []).forEach(function (x) {
    const v = String(x == null ? '' : x).trim().slice(0, 20);
    if (!v || seen[v]) return;
    seen[v] = 1; out.push(v);
  });
  return out.slice(0, 30);
}

/* 保存整份数据回 GitHub（一次提交，触发 Pages 重建） */
export async function writeSite(env, sha, data, message) {
  /* 私密条目绝不写进公开的 site.json（GitHub 仓库和 Pages 上的静态文件谁都能下载） */
  const allP = Array.isArray(data.photos) ? data.photos : [];
  const body = JSON.stringify({
    site: data.site || {}, photos: allP.filter(function (p) { return !(p && p.priv); }),
    notes: data.notes || [],
    projects: data.projects || [], cats: data.cats || []
    /* 后台操作记录不写这里：里面带 IP、地区、操作对象，见下方 writeLogs */
  });
  const r = await putFile(env, 'site.json', b64encodeText(body), message || 'admin: 更新内容', sha);
  /* 记录单独进 COS 私有区；__logsOk === false 说明这次没读到旧记录，不能覆盖成空 */
  if (data.__logsOk !== false) {
    try { await writeLogs(env, data.logs); } catch (e) { }
  }
  /* 顺手把相册写到 COS 的 live.json：前台不等重新构建，刷新就能看到刚传的照片 */
  try { await writeLive(env, data); } catch (e) { }
  return r;
}

/* 相册实时数据：公开区只放公开条目，私密条目单独写 COS 私有区 priv/list.json */
export async function writeLive(env, data) {
  if (!cosReady(env)) return false;
  const ct = 'application/json; charset=utf-8';
  const all = Array.isArray(data.photos) ? data.photos : [];
  const body = JSON.stringify({
    ts: Date.now(),
    photos: all.filter(function (p) { return !(p && p.priv); }),
    cats: data.cats || []
  });
  const u = await signURL(env, 'PUT', 'site/live.json', {}, { 'content-type': ct }, 600);
  const r = await fetch(u, { method: 'PUT', headers: { 'Content-Type': ct }, body: body });
  /* 私密清单只有「这次确实读到了旧清单」才去覆盖：
     readSiteFull 会把结果记在 data.__privOk 上，读失败时保持 COS 上的旧清单不动 */
  if (data.__privOk !== false) {
    try { await writePrivList(env, data); } catch (e) { }
  }
  return r.ok;
}

/* ---------- 私密相册：清单只放 COS 私有区 ---------- */
/* 私密条目的标题/备注曾经跟着 site.json、live.json 一起公开出去（静态文件谁都能下载），
   现在统一挪到 priv/ 前缀下的私有对象，只有凭密码换到的凭证才能读到。 */
export async function writePrivList(env, data) {
  if (!cosReady(env)) return false;
  const ct = 'application/json; charset=utf-8';
  const all = Array.isArray(data.photos) ? data.photos : [];
  const body = JSON.stringify({
    ts: Date.now(),
    photos: all.filter(function (p) { return !!(p && p.priv); }),
    cats: data.cats || []
  });
  /* x-cos-acl 要一起进签名，COS 校验签名头与实际发送头必须一致 */
  const hdrs = { 'content-type': ct, 'x-cos-acl': 'private' };
  const u = await signURL(env, 'PUT', 'priv/list.json', {}, hdrs, 600);
  const r = await fetch(u, { method: 'PUT', headers: hdrs, body: body });
  return r.ok;
}

/* ---------- 后台操作记录：放 COS 私有区 ---------- */
/* 记录里有 IP、地区、操作对象（比如「设为私密 target「8899」」），
   以前跟 site.json 一起公开在 GitHub 和 Pages 上，等于把后台动作和访客隐私放网上。
   现在写 priv/logs.json（私有读），只有登录后台的人能看。 */
export async function writeLogs(env, logs) {
  if (!cosReady(env)) return false;
  const ct = 'application/json; charset=utf-8';
  const body = JSON.stringify({
    ts: Date.now(),
    logs: (Array.isArray(logs) ? logs.filter(function (x) { return x && x.t; }) : []).slice(0, LOG_MAX)
  });
  const hdrs = { 'content-type': ct, 'x-cos-acl': 'private' };
  const u = await signURL(env, 'PUT', 'priv/logs.json', {}, hdrs, 600);
  const r = await fetch(u, { method: 'PUT', headers: hdrs, body: body });
  return r.ok;
}

/** 读后台记录：404 = 还没写过（ok=true / exists=false，允许首次写入）；其它失败 ok=false */
export async function readLogs(env) {
  const fail = { logs: [], ok: false, exists: false };
  try {
    if (!cosReady(env)) return fail;
    const u = await signURL(env, 'GET', 'priv/logs.json', {}, {}, 120);
    const r = await fetch(u, { headers: { 'Cache-Control': 'no-cache' } });
    if (r.status === 404) return { logs: [], ok: true, exists: false };
    if (!r.ok) return fail;
    const d = await r.json();
    return {
      logs: (Array.isArray(d.logs) ? d.logs : []).filter(function (x) { return x && x.t; }).slice(0, LOG_MAX),
      ok: true, exists: true
    };
  } catch (e) {
    return fail;
  }
}

/** 读私密清单。读不到就当没有（不抛错，避免后台因此打不开），ok=false 表示没读到 */
export async function readPrivList(env) {
  const empty = { photos: [], cats: [], ok: false };
  try {
    if (!cosReady(env)) return empty;
    const u = await signURL(env, 'GET', 'priv/list.json', {}, {}, 120);
    const r = await fetch(u, { headers: { 'Cache-Control': 'no-cache' } });
    if (!r.ok) return empty;
    const d = await r.json();
    return {
      photos: Array.isArray(d.photos) ? d.photos : [],
      cats: Array.isArray(d.cats) ? d.cats : [],
      ok: true
    };
  } catch (e) {
    return empty;
  }
}

/** 后台用：公开 site.json + 私有清单合成一份完整数据
    data.__privOk 表示私密清单这次有没有读到：没读到时保存不能去覆盖 COS 上的旧清单，
    否则一次网络抖动就会把私密相册写空。 */
export async function readSiteFull(env) {
  const r = await readSite(env);
  const priv = await readPrivList(env);
  const data = r.data || {};
  const pub = Array.isArray(data.photos) ? data.photos : [];
  data.photos = pub.concat(priv.photos || []);
  data.__privOk = priv.ok === true;
  /* 操作记录以 COS 私有区为准；还没迁过去（exists=false）就先沿用 site.json 里的旧记录，
     这次保存顺手把它迁到私有区（__logsOk=true 才允许写，避免读失败时把记录清空） */
  const lg = await readLogs(env);
  data.logs = lg.exists ? lg.logs : (Array.isArray(data.logs) ? data.logs : []);
  data.__logsOk = lg.ok === true;
  return { sha: r.sha, data: data };
}

/* ---------- 私密相册凭证（云侧） ---------- */
/* 以前缺省用写死的 'jj-priv-2026'：拿到源码就能自己签凭证去读私密对象。
   现在必须配 COS_SECRET_KEY（或单独的 PRIV_SECRET）且够长，否则一律拒绝。 */
export function privSecret(env) {
  const s = String((env && (env.PRIV_SECRET || env.COS_SECRET_KEY)) || '');
  if (s.length < 16) {
    const e = new Error('没配置私密相册密钥（COS_SECRET_KEY / PRIV_SECRET），拒绝签发与校验');
    e.code = 'NO_PRIV_SECRET';
    throw e;
  }
  return s;
}

export async function privHmacHex(env, msg) {
  const key = await crypto.subtle.importKey('raw', textBytes(privSecret(env)), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  const sig = await crypto.subtle.sign('HMAC', key, textBytes(msg));
  return Array.from(new Uint8Array(sig)).map(function (b) { return b.toString(16).padStart(2, '0'); }).join('');
}

/** 校验 exp.sig 形式的私密凭证：返回 { ok, exp, msg } */
export async function checkPrivToken(env, token) {
  const s = String(token || '');
  const i = s.indexOf('.');
  if (i < 0) return { ok: false, msg: '请先输入密码' };
  const exp = Number(s.slice(0, i));
  const sig = s.slice(i + 1);
  if (!exp || exp * 1000 < Date.now()) return { ok: false, msg: '凭证过期，重新输入密码' };
  let want;
  try {
    want = (await privHmacHex(env, 'priv-token-v1|' + exp)).slice(0, 40);
  } catch (e) {
    return { ok: false, msg: '服务器没配置私密相册密钥' };
  }
  if (!eqConst(sig, want)) return { ok: false, msg: '凭证无效' };
  return { ok: true, exp: exp };
}

export function stamp() {
  const d = new Date(Date.now() + 8 * 3600000);
  return d.toISOString().replace('T', ' ').slice(0, 19) + ' (北京时间)';
}

