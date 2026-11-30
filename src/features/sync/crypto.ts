// Every key comes from one random secret that lives only in the invite link's #fragment (never sent to a server).
// The relay sees: a room id, a bearer token, opaque row keys and ciphertext.

export interface SyncKeys {
  room: string;
  token: string;
  enc: CryptoKey;
  mac: CryptoKey;
}

const SALT = new TextEncoder().encode("mybabylog-sync-v1");

export function toB64Url(bytes: Uint8Array): string {
  let binary = "";
  for (let i = 0; i < bytes.length; i += 0x8000) binary += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(binary).replaceAll("+", "-").replaceAll("/", "_").replace(/=+$/, "");
}

export function fromB64Url(text: string): Uint8Array<ArrayBuffer> {
  const b64 = text.replaceAll("-", "+").replaceAll("_", "/") + "=".repeat((4 - (text.length % 4)) % 4);
  const binary = atob(b64);
  const out = new Uint8Array(new ArrayBuffer(binary.length));
  for (let i = 0; i < binary.length; i++) out[i] = binary.charCodeAt(i);
  return out;
}

export function newSecret(): string {
  return toB64Url(crypto.getRandomValues(new Uint8Array(32)));
}

export const isValidSecret = (s: string) => /^[A-Za-z0-9_-]{43}$/.test(s);

/** Accepts a full invite link, its "#s=…" part, or the bare secret. */
export function secretFromInvite(text: string): string | null {
  const input = text.trim();
  if (isValidSecret(input)) return input;
  const found = /[#&?]s=([A-Za-z0-9_-]{43})(?![A-Za-z0-9_-])/.exec(input);
  return found ? found[1] : null;
}

export async function deriveKeys(secret: string): Promise<SyncKeys> {
  const base = await crypto.subtle.importKey("raw", fromB64Url(secret), "HKDF", false, ["deriveBits", "deriveKey"]);
  const info = (label: string) => new TextEncoder().encode(label);
  const bits = async (label: string, length: number) =>
    new Uint8Array(await crypto.subtle.deriveBits({ name: "HKDF", hash: "SHA-256", salt: SALT, info: info(label) }, base, length));
  return {
    room: toB64Url(await bits("room", 128)),
    token: toB64Url(await bits("auth", 256)),
    enc: await crypto.subtle.deriveKey(
      { name: "HKDF", hash: "SHA-256", salt: SALT, info: info("enc") },
      base,
      { name: "AES-GCM", length: 256 },
      false,
      ["encrypt", "decrypt"],
    ),
    mac: await crypto.subtle.deriveKey(
      { name: "HKDF", hash: "SHA-256", salt: SALT, info: info("id") },
      base,
      { name: "HMAC", hash: "SHA-256", length: 256 },
      false,
      ["sign"],
    ),
  };
}

/** Opaque, stable key for a row, so the relay can replace old versions without learning ids or tables. */
export async function rowKey(keys: SyncKeys, table: string, id: string): Promise<string> {
  const sig = await crypto.subtle.sign("HMAC", keys.mac, new TextEncoder().encode(`${table}:${id}`));
  return toB64Url(new Uint8Array(sig).subarray(0, 18));
}

export async function encryptPayload(keys: SyncKeys, k: string, payload: unknown): Promise<{ iv: string; ct: string }> {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const data = new TextEncoder().encode(JSON.stringify(payload));
  const ct = await crypto.subtle.encrypt({ name: "AES-GCM", iv, additionalData: new TextEncoder().encode(k) }, keys.enc, data);
  return { iv: toB64Url(iv), ct: toB64Url(new Uint8Array(ct)) };
}

/** Throws if the ciphertext was altered or was made with a different secret. */
export async function decryptPayload(keys: SyncKeys, k: string, iv: string, ct: string): Promise<unknown> {
  const plain = await crypto.subtle.decrypt(
    { name: "AES-GCM", iv: fromB64Url(iv), additionalData: new TextEncoder().encode(k) },
    keys.enc,
    fromB64Url(ct),
  );
  return JSON.parse(new TextDecoder().decode(plain));
}
