// @vitest-environment node
/**
 * No secret-looking strings in files that git tracks (or would track), including the
 * exported n8n workflow JSON. Real secrets live only in .env.local, Convex env and n8n credentials.
 */
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { expect, test } from "vitest";

const root = join(__dirname, "..", "..");
const SKIP = [/^package-lock\.json$/, /\.(png|jpe?g|webp|gif|ico|woff2?|ttf|otf|pdf)$/i];

const PATTERNS: Array<[string, RegExp]> = [
  ["Clerk secret key", /\bsk_(live|test)_[A-Za-z0-9]{20,}/],
  ["Clerk publishable key", /\bpk_(live|test)_[A-Za-z0-9]{20,}/],
  ["private key block", /-----BEGIN [A-Z ]*PRIVATE KEY-----/],
  ["GitHub token", /\bgh[pousr]_[A-Za-z0-9]{30,}/],
  ["Slack token", /\bxox[abprs]-[A-Za-z0-9-]{10,}/],
  ["AWS key", /\bAKIA[0-9A-Z]{16}\b/],
  ["Convex deploy key", /\b(prod|dev|preview):[a-z0-9-]+\|[A-Za-z0-9+/=]{20,}/],
  ["JWT", /\beyJ[A-Za-z0-9_-]{10,}\.eyJ[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}/],
  ["assigned secret", /(SECRET|TOKEN|PASSWORD|API_KEY|hmacSecret)["']?\s*[:=]\s*["']?[A-Za-z0-9+/_-]{24,}/i],
  ["long hex string", /\b[0-9a-f]{40,}\b/],
];

// Published test vectors and checksums that look like secrets but are not.
const ALLOWED = [
  "5bdcc146bf60754e6a042426089575c75a003f089d2739839dec58b964ec3843", // RFC 4231 test case 2
  "7925f9b2a031fbd4b8dca10c3b4d6e9a44865acc", // pinned image revision of the official Convex backend/dashboard in docker-compose.yml
];

function trackedFiles(): string[] {
  const out = execFileSync("git", ["ls-files", "--cached", "--others", "--exclude-standard"], { cwd: root, encoding: "utf8" });
  return out.split("\n").filter(Boolean).filter((file) => !SKIP.some((re) => re.test(file)));
}

test("no secret-looking strings in the repository", () => {
  const findings: string[] = [];
  for (const file of trackedFiles()) {
    let text: string;
    try {
      text = readFileSync(join(root, file), "utf8");
    } catch {
      continue;
    }
    for (const [name, pattern] of PATTERNS) {
      const match = text.match(new RegExp(pattern.source, pattern.flags.includes("g") ? pattern.flags : pattern.flags + "g"));
      for (const hit of match ?? []) {
        if (ALLOWED.some((allowed) => hit.includes(allowed))) continue;
        findings.push(`${file}: ${name}: ${hit.slice(0, 12)}...`);
      }
    }
  }
  expect(findings).toEqual([]);
});

test("env files with real values are ignored by git", () => {
  const ignored = (file: string) => {
    try {
      execFileSync("git", ["check-ignore", "-q", file], { cwd: root });
      return true;
    } catch {
      return false;
    }
  };
  expect(ignored(".env.local")).toBe(true);
  expect(ignored(".env")).toBe(true);
  expect(ignored(".env.example")).toBe(false);
});
