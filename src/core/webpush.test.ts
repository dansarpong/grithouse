import { describe, expect, it } from 'vitest';
import {
  MAX_PAYLOAD_BYTES,
  encryptPayload,
  fromB64Url,
  generateVapidKeys,
  sendPush,
  toB64Url,
  vapidHeader,
} from './webpush';

const dec = new TextDecoder();

/** A browser's side: a key pair and auth secret, and the decryption a service worker would get. */
async function browser() {
  const pair = (await crypto.subtle.generateKey({ name: 'ECDH', namedCurve: 'P-256' }, true, [
    'deriveBits',
  ])) as CryptoKeyPair;
  const pub = new Uint8Array(await crypto.subtle.exportKey('raw', pair.publicKey));
  const auth = crypto.getRandomValues(new Uint8Array(16));
  const hk = async (salt: Uint8Array, ikm: Uint8Array, info: Uint8Array, n: number) =>
    new Uint8Array(
      await crypto.subtle.deriveBits(
        { name: 'HKDF', hash: 'SHA-256', salt: salt as BufferSource, info: info as BufferSource },
        await crypto.subtle.importKey('raw', ikm as BufferSource, 'HKDF', false, ['deriveBits']),
        n * 8,
      ),
    );
  const e = new TextEncoder();
  async function open(body: Uint8Array): Promise<string> {
    const salt = body.slice(0, 16);
    const size = new DataView(body.buffer, body.byteOffset).getUint32(16);
    const idlen = body[20]!;
    const asPub = body.slice(21, 21 + idlen);
    const cipher = body.slice(21 + idlen);
    expect(size).toBe(4096);
    const asKey = await crypto.subtle.importKey(
      'raw',
      asPub as BufferSource,
      { name: 'ECDH', namedCurve: 'P-256' },
      false,
      [],
    );
    const secret = new Uint8Array(
      await crypto.subtle.deriveBits({ name: 'ECDH', public: asKey }, pair.privateKey, 256),
    );
    const info = new Uint8Array([...e.encode('WebPush: info\0'), ...pub, ...asPub]);
    const ikm = await hk(auth, secret, info, 32);
    const cek = await hk(salt, ikm, e.encode('Content-Encoding: aes128gcm\0'), 16);
    const nonce = await hk(salt, ikm, e.encode('Content-Encoding: nonce\0'), 12);
    const key = await crypto.subtle.importKey('raw', cek as BufferSource, 'AES-GCM', false, [
      'decrypt',
    ]);
    const plain = new Uint8Array(
      await crypto.subtle.decrypt(
        { name: 'AES-GCM', iv: nonce as BufferSource },
        key,
        cipher as BufferSource,
      ),
    );
    expect(plain.at(-1)).toBe(2);
    return dec.decode(plain.slice(0, -1));
  }
  return {
    target: {
      endpoint: 'https://push.example.test/send/abc',
      p256dh: toB64Url(pub),
      auth: toB64Url(auth),
    },
    open,
  };
}

describe('payload encryption', () => {
  it('round-trips through a browser-side decryption, with unicode', async () => {
    const b = await browser();
    const text = 'Workout: after work, 6 pm. ☀';
    const body = await encryptPayload(b.target, new TextEncoder().encode(text));
    expect(await b.open(body)).toBe(text);
  });

  it('uses a fresh salt and key each time', async () => {
    const b = await browser();
    const p = new TextEncoder().encode('same');
    const [x, y] = [await encryptPayload(b.target, p), await encryptPayload(b.target, p)];
    expect(toB64Url(x)).not.toBe(toB64Url(y));
  });

  it('refuses a payload that is too large or keys that are malformed', async () => {
    const b = await browser();
    await expect(encryptPayload(b.target, new Uint8Array(MAX_PAYLOAD_BYTES + 1))).rejects.toThrow(
      RangeError,
    );
    await expect(
      encryptPayload({ ...b.target, p256dh: toB64Url(new Uint8Array(10)) }, new Uint8Array(1)),
    ).rejects.toThrow(RangeError);
    await expect(
      encryptPayload({ ...b.target, auth: toB64Url(new Uint8Array(8)) }, new Uint8Array(1)),
    ).rejects.toThrow(RangeError);
  });
});

