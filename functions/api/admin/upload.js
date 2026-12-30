import { json, authed, putFile, b64encodeBytes } from '../../_lib.js';

export async function onRequestPost(context) {
  if (!(await authed(context))) return json({ ok: false, msg: '请先登录' }, 401);
  const url = new URL(context.request.url);
  const w = Number(url.searchParams.get('w') || 0);
  const h = Number(url.searchParams.get('h') || 0);
  if (url.searchParams.get('probe') === '1') return json({ ok: true, ready: true });
  let buf;
  try { buf = await context.request.arrayBuffer(); } catch (e) { return json({ ok: false, msg: '没读到文件' }, 400); }
  if (!buf.byteLength) return json({ ok: false, msg: '文件是空的' }, 400);
  if (buf.byteLength > 6 * 1024 * 1024) return json({ ok: false, msg: '图片超过 6MB，请在手机相册里先压缩或裁剪' }, 413);
  const u8 = new Uint8Array(buf);
  let ext = '.jpg';
  if (u8[0] === 0x89 && u8[1] === 0x50) ext = '.png';
  else if (u8[0] === 0x52 && u8[1] === 0x49 && u8[2] === 0x46 && u8[3] === 0x46) ext = '.webp';
  const name = 'i' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6) + ext;
  try {
    await putFile(context.env, 'photos/' + name, b64encodeBytes(u8), 'admin: 上传照片 ' + name, null);
  } catch (e) {
    return json({ ok: false, msg: e.message }, 500);
  }
  return json({ ok: true, f: name, w: w || 1000, h: h || 1250, kb: Math.round(buf.byteLength / 1024) });
}
