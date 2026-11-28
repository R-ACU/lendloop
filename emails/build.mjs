#!/usr/bin/env node
/**
 * Builds the notification e-mail templates (design "Sky card") into emails/templates/*.html.
 *
 *   node emails/build.mjs            write the seven templates (reads image sizes from emails/img)
 *   node emails/build.mjs --images   first render the display-type headlines and the icons as 2x PNGs
 *                                    (LendLoop Display from src/fonts/display, lucide icons; headless
 *                                    Chromium through Playwright), then write the templates
 *
 * Then `node n8n/build-templates.mjs` embeds the templates into the n8n workflows and
 * `npm run mail:preview` renders them with sample data.
 *
 * Real e-mail constraints: 600 px, tables, inline CSS (plus a small <style> for phones), no
 * JavaScript, bulletproof buttons, alt texts, preheader. Dark mode: the mail itself stays light,
 * only the outer canvas darkens. Headlines are images of the display font; everything that
 * carries data is live text. Placeholders: see emails/render.mjs.
 */
import { readFileSync, readdirSync, statSync, writeFileSync, mkdirSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const HERE = dirname(fileURLToPath(import.meta.url));
const ROOT = resolve(HERE, "..");
const IMG = join(HERE, "img");
const OUT = join(HERE, "templates");

// palette (brand "Lawn party")
const FOREST = "#1d3a29";
const CREAM = "#f5f0e1";
const CREAM2 = "#ebe4cd";
const LIME = "#d2ea6a";
const SAGE = "#c8d8b3";
const SAGE2 = "#dde7cf";
const INK = "#16241b";
const MUTED = "#4f5d52";
const RED_SOFT = "#f6ddd5";
const RED_TEXT = "#9c2d1b"; // one step darker than the brand red, passes AA on RED_SOFT
const WHITE = "#ffffff";
const DARK_PAGE = "#0f1d15";
const CANVAS = CREAM2; // outer canvas; only this darkens in dark mode

const SANS = "Allo,-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif";

/** Hero photos: band colour behind the sky part and height of the lower part at 1x. */
const HERO = { drill: ["#b9c9e3", 512], palms: ["#accdf5", 286], "palms-m": ["#accdf5", 286], clouds: ["#95bff0", 297], "clouds-m": ["#95bff0", 297] };

// ---------------------------------------------------------------- display PNGs and icons

const DISPLAY = {
  "h1-welcome": ["borrow what you need.|lend what you don't.", 44, FOREST, 470],
  "h-how": ["how the loop works", 30, FOREST, 456],
  "h-garages": ["what's in the garages", 30, FOREST, 456],
  "h2-welcome": ["we never show your address. ever.", 38, CREAM, 440],
  "h1-request": ["a new borrow request.", 48, FOREST, 470],
  "h2-request": ["you decide. always.", 38, CREAM, 440],
  "h1-approved": ["it's a yes!", 58, FOREST, 470],
  "h2-approved": ["neighbours, not strangers.", 38, CREAM, 440],
  "h1-declined": ["not this time.", 54, FOREST, 470],
  "h-nearby": ["more in the garages", 30, FOREST, 456],
  "h2-declined": ["good tools go round.", 38, CREAM, 440],
  "h1-cancelled": ["plans changed.", 54, FOREST, 470],
  "h2-cancelled": ["no hard feelings.", 38, CREAM, 440],
  "h1-returned": ["thanks for closing the loop.", 46, FOREST, 470],
  "h2-returned": ["your turn to lend?", 38, CREAM, 440],
  "h1-overdue": ["a quick note about your loan.", 46, FOREST, 470],
  "h2-overdue": ["life happens.", 38, CREAM, 440],
};
const ICONS = ["wrench", "map-pin", "smartphone", "badge-check"];

function lucide(name) {
  const src = readFileSync(join(ROOT, "node_modules", "lucide-react", "dist", "esm", "icons", `${name}.mjs`), "utf8");
  const nodes = Function(`return ${src.match(/const __iconData = (\{[\s\S]*?\n\});/)[1]}`)().node;
  return nodes.map(([tag, attrs]) => `<${tag} ${Object.entries(attrs).filter(([k]) => k !== "key").map(([k, v]) => `${k}="${v}"`).join(" ")}/>`).join("");
}

async function renderImages() {
  const { chromium } = await import("@playwright/test");
  const font = readFileSync(join(ROOT, "src", "fonts", "display", "LendLoopDisplay-Regular.woff2")).toString("base64");
  const esc = (s) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;");
  const parts = Object.entries(DISPLAY).map(
    ([id, [text, size, color, maxW]]) =>
      `<div class="d" id="${id}" style="font-size:${size}px;color:${color};max-width:${maxW}px">${text.split("|").map(esc).join("<br>")}</div>`,
  );
  for (const name of ICONS) {
    parts.push(
      `<div class="s" id="icon-${name}-forest" style="width:24px;height:24px"><svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="${FOREST}" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${lucide(name)}</svg></div>`,
    );
  }
  const page = `<!doctype html><html><head><style>
@font-face{font-family:LLD;src:url("data:font/woff2;base64,${font}") format("woff2");font-display:block}
body{margin:0;padding:20px;background:transparent}
.d{font-family:LLD;line-height:.98;text-transform:lowercase;letter-spacing:-.005em;text-align:center;display:block;width:fit-content;text-wrap:balance;padding:.06em .03em .1em;margin:0 0 20px}
.s{display:block;margin:0 0 20px}.s svg{display:block;width:100%;height:auto}
</style></head><body>${parts.join("")}</body></html>`;
  const browser = await chromium.launch({ headless: true });
  try {
    const pg = await browser.newPage({ deviceScaleFactor: 2, viewport: { width: 900, height: 900 } });
    await pg.setContent(page);
    await pg.evaluate(() => document.fonts.ready);
    await pg.waitForTimeout(200);
    for (const el of await pg.$$(".d, .s")) {
      const id = await el.getAttribute("id");
      await el.screenshot({ path: join(IMG, `${id}.png`), omitBackground: true });
    }
  } finally {
    await browser.close();
  }
  console.log(`rendered ${Object.keys(DISPLAY).length} headlines and ${ICONS.length} icons into emails/img`);
}

/** Width and height at 1x of a 2x PNG, from its IHDR chunk. */
function pngSize(file) {
  const b = readFileSync(join(IMG, file));
  return [Math.round(b.readUInt32BE(16) / 2), Math.round(b.readUInt32BE(20) / 2)];
}

// ---------------------------------------------------------------- HTML pieces

const attr = (s) => s.replace(/&/g, "&amp;").replace(/"/g, "&quot;");

function img(file, alt, { center = true, cls = "" } = {}) {
  const [w, h] = pngSize(file);
  const st = "display:block;border:0;outline:none;max-width:100%;height:auto" + (center ? ";margin:0 auto" : "");
  return `<img src="{{assets}}/${file}" width="${w}" height="${h}" alt="${attr(alt)}"${cls ? ` class="${cls}"` : ""} style="${st}">`;
}
const displayImg = (id) => img(`${id}.png`, DISPLAY[id][0].replace("|", " "), { cls: "dimg" });
const icon = (name) => img(`icon-${name}-forest.png`, "", { center: false });

function text(t, size = 16, color = INK, weight = 400, align = "center", lh = null, mt = 0, extra = "") {
  lh = lh ?? Math.round(size * 1.55);
  return `<p style="margin:${mt}px 0 0;font-family:${SANS};font-size:${size}px;line-height:${lh}px;font-weight:${weight};color:${color};text-align:${align};${extra}">${t}</p>`;
}
const spacer = (h) => `<div style="height:${h}px;line-height:${h}px;font-size:1px">&#8202;</div>`;
const label = (t, color = MUTED, align = "left") =>
  `<p style="margin:0;font-family:${SANS};font-size:12px;line-height:16px;font-weight:600;letter-spacing:1.2px;text-transform:uppercase;color:${color};text-align:${align}">${t}</p>`;

function button(t, href, primary = true) {
  const [bg, fg, bd] = primary ? [LIME, FOREST, LIME] : [WHITE, FOREST, FOREST];
  const w = Math.round(t.length * 9.4 + 70);
  const vml =
    `<!--[if mso]><v:roundrect xmlns:v="urn:schemas-microsoft-com:vml" xmlns:w="urn:schemas-microsoft-com:office:word" ` +
    `href="${href}" style="height:52px;v-text-anchor:middle;width:${w}px" arcsize="50%" strokecolor="${bd}" ` +
    `strokeweight="1.5pt" fillcolor="${bg}"><w:anchorlock/><center style="color:${fg};font-family:Arial,sans-serif;` +
    `font-size:16px;font-weight:bold">${t}</center></v:roundrect><![endif]-->`;
  const a =
    `<!--[if !mso]><!-- --><a href="${href}" class="btn" style="display:inline-block;background:${bg};` +
    `border:2px solid ${bd};color:${fg};border-radius:999px;padding:15px 34px;font-family:${SANS};font-size:16px;` +
    `line-height:20px;font-weight:650;text-decoration:none;text-align:center;mso-hide:all">${t}</a><!--<![endif]-->`;
  return vml + a;
}
const cta = (t, href, note) => `<div style="text-align:center">${button(t, href)}</div>` + (note ? text(note, 13, MUTED, 400, "center", 19, 14) : "");

/** Tool row: an icon tile instead of a photo (the payload has no photo), name and one line. */
function toolRow(sub, extra = "") {
  return `<table role="presentation" width="100%" style="border-collapse:collapse"><tr>
<td width="64" valign="middle" style="width:64px"><table role="presentation" style="border-collapse:separate"><tr><td width="64" height="64" align="center" valign="middle" bgcolor="${CREAM}" style="width:64px;height:64px;border-radius:18px;background:${CREAM};text-align:center"><div style="display:inline-block;width:24px">${icon("wrench")}</div></td></tr></table></td>
<td valign="middle" style="padding-left:16px">${text("{{tool}}", 18, INK, 650, "left", 24)}${text(sub, 15, MUTED, 400, "left", 21, 2)}${extra}</td>
</tr></table>`;
}

/** The other person: initial in a lime circle (no photo leaves Convex), first name, one line. */
function personRow(sub) {
  return `<table role="presentation" width="100%" style="border-collapse:collapse"><tr>
<td width="56" valign="middle" style="width:56px"><table role="presentation" style="border-collapse:separate"><tr><td width="56" height="56" align="center" valign="middle" bgcolor="${LIME}" style="width:56px;height:56px;border-radius:50%;background:${LIME};font-family:${SANS};font-size:22px;line-height:56px;font-weight:700;color:${FOREST};text-align:center">{{otherInitial}}</td></tr></table></td>
<td valign="middle" style="padding-left:16px">${text("{{other}}", 18, INK, 650, "left", 24)}${text(sub, 15, MUTED, 400, "left", 21, 1)}</td>
</tr></table>`;
}

function tiles(pairs) {
  const cells = [];
  pairs.forEach(([lbl, val, kind], i) => {
    const red = kind === "red";
    const bg = red ? RED_SOFT : CREAM;
    if (i) cells.push(`<td class="gap" width="12" style="width:12px">&nbsp;</td>`);
    cells.push(
      `<td class="stack" width="50%" valign="top" bgcolor="${bg}" style="background:${bg};border-radius:18px;padding:16px 20px">` +
        `${label(lbl, red ? RED_TEXT : MUTED)}${text(val, 18, red ? RED_TEXT : INK, 650, "left", 24, 6)}</td>`,
    );
  });
  return `<table role="presentation" width="100%" style="border-collapse:separate;border-spacing:0"><tr>${cells.join("")}</tr></table>`;
}

/** Soft box with an icon, a bold line and a quiet one. */
function infoBox(iconName, title, line, bg = CREAM, color = INK, lineColor = MUTED) {
  return `<table role="presentation" width="100%" style="border-collapse:separate"><tr>
<td bgcolor="${bg}" style="background:${bg};border-radius:18px;padding:18px 20px">
<table role="presentation" style="border-collapse:collapse"><tr>
<td valign="top" width="24" style="width:24px;padding-top:1px">${icon(iconName)}</td>
<td valign="top" style="padding-left:12px">${text(title, 16, color, 700, "left", 22)}${text(line, 15, lineColor, 400, "left", 21, 2)}</td>
</tr></table></td></tr></table>`;
}

function photoTiles(items, size) {
  const n = items.length;
  const cells = items.map(([tile, name], i) => {
    const pl = i === 0 ? 0 : 6;
    const pr = i === n - 1 ? 0 : 6;
    return (
      `<td valign="top" width="${(100 / n).toFixed(2)}%" style="padding:0 ${pr}px 0 ${pl}px">` +
      `<img src="{{assets}}/tile-${tile}.jpg" width="${size}" height="${size}" alt="${attr(name)}" class="fluid" ` +
      `style="display:block;border:0;width:100%;max-width:${size}px;height:auto;border-radius:16px">` +
      `${text(name, 14, INK, 650, "left", 19, 10)}</td>`
    );
  });
  return `<table role="presentation" width="100%" style="border-collapse:collapse;table-layout:fixed"><tr>${cells.join("")}</tr></table>`;
}

function steps(rows) {
  const out = rows.map(([title, line], i) => {
    const pt = i === 0 ? 0 : 18;
    return `<tr><td width="44" valign="top" style="width:44px;padding:${pt}px 0 0">
<table role="presentation" style="border-collapse:separate"><tr><td width="44" height="44" align="center" valign="middle" bgcolor="${LIME}" style="width:44px;height:44px;border-radius:50%;background:${LIME};font-family:${SANS};font-size:18px;font-weight:700;color:${FOREST};text-align:center">${i + 1}</td></tr></table></td>
<td valign="middle" style="padding:${pt}px 0 0 16px">${text(title, 17, INK, 650, "left", 22)}${text(line, 15, MUTED, 400, "left", 21, 2)}</td></tr>`;
  });
  return `<table role="presentation" width="100%" style="border-collapse:collapse">${out.join("")}</table>`;
}

/** Week strip filled by the renderer (cells c0..c6); loans longer than a week get date tiles instead. */
function calendar() {
  // Selected days get the lime pill; the others stay on the cream strip without their own background.
  const cells = [0, 1, 2, 3, 4, 5, 6].map((i) => {
    const on = (yes, no) => `{{#c${i}sel}}${yes}{{/c${i}sel}}{{^c${i}sel}}${no}{{/c${i}sel}}`;
    return (
      `<td${on(` bgcolor="${LIME}"`, "")} align="center" valign="middle" style="${on(`background:${LIME};border-radius:{{c${i}r}};`, "")}padding:10px 0 11px;text-align:center">` +
      `<p style="margin:0;font-family:${SANS};font-size:12px;line-height:16px;font-weight:600;color:${on(FOREST, MUTED)}">{{c${i}dow}}</p>` +
      `<p style="margin:2px 0 0;font-family:${SANS};font-size:18px;line-height:24px;font-weight:${on("700", "500")};color:${on(FOREST, INK)}">{{c${i}num}}</p></td>`
    );
  });
  const head = `<table role="presentation" width="100%" style="border-collapse:collapse"><tr>
<td style="padding-bottom:12px">${label("{{calTitle}}")}</td><td align="right" style="padding-bottom:12px">${label("{{length}}", FOREST, "right")}</td></tr></table>`;
  const strip =
    `<table role="presentation" width="100%" bgcolor="${CREAM}" style="border-collapse:separate;background:${CREAM};border-radius:999px;table-layout:fixed">` +
    `<tr><td style="padding:6px"><table role="presentation" width="100%" style="border-collapse:collapse;table-layout:fixed"><tr>${cells.join("")}</tr></table></td></tr></table>`;
  return `{{#calendar}}${head}${strip}{{/calendar}}{{^calendar}}${tiles([["Pick up", "{{start}}"], ["Return", "{{end}}"]])}{{/calendar}}`;
}

const pill = (t) =>
  `<span style="display:inline-block;margin-top:8px;background:${SAGE2};color:${FOREST};border-radius:999px;padding:5px 12px;font-family:${SANS};font-size:13px;line-height:17px;font-weight:650">${t}</span>`;

// ---------------------------------------------------------------- the frame

function footer(why, links) {
  const ls = links.map(([t, h]) => `<a href="${h}" style="color:${CREAM};text-decoration:underline">${t}</a>`).join(" &nbsp;&middot;&nbsp; ");
  return `${spacer(36)}
<table role="presentation" width="100%" style="border-collapse:collapse"><tr><td align="center">
<img src="{{assets}}/wordmark-cream.png" width="104" height="${Math.round((104 * 1025) / 3692)}" alt="LendLoop" style="display:block;border:0;margin:0 auto">
</td></tr></table>
${text("Est. 2019 &middot; St. Petersburg, FL", 13, SAGE, 500, "center", 19, 12)}
${text(why, 13, SAGE, 400, "center", 19, 12)}
${text(ls, 13, CREAM, 600, "center", 19, 10)}
${text("LendLoop is a fictional company built for a coding assignment.", 12, SAGE, 400, "center", 17, 18)}`;
}

function mail(m) {
  const [band, heroH] = HERO[m.hero];
  const sub = text(m.sub, 17, FOREST, 500, "center", 26, 16, "max-width:470px;margin-left:auto;margin-right:auto;text-wrap:balance");
  const pre = m.preheader + "&#847;&zwnj;&nbsp;".repeat(60);
  return `<!doctype html>
<html lang="en" xmlns:v="urn:schemas-microsoft-com:vml" xmlns:o="urn:schemas-microsoft-com:office:office">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="x-apple-disable-message-reformatting">
<meta name="format-detection" content="telephone=no,date=no,address=no,email=no">
<meta name="color-scheme" content="light dark">
<meta name="supported-color-schemes" content="light dark">
<title>${m.subject}</title>
<!--[if mso]><noscript><xml><o:OfficeDocumentSettings><o:PixelsPerInch>96</o:PixelsPerInch></o:OfficeDocumentSettings></xml></noscript><![endif]-->
<style>
{{#font}}@font-face{font-family:Allo;src:url("{{font}}") format("woff2");font-weight:100 900;font-display:swap}{{/font}}
body{margin:0!important;padding:0!important;width:100%!important;-webkit-text-size-adjust:100%;-ms-text-size-adjust:100%}
table{border-collapse:collapse;mso-table-lspace:0;mso-table-rspace:0}
img{-ms-interpolation-mode:bicubic}
a[x-apple-data-detectors]{color:inherit!important;text-decoration:none!important}
@media (max-width:599px){
.wrap{width:100%!important}
.outer{padding:0!important}
.side{width:6.667%!important}
.tside{width:3.333%!important}
.mailtop,.foot{border-radius:0!important}
}
@media (max-width:480px){
.band{padding:36px 20px 6px!important}
.forest{border-radius:20px!important;padding:40px 20px 28px!important}
.foot{padding:0 12px 12px!important}
.card{padding:0 22px 30px!important}
.fluid{width:100%!important;max-width:100%!important;height:auto!important}
.dimg{max-width:100%!important;height:auto!important}
.stack{display:block!important;width:auto!important}
.gap{display:block!important;width:auto!important;height:10px!important;line-height:10px!important;font-size:1px!important}
.btn{display:block!important;border-radius:26px!important;padding:15px 20px!important}
.btnrow{width:100%!important}
.btnrow td{display:block!important;width:auto!important;padding:0 0 10px!important}
}
@media (prefers-color-scheme:dark){
.page{background:${DARK_PAGE}!important}
}
[data-ogsc] .page{background:${DARK_PAGE}!important}
</style>
</head>
<body class="page" style="margin:0;padding:0;background:${CANVAS}">
<div style="display:none;font-size:1px;line-height:1px;max-height:0;max-width:0;opacity:0;overflow:hidden;mso-hide:all">${pre}</div>
<table role="presentation" width="100%" class="page" bgcolor="${CANVAS}" style="background:${CANVAS}"><tr><td align="center" class="outer" style="padding:24px 0">
<!--[if mso]><table role="presentation" width="600" align="center"><tr><td><![endif]-->
<table role="presentation" class="wrap" width="600" align="center" style="width:600px;max-width:600px;margin:0 auto">
<tr><td class="mailtop" bgcolor="${CREAM}" style="background:${CREAM};border-radius:28px 28px 0 0;height:20px;line-height:20px;font-size:1px">&nbsp;</td></tr>
<tr><td bgcolor="${CREAM}" style="background:${CREAM}">
<table role="presentation" width="100%" style="border-collapse:collapse"><tr>
<td width="20" class="tside" style="width:20px;font-size:0;line-height:0">&nbsp;</td>
<td>
<table role="presentation" width="100%" style="border-collapse:collapse">
<tr><td class="band" bgcolor="${band}" background="{{assets}}/hero-${m.hero}-sky.jpg" align="center" style="background-color:${band};background-image:url('{{assets}}/hero-${m.hero}-sky.jpg');background-size:cover;background-position:center bottom;background-repeat:no-repeat;border-radius:24px 24px 0 0;padding:40px 36px 6px;text-align:center">
<img src="{{assets}}/wordmark-forest.png" width="132" height="${Math.round((132 * 1025) / 3692)}" alt="LendLoop" style="display:block;border:0;margin:0 auto">
${spacer(30)}
${displayImg(m.h1)}
${sub}
</td></tr>
<tr><td style="font-size:0;line-height:0"><img src="{{assets}}/hero-${m.hero}.jpg" width="560" height="${heroH}" alt="${attr(m.heroAlt)}" class="fluid" style="display:block;border:0;width:100%;max-width:560px;height:auto"></td></tr>
</table>
</td>
<td width="20" class="tside" style="width:20px;font-size:0;line-height:0">&nbsp;</td>
</tr></table>
</td></tr>
<tr><td bgcolor="${CREAM}" style="background:${CREAM}">
<table role="presentation" width="100%" style="border-collapse:collapse"><tr>
<td width="40" class="side" style="width:40px;font-size:0;line-height:0">&nbsp;</td>
<td class="card" bgcolor="${WHITE}" style="background:${WHITE};border-radius:0 0 24px 24px;padding:0 32px 36px">
${m.card}
</td>
<td width="40" class="side" style="width:40px;font-size:0;line-height:0">&nbsp;</td>
</tr></table>
</td></tr>
<tr><td bgcolor="${CREAM}" style="height:28px;line-height:28px;font-size:1px;background:${CREAM}">&nbsp;</td></tr>
<tr><td class="foot" bgcolor="${CREAM}" style="background:${CREAM};border-radius:0 0 28px 28px;padding:0 20px 20px">
<table role="presentation" width="100%"><tr><td class="forest" bgcolor="${FOREST}" align="center" style="background:${FOREST};border-radius:24px;padding:48px 40px 32px;text-align:center">
${displayImg(m.h2)}
${text(m.closing, 16, CREAM, 400, "center", 25, 16, "max-width:430px;margin-left:auto;margin-right:auto;text-wrap:balance")}
${spacer(28)}
<img src="{{assets}}/life-${m.photo}.jpg" width="480" height="314" alt="${attr(m.photoAlt)}" class="fluid" style="display:block;border:0;width:100%;max-width:480px;height:auto;border-radius:20px;margin:0 auto">
${footer(m.why, m.links)}
</td></tr></table>
</td></tr>
</table>
<!--[if mso]></td></tr></table><![endif]-->
</td></tr></table>
</body>
</html>
`;
}

// ---------------------------------------------------------------- the seven mails

const ACCOUNT = [["Your account", "{{app}}/me"]];

const MAILS = {
  welcome: () => ({
    subject: "Welcome to LendLoop, {{name}}",
    preheader: "Borrow what you need, lend what you don&rsquo;t. Here&rsquo;s how the loop works.",
    hero: "drill",
    heroAlt: "A hand holding a cordless drill up against a blue Florida sky",
    h1: "h1-welcome",
    sub: "Welcome to the loop, {{name}}.",
    card: `${displayImg("h-how")}${spacer(26)}
${steps([["Find it nearby", "Drills, ladders, tents, mixers."], ["Pick your dates", "Ask for a range. The lender says yes."], ["Borrow, bring back", "Over the fence and back again."]])}
${spacer(40)}${displayImg("h-garages")}${spacer(22)}
${photoTiles([["cordless-drill", "Power tools"], ["hedge-trimmer", "Garden"], ["extension-ladder", "Ladders"], ["camping-tent", "Outdoor"]], 212)}
${spacer(28)}${infoBox("badge-check", "Trusted Lender", "Lend with care and the green badge follows.", SAGE2, FOREST, FOREST)}
${spacer(32)}${cta("List your first tool", "{{app}}/listings", "Lending is free. Always.")}`,
    h2: "h2-welcome",
    closing: "Neighbours see your first name and your block in Palmetto Park. Pickup spots are set per loan in the app, never by e-mail.",
    photo: "fence-handoff",
    photoAlt: "A metal toolbox handed over a white picket fence",
    why: "You got this because you joined LendLoop with this address.",
    links: ACCOUNT,
  }),
  request: () => ({
    subject: "{{other}} wants to borrow your {{tool}}",
    preheader: "{{range}}. Approve or decline in the app.",
    hero: "palms",
    heroAlt: "Palm crowns against a light blue sky",
    h1: "h1-request",
    sub: "{{other}} wants to borrow your {{tool}}.",
    card: `${personRow("Wants to borrow your tool")}
${spacer(22)}${toolRow("{{length}}")}
${spacer(18)}${tiles([["Pick up", "{{start}}"], ["Return", "{{end}}"]])}
${spacer(30)}<table role="presentation" align="center" class="btnrow" style="border-collapse:collapse;margin:0 auto"><tr>
<td style="padding:0 6px">${button("Approve", "{{app}}/incoming")}</td>
<td style="padding:0 6px">${button("Decline", "{{app}}/incoming", false)}</td></tr></table>
${text("Both open LendLoop. Nothing is decided from this e-mail.", 13, MUTED, 400, "center", 19, 14)}`,
    h2: "h2-request",
    closing: "{{other}} only sees your first name and your block. You pick the handover spot when you say yes.",
    photo: "garage-shed",
    photoAlt: "A neighbour lifting a tent bag from a garage shelf with a boy helping",
    why: "You got this because {{other}} asked to borrow a tool you listed.",
    links: ACCOUNT,
  }),
  approved: () => ({
    subject: "{{other}} said yes to the {{tool}}",
    preheader: "It&rsquo;s yours {{onRange}}.",
    hero: "clouds",
    heroAlt: "A single white cloud in a bright blue sky",
    h1: "h1-approved",
    sub: "{{other}} said yes. The {{tool}} is yours {{onRange}}.",
    card: `${toolRow("From {{other}}")}
${spacer(26)}${calendar()}
${spacer(18)}{{#spot}}${infoBox("map-pin", "Pick up at {{spot}}", "A public spot. The rest is in the app.")}{{/spot}}{{^spot}}${infoBox("smartphone", "{{other}} shared the pickup details in the app.", "Only you and {{other}} can see them.")}{{/spot}}
${spacer(32)}${cta("Open the loan", "{{app}}/requests")}`,
    h2: "h2-approved",
    closing: "Be on time, bring it back clean, and {{other}} will happily lend again.",
    photo: "hero-handoff",
    photoAlt: "Two neighbours laughing while handing over a drill",
    why: "You got this because you asked {{other}} to borrow a tool.",
    links: ACCOUNT,
  }),
  declined: () => ({
    subject: "{{other}} can&rsquo;t lend the {{tool}} this time",
    preheader: "No worries. Plenty more tools are waiting in Palmetto Park.",
    hero: "palms-m",
    heroAlt: "Palm crowns against a light blue sky",
    h1: "h1-declined",
    sub: "{{other}} can&rsquo;t lend the {{tool}} {{onRange}}.",
    card: `${toolRow("{{range}}")}
${spacer(36)}${displayImg("h-nearby")}${spacer(22)}
${photoTiles([["leaf-blower", "Garden"], ["cordless-drill", "Power tools"], ["camping-tent", "Outdoor"]], 288)}
${spacer(32)}${cta("See tools nearby", "{{app}}/browse")}`,
    h2: "h2-declined",
    closing: "Another neighbour may have one free. Ask again any time.",
    photo: "backyard-party",
    photoAlt: "Neighbours carrying folding chairs to a party tent on a lawn",
    why: "You got this because you asked {{other}} to borrow a tool.",
    links: ACCOUNT,
  }),
  cancelled: () => ({
    subject: "Loan cancelled: {{tool}}",
    preheader: "The {{tool}} loan with {{other}} is off. Nothing else to do.",
    hero: "clouds-m",
    heroAlt: "A single white cloud in a bright blue sky",
    h1: "h1-cancelled",
    sub: "The {{tool}} loan with {{other}} is cancelled.",
    card: `${toolRow("With {{other}}")}
${spacer(22)}${tiles([["Was from", "{{start}}"], ["Until", "{{end}}"]])}
${spacer(32)}${cta("Open LendLoop", "{{app}}/browse", "Nothing else to do. The dates are free again.")}`,
    h2: "h2-cancelled",
    closing: "Plans change. The tool stays in the loop for the next neighbour.",
    photo: "garage-shed",
    photoAlt: "A neighbour lifting a tent bag from a garage shelf with a boy helping",
    why: "You got this because a loan you were part of was cancelled.",
    links: ACCOUNT,
  }),
  returned: () => ({
    subject: "Thanks for bringing {{other}}&rsquo;s {{tool}} back",
    preheader: "The {{tool}} is home again. Loan closed.",
    hero: "clouds-m",
    heroAlt: "A single white cloud in a bright blue sky",
    h1: "h1-returned",
    sub: "{{other}}&rsquo;s {{tool}} is home again.",
    card: `${img("rings-forest.png", "LendLoop rings")}
${text("Loan closed. Its handover details are deleted.", 16, MUTED, 500, "center", 23, 14)}
${spacer(28)}${toolRow("From {{other}} &middot; {{range}}", pill("Returned"))}
${spacer(32)}${cta("List a tool", "{{app}}/listings")}`,
    h2: "h2-returned",
    closing: "Ladders, coolers, mixers. Whatever sits in your garage, someone two doors down needs it once.",
    photo: "hedge-hibiscus",
    photoAlt: "A woman trimming a hibiscus hedge in her front yard",
    why: "You got this because a loan of yours was closed.",
    links: ACCOUNT,
  }),
  overdue: () => ({
    subject: "A quick note about {{other}}&rsquo;s {{tool}}",
    preheader: "It was due back on {{due}}.",
    hero: "palms",
    heroAlt: "Palm crowns against a light blue sky",
    h1: "h1-overdue",
    sub: "No stress, {{name}}. The {{tool}} was due back on {{due}}.",
    card: `${toolRow("From {{other}}")}
${spacer(22)}${tiles([["Due back", "{{due}}"], ["Overdue", "{{overdue}}", "red"]])}
${spacer(32)}${cta("Open the loan", "{{app}}/requests", "Running late is fine. {{other}} marks it returned once it&rsquo;s back.")}`,
    h2: "h2-overdue",
    closing: "Hurricane prep, long weekends, busy weeks. {{other}} just wants to know when the {{tool}} comes home.",
    photo: "shutters-ladder",
    photoAlt: "Two neighbours putting up hurricane shutters from a ladder",
    why: "You got this because a tool you borrowed is past its return date.",
    links: ACCOUNT,
  }),
};

// ---------------------------------------------------------------- main

if (process.argv.includes("--images")) await renderImages();
mkdirSync(OUT, { recursive: true });
for (const [name, build] of Object.entries(MAILS)) {
  const html = mail(build()).replaceAll('<table role="presentation"', '<table role="presentation" cellpadding="0" cellspacing="0" border="0"');
  writeFileSync(join(OUT, `${name}.html`), html);
  console.log(`emails/templates/${name}.html ${(Buffer.byteLength(html) / 1024).toFixed(1)} KB`);
}
const big = readdirSync(IMG).filter((f) => statSync(join(IMG, f)).size > 150_000);
if (big.length) console.warn(`images over 150 KB: ${big.join(", ")}`);
