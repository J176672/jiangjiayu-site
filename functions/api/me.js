import { json, authed } from '../_lib.js';

export async function onRequestGet(context) {
  return json({ ok: await authed(context) });
}
