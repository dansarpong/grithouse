/**
 * Web Push from a server with WebCrypto only (RFC 8291 message encryption, RFC 8188 aes128gcm,
 * RFC 8292 VAPID), so it runs in a Cloudflare Worker and in Node tests. Not re-exported from the
 * core barrel: only the Worker and tests use it, and the barrel's modules land in Today's chunk.
 */

const enc = new TextEncoder();

export const toB64Url = (bytes: Uint8Array): string => {
  let s = '';
  for (const b of bytes) s += String.fromCharCode(b);
  return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
};

export function fromB64Url(text: string): Uint8Array {
  const pad = '='.repeat((4 - (text.length % 4)) % 4);
  const bin = atob(text.replace(/-/g, '+').replace(/_/g, '/') + pad);
  return Uint8Array.from(bin, (c) => c.charCodeAt(0));
}

const concat = (...parts: Uint8Array[]): Uint8Array => {
  const out = new Uint8Array(parts.reduce((n, p) => n + p.length, 0));
  let at = 0;
  for (const p of parts) {
    out.set(p, at);
    at += p.length;
  }
  return out;
};

async function hkdf(
  salt: Uint8Array,
  ikm: Uint8Array,
  info: Uint8Array,
  bytes: number,
): Promise<Uint8Array> {
  const key = await crypto.subtle.importKey('raw', ikm as BufferSource, 'HKDF', false, [
    'deriveBits',
  ]);
  const bits = await crypto.subtle.deriveBits(
    { name: 'HKDF', hash: 'SHA-256', salt: salt as BufferSource, info: info as BufferSource },
    key,
    bytes * 8,
  );
  return new Uint8Array(bits);
}

export interface PushTarget {
  endpoint: string;
  /** The browser's public key, base64url (65 bytes). */
  p256dh: string;
  /** The browser's auth secret, base64url (16 bytes). */
  auth: string;
}

/** Largest message a push service must accept is 4096 bytes after encryption; this leaves the room. */
export const MAX_PAYLOAD_BYTES = 3993;

/** Encrypt a payload for one subscription: the request body (`Content-Encoding: aes128gcm`). */
export async function encryptPayload(target: PushTarget, payload: Uint8Array): Promise<Uint8Array> {
  if (payload.length > MAX_PAYLOAD_BYTES) throw new RangeError('The payload is too large');
  const uaPublic = fromB64Url(target.p256dh);
  const auth = fromB64Url(target.auth);
  if (uaPublic.length !== 65 || uaPublic[0] !== 4 || auth.length !== 16)
    throw new RangeError('The subscription keys are malformed');
  const pair = (await crypto.subtle.generateKey({ name: 'ECDH', namedCurve: 'P-256' }, true, [
    'deriveBits',
  ])) as CryptoKeyPair;
  const asPublic = new Uint8Array(await crypto.subtle.exportKey('raw', pair.publicKey));
  const uaKey = await crypto.subtle.importKey(
    'raw',
    uaPublic as BufferSource,
    { name: 'ECDH', namedCurve: 'P-256' },
    false,
    [],
  );
  const secret = new Uint8Array(
    await crypto.subtle.deriveBits({ name: 'ECDH', public: uaKey }, pair.privateKey, 256),
  );
  const ikm = await hkdf(
    auth,
    secret,
    concat(enc.encode('WebPush: info\0'), uaPublic, asPublic),
    32,
  );
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const cek = await hkdf(salt, ikm, enc.encode('Content-Encoding: aes128gcm\0'), 16);
  const nonce = await hkdf(salt, ikm, enc.encode('Content-Encoding: nonce\0'), 12);
  const key = await crypto.subtle.importKey('raw', cek as BufferSource, 'AES-GCM', false, [
    'encrypt',
  ]);
  // One record: the payload, then the 0x02 delimiter that marks the last record.
  const record = concat(payload, Uint8Array.of(2));
  const sealed = new Uint8Array(
    await crypto.subtle.encrypt(
      { name: 'AES-GCM', iv: nonce as BufferSource },
      key,
      record as BufferSource,
    ),
  );
  const header = new Uint8Array(21 + asPublic.length);
  header.set(salt, 0);
  new DataView(header.buffer).setUint32(16, 4096);
  header[20] = asPublic.length;
  header.set(asPublic, 21);
  return concat(header, sealed);
}