describe('VAPID', () => {
  it('signs a token the public key verifies, for the endpoint origin, valid 12 hours', async () => {
    const k = await generateVapidKeys();
    const keys = { ...k, subject: 'https://grithouse.dansarpong.com' };
    const now = new Date('2026-12-09T12:00:00Z');
    const header = await vapidHeader(keys, 'https://push.example.test/send/abc?x=1', now);
    const m = /^vapid t=([\w-]+)\.([\w-]+)\.([\w-]+), k=([\w-]+)$/.exec(header)!;
    expect(m[4]).toBe(keys.publicKey);
    const claims = JSON.parse(dec.decode(fromB64Url(m[2]!)));
    expect(claims).toEqual({
      aud: 'https://push.example.test',
      exp: Math.floor(now.getTime() / 1000) + 43200,
      sub: 'https://grithouse.dansarpong.com',
    });
    expect(JSON.parse(dec.decode(fromB64Url(m[1]!)))).toEqual({ typ: 'JWT', alg: 'ES256' });
    const pub = await crypto.subtle.importKey(
      'raw',
      fromB64Url(keys.publicKey) as BufferSource,
      { name: 'ECDSA', namedCurve: 'P-256' },
      false,
      ['verify'],
    );
    const ok = await crypto.subtle.verify(
      { name: 'ECDSA', hash: 'SHA-256' },
      pub,
      fromB64Url(m[3]!) as BufferSource,
      new TextEncoder().encode(`${m[1]}.${m[2]}`),
    );
    expect(ok).toBe(true);
    expect(fromB64Url(m[3]!)).toHaveLength(64);
  });

  it('makes a 65-byte public key and a 32-byte private scalar', async () => {
    const k = await generateVapidKeys();
    expect(fromB64Url(k.publicKey)).toHaveLength(65);
    expect(fromB64Url(k.privateKey)).toHaveLength(32);
  });
});

describe('sending', () => {
  it('posts the encrypted body with the headers, and reports gone for 404 and 410', async () => {
    const b = await browser();
    const k = await generateVapidKeys();
    const keys = { ...k, subject: 'mailto:someone@example.test' };
    let seen: { url: string; init: RequestInit } | null = null;
    const reply = (status: number): typeof fetch =>
      (async (url: string, init: RequestInit) => {
        seen = { url, init };
        return new Response(null, { status });
      }) as never;
    const now = new Date('2026-12-09T12:00:00Z');
    const ok = await sendPush(
      keys,
      b.target,
      new TextEncoder().encode('hi'),
      { ttl: 600 },
      now,
      reply(201),
    );
    expect(ok).toEqual({ ok: true });
    const { url, init } = seen!;
    expect(url).toBe(b.target.endpoint);
    const h = init.headers as Record<string, string>;
    expect(h['Content-Encoding']).toBe('aes128gcm');
    expect(h.TTL).toBe('600');
    expect(h.Urgency).toBe('normal');
    expect(h.Authorization).toMatch(/^vapid t=/);
    expect(await b.open(init.body as Uint8Array)).toBe('hi');
    for (const status of [404, 410])
      expect(
        await sendPush(keys, b.target, new Uint8Array(1), { ttl: 1 }, now, reply(status)),
      ).toEqual({
        ok: false,
        gone: true,
        status,
      });
    for (const status of [400, 413, 429, 500])
      expect(
        await sendPush(keys, b.target, new Uint8Array(1), { ttl: 1 }, now, reply(status)),
      ).toEqual({
        ok: false,
        gone: false,
        status,
      });
  });
});

describe('isPushServiceUrl', () => {
  it('accepts the browser vendors push services over https only', async () => {
    const { isPushServiceUrl } = await import('./webpush');
    for (const u of [
      'https://fcm.googleapis.com/fcm/send/abc',
      'https://updates.push.services.mozilla.com/wpush/v2/abc',
      'https://web.push.apple.com/abc',
      'https://wns2-par02p.notify.windows.com/w/?token=x',
    ])
      expect(isPushServiceUrl(u), u).toBe(true);
    for (const u of [
      'http://fcm.googleapis.com/x',
      'https://fcm.googleapis.com.evil.test/x',
      'https://evil.test/fcm.googleapis.com',
      'https://user@fcm.googleapis.com/x',
      'https://fcm.googleapis.com:8443/x',
      'https://notpush.apple.com.evil.test/',
      'https://127.0.0.1/x',
      'not a url',
    ])
      expect(isPushServiceUrl(u), u).toBe(false);
  });
});
