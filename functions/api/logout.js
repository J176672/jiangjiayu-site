import { json } from '../_lib.js';

export async function onRequestPost() {
  return json({ ok: true }, 200, {
    'Set-Cookie': 'psid=; Path=/; HttpOnly; SameSite=Lax; Secure; Max-Age=0'
  });
}