export interface VapidKeys {
  /** The public key, base64url, uncompressed (65 bytes): the browser subscribes with it. */
  publicKey: string;
  /** The private scalar `d`, base64url (32 bytes). */
  privateKey: string;
  /** A `mailto:` or `https:` contact for the push service. */
  subject: string;
}

/** A new VAPID key pair (run once, locally). */
export async function generateVapidKeys(): Promise<{ publicKey: string; privateKey: string }> {
  const pair = (await crypto.subtle.generateKey({ name: 'ECDSA', namedCurve: 'P-256' }, true, [
    'sign',
  ])) as CryptoKeyPair;
  const jwk = await crypto.subtle.exportKey('jwk', pair.privateKey);
  const raw = new Uint8Array(await crypto.subtle.exportKey('raw', pair.publicKey));
  return { publicKey: toB64Url(raw), privateKey: jwk.d! };
}

async function signingKey(keys: VapidKeys): Promise<CryptoKey> {
  const pub = fromB64Url(keys.publicKey);
  return crypto.subtle.importKey(
    'jwk',
    {
      kty: 'EC',
      crv: 'P-256',
      x: toB64Url(pub.slice(1, 33)),
      y: toB64Url(pub.slice(33, 65)),
      d: keys.privateKey,
    },
    { name: 'ECDSA', namedCurve: 'P-256' },
    false,
    ['sign'],
  );
}

/** The `Authorization` header for a push to `endpoint` (a token valid 12 hours). */
export async function vapidHeader(keys: VapidKeys, endpoint: string, now: Date): Promise<string> {
  const part = (v: unknown) => toB64Url(enc.encode(JSON.stringify(v)));
  const unsigned = `${part({ typ: 'JWT', alg: 'ES256' })}.${part({
    aud: new URL(endpoint).origin,
    exp: Math.floor(now.getTime() / 1000) + 12 * 3600,
    sub: keys.subject,
  })}`;
  const sig = new Uint8Array(
    await crypto.subtle.sign(
      { name: 'ECDSA', hash: 'SHA-256' },
      await signingKey(keys),
      enc.encode(unsigned),
    ),
  );
  return `vapid t=${unsigned}.${toB64Url(sig)}, k=${keys.publicKey}`;
}

const PUSH_HOSTS = [
  'fcm.googleapis.com',
  'updates.push.services.mozilla.com',
  '.push.apple.com',
  '.notify.windows.com',
];

/** True for an https URL on a browser vendor's push service: the only places a signed token may be sent. */
export function isPushServiceUrl(endpoint: string): boolean {
  let url: URL;
  try {
    url = new URL(endpoint);
  } catch {
    return false;
  }
  if (url.protocol !== 'https:' || url.username || url.password || url.port) return false;
  const host = url.hostname.toLowerCase();
  return PUSH_HOSTS.some((h) => (h.startsWith('.') ? host.endsWith(h) : host === h));
}

export type PushResult =
  | { ok: true }
  /** The subscription is gone (404 or 410): remove it. */
  | { ok: false; gone: true; status: number }
  | { ok: false; gone: false; status: number };

export interface PushOptions {
  /** Seconds the push service keeps it if the device is offline. */
  ttl: number;
  urgency?: 'very-low' | 'low' | 'normal' | 'high';
}

/** Send one message. `fetcher` is injected so tests don't touch the network. */
export async function sendPush(
  keys: VapidKeys,
  target: PushTarget,
  payload: Uint8Array,
  options: PushOptions,
  now: Date,
  fetcher: typeof fetch = fetch,
): Promise<PushResult> {
  const res = await fetcher(target.endpoint, {
    method: 'POST',
    headers: {
      Authorization: await vapidHeader(keys, target.endpoint, now),
      'Content-Encoding': 'aes128gcm',
      'Content-Type': 'application/octet-stream',
      TTL: String(options.ttl),
      Urgency: options.urgency ?? 'normal',
    },
    body: (await encryptPayload(target, payload)) as BodyInit,
  });
  if (res.ok) return { ok: true };
  return { ok: false, gone: res.status === 404 || res.status === 410, status: res.status };
}
