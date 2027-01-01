// Word Puzzle 手機通知：貼到 Supabase → Edge Functions，名稱一定要是 push，並關掉「Verify JWT」。
// 資料庫每分鐘有東西要送時會叫醒它。這裡沒有任何密碼：金鑰第一次執行時自動產生，只存在資料庫的 private 區。
const enc = new TextEncoder(), C = crypto.subtle;
const b64 = (b) => btoa(String.fromCharCode(...new Uint8Array(b))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const raw = (s) => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0));
const join = (...a) => { const o = new Uint8Array(a.reduce((n, x) => n + x.length, 0)); let i = 0; for (const x of a) { o.set(x, i); i += x.length } return o };
const hkdf = async (salt, key, info, n) => new Uint8Array(await C.deriveBits({ name: 'HKDF', hash: 'SHA-256', salt, info }, await C.importKey('raw', key, 'HKDF', false, ['deriveBits']), n * 8));

// 內容加密（RFC 8291），只有收件的那台裝置解得開
async function seal(job) {
  const ua = raw(job.p256dh), auth = raw(job.auth), me = await C.generateKey({ name: 'ECDH', namedCurve: 'P-256' }, true, ['deriveBits']);
  const pub = new Uint8Array(await C.exportKey('raw', me.publicKey)), salt = crypto.getRandomValues(new Uint8Array(16));
  const shared = new Uint8Array(await C.deriveBits({ name: 'ECDH', public: await C.importKey('raw', ua, { name: 'ECDH', namedCurve: 'P-256' }, false, []) }, me.privateKey, 256));
  const ikm = await hkdf(auth, shared, join(enc.encode('WebPush: info\0'), ua, pub), 32);
  const key = await C.importKey('raw', await hkdf(salt, ikm, enc.encode('Content-Encoding: aes128gcm\0'), 16), 'AES-GCM', false, ['encrypt']);
  const iv = await hkdf(salt, ikm, enc.encode('Content-Encoding: nonce\0'), 12);
  const body = new Uint8Array(await C.encrypt({ name: 'AES-GCM', iv }, key, join(enc.encode(JSON.stringify(job.msg)), new Uint8Array([2]))));
  return join(salt, new Uint8Array([0, 0, 16, 0, pub.length]), pub, body);
}
// 證明是我們的網站送的（VAPID）
async function sign(endpoint, pub, key) {
  const t = b64(enc.encode(JSON.stringify({ typ: 'JWT', alg: 'ES256' }))) + '.' + b64(enc.encode(JSON.stringify({ aud: new URL(endpoint).origin, exp: Math.floor(Date.now() / 1000) + 43200, sub: 'https://lift-a-piece.github.io/word-puzzle/' })));
  return `vapid t=${t}.${b64(await C.sign({ name: 'ECDSA', hash: 'SHA-256' }, key, enc.encode(t)))}, k=${pub}`;
}
async function db(fn, args) {
  const more = Deno.env.get('SUPABASE_SECRET_KEYS'), k = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') || JSON.parse(more || '{}').default || '';
  const r = await fetch(`${Deno.env.get('SUPABASE_URL')}/rest/v1/rpc/${fn}`, { method: 'POST', headers: { 'content-type': 'application/json', apikey: k, ...(k.startsWith('ey') ? { authorization: 'Bearer ' + k } : {}) }, body: JSON.stringify(args) });
  if (!r.ok) throw Error(`${fn} ${r.status}`);
  return r.status === 204 ? null : r.json();
}
Deno.serve(async (req) => {
  const secret = req.headers.get('x-push-secret') || '';
  if (!/^[0-9a-f]{64}$/.test(secret)) return new Response('no', { status: 401 });
  try {
    let d = await db('push_take', { p_secret: secret });
    if (!d.pub) {
      const k = await C.generateKey({ name: 'ECDSA', namedCurve: 'P-256' }, true, ['sign', 'verify']);
      d = await db('push_take', { p_secret: secret, p_pub: b64(await C.exportKey('raw', k.publicKey)), p_priv: JSON.stringify(await C.exportKey('jwk', k.privateKey)) });
    }
    const key = await C.importKey('jwk', JSON.parse(d.priv), { name: 'ECDSA', namedCurve: 'P-256' }, false, ['sign']), gone = [];
    let sent = 0, bad = 0;
    for (let i = 0; i < d.jobs.length; i += 20) {
      await Promise.all(d.jobs.slice(i, i + 20).map(async (j) => {
        try {
          const r = await fetch(j.endpoint, { method: 'POST', redirect: 'manual', signal: AbortSignal.timeout(8000), headers: { 'content-encoding': 'aes128gcm', 'content-type': 'application/octet-stream', ttl: j.msg.kind === 'daily' ? '7200' : '86400', urgency: 'normal', authorization: await sign(j.endpoint, d.pub, key) }, body: await seal(j) });
          await r.body?.cancel(); if (r.status === 404 || r.status === 410) gone.push(j.endpoint); r.ok ? sent++ : bad++;
        } catch { bad++ }
      }));
    }
    if (gone.length) await db('push_gone', { p_secret: secret, p_list: gone });
    return Response.json({ sent, bad });
  } catch (e) { console.error(String(e?.message || e)); return new Response('error', { status: 500 }) }
});
