/**
 * HMAC-SHA256 request signing shared by both directions (Convex -> n8n, n8n -> Convex).
 *
 * Signed input: `${timestamp}.${rawBody}` for requests with a body,
 *               `${timestamp}.${METHOD} ${path}` for GET.
 * Headers: X-LendLoop-Timestamp (unix seconds), X-LendLoop-Signature (`v1=<hex>`), X-LendLoop-Event-Id.
 * Uses Web Crypto only, so it runs in the default Convex runtime and in tests.
 */
export const TIMESTAMP_HEADER = "X-LendLoop-Timestamp";
export const SIGNATURE_HEADER = "X-LendLoop-Signature";
export const EVENT_ID_HEADER = "X-LendLoop-Event-Id";
export const MAX_SKEW_SECONDS = 5 * 60;

const encoder = new TextEncoder();

function concatBytes(a: Uint8Array, b: Uint8Array): Uint8Array<ArrayBuffer> {
  const out = new Uint8Array(a.length + b.length);
  out.set(a, 0);
  out.set(b, a.length);
  return out;
}

function toHex(buffer: ArrayBuffer): string {
  return Array.from(new Uint8Array(buffer), (byte) => byte.toString(16).padStart(2, "0")).join("");
}

export async function hmacHex(secret: string, data: Uint8Array<ArrayBuffer>): Promise<string> {
  const key = await crypto.subtle.importKey(
    "raw",
    encoder.encode(secret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"],
  );
  return toHex(await crypto.subtle.sign("HMAC", key, data));
}

/** Bytes that get signed for a body request: `${timestamp}.` followed by the raw body bytes. */
export function bodySigningInput(timestamp: string, rawBody: Uint8Array): Uint8Array<ArrayBuffer> {
  return concatBytes(encoder.encode(`${timestamp}.`), rawBody);
}

/** Bytes that get signed for a request without body. */
export function getSigningInput(timestamp: string, method: string, path: string): Uint8Array<ArrayBuffer> {
  return encoder.encode(`${timestamp}.${method.toUpperCase()} ${path}`);
}

export async function signatureHeader(secret: string, input: Uint8Array<ArrayBuffer>): Promise<string> {
  return `v1=${await hmacHex(secret, input)}`;
}

/** Constant-time comparison: the loop always runs over the full length. */
export function timingSafeEqual(a: string, b: string): boolean {
  const length = Math.max(a.length, b.length);
  let diff = a.length ^ b.length;
  for (let i = 0; i < length; i++) {
    diff |= (a.charCodeAt(i) || 0) ^ (b.charCodeAt(i) || 0);
  }
  return diff === 0;
}

export type VerifyFailure = "missing_headers" | "bad_timestamp" | "stale_timestamp" | "bad_signature" | "not_configured";
export type VerifyResult = { ok: true } | { ok: false; reason: VerifyFailure };

export async function verifySignature(args: {
  secret: string | undefined;
  timestamp: string | null;
  signature: string | null;
  input: (timestamp: string) => Uint8Array<ArrayBuffer>;
  nowSeconds?: number;
}): Promise<VerifyResult> {
  if (!args.secret) return { ok: false, reason: "not_configured" };
  if (!args.timestamp || !args.signature) return { ok: false, reason: "missing_headers" };
  if (!/^\d{1,12}$/.test(args.timestamp)) return { ok: false, reason: "bad_timestamp" };
  const now = args.nowSeconds ?? Math.floor(Date.now() / 1000);
  if (Math.abs(now - Number(args.timestamp)) > MAX_SKEW_SECONDS) return { ok: false, reason: "stale_timestamp" };
  const match = /^v1=([0-9a-f]{64})$/.exec(args.signature.trim().toLowerCase());
  if (!match) return { ok: false, reason: "bad_signature" };
  const expected = await hmacHex(args.secret, args.input(args.timestamp));
  return timingSafeEqual(expected, match[1]) ? { ok: true } : { ok: false, reason: "bad_signature" };
}
