/**
 * Renders LendLoop's notification e-mails from emails/templates/*.html.
 *
 * Used in three places: the n8n Code nodes (n8n/build-templates.mjs copies everything between the
 * two markers below into the exported workflow JSON, because a Code node cannot read repo files),
 * `npm run mail:preview` and the tests. Plain JavaScript without imports for that reason.
 *
 * Templates know `{{field}}` (always HTML-escaped, there is no raw insertion), `{{#field}}...{{/field}}`
 * (only if the field is set) and `{{^field}}...{{/field}}` (only if it is not). Every field is derived
 * from the few values the backend sends: first names, tool name, dates, days overdue and, on
 * approvals at a public spot, the spot's name. See FIELD_SOURCES.
 */
// <render>
const MAIL_TEMPLATE_FOR = {
  "user.welcome": "welcome",
  "loan.requested": "request",
  "loan.approved": "approved",
  "loan.declined": "declined",
  "loan.cancelled": "cancelled",
  "loan.returned": "returned",
  "loan.overdue": "overdue",
};

/** Where each template field comes from. Anything else in a template is a bug (tests check this). */
const FIELD_SOURCES = {
  name: "recipient.firstName",
  other: "counterpart.firstName",
  otherInitial: "counterpart.firstName",
  tool: "tool.name",
  start: "dates",
  end: "dates",
  range: "dates",
  onRange: "dates",
  length: "dates",
  calendar: "dates",
  calTitle: "dates",
  ...Object.fromEntries([0, 1, 2, 3, 4, 5, 6].flatMap((i) => ["sel", "r", "dow", "num"].map((k) => [`c${i}${k}`, "dates"]))),
  due: "dates.end",
  overdue: "daysOverdue",
  spot: "handover.spot",
  app: "config",
  assets: "config",
  font: "config",
};

const WEEKDAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const DAY_MS = 86_400_000;

function escapeHtml(value) {
  return String(value)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

/** One line of plain text: no control characters, no line breaks (subjects end up in a mail header). */
function plainLine(value) {
  return String(value).replace(/[\u0000-\u001f\u007f\u2028\u2029]+/g, " ").trim();
}

function isoDay(iso) {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(iso ?? ""));
  return m ? Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3])) : null;
}
const formatDay = (ms) => {
  const d = new Date(ms);
  return `${WEEKDAYS[d.getUTCDay()]}, ${MONTHS[d.getUTCMonth()]} ${d.getUTCDate()}`;
};
const plural = (n, word) => `${n} ${word}${n === 1 ? "" : "s"}`;

/** A week strip around the loan, or nothing when the loan is longer than a week. */
function calendarFields(s, e) {
  const days = Math.round((e - s) / DAY_MS) + 1;
  if (days < 1 || days > 7) return {};
  const monday = s - ((new Date(s).getUTCDay() + 6) % 7) * DAY_MS;
  const first = e - monday <= 6 * DAY_MS ? monday : s;
  const last = first + 6 * DAY_MS;
  const f = new Date(first);
  const l = new Date(last);
  const out = {
    calendar: "yes",
    calTitle:
      f.getUTCMonth() === l.getUTCMonth()
        ? `${MONTHS[f.getUTCMonth()]} ${f.getUTCDate()} \u2013 ${l.getUTCDate()}`
        : `${MONTHS[f.getUTCMonth()]} ${f.getUTCDate()} \u2013 ${MONTHS[l.getUTCMonth()]} ${l.getUTCDate()}`,
  };
  for (let i = 0; i < 7; i++) {
    const day = first + i * DAY_MS;
    const sel = day >= s && day <= e;
    if (sel) out[`c${i}sel`] = "yes";
    out[`c${i}r`] = s === e ? "999px" : day === s ? "999px 0 0 999px" : day === e ? "0 999px 999px 0" : "0";
    out[`c${i}dow`] = WEEKDAYS[new Date(day).getUTCDay()].charAt(0);
    out[`c${i}num`] = String(new Date(day).getUTCDate());
  }
  return out;
}

/**
 * The template fields for one message. `event` has the shape n8n passes on:
 * { recipient: { firstName }, counterpart?: { firstName }, tool?: { name }, dates?: { start?, end? },
 *   daysOverdue?, handover?: { spot } }. Anything else on it is ignored.
 */
