// @vitest-environment node
/**
 * Notification e-mails: the templates in emails/templates/, the renderer in emails/render.mjs and
 * the copy of both that n8n/build-templates.mjs embeds into the exported workflows.
 */
import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { runInNewContext } from "node:vm";
import { describe, expect, test } from "vitest";
import { FIELD_SOURCES, MAIL_TEMPLATE_FOR, fillTemplate, renderEmail } from "../../emails/render.mjs";
import { TARGETS, buildWorkflow } from "../../n8n/build-templates.mjs";

type Mail = { template: string; subject: string; text: string; html: string };
const render = renderEmail as (type: string, event: object, config: object, templates: Record<string, string>) => Mail;

const ROOT = join(__dirname, "..", "..");
const TEMPLATE_DIR = join(ROOT, "emails", "templates");
const IMG_DIR = join(ROOT, "emails", "img");
const templates: Record<string, string> = Object.fromEntries(
  readdirSync(TEMPLATE_DIR).map((f) => [f.replace(/\.html$/, ""), readFileSync(join(TEMPLATE_DIR, f), "utf8")]),
);
const config = { appUrl: "https://app.lendloop.example", assetUrl: "https://cdn.lendloop.example/mail", fontUrl: "" };
const dates = { start: "2026-12-04", end: "2026-12-06" };
const loanEvent = { recipient: { firstName: "Maya" }, counterpart: { firstName: "Sam" }, tool: { name: "Pressure washer" }, dates };
const EVENTS: Record<string, object> = {
  "user.welcome": { recipient: { firstName: "Maya" } },
  "loan.requested": loanEvent,
  "loan.approved": loanEvent,
  "loan.declined": loanEvent,
  "loan.cancelled": loanEvent,
  "loan.returned": loanEvent,
  "loan.overdue": { ...loanEvent, dates: { end: "2026-11-25" }, daysOverdue: 3 },
};

