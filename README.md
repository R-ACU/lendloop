# LendLoop

[![CI](https://github.com/R-ACU/lendloop/actions/workflows/ci.yml/badge.svg)](https://github.com/R-ACU/lendloop/actions/workflows/ci.yml)

Borrow what you need. Lend what you don't.

LendLoop is a neighbourhood tool-lending board. Neighbours list tools they are willing to lend, ask to borrow each other's tools for a date range, and get notifications and overdue reminders sent by n8n. Built with Next.js (App Router), Clerk, Convex and n8n, in TypeScript.

This is a take-home assignment. All people, tools and e-mail addresses in the seed data are invented (`*.lendloop.example`).

## Live demo

**[lendloop-live.vercel.app](https://lendloop-live.vercel.app)**: on the sign-in page, "Demo access" signs you in with one click as Alex (lender and admin) or Sam (borrower), through Clerk's normal sign-in with two Clerk test accounts. All data is invented and resets every night.

The live demo runs on Vercel, with a self-hosted Convex backend and n8n on a small VPS. The code is the same as for Convex Cloud ([Deploying](#deploying)).

- [Live demo](#live-demo)
- [Problem](#problem)
- [Screenshots](#screenshots)
- [Flow](#flow)
- [See both sides of a loan](#see-both-sides-of-a-loan)
- [Quick start without Docker](#quick-start-without-docker)
- [Quick start with Docker](#quick-start-with-docker)
- [Deploying](#deploying)
- [Environment variables](#environment-variables)
- [Architecture](#architecture)
- [Roles and rules](#roles-and-rules)
- [n8n integration](#n8n-integration)
- [Notification e-mails](#notification-e-mails)
- [Security and data minimisation](#security-and-data-minimisation)
- [Tests](#tests)
- [Project structure](#project-structure)
- [Limits](#limits)

Further reading: [SECURITY.md](SECURITY.md) (threats, protections, tests, known limits), [DECISIONS.md](DECISIONS.md) (why it is built this way), [docs/PRODUCTION.md](docs/PRODUCTION.md) (what I would change for production), [docs/BACKEND.md](docs/BACKEND.md) (every Convex function), [docs/N8N.md](docs/N8N.md) (the workflows in detail).

## Problem

Neighbours own many tools they rarely use, and lending them out is a mess of chat messages: who has what, is it free next weekend, who still has my ladder. LendLoop puts this on one board with clear rules:

- strangers see only that a tool exists (name and category), not who owns it or where it is;
- members request a date range, the owner approves or declines, the owner marks it returned;
- the people involved are told about every change, and borrowers get a reminder when a loan is overdue, without anyone having to remember to send it;
- if the automation fails, an admin can see it in the app instead of nobody noticing.

## Screenshots

The public page (a fictional brand: story, numbers and reviews are invented, the list of tools is live from Convex) and the signed-in app:

| Landing | Browse | Item page with the lender's block |
| :---: | :---: | :---: |
| ![Landing page](docs/img/app-landing-desktop.webp) | ![Browse](docs/img/app-browse-desktop.webp) | ![Item page](docs/img/app-item-desktop.webp) |

| Landing, phone | Browse, phone, dark |
| :---: | :---: |
| ![Landing page on a phone](docs/img/app-landing-phone.webp) | ![Browse on a phone in dark mode](docs/img/app-browse-phone-dark.webp) |

The n8n workflows, as exported in `n8n/workflows/`:

| Request notification | Overdue reminders | Error handler |
| :---: | :---: | :---: |
| ![Request notification workflow](docs/img/n8n-request-notification.png) | ![Overdue reminders workflow](docs/img/n8n-overdue-reminders.png) | ![Error handler workflow](docs/img/n8n-error-handler.png) |

`npm run screenshots` renders every signed-in screen in light and dark mode, desktop and phone, into `data/shots/` (needs Clerk keys, see [Tests](#tests)). Committed images are in `docs/img/`.

## Flow

1. A visitor opens `/`: the marketing page of the (fictional) brand with the live list of listed tools (name and category only, from `tools.listPublic`: category pills with counts, the six newest names, a tap on a pill shows that category's names) and "Sign in to lend or borrow" buttons that open Clerk.
2. After sign-in the client calls `users.store` once. Convex creates the member row from the verified Clerk identity (first name, e-mail), always with role `user`. On the first sign-in a three-step welcome explains the board, asks for the member's block (one of six, "never your address") and lets them fix their first name and add a photo (`users.completeOnboarding`). Skipped, it asks again next session.
3. Browse (`/browse`): every listed tool with today's availability (available, requested, on loan, overdue), filterable by category.
4. Item page (`/tools/[id]`): photos, owner's first name and avatar, the owner's block as a text chip (never an address), booked date ranges (without names), a range picker to request a loan.
5. Requesting creates a loan in status `pending` and shows a full-screen confirmation ("request sent."). In the same Convex transaction an outbox row is written and a delivery is scheduled. Convex POSTs a signed, minimal payload to the n8n "Request notification" workflow, which renders the owner's e-mail (mock: an HTML file in `data/mail-outbox/` plus a line in `data/notifications.log`) and writes `sent` back to Convex.
6. Incoming (`/incoming`): the owner approves or declines. Approving asks where the tool changes hands: one short free-text line ("Library on Main St, by the bikes", "Blue gate, 14 Palm St") that only that borrower sees, plus an optional time. Approving declines other pending requests for overlapping days. Each change notifies the borrower the same way.
7. My listings (`/listings`): own tools, active loans, "mark returned", and the automation activity of each loan ("Notified 5 min ago", "Reminder sent 2 days ago").
8. My requests (`/requests`): the borrower's requests, with cancel for pending ones, and for approved loans where to pick them up ("Pick up: Library on Main St, by the bike racks · Sat 10 to 12"). The handover is deleted when the loan is returned, declined or cancelled.
9. Every day at 08:00 the n8n "Overdue reminders" workflow fetches overdue loans from a signed Convex endpoint, sends one reminder per loan and writes the status back. Running it twice on one day sends nothing the second time.
10. Admin (`/admin`): all loans, remove any listing, Trusted Lender toggle, members, audit log and "Automation health" (outbox counts, dead deliveries with retry, delivery failures, workflow errors, rejected signatures).

## See both sides of a loan

A reviewer is either the lender or the borrower, never both. These pictures follow one loan through both accounts, taken from the running app (two Clerk test users; `npm run story`, needs ffmpeg). Only the borrower of that loan sees the note; it is deleted when the tool is back; n8n never receives it.

![Walkthrough: Sam requests the hand truck, Alex approves with a free-text handover, Sam sees where to pick it up](docs/img/story-walkthrough.webp)

| 1. Sam asks for Alex's hand truck | 2. Alex approves and writes where | 3. Alex's confirmation |
| :---: | :---: | :---: |
| ![The request sent popup](docs/img/story-1-request-sent.webp) | ![The approve sheet with the free-text handover](docs/img/story-2-approve-sheet.webp) | ![The approved popup](docs/img/story-3-approved.webp) |

| 4. Sam's My requests | 5. Sam's e-mail from n8n | 6. After "Mark returned" |
| :---: | :---: | :---: |
| ![My requests: Pick up at the library, Sat 10 to 12](docs/img/story-4-pickup.webp) | ![The approval mail points to the app, no place in it](docs/img/story-5-email.webp) | ![My requests: returned, no handover left](docs/img/story-6-returned.webp) |

After step 6 the note is also gone from the stored loan in Convex, checked by `e2e/handover.spec.ts` ("both sides: the borrower sees the free-text handover, and returning the tool deletes it").

## Quick start without Docker

This is the path the author ran on Windows with Node 24. No Convex account is needed: `npm run convex` starts an anonymous local deployment.

**1. Clerk (development instance)**

1. Create an application at [dashboard.clerk.com](https://dashboard.clerk.com).
2. Activate the Convex integration (Clerk dashboard, Integrations, Convex). Convex verifies tokens with application ID `convex` (`convex/auth.config.ts`), and the client requests the `convex` token.
3. Note the Frontend API URL (`https://<your-app>.clerk.accounts.dev`) and the API keys.

**2. Install and configure**

```bash
npm install
cp .env.example .env.local
# fill in NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY and CLERK_SECRET_KEY,
# and two different secrets:
node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"   # LENDLOOP_OUTBOUND_SECRET
node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"   # LENDLOOP_INBOUND_SECRET
```

**3. Convex (terminal 1, keep it running)**

```bash
npm run convex     # local backend: API on 3250, HTTP actions on 3251; writes the Convex lines of .env.local
```

In a second terminal, set the deployment env (same secret values as in `.env.local`):

```bash
npm run convex -- env set CLERK_JWT_ISSUER_DOMAIN https://<your-app>.clerk.accounts.dev
npm run convex -- env set LENDLOOP_OUTBOUND_SECRET <outbound hex>
npm run convex -- env set LENDLOOP_INBOUND_SECRET <inbound hex>
npm run convex -- env set ALLOW_SEED true
npm run seed       # invented neighbourhood: 8 neighbours, their tools with photos, loans in every state
```

**4. n8n (terminal 2)**

```bash
npm run n8n -- setup        # n8n must be stopped: imports both secrets as encrypted credentials, imports and publishes the 3 workflows
npm run n8n -- start        # n8n 2.49.5 via npx on http://127.0.0.1:5700, data in .n8n/ (first download takes a few minutes)
npm run n8n -- convex-env   # in another terminal: sets N8N_REQUEST_WEBHOOK_URL on the Convex deployment
```

**5. App (terminal 3)**

```bash
npm run build && npm start  # http://127.0.0.1:3240
```

Use the production build for the signed-in app: during testing, Clerk's sign-in did not load reliably under `npm run dev` with a development instance. `npm run dev` is fine for the public page.

Sign in once in the browser, then give your account the demo data and the admin role:

```bash
npm run convex -- run seed:attachMe                                  # you take over the demo persona Alex (tools, loans, bio, avatar)
npm run convex -- run admin:grantAdmin '{"email":"you@example.com"}'  # roles can only be changed this way
```

Optional: `npm run n8n -- demo` runs the end-to-end checks described in [docs/N8N.md](docs/N8N.md#what-demo-proves) against the running Convex and n8n. `npm run n8n -- run-overdue` runs the reminder workflow once now.

## Quick start with Docker

`docker-compose.yml` runs n8n (official image `docker.n8n.io/n8nio/n8n:2.49.5`, same version as the npx path). Convex keeps running on the host with `npm run convex`, or in Docker with `--profile convex`.

```bash
cp .env.example .env
# set LENDLOOP_OUTBOUND_SECRET and LENDLOOP_INBOUND_SECRET (same values as in .env.local and on the Convex deployment)
docker compose up -d
node n8n/ci-smoke.mjs       # n8n ready, three workflows active, webhook rejects unsigned, forged, stale and tampered calls
npm run convex -- env set N8N_REQUEST_WEBHOOK_URL http://127.0.0.1:5700/webhook/lendloop/request-notification
```

- A one-shot `n8n-setup` container gets the two secrets, imports them into n8n's encrypted credential store, imports and publishes the workflows and exits. The long-running `n8n` container has no secret in its environment.
- n8n reaches Convex at `http://host.docker.internal:3251` by default (`LENDLOOP_CONVEX_SITE_URL`).
- Mock notifications: `docker compose exec n8n cat /home/node/data/notifications.log`. Error log: `/home/node/data/n8n-errors.log`.
- Self-hosted Convex in Docker (`docker compose --profile convex up -d`): see [docs/N8N.md](docs/N8N.md#docker-for-reviewers).

Honest status: the author's machine has no Docker. The compose path is checked by the CI job `compose-smoke` (n8n only, see `.github/workflows/ci.yml`); the full round trip with Convex was verified on the npx path only.

## Deploying

This is how the [live demo](#live-demo) is deployed. The same commands work with a Convex Cloud deploy key.

1. Put the deployment's credentials in a gitignored `.env.live`: `CONVEX_DEPLOY_KEY=prod:...` (Convex Cloud) or `CONVEX_SELF_HOSTED_URL` plus `CONVEX_SELF_HOSTED_ADMIN_KEY` (self-hosted backend).
2. Functions: `npx convex deploy --env-file .env.live`.
3. Convex env, each with `npx convex env set --env-file .env.live <NAME> <value>`: `CLERK_JWT_ISSUER_DOMAIN`, both signing secrets (generated fresh), `N8N_REQUEST_WEBHOOK_URL` (the public HTTPS webhook); for a demo also `ALLOW_SEED=true`, `DEMO_RESET=true` and `DEMO_ACCOUNTS`.
4. Data: `npm run seed -- --env-file .env.live` uploads the 37 photos and seeds the board. The nightly reset reuses these photos.
5. Sign in once with each demo account, then `npm run convex -- run seed:nightly --env-file .env.live` (gives them Alex and Sam) and `npm run convex -- run admin:grantAdmin '{"email":"alex+clerk_test@example.com"}' --env-file .env.live`.
6. n8n: `node n8n/n8n.mjs setup` with `N8N_BIN` set to the n8n binary (the same path as in Docker), the two secrets in the environment of that one command only, and `WEBHOOK_URL` and `LENDLOOP_CONVEX_SITE_URL` set to the public HTTPS addresses for the n8n service itself.
7. Next.js host: the Clerk keys, `NEXT_PUBLIC_CONVEX_URL`, `NEXT_PUBLIC_CONVEX_SITE_URL` and, for the demo, `DEMO_LOGIN_ACCOUNTS`.

## Environment variables

| Variable | Lives in | Purpose |
| :--- | :--- | :--- |
| `CONVEX_DEPLOYMENT`, `NEXT_PUBLIC_CONVEX_URL`, `NEXT_PUBLIC_CONVEX_SITE_URL` | `.env.local` (written by `npm run convex`) | Which Convex deployment the app and CLI use. The site URL is also what n8n calls. |
| `NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY`, `CLERK_SECRET_KEY` | `.env.local` | Clerk keys. Keyless mode is off on purpose (`NEXT_PUBLIC_CLERK_KEYLESS_DISABLED=1`). |
| `LENDLOOP_OUTBOUND_SECRET` | `.env.local` or `.env` (read only by `n8n setup`), Convex env, n8n credential "LendLoop: Convex -> n8n signing secret" | Convex signs webhook calls to n8n, n8n verifies them. |
| `LENDLOOP_INBOUND_SECRET` | `.env.local` or `.env` (read only by `n8n setup`), Convex env, n8n credential "LendLoop: n8n -> Convex signing secret" | n8n signs calls to Convex, Convex verifies them. |
| `CLERK_JWT_ISSUER_DOMAIN` | Convex env | The only token issuer Convex trusts. |
| `N8N_REQUEST_WEBHOOK_URL` | Convex env (set by `npm run n8n -- convex-env`) | Where `outbox.deliver` posts loan events. |
| `ALLOW_SEED` | Convex env, dev only | `true` enables `seed:*`; without it every seed function refuses. |
| `DEMO_RESET`, `DEMO_ACCOUNTS` | Convex env, live demo only | `DEMO_RESET=true` (together with `ALLOW_SEED=true`) turns on the nightly reset (cron 04:20 UTC, `seed:nightly`). `DEMO_ACCOUNTS=alex=<e-mail>,sam=<e-mail>` names the accounts that get Alex and Sam back each night. |
| `DEMO_LOGIN_ACCOUNTS` | Next.js host env at build time, live demo only | Shows "Demo access" on the sign-in page, `Name\|role\|address;...`. Only Clerk test addresses (`+clerk_test@`) with a development key; anything else keeps the box off. |
| `N8N_DELIVERY_TIMEOUT_MS` | Convex env, optional | Webhook timeout, default 10000, clamped to 1000 to 30000. |
| `LENDLOOP_CONVEX_SITE_URL` | `.env` or n8n process env, optional | Convex site URL as n8n sees it. Not a secret; the only `$env` value the workflows read. |
| `GENERIC_TIMEZONE`, `N8N_LOCAL_PORT` | `.env` or shell, optional | n8n time zone for the 08:00 schedule (default Europe/Berlin), n8n port (default 5700). |
| `E2E_CLERK_USER_EMAIL` | shell, optional | Clerk dev user for the signed-in Playwright specs. |
| `CONVEX_CACHE_DIR` | `.env.local` or shell, optional | Moves the local Convex backend binary to another disk. |

Secrets never appear in code or in the exported workflow JSON. A test checks this (see [Tests](#tests)).

## Architecture

```mermaid
flowchart LR
  B["Browser"] -->|pages| N["Next.js App Router<br/>src/proxy.ts: Clerk session, redirects"]
  B -->|sign in| C["Clerk"]
  B -->|"queries and mutations<br/>(Clerk JWT, template convex)"| F
  C -.->|JWKS| F

  subgraph CVX["Convex"]
    F["Functions<br/>publicQuery / userQuery / adminQuery wrappers"] --> DB[("users, tools, loans,<br/>automationEvents, auditLog, files")]
    F -->|same transaction| O[("outbox")]
    O --> D["outbox.deliver<br/>scheduled action, 5 attempts, backoff"]
    H["HTTP actions /n8n/*<br/>verify HMAC (inbound secret)"] --> DB
  end

  subgraph N8N["n8n"]
    W1["Request notification<br/>verify HMAC (outbound secret)"]
    W2["Overdue reminders<br/>daily 08:00"]
    W3["Error handler"]
  end

  D -->|"signed POST"| W1
  W1 -->|mock send| L[("notifications.log")]
  W1 -->|"signed POST /n8n/notification-status"| H
  W2 -->|"signed GET /n8n/overdue-loans"| H
  W2 -->|mock send| L
  W2 -->|"signed POST /n8n/reminder-status"| H
  W1 -.->|on failure| W3
  W2 -.->|on failure| W3
  W3 --> E[("n8n-errors.log")]
  W3 -->|"signed POST /n8n/workflow-error"| H
```

- The browser talks to Convex directly (Convex React client over WebSocket, Clerk token attached). Next.js serves pages; `src/proxy.ts` only redirects signed-out visitors away from app pages. It is navigation, not authorization.
- All rules live in Convex functions. The UI mirrors them but calling a function directly gets the same answer.
- Convex is the source of truth. n8n gets only the fields a message needs and reports back what it did.

## Roles and rules

Two roles: `user` (default) and `admin`. The role is a field on the Convex `users` row and can only be changed by the internal mutations `admin:grantAdmin` / `admin:revokeAdmin`, run from the CLI. Wrappers in `convex/lib/functions.ts` check identity and role before any handler code runs.

| Rule | Convex function | Test |
| :--- | :--- | :--- |
| Public list shows only id, name, category of listed tools | `tools.listPublic` | `tests/convex/authorization.test.ts` |
| Signed-out callers and identities without a stored account get nothing else | `userQuery` / `userMutation` in `convex/lib/functions.ts` | `tests/convex/authorization.test.ts` |
| Role is never taken from the client or token; new accounts are `user` | `users.store`, `admin.grantAdmin` (internal) | `tests/convex/authorization.test.ts` ("the role can't be set by the client") |
| Edit and delete only own listings; no delete while lent out | `tools.update`, `tools.remove` | `tests/convex/authorization.test.ts` |
| No borrowing own or removed tools | `loans.request` | `tests/convex/authorization.test.ts` |
| Valid ISO days, not in the past, end >= start, max 30 days, note <= 300 chars | `loans.request` | `tests/convex/loans.test.ts` |
| No request overlapping an approved loan; no duplicate pending request | `loans.request` | `tests/convex/loans.test.ts` |
| Approve and decline only on own tools; approving declines overlapping requests; no overlap of approved loans; expired requests can't be approved | `loans.approve`, `loans.decline` | `tests/convex/authorization.test.ts`, `tests/convex/loans.test.ts` |
| Cancel only own pending requests; mark returned only on own tools | `loans.cancel`, `loans.markReturned` | `tests/convex/authorization.test.ts` |
| Read only loans you own or borrow (others answer "not found") | `loans.get`, `loans.myRequests`, `loans.incoming`, `loans.myListings` | `tests/convex/authorization.test.ts` |
| Other members never see an e-mail address | `lib/views.ts` `publicMember`, `users.profile` | `tests/convex/authorization.test.ts`, `tests/convex/ui-queries.test.ts` |
| Location only as one of six blocks (enum), own profile only, never on the public page | `users.updateProfile`, `users.completeOnboarding`, `tools.get`, `tools.listPublic` | `tests/convex/authorization.test.ts`, `tests/convex/onboarding.test.ts` |
| Handover set only by the owner when approving; read only by owner and borrower; deleted on return, decline, cancel; never sent to n8n | `loans.approve`, `lib/views.ts` `handoverView`, `lib/outbox.ts` | `tests/convex/handover.test.ts` |
| Admin: remove any listing (soft delete, pending requests cancelled and notified, audited) | `tools.adminRemove` | `tests/convex/authorization.test.ts`, `tests/convex/outbox.test.ts` |
| Admin: view all loans | `loans.allLoans` | `tests/convex/authorization.test.ts` |
| Admin: set or unset Trusted Lender (audited) | `admin.setTrustedLender` | `tests/convex/authorization.test.ts` |
| Non-admins can't call any admin function | `adminQuery` / `adminMutation` | `tests/convex/authorization.test.ts` |
| Rate limits per user and hour: 10 borrow requests, 20 new listings, 40 uploads | `convex/lib/rateLimits.ts` | `tests/convex/loans.test.ts` (borrow requests) |
| Uploads: signed-in only, JPEG/PNG/WebP, max 5 MB, max 5 photos, no attaching someone else's file | `users.generateUploadUrl`, `lib/files.ts` `claimImage` | `tests/convex/files.test.ts` |

Error codes: `UNAUTHENTICATED`, `FORBIDDEN`, `NOT_FOUND`, `INVALID`, `CONFLICT`, `RATE_LIMITED` (`ConvexError`). Full function list: [docs/BACKEND.md](docs/BACKEND.md).

## n8n integration

Three workflows, exported in `n8n/workflows/`. Details, node by node: [docs/N8N.md](docs/N8N.md).

- **Request notification** (`request-notification.json`): webhook called by Convex on every loan create or status change. Verifies the HMAC over the raw body, builds the message, sends it (mock log), answers 200, then writes the status back to Convex (signed).
- **Overdue reminders** (`overdue-reminders.json`): daily at 08:00 plus a manual trigger. Signed GET of overdue loans, one reminder per loan and day, signed write-back.
- **Error handler** (`error-handler.json`): error workflow of the other two. Logs a reduced error record locally first, then reports it to Convex, where admins see it under "Automation health".

Reliability in one paragraph: Convex writes the loan change and the outbox row in one transaction and retries delivery after 1 min, 5 min, 30 min and 2 h; after the fifth failure the row is `dead`, visible to admins and re-queueable. Every HTTP node in n8n retries 3 times. Every write-back is keyed (`notify:<eventId>`, `reminder:<loanId>:<date>`, `wferr:<workflow>:<execution>`), so retries and replays create nothing new. Rejected signatures are logged on both sides.

## Notification e-mails

Every loan event and every overdue loan becomes a real HTML e-mail, rendered by n8n from the templates in `emails/templates/`. By default nothing is sent: the mail is written to `data/mail-outbox/<eventId>.html` (open it in a browser) and logged in `data/notifications.log`. A real SMTP branch is in the workflows and runs only with an SMTP credential and `LENDLOOP_MAIL_MODE=smtp` ([docs/N8N.md](docs/N8N.md#notification-e-mails)).

| New request (to the owner) | Approved (to the borrower) | Overdue (to the borrower) |
| :---: | :---: | :---: |
| ![Request mail](docs/img/email-request.webp) | ![Approval mail](docs/img/email-approved.webp) | ![Overdue reminder](docs/img/email-overdue.webp) |

- Each mail uses only the recipient's first name, the other person's first name, tool name, dates and days overdue. No avatars, ratings, loan counts, notes or places: the backend does not send them, and a test checks every template placeholder against that list. All values are HTML-escaped.
- There is no chat. The approval always says "Sam shared the pickup details in the app"; the handover note never leaves Convex. Buttons only open the app, nothing is decided from a mail.
- `npm run mail:preview` renders all seven templates (welcome, request, approved, declined, cancelled, returned, overdue) with invented data into [docs/emails/](docs/emails/) and `docs/img/email-*.webp`. The welcome mail exists only there: no event sends it yet.

## Security and data minimisation

Short version. Threats, file references and tests for each: [SECURITY.md](SECURITY.md). Reasons: [DECISIONS.md](DECISIONS.md).

- Authorization is enforced in Convex function wrappers, not in the UI. Loans you are not part of answer "not found".
- The role lives in the Convex database and has no public write path.
- HMAC-SHA256 in both directions, a separate secret per direction, 5 minute timestamp window, constant-time compare, signature over the exact raw bytes. Missing secret fails closed.
- Secrets only in `.env.local` / `.env`, Convex env and n8n's encrypted credentials. The long-running n8n process gets no secret in its environment.
- Public page: name and category only. No owner, no listing photos (a photo can show the inside of someone's home), no availability. The marketing photos around the list are the brand's own generated images.
- Location is a coarse block of the neighbourhood (an enum of six), set by the member and shown as a word. Profiles have no address, street or coordinates. Where a tool changes hands is part of the loan: a short note the owner writes when approving, for one borrower, deleted when the loan ends.
- Members see first name, avatar, bio and trust badge of others. Never an e-mail address.
- n8n receives the recipient's first name and e-mail, the other person's first name, tool name and dates. No notes, nothing about the handover, no other e-mail address. The outbox copy drops the e-mail once delivered. Log lines mask the address. n8n keeps execution data for 72 hours.
- Admin actions (listing removal, trust changes, role grants, delivery retries) and rejected signatures go to an audit log.

## Tests

Measured on the author's machine with `npm test` (Vitest + `convex-test`, in-memory Convex, no running backend needed): **356 tests in 17 files, all passing, about 2.6 s.**

| File | Tests | What it covers |
| :--- | ---: | :--- |
| `tests/convex/authorization.test.ts` | 23 | Public list, signed-out and unknown callers, own listings only, loan permissions, admin-only functions, role not settable by the client, no e-mail in member views, area only for signed-in members and only settable on your own profile |
| `tests/convex/loans.test.ts` | 15 | Date validation, overlap rules, status transitions, phases, availability, category filter, rate limit |
| `tests/convex/outbox.test.ts` | 14 | Recipient without e-mail fails once instead of retrying, enqueue on every status change, minimal payload (the other person by first name only, also after an admin removal), failed mutation enqueues nothing, signed delivery, retries with backoff, timeout, dead rows, admin retry, e-mail dropped after delivery |
| `tests/convex/http.test.ts` | 16 | Signature checks (wrong secret, tampered, stale, future, missing headers, wrong path, missing secret), overdue endpoint fields (owner by first name only), idempotent write-backs, workflow errors |
| `tests/convex/files.test.ts` | 7 | Upload permissions, type and size, photo limit, foreign files, deletion on replace, profile |
| `tests/convex/ui-queries.test.ts` | 8 | Activity feed and member history show first names only, removed listings hidden |
| `tests/convex/handover.test.ts` | 8 | Only the owner sets a handover and only when approving, the note is trimmed and 1 to 140 characters (time at most 40, no spot field), only owner and borrower read it (admins see only that there is one), deleted on return, decline, cancel and listing removal, no outbox payload carries anything about it |
| `tests/convex/onboarding.test.ts` | 4 | Onboarding sets block, name and time for the caller only, enum and name length validated, signed-out refused, the chosen name survives the next sign-in |
| `tests/convex/seed.test.ts` | 7 | Seed refuses without `ALLOW_SEED`, follows the loan rules, sends no webhooks; the nightly reset does nothing unless `DEMO_RESET` and `ALLOW_SEED` are both set, reseeds with the stored photos, gives the demo accounts Alex and Sam back (role kept, a visitor's name, bio and photos gone), keeps seed photos through edits, skips accounts that never signed in |
| `tests/n8n/workflows.test.ts` | 27 | Exported JSON: no secrets, hosts or paths, credential references, retries, error workflow set, schedule; runs the "Verify signature" code against valid, tampered, stale and malformed requests |
| `tests/n8n/emails.test.ts` | 43 | E-mail templates: only allowed fields per mail, every value HTML-escaped, extra event fields never reach the mail, no "chat", the approval never names a place, buttons only open the app, images exist and are small, dark mode keeps the mail light; the Code nodes in the workflows are current and render the same HTML |
| `tests/unit/demoLogin.test.ts` | 4 | "Demo access" is off by default, only for Clerk test addresses with a development key, off on any malformed entry |
| `tests/unit/hmac.test.ts` | 7 | HMAC scheme, RFC 4231 known-answer vector, constant-time compare |
| `tests/unit/dates.test.ts` | 3 | ISO date helpers, inclusive ranges, loan phases |
| `tests/unit/secrets.test.ts` | 2 | No secret-looking strings in any file git tracks or would track; env files are ignored |
| `tests/unit/theme.test.ts` | 105 | Design rules: contrast (WCAG AA) per token pair, accent and mode (incl. lime and sage cards), reduced motion, colour tokens, no gradients |

**End-to-end (Playwright, `e2e/`)**: runs against a running app on port 3240.

- `e2e/public.spec.ts` (7 tests): public page shows only name and category of the newest tools (no owner, photo, availability or block), a category pill reveals that category, the FAQ keeps its icon in every state, sign-in button, app pages redirect signed-out visitors, dark mode, reduced motion.
- `e2e/home.spec.ts` (2 tests): a signed-in member reaches the landing from the account menu and stays there; opening `/sign-in` while signed in lands in the app.
- `e2e/flows.spec.ts` (9 tests): browse and filter, request with the success popup (focus inside, Escape, click outside, focus back), cancel, approve with a free-text handover (required, at most 140 characters) and decline, the note gone from Convex after "mark returned", add/edit/return/delete a listing with a photo, profile edit, admin screens.
- `e2e/handover.spec.ts` (1 test): both sides of one loan with two signed-in test users: the borrower asks, the owner approves with a free-text note, the borrower sees it in My requests and on the item page, after "mark returned" it is gone for the borrower and from the stored loan in Convex.
- `e2e/demo-login.spec.ts` (3 tests, only with `DEMO_LOGIN_ACCOUNTS`): each demo button signs in through Clerk and lands in the app as that member; the box fits a phone in dark mode. Passed against the live demo.
- `e2e/onboarding.spec.ts` (1 test): the welcome shows for a member without `onboardedAt`, skip and Escape hide it for the session, it comes back next session, block and name complete it for good.
- `e2e/navigation.spec.ts` (6 tests): every entry of the top navigation and of the phone tab bar opens its page, the sliding indicator ends on the active entry and keeps a gap to the edge of its pill group; it glides there (sampled every frame) on clicks, back, forward and the Ctrl K palette; the account menu switches light and dark by mouse and keyboard, desktop and phone.
- The signed-in specs need `CLERK_SECRET_KEY` and `E2E_CLERK_USER_EMAIL` (a Clerk dev test user, signed in with Clerk testing tokens, no password in the repo) plus the local Convex; `e2e/global.setup.ts` reseeds it, gives the test user Alex's data and the admin role, and gives a second Clerk test user (`sam+clerk_test@example.com`, created through the Clerk Backend API if missing) Sam's data. Without Clerk keys they are skipped.
- Measured against the production build on port 3240 with a Clerk development instance: **27 passed** (26 tests plus the setup step, `npx playwright test --project=app`, about 3.2 min).

**CI** (`.github/workflows/ci.yml`): job `app` runs lint, typecheck, `npm test` and `npm run build` with placeholder public env; job `compose-smoke` starts n8n with docker compose and random secrets and runs `n8n/ci-smoke.mjs`. Both jobs pass on GitHub Actions. E2E is not part of CI (it needs a Clerk test instance, see [docs/PRODUCTION.md](docs/PRODUCTION.md)).

## Project structure

```
convex/                 data and every rule
  schema.ts             tables and indexes
  lib/functions.ts      publicQuery / userQuery / adminQuery wrappers
  lib/hmac.ts           signing scheme, both directions
  lib/outbox.ts         enqueueLoanEvent (transactional outbox)
  outbox.ts             delivery to n8n with retries
  http.ts, n8n.ts       signed endpoints for n8n and their idempotent writes
  tools.ts, loans.ts, users.ts, admin.ts
  seed.ts               invented neighbourhood (dev only), nightly demo reset
  crons.ts              runs the nightly reset (only with DEMO_RESET)
n8n/
  workflows/*.json      exported workflows (no secrets)
  n8n.mjs               setup, start, convex-env, demo, run-overdue, export
  build-templates.mjs   copies the e-mail templates and renderer into the workflow Code nodes
emails/
  build.mjs             writes templates/*.html (design source; --images renders the headline PNGs)
  render.mjs            fills a template (escaped fields only), shared by n8n, preview and tests
  preview.mjs           npm run mail:preview -> docs/emails/, docs/img/email-*.webp
  templates/, img/      the seven mails and their images
  ci-smoke.mjs          smoke test against a running n8n
src/
  app/                  public page, sign-in, (app)/ signed-in screens, globals.css (all colours and styles)
  components/           UI per screen; brand/Wordmark.tsx (wordmark and ring mark)
  fonts/                Allo (text) and LendLoop Display (headings), each with OFL.txt
  images/               brand photos for the public and sign-in pages (served through next/image)
  proxy.ts              Clerk session and redirects (not authorization)
tests/                  Vitest: convex/, n8n/, unit/
e2e/                    Playwright specs
scripts/                convex.mjs (local deployment), seed.mjs, story-assets.mjs (README story images)
seed/photos/            generated seed photos, WebP (credits: docs/CREDITS.md)
docker-compose.yml      n8n (+ optional self-hosted Convex)
docs/                   BACKEND.md, N8N.md, PRODUCTION.md, CREDITS.md, img/
```

## Limits

- Notifications are mock by default: the rendered e-mail goes to `data/mail-outbox/` and a line to `data/notifications.log`. The SMTP branch is optional and untested against a real server; there is no bounce handling, no unsubscribe and no notification settings page (the footer links to the account page). Images are referenced relative to the outbox folder; a real deployment needs them hosted. The welcome mail is designed but not sent.
- Delivery is at least once. If n8n sends a message but its 200 answer reaches Convex after the 10 s timeout, Convex retries and the neighbour gets the message twice. The write-back record stays single.
- The n8n webhook does not remember event ids. A captured, correctly signed call replayed within the 5 minute window would send the message again. Over HTTPS in production this needs a leaked request first.
- Secret rotation needs a short outage: there is one secret per direction and no key id.
- Upload type checks trust the content type Convex stored for the upload; files are not sniffed. Uploads that are never attached are not cleaned up.
- The Docker path was not run by the author (no Docker on the machine); only the CI smoke job covers it.
- Lists are capped (200 tools, 500 loans for admins) and not paginated.
- No Content Security Policy or HSTS yet. `next.config.ts` sets `X-Content-Type-Options`, `X-Frame-Options`, `Referrer-Policy` and `Permissions-Policy`; a CSP needs a tuned allowlist for Clerk and Convex (see docs/PRODUCTION.md).
- The live demo uses a Clerk development instance (test accounts with a fixed code) and a self-hosted Convex backend on one small VPS without backups or redundancy; its data is invented and reset every night.
- What I would change for production: [docs/PRODUCTION.md](docs/PRODUCTION.md).

## License

MIT, see [LICENSE](LICENSE). Photo and font credits: [docs/CREDITS.md](docs/CREDITS.md). Fonts: Allo (`src/fonts/allo/OFL.txt`) and LendLoop Display, derived from Bagel Fat One (`src/fonts/display/OFL.txt`, `FONTLOG.txt`), both SIL Open Font License.