function mailFields(event, config = {}) {
  const fields = {
    name: event?.recipient?.firstName ?? "",
    app: String(config.appUrl ?? "").replace(/\/+$/, ""),
    assets: String(config.assetUrl ?? "").replace(/\/+$/, ""),
    font: config.fontUrl ?? "",
  };
  const other = event?.counterpart?.firstName;
  if (other) {
    fields.other = other;
    fields.otherInitial = Array.from(other)[0].toUpperCase();
  }
  if (event?.tool?.name) fields.tool = event.tool.name;
  const s = isoDay(event?.dates?.start);
  const e = isoDay(event?.dates?.end);
  if (s !== null && e !== null && e >= s) {
    fields.start = formatDay(s);
    fields.end = formatDay(e);
    fields.range = s === e ? fields.start : `${fields.start} to ${fields.end}`;
    fields.onRange = s === e ? `on ${fields.start}` : `from ${fields.start} to ${fields.end}`;
    fields.length = plural(Math.round((e - s) / DAY_MS) + 1, "day");
    Object.assign(fields, calendarFields(s, e));
  }
  if (e !== null) fields.due = formatDay(e);
  if (Number.isInteger(event?.daysOverdue) && event.daysOverdue > 0) fields.overdue = plural(event.daysOverdue, "day");
  if (event?.handover?.spot) fields.spot = event.handover.spot;
  return fields;
}

/** Fills a template. Unknown fields render empty; every value is HTML-escaped. */
function fillTemplate(template, fields) {
  const has = (key) => fields[key] !== undefined && fields[key] !== null && fields[key] !== "";
  const sections = /\{\{([#^])([A-Za-z0-9]+)\}\}([\s\S]*?)\{\{\/\2\}\}/g;
  let out = template;
  for (let guard = 0; guard < 10 && sections.test(out); guard++) {
    sections.lastIndex = 0;
    out = out.replace(sections, (_, kind, key, inner) => ((kind === "#") === has(key) ? inner : ""));
  }
  return out.replace(/\{\{([A-Za-z0-9]+)\}\}/g, (_, key) => (has(key) ? escapeHtml(fields[key]) : ""));
}

/** Subject and plain-text part per template (the text part also goes into the mock log line). */
const MAIL_TEXT = {
  welcome: (f) => [`Welcome to LendLoop, ${f.name}`, `Hi ${f.name}, welcome to the loop. Find a tool nearby, pick your dates, bring it back. Neighbours see your first name and your block, never your address.`],
  request: (f) => [`${f.other} wants to borrow your ${f.tool}`, `Hi ${f.name}, ${f.other} would like to borrow your ${f.tool} (${f.range}). Open LendLoop to approve or decline.`],
  approved: (f) => [
    `${f.other} said yes to the ${f.tool}`,
    `Hi ${f.name}, good news: ${f.other} said yes. The ${f.tool} is yours ${f.onRange}. ${f.spot ? `Pick up at ${f.spot}.` : `${f.other} shared the pickup details in the app.`}`,
  ],
  declined: (f) => [`${f.other} can't lend the ${f.tool} this time`, `Hi ${f.name}, ${f.other} can't lend the ${f.tool} ${f.onRange}. Plenty more tools are waiting in Palmetto Park.`],
  cancelled: (f) => [`Loan cancelled: ${f.tool}`, `Hi ${f.name}, the ${f.tool} loan with ${f.other} (${f.range}) is cancelled. Nothing else to do.`],
  returned: (f) => [`Thanks for bringing ${f.other}'s ${f.tool} back`, `Hi ${f.name}, ${f.other}'s ${f.tool} is home again. The loan is closed and its handover details are deleted.`],
  overdue: (f) => [`A quick note about ${f.other}'s ${f.tool}`, `Hi ${f.name}, no stress: the ${f.tool} was due back on ${f.due} (${f.overdue} ago). Please bring it back to ${f.other} soon.`],
};

/**
 * One e-mail for one event type. `templates` maps template names to their HTML.
 * Returns { template, subject, text, html }; throws on an unknown type or missing template.
 */
function renderEmail(type, event, config, templates) {
  const name = MAIL_TEMPLATE_FOR[type];
  if (!name || typeof templates?.[name] !== "string") throw new Error(`No e-mail template for ${String(type).slice(0, 40)}`);
  const fields = mailFields(event, config);
  const [subject, text] = MAIL_TEXT[name](fields);
  return { template: name, subject: plainLine(subject), text: plainLine(text), html: fillTemplate(templates[name], fields) };
}
// </render>

export { FIELD_SOURCES, MAIL_TEMPLATE_FOR, escapeHtml, fillTemplate, mailFields, renderEmail };