/** What each mail may use. Data minimisation: nothing else ever reaches a template. */
const ALLOWED: Record<string, string[]> = {
  welcome: ["recipient.firstName"],
  request: ["recipient.firstName", "counterpart.firstName", "tool.name", "dates"],
  approved: ["recipient.firstName", "counterpart.firstName", "tool.name", "dates"],
  declined: ["recipient.firstName", "counterpart.firstName", "tool.name", "dates"],
  cancelled: ["recipient.firstName", "counterpart.firstName", "tool.name", "dates"],
  returned: ["recipient.firstName", "counterpart.firstName", "tool.name", "dates"],
  overdue: ["recipient.firstName", "counterpart.firstName", "tool.name", "dates.end", "daysOverdue"],
};
const placeholders = (html: string) => [...html.matchAll(/\{\{[#^/]?([A-Za-z0-9]+)\}\}/g)].map((m) => m[1]);

test("one template per event type, seven in total", () => {
  expect(Object.keys(templates).sort()).toEqual(Object.keys(ALLOWED).sort());
  expect(Object.values(MAIL_TEMPLATE_FOR).sort()).toEqual(Object.keys(ALLOWED).sort());
});

describe.each(Object.keys(ALLOWED))("template %s", (name) => {
  const html = templates[name];

  test("references only fields derived from the data it may use", () => {
    for (const key of new Set(placeholders(html))) {
      const source = (FIELD_SOURCES as Record<string, string>)[key];
      expect(source, `unknown field {{${key}}}`).toBeDefined();
      if (source !== "config") expect(ALLOWED[name], `{{${key}}} comes from ${source}`).toContain(source);
    }
  });

  test("never talks about a chat (there is none) and keeps the fictional-company line", () => {
    expect(html).not.toMatch(/chat/i);
    expect(html).toContain("LendLoop is a fictional company built for a coding assignment.");
  });

  test("is a real e-mail: no script, 600 px, preheader, alt text on every image, stays light in dark mode", () => {
    expect(html).not.toMatch(/<script|javascript:|\son[a-z]+=/i);
    expect(html).toContain('width="600"');
    for (const img of html.match(/<img [^>]*>/g) ?? []) expect(img).toMatch(/ alt="/);
    // Only the outer canvas (.page) changes in dark mode; the mail keeps its light colours.
    const dark = html.match(/@media \(prefers-color-scheme:dark\)\{([^}]*\})\s*\}/)?.[1] ?? "";
    expect(dark.trim()).toMatch(/^\.page\{background:#[0-9a-f]{6}!important\}$/);
    expect(Buffer.byteLength(html)).toBeLessThan(60_000); // Gmail clips at 102 KB
  });

  test("every image it uses exists in emails/img and is small", () => {
    for (const [, file] of html.matchAll(/\{\{assets\}\}\/([\w.-]+)/g)) {
      expect(existsSync(join(IMG_DIR, file)), file).toBe(true);
      expect(statSync(join(IMG_DIR, file)).size, file).toBeLessThan(150_000);
    }
  });
});

test("every image in emails/img is used by a template", () => {
  const used = new Set(Object.values(templates).flatMap((html) => [...html.matchAll(/\{\{assets\}\}\/([\w.-]+)/g)].map((m) => m[1])));
  expect(readdirSync(IMG_DIR).filter((f) => !used.has(f))).toEqual([]);
});

describe("rendering", () => {
  test("every inserted value is HTML-escaped", () => {
    const evil = '<script>alert(1)</script>"><img src=x onerror=alert(2)>&';
    for (const type of Object.keys(EVENTS)) {
      const event = {
        ...EVENTS[type],
        recipient: { firstName: evil },
        ...(type === "user.welcome" ? {} : { counterpart: { firstName: evil }, tool: { name: evil } }),
      };
      const { html, subject } = render(type, event, { ...config, appUrl: 'https://x.example/"><script>' }, templates);
      expect(html, type).not.toContain("<script");
      expect(html, type).not.toContain("<img src=x");
      expect(html, type).not.toContain('"><script');
      expect(html, type).toContain('href="https://x.example/&quot;&gt;&lt;script&gt;/');
      expect(html, type).toContain("&lt;script&gt;alert(1)&lt;/script&gt;&quot;&gt;&lt;img src=x onerror=alert(2)&gt;&amp;");
      expect(subject, type).not.toMatch(/[\r\n]/);
    }
  });

  test("a value cannot smuggle in template syntax", () => {
    const { html } = render("loan.requested", { ...loanEvent, counterpart: { firstName: "{{app}}{{#tool}}x{{/tool}}" } }, config, templates);
    expect(html).toContain("{{app}}{{#tool}}x{{/tool}}");
    expect(fillTemplate("{{a}}", { a: "{{b}}", b: "no" })).toBe("{{b}}");
  });

  test("nothing beyond the allowed fields reaches the mail, even if it is in the event", () => {
    const leaky = {
      ...loanEvent,
      recipient: { firstName: "Maya", email: "maya@lendloop.example" },
      counterpart: { firstName: "Sam", email: "sam@lendloop.example", avatarUrl: "https://img.example/sam.png" },
      note: "Blue gate, 14 Palm St",
      handoverNote: "Code 1234",
      handover: { note: "Library on Main St, by the bike racks", time: "Sat 10 to 12", spot: "Library steps" },
      loans: 14,
      rating: 4.9,
    };
    for (const type of Object.keys(EVENTS)) {
      const { html, text } = render(type, { ...EVENTS[type], ...leaky }, config, templates);
      for (const secret of ["maya@", "sam@", "sam.png", "Blue gate", "1234", "Main St", "Sat 10", "Library steps", "4.9", "14 loans", "Trusted Lender with"]) {
        expect(html + text, `${type}: ${secret}`).not.toContain(secret);
      }
    }
  });

  test("rendered mails contain no chat wording and no leftover placeholders", () => {
    for (const type of Object.keys(EVENTS)) {
      const { html, text, subject } = render(type, EVENTS[type], config, templates);
      expect(html + text + subject, type).not.toMatch(/chat/i);
      expect(html, type).not.toMatch(/\{\{[#^/]?[A-Za-z0-9]+\}\}/);
      expect(html, type).toContain("https://cdn.lendloop.example/mail/wordmark-forest.png");
    }
  });

  test("approved: always points to the app for the pickup details, never names a place", () => {
    const mail = render("loan.approved", EVENTS["loan.approved"], config, templates);
    expect(mail.html).toContain("Sam shared the pickup details in the app.");
    expect(mail.text).toContain("Sam shared the pickup details in the app.");
    // Even a handover smuggled into the event changes nothing.
    const leaky = render("loan.approved", { ...loanEvent, handover: { spot: "Library steps", note: "Blue gate" } }, config, templates);
    expect(leaky.html).toBe(mail.html);
    expect(leaky.html + leaky.text).not.toMatch(/Pick up at|Library steps|Blue gate/);
  });

  test("request: both buttons open the app, nothing is decided by a link in the mail", () => {
    const { html } = render("loan.requested", loanEvent, config, templates);
    const links = [...html.matchAll(/href="([^"]+)"/g)].map((m) => m[1]);
    expect(links.length).toBeGreaterThan(0);
    for (const link of links) expect(link.startsWith("https://app.lendloop.example/")).toBe(true);
    expect(links.join(" ")).not.toMatch(/approve|decline|token|loanId|\?/i);
  });

  test("dates: names, ranges, the week strip and its fallback for long loans", () => {
    const short = render("loan.approved", EVENTS["loan.approved"], config, templates);
    expect(short.subject).toBe("Sam said yes to the Pressure washer");
    expect(short.html).toContain("from Fri, Dec 4 to Sun, Dec 6");
    expect(short.html).toContain("Nov 30 – Dec 6");
    expect(short.html).toContain("3 days");
    expect((short.html.match(/bgcolor="#d2ea6a" align="center"/g) ?? []).length).toBe(3);
    const long = render("loan.approved", { ...loanEvent, dates: { start: "2026-12-04", end: "2026-12-20" } }, config, templates);
    expect(long.html).not.toContain("Dec 6 –");
    expect(long.html).toContain("Sun, Dec 20");
    const overdue = render("loan.overdue", EVENTS["loan.overdue"], config, templates);
    expect(overdue.html).toContain("Wed, Nov 25");
    expect(overdue.html).toContain("3 days");
    expect(overdue.subject).toBe("A quick note about Sam's Pressure washer");
  });

  test("an unknown event type has no template", () => {
    expect(() => render("loan.exploded", loanEvent, config, templates)).toThrow(/No e-mail template/);
  });
});

// ---------------------------------------------------------------- the copy inside the workflows

describe("workflow Code nodes", () => {
  test.each(TARGETS.map((t: { file: string }) => [t.file, t]))("%s embeds the current templates (run node n8n/build-templates.mjs)", (_, target) => {
    expect(buildWorkflow(target).current).toBe(true);
  });

  const workflow = (file: string) => JSON.parse(readFileSync(join(ROOT, "n8n", "workflows", file), "utf8"));
  const code = (file: string, node: string) => workflow(file).nodes.find((n: { name: string }) => n.name === node).parameters.jsCode as string;
  const env = { LENDLOOP_APP_URL: config.appUrl, LENDLOOP_EMAIL_ASSET_URL: config.assetUrl, LENDLOOP_EMAIL_FONT_URL: "" };

  test("'Render e-mail' renders exactly what the renderer renders and logs a masked address", () => {
    const event = { eventId: "0b7f1c52-6f0e-4c8e-9a51-2a9d3c4b5e61", type: "loan.approved", loanId: "loan1", ...EVENTS["loan.approved"], recipient: { firstName: "Maya", email: "maya@lendloop.example" } };
    const out = runInNewContext(`(function () {\n${code("request-notification.json", "Render e-mail")}\n})()`, {
      $input: { first: () => ({ json: { event } }) },
      $env: env,
    })[0].json;
    expect(out.html).toBe(render("loan.approved", event, config, templates).html);
    expect(out.file).toBe(`${event.eventId}.html`);
    expect(out.channel).toBe("mock-email");
    const line = JSON.parse(out.line);
    expect(line).toMatchObject({ to: "m***@lendloop.example", file: `data/mail-outbox/${event.eventId}.html`, subject: "Sam said yes to the Pressure washer" });
    expect(out.line).not.toContain("maya@");
  });

  test("'Build reminder' renders the overdue mail with the owner's first name", () => {
    const loan = { loanId: "k57abc", borrower: { firstName: "Jonas", email: "jonas@lendloop.example" }, owner: { firstName: "Tom" }, tool: { name: "Extension ladder" }, endDate: "2026-11-25", daysOverdue: 3 };
    const out = runInNewContext(`(function () {\n${code("overdue-reminders.json", "Build reminder")}\n})()`, { $json: loan, $env: { ...env, LENDLOOP_MAIL_MODE: "smtp" } }).json;
    expect(out.subject).toBe("A quick note about Tom's Extension ladder");
    expect(out.html).toContain("No stress, Jonas.");
    expect(out.channel).toBe("smtp");
    expect(out.file).toMatch(/^overdue-k57abc-\d{4}-\d{2}-\d{2}\.html$/);
    expect(JSON.parse(out.line).file).toBeUndefined();
  });

  test("mock by default; the SMTP node runs only on LENDLOOP_MAIL_MODE=smtp, with a credential reference only", () => {
    for (const file of ["request-notification.json", "overdue-reminders.json"]) {
      const wf = workflow(file);
      const smtp = wf.nodes.find((n: { type: string }) => n.type === "n8n-nodes-base.emailSend");
      // setup imports this credential from LENDLOOP_SMTP_* or drops the node (docs/N8N.md).
      expect(smtp.credentials).toEqual({ smtp: { id: "lendloopSmtp0001", name: "LendLoop: SMTP" } });
      expect(smtp.parameters.toEmail).toBe("={{ $json.to }}");
      expect(wf.connections["Real e-mail?"].main[0][0].node).toBe("Send e-mail (SMTP)");
      expect(wf.connections["Real e-mail?"].main[1][0].node).toMatch(/as HTML file$/);
      const write = wf.nodes.find((n: { name: string }) => n.name === "Send (mock): write to data/mail-outbox");
      expect(write.parameters.fileName).toMatch(/^=data\/mail-outbox\//);
      expect(JSON.stringify(wf)).not.toMatch(/chat/i);
    }
  });
});
