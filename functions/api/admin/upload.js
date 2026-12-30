import { json, authed, putFile, b64encodeBytes } from '../../_lib.js';

export async function onRequestPost(context) {
  if (!(await authed(context))) return json({ ok: false, msg: '请先登录' }, 401);
  const url = new URL(context.request.url);
  const w = Number(url.searchParams.get('w') || 0);
  const h = Number(url.searchParams.get('h') || 0);
  const isVideo = url.searchParams.get('kind') === 'video';
  if (url.searchParams.get('probe') === '1') return json({ ok: true, ready: true });
  let buf;
  try { buf = await context.request.arrayBuffer(); } catch (e) { return json({ ok: false, msg: '没读到文件' }, 400); }
  if (!buf.byteLength) return json({ ok: false, msg: '文件是空的' }, 400);
  const u8 = new Uint8Array(buf);

  if (isVideo) {
    if (buf.byteLength > 20 * 1024 * 1024) return json({ ok: false, msg: '视频超过 20MB，先在手机里压一下再传' }, 413);
    const isMp4 = u8[4] === 0x66 && u8[5] === 0x74 && u8[6] === 0x79 && u8[7] === 0x70;
    const isWebm = u8[0] === 0x1a && u8[1] === 0x45 && u8[2] === 0xdf && u8[3] === 0xa3;
    if (!isMp4 && !isWebm) return json({ ok: false, msg: '视频只收 mp4 / webm' }, 400);
    const ext = isMp4 ? '.mp4' : '.webm';
    const name = 'v' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6) + ext;
    try {
      await putFile(context.env, 'videos/' + name, b64encodeBytes(u8), 'admin: 上传视频 ' + name, null);
    } catch (e) {
      return json({ ok: false, msg: e.message }, 500);
    }
    return json({ ok: true, f: name, type: 'video', w: w || 1000, h: h || 560, kb: Math.round(buf.byteLength / 1024) });
  }

  if (buf.byteLength > 6 * 1024 * 1024) return json({ ok: false, msg: '图片超过 6MB，请在手机相册里先压缩或裁剪' }, 413);
  let ext = '.jpg';
  if (u8[0] === 0x89 && u8[1] === 0x50) ext = '.png';
  else if (u8[0] === 0x52 && u8[1] === 0x49 && u8[2] === 0x46 && u8[3] === 0x46) ext = '.webp';
  const name = 'i' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6) + ext;
  try {
    await putFile(context.env, 'photos/' + name, b64encodeBytes(u8), 'admin: 上传照片 ' + name, null);
  } catch (e) {
    return json({ ok: false, msg: e.message }, 500);
  }
  return json({ ok: true, f: name, type: 'image', w: w || 1000, h: h || 1250, kb: Math.round(buf.byteLength / 1024) });
}
