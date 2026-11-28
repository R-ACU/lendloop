# LendLoop automation (n8n)

Three n8n workflows handle everything that leaves the app: request notifications, daily overdue reminders and an error handler. Convex stays the source of truth; n8n only gets the fields a message needs and reports back what it did. Exported workflows: `n8n/workflows/*.json`. The Convex side is described in [BACKEND.md](BACKEND.md#n8n-integration-as-implemented).

```
 Convex mutation ──outbox──▶ outbox.deliver ──signed POST──▶ n8n "Request notification"
                                                               ├─ verify HMAC (raw body, 5 min, constant time)
                                                               ├─ build message, send (mock)  ─▶ data/notifications.log
                                                               ├─ 200 to Convex
                                                               └─ signed POST /n8n/notification-status ─▶ Convex

 n8n "Overdue reminders" (daily 08:00) ──signed GET /n8n/overdue-loans──▶ Convex
   └─ per loan: once per day ─▶ reminder (mock) ─▶ signed POST /n8n/reminder-status ─▶ Convex

 any failed run ──▶ n8n "Error handler" ─▶ data/n8n-errors.log + signed POST /n8n/workflow-error ─▶ Convex (admin: Automation health)
```

## Workflows

### LendLoop: Request notification

![Request notification](img/n8n-request-notification.png)

| Step | What it does |
| :--- | :--- |
| Convex webhook | `POST /webhook/lendloop/request-notification`, raw body on, answers through response nodes. |
| Read raw body, Prepare check, Sign raw body | Takes the exact request bytes and computes the expected HMAC-SHA256 over `${timestamp}.${rawBody}` with the **outbound** secret (n8n credential). |
| Verify signature | `v1=<hex>` format, timestamp within 5 minutes (past or future), constant-time compare, then a strict payload check (UUID event id, known event type, required fields). Passes on only `eventId, type, loanId, recipient { firstName, email }, tool { name }, dates` and, on approvals at a public spot, `handover { spot }`. |
| Valid? → false | `401` (bad or missing signature, stale timestamp) or `400` (signed but malformed), one log line with the reason only, nothing is sent. |
| Build message, Send (mock) | One message per event type, written as a JSON line to `data/notifications.log` (address masked). A real channel (Send Email, Slack, Discord) replaces this one node and uses the same fields. |
| Accept | `200 { ok, eventId }` to Convex as soon as the message is out. |
| Prepare status, Sign status, Report status to Convex | Signed `POST /n8n/notification-status { eventId, loanId, status: "sent" }`, Retry On Fail (3 tries, 2 s apart). |

### LendLoop: Overdue reminders

![Overdue reminders](img/n8n-overdue-reminders.png)

Schedule trigger every day at 08:00 (instance time zone, `GENERIC_TIMEZONE`, default Europe/Berlin) plus a manual trigger for demos. Signed `GET /n8n/overdue-loans` (signature over `${timestamp}.GET /n8n/overdue-loans`), one item per loan, **Once per loan and day** (n8n Remove Duplicates across executions, key `<loanId>:<UTC date>`), reminder with first name, tool, due date and days overdue to the mock log, then signed `POST /n8n/reminder-status { loanId, reminderDate, status: "sent" }`. Both HTTP nodes retry 3 times.

### LendLoop: Error handler

![Error handler](img/n8n-error-handler.png)

Error Trigger, set as error workflow of both workflows above. It reduces the n8n error payload to `{ workflow, execution, node, message }` (no item data, no headers), writes a line to `data/n8n-errors.log` **first** (so the failure is on record even when Convex is down), then sends a signed `POST /n8n/workflow-error`. Convex shows it under admin "Automation health".

## Signature scheme

| | Convex → n8n | n8n → Convex |
| :--- | :--- | :--- |
| Secret | `LENDLOOP_OUTBOUND_SECRET` | `LENDLOOP_INBOUND_SECRET` |
| n8n credential (type Crypto) | `LendLoop: Convex -> n8n signing secret` | `LendLoop: n8n -> Convex signing secret` |
| Signed input | `${timestamp}.${rawBody}` | `${timestamp}.${rawBody}`, GET: `${timestamp}.GET ${path}` |
| Headers | `X-LendLoop-Timestamp` (unix s), `X-LendLoop-Signature: v1=<hex>`, `X-LendLoop-Event-Id` | `X-LendLoop-Timestamp`, `X-LendLoop-Signature: v1=<hex>` |
| On failure | 401, log line in `data/n8n-errors.log` | 401, audit log entry `signature.rejected` |

Separate secrets per direction: a leaked n8n credential can't forge events into n8n's own webhook and vice versa. The HMAC is computed by n8n's Crypto node with the secret from its encrypted credential store; the Code node only compares. The verification hashes the raw request bytes, not re-serialised JSON (a test proves that a pretty-printed body signed as compact JSON fails).

## Reliability and idempotency

- **At-least-once delivery, exactly-once records.** Convex retries a failed webhook (1 min, 5 min, 30 min, 2 h, then `dead` and visible to admins). Every write-back is keyed in Convex: `notify:<eventId>`, `reminder:<loanId>:<date>`, `wferr:<workflow>:<execution>`. A retry or replay answers `{ duplicate: true }` and creates nothing.
- **No double reminders.** The second run on the same day drops every loan in "Once per loan and day" before anything is sent; Convex would refuse a second record anyway.
- **Respond before write-back.** The notification workflow answers Convex right after sending. If the write-back then fails, the error workflow reports it; Convex does not redeliver, so the neighbour does not get the same message twice.
- **Retries:** all HTTP nodes 3 tries, 2 s apart, 10 s timeout. 4xx from Convex is retried too (harmless, idempotent) and then lands in the error workflow.
- **Nothing fails silently:** rejected calls are logged on the receiving side, failed runs go through the error workflow into Convex and into `data/n8n-errors.log`, failed deliveries from Convex are `automationEvents` and `dead` outbox rows.

## Data minimisation and secrets

- n8n receives first name, e-mail, tool name and dates; the overdue endpoint adds end date and days overdue. Nothing else (no loan notes, no owner details for reminders).
- Log lines mask the address (`m***@lendloop.example`). n8n keeps execution data 72 hours (`EXECUTIONS_DATA_MAX_AGE`); Convex drops the e-mail from its outbox copy once delivered.
- Secrets exist only in `.env.local` / `.env`, Convex env vars and n8n's encrypted credentials. `setup` writes them to a temporary file (mode 600), runs `n8n import:credentials`, deletes the file and checks it is gone.
- n8n's process environment is built from an allowlist (system variables plus n8n settings). The workflows read only `$env.LENDLOOP_CONVEX_SITE_URL`, so expression access to `$env` is enabled while no secret is in that environment. File nodes may only write to `data/` (`N8N_RESTRICT_FILE_ACCESS_TO`).
- `tests/n8n/workflows.test.ts` scans the exported JSON: no hex or base64 blobs, no key names like `hmacSecret`, no `localhost`/IPs/ports/URLs or local paths, credential references on every Crypto node, retries on every HTTP node, error workflow set. It also runs the "Verify signature" code against valid, tampered, stale and malformed requests.

## Setup without Docker (verified)

Needs Node 24. The first `npx n8n` download takes about 5 minutes.

```bash
npm run convex                       # Convex local backend, API 3250, HTTP actions 3251
npm run convex -- env set LENDLOOP_OUTBOUND_SECRET <hex>   # same values as in .env.local
npm run convex -- env set LENDLOOP_INBOUND_SECRET <hex>
node n8n/n8n.mjs setup               # n8n stopped: import credentials + workflows, publish all three
node n8n/n8n.mjs start               # n8n 2.49.5 on http://127.0.0.1:5700, data in .n8n/
node n8n/n8n.mjs convex-env          # sets N8N_REQUEST_WEBHOOK_URL on the Convex deployment
node n8n/n8n.mjs demo                # end-to-end proof, see below
```

Other commands: `run-overdue` (run the reminder workflow once now through the n8n CLI, works while n8n runs), `export` (write workflows edited in the n8n editor back to `n8n/workflows/`), `cli <args>` (any n8n CLI command with the same environment). The n8n editor asks for an owner account on first visit; it is local only.

### What `demo` proves

1. A seeded neighbour requests a tool (`loans:request` via `convex run --identity`), the owner approves: Convex delivers both events (outbox `delivered`), n8n writes `sent` back, exactly one record per event, two lines in `data/notifications.log`; a replayed write-back returns `duplicate: true`.
2. The overdue workflow runs twice: one reminder record per overdue loan for today, the second run sends nothing; a replayed reminder write-back is a no-op.
3. Tampered body, wrong secret and a stale timestamp are rejected by n8n with 401 and logged with their reason, nothing is sent; a tampered write-back is rejected by Convex with 401 and lands in its audit log.
4. A correctly signed event whose write-back Convex refuses (unknown event, 404) fails after 3 tries; the error workflow logs it and Convex stores it as `workflow_error`.

## Docker (for reviewers)

```bash
cp .env.example .env     # set LENDLOOP_OUTBOUND_SECRET and LENDLOOP_INBOUND_SECRET
docker compose up -d
node n8n/ci-smoke.mjs    # n8n ready, three workflows active, webhook rejects unsigned/forged calls
```

`docker-compose.yml` runs the official image `docker.n8n.io/n8nio/n8n:2.49.5` (same version as the npx path). A one-shot `n8n-setup` container gets the two secrets, imports them as credentials, imports and publishes the workflows and exits; the long-running `n8n` container has no secret in its environment. Volumes: `n8n_data` (database, encryption key), `n8n_logs` (mock notifications and error log: `docker compose exec n8n cat /home/node/data/notifications.log`).

By default n8n calls Convex on the host (`http://host.docker.internal:3251`, i.e. `npm run convex`); point Convex at `http://127.0.0.1:5700/webhook/lendloop/request-notification`. With `docker compose --profile convex up -d` a self-hosted Convex backend (3210/3211) and dashboard (6791) start too (official images, pinned revision). Then set `LENDLOOP_CONVEX_SITE_URL=http://convex-backend:3211` in `.env`, generate an admin key (`docker compose exec convex-backend ./generate_admin_key.sh`), deploy the functions with `CONVEX_SELF_HOSTED_URL=http://127.0.0.1:3210 CONVEX_SELF_HOSTED_ADMIN_KEY=<key> npx convex deploy`, and set `N8N_REQUEST_WEBHOOK_URL=http://n8n:5678/webhook/lendloop/request-notification` on that deployment.

Honest status: the author verified the npx path end to end on Windows. The compose file is checked by CI (`n8n/ci-smoke.mjs` against the compose stack), not on the author's machine, which has no Docker.

## Production changes

- Real channel instead of the mock node (SMTP/Slack/Discord credential), with its own retry and a bounce/failed status written back (`status: "failed"`).
- n8n behind HTTPS with a public `WEBHOOK_URL`, Postgres instead of SQLite, `N8N_ENCRYPTION_KEY` from a secret manager, queue mode with workers for volume, task runners in external mode.
- Secret rotation: accept two secrets per direction during a rollover window.
- Keep execution data shorter or off for successful runs (`saveDataSuccessExecution: none`), ship `n8n-errors.log` to the log stack and alert on `workflow_error` / `dead` outbox rows.
