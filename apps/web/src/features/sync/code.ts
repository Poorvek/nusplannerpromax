/**
 * The sync code and the encryption made from it. The code never leaves the student's devices:
 * the server gets an id and encrypted data, both derived from it, and can work back to neither.
 */

/** 32 characters, without the look-alikes 0, O, 1 and I. 16 of them make 80 random bits. */
const ALPHABET = '23456789ABCDEFGHJKLMNPQRSTUVWXYZ';
export const CODE_LENGTH = 16;

export const newCode = () => [...crypto.getRandomValues(new Uint8Array(CODE_LENGTH))].map((n) => ALPHABET[n % 32]).join('');

/** K7QM2XPD9RTAW4HN as K7QM-2XPD-9RTA-W4HN. */
export const showCode = (code: string) => code.match(/.{1,4}/g)?.join('-') ?? '';

/** The code in what was typed, pasted or scanned, which may be the whole link. Anything a code cannot contain is dropped. */
export function readCode(text: string): string {
  const from = text.lastIndexOf('#sync=');
  return [...(from < 0 ? text : text.slice(from + 6)).toUpperCase()]
    .filter((c) => ALPHABET.includes(c))
    .join('')
    .slice(0, CODE_LENGTH);
}

export const codeLink = (code: string) => `${location.origin}/settings#sync=${showCode(code)}`;

export interface Keys {
  id: string;
  key: CryptoKey;
}

const utf8 = (text: string) => new TextEncoder().encode(text);
let last: { code: string; keys: Promise<Keys> } | null = null;

/** Slow on purpose, so guessing codes is too. Kept for the visit. */
export function keysFor(code: string): Promise<Keys> {
  if (last?.code !== code) last = { code, keys: derive(code) };
  return last.keys;
}

async function derive(code: string): Promise<Keys> {
  const secret = await crypto.subtle.importKey('raw', utf8(code), 'PBKDF2', false, ['deriveBits']);
  const bits = await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt: utf8('plannerpromax-sync-1'), iterations: 200_000 }, secret, 512);
  return {
    id: [...new Uint8Array(bits, 0, 32)].map((b) => b.toString(16).padStart(2, '0')).join(''),
    key: await crypto.subtle.importKey('raw', new Uint8Array(bits, 32), 'AES-GCM', false, ['encrypt', 'decrypt']),
  };
}

const IV_BYTES = 12;

const through = async (bytes: Uint8Array<ArrayBuffer>, stream: CompressionStream | DecompressionStream) =>
  new Uint8Array(await new Response(new Response(bytes).body!.pipeThrough(stream)).arrayBuffer());

/** Compress, encrypt, base64. */
export async function seal(value: unknown, { key }: Keys): Promise<string> {
  const plain = await through(utf8(JSON.stringify(value)), new CompressionStream('gzip'));
  const iv = crypto.getRandomValues(new Uint8Array(IV_BYTES));
  const sealed = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, plain));
  let out = '';
  for (const part of [iv, sealed]) for (const byte of part) out += String.fromCharCode(byte);
  return btoa(out);
}

/** Throws if the data was not made with this code, or was changed since. */
export async function unseal(data: string, { key }: Keys): Promise<unknown> {
  const bytes = Uint8Array.from(atob(data), (c) => c.charCodeAt(0));
  const plain = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: bytes.slice(0, IV_BYTES) }, key, bytes.slice(IV_BYTES));
  return JSON.parse(new TextDecoder().decode(await through(new Uint8Array(plain), new DecompressionStream('gzip'))));
}
