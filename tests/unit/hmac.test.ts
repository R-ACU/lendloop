/** HMAC helpers shared by both directions of the n8n integration. */
import { describe, expect, test } from "vitest";
import {
  bodySigningInput,
  getSigningInput,
  hmacHex,
  signatureHeader,
  timingSafeEqual,
  verifySignature,
} from "../../convex/lib/hmac";

const SECRET = "unit-test-secret";
const NOW = 1_795_773_600;
const enc = (s: string) => new TextEncoder().encode(s);

async function verify(body: string, options: { secret?: string; timestamp?: number; signWith?: string; signedBody?: string } = {}) {
  const timestamp = String(options.timestamp ?? NOW);
  const signature = await signatureHeader(options.signWith ?? SECRET, bodySigningInput(timestamp, enc(options.signedBody ?? body)));
  return await verifySignature({
    secret: options.secret ?? SECRET,
    timestamp,
    signature,
    input: (ts) => bodySigningInput(ts, enc(body)),
    nowSeconds: NOW,
  });
}

describe("HMAC verify", () => {
  test("valid signature", async () => {
    expect(await verify('{"loanId":"a","status":"sent"}')).toEqual({ ok: true });
  });

  test("wrong secret", async () => {
    expect(await verify("{}", { signWith: "other-secret" })).toEqual({ ok: false, reason: "bad_signature" });
  });

  test("tampered body", async () => {
    expect(await verify('{"status":"sent"}', { signedBody: '{"status":"failed"}' })).toEqual({ ok: false, reason: "bad_signature" });
  });

  test("stale timestamp (older than 5 minutes) and far-future timestamp", async () => {
    expect(await verify("{}", { timestamp: NOW - 301 })).toEqual({ ok: false, reason: "stale_timestamp" });
    expect(await verify("{}", { timestamp: NOW + 301 })).toEqual({ ok: false, reason: "stale_timestamp" });
    expect(await verify("{}", { timestamp: NOW - 300 })).toEqual({ ok: true });
  });

  test("missing or malformed headers", async () => {
    const base = { secret: SECRET, input: () => enc("x") as Uint8Array<ArrayBuffer>, nowSeconds: NOW };
    expect(await verifySignature({ ...base, timestamp: null, signature: "v1=00" })).toEqual({ ok: false, reason: "missing_headers" });
    expect(await verifySignature({ ...base, timestamp: "soon", signature: "v1=00" })).toEqual({ ok: false, reason: "bad_timestamp" });
    expect(await verifySignature({ ...base, timestamp: String(NOW), signature: "deadbeef" })).toEqual({ ok: false, reason: "bad_signature" });
    expect(await verifySignature({ ...base, secret: undefined, timestamp: String(NOW), signature: "v1=00" })).toEqual({
      ok: false,
      reason: "not_configured",
    });
  });

  test("signs the raw bytes: `${timestamp}.${body}` and `${timestamp}.GET ${path}`", async () => {
    expect(new TextDecoder().decode(bodySigningInput("123", enc('{"a":1}')))).toBe('123.{"a":1}');
    expect(new TextDecoder().decode(getSigningInput("123", "get", "/n8n/overdue-loans"))).toBe("123.GET /n8n/overdue-loans");
    // Known-answer test (RFC 4231 test case 2), so n8n's Crypto node and this code agree.
    expect(await hmacHex("Jefe", enc("what do ya want for nothing?"))).toBe(
      "5bdcc146bf60754e6a042426089575c75a003f089d2739839dec58b964ec3843",
    );
  });

  test("constant-time compare", () => {
    expect(timingSafeEqual("abc", "abc")).toBe(true);
    expect(timingSafeEqual("abc", "abd")).toBe(false);
    expect(timingSafeEqual("abc", "abcd")).toBe(false);
    expect(timingSafeEqual("", "")).toBe(true);
  });
});
