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
  return crypto.subtle.importKey('raw', textBytes(env.SESSION_SECRET || 'dev-only-secret'), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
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
  return b64urlFromBuf(sig) === parts[1];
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
  const body = JSON.stringify({
    site: data.site || {}, photos: data.photos || [], notes: data.notes || [],
    projects: data.projects || [], cats: data.cats || [],
    logs: Array.isArray(data.logs) ? data.logs.slice(0, LOG_MAX) : []
  });
  const r = await putFile(env, 'site.json', b64encodeText(body), message || 'admin: 更新内容', sha);
  /* 顺手把相册写到 COS 的 live.json：前台不等重新构建，刷新就能看到刚传的照片 */
  try { await writeLive(env, data); } catch (e) { }
  return r;
}

/* 相册实时数据：写到 COS 公开区的 site/live.json，云函数 /api/live 读它 */
export async function writeLive(env, data) {
  if (!cosReady(env)) return false;
  const body = JSON.stringify({
    ts: Date.now(),
    photos: data.photos || [],
    cats: data.cats || []
  });
  const ct = 'application/json; charset=utf-8';
  const u = await signURL(env, 'PUT', 'site/live.json', {}, { 'content-type': ct }, 600);
  const r = await fetch(u, { method: 'PUT', headers: { 'Content-Type': ct }, body: body });
  return r.ok;
}

export function stamp() {
  const d = new Date(Date.now() + 8 * 3600000);
  return d.toISOString().replace('T', ' ').slice(0, 19) + ' (北京时间)';
}

