/* COS 预签名：给云函数自己用（写 live.json 等），不走 admin 接口 */

const enc = new TextEncoder();
const hex = (buf) => Array.from(new Uint8Array(buf)).map((b) => b.toString(16).padStart(2, '0')).join('');

async function sha1hex(s) { return hex(await crypto.subtle.digest('SHA-1', enc.encode(s))); }
async function hmacSha1(keyBytes, msg) {
  const k = await crypto.subtle.importKey('raw', keyBytes, { name: 'HMAC', hash: 'SHA-1' }, false, ['sign']);
  return new Uint8Array(await crypto.subtle.sign('HMAC', k, enc.encode(msg)));
}

function qsEnc(s) {
  return encodeURIComponent(String(s)).replace(/[!'()*]/g, (c) => '%' + c.charCodeAt(0).toString(16).toUpperCase());
}

function pathOf(key) {
  return '/' + String(key).split('/').map((p) => qsEnc(p)).join('/');
}

/* method: PUT/GET/DELETE/POST；params 与 headers 都会参与签名，发送时必须原样带上 */
export async function signURL(env, method, key, params, headers, expire) {
  const now = Math.floor(Date.now() / 1000);
  const start = now - 60;
  const end = start + (expire || 600);
  const keyTime = start + ';' + end;

  const pathname = pathOf(key);
  const p = params || {};
  const qs = Object.keys(p).sort().map((k) => k.toLowerCase() + '=' + qsEnc(p[k])).join('&');
  const headerPairs = Object.keys(headers || {}).map((k) => k.toLowerCase() + '=' + qsEnc(headers[k])).sort();
  const headersStr = headerPairs.join('&');
  const headerList = Object.keys(headers || {}).map((k) => k.toLowerCase()).sort().join(';');
  const paramList = Object.keys(p).map((k) => k.toLowerCase()).sort().join(';');

  const httpString = String(method).toLowerCase() + '\n' + pathname + '\n' + qs + '\n' + headersStr + '\n';
  const signKey = hex(await hmacSha1(enc.encode(env.COS_SECRET_KEY), keyTime));
  const stringToSign = 'sha1\n' + keyTime + '\n' + (await sha1hex(httpString)) + '\n';
  const signature = hex(await hmacSha1(enc.encode(signKey), stringToSign));

  const auth = Object.assign({}, p, {
    'q-sign-algorithm': 'sha1',
    'q-ak': env.COS_SECRET_ID,
    'q-sign-time': keyTime,
    'q-key-time': keyTime,
    'q-header-list': headerList,
    'q-url-param-list': paramList,
    'q-signature': signature
  });
  const q = Object.keys(auth).map((k) => {
    const v = auth[k];
    const rawSemi = (k === 'q-sign-time' || k === 'q-key-time' || k === 'q-header-list' || k === 'q-url-param-list');
    const val = rawSemi ? qsEnc(v).replace(/%3B/gi, ';') : qsEnc(v);
    return k + '=' + val;
  }).join('&');
  return String(env.COS_HOST).replace(/\/+$/, '') + pathname + '?' + q;
}

export function cosReady(env) {
  return !!(env && env.COS_SECRET_ID && env.COS_SECRET_KEY && env.COS_HOST);
}

export function cosPub(env, key) {
  return String(env.COS_HOST).replace(/\/+$/, '') + '/' + key;
}
