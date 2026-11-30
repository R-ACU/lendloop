# LendLoop backend (Convex)

All data and every rule live in Convex functions under `convex/`. The UI only mirrors the rules; calling a function directly gets the same answer as clicking through the app.

## Running it locally

| Command | What it does |
| :--- | :--- |
| `npm run convex` | `convex dev` against an anonymous **local** deployment (no Convex account), API on port 3250, HTTP actions on 3251. Writes `CONVEX_DEPLOYMENT`, `NEXT_PUBLIC_CONVEX_URL`, `NEXT_PUBLIC_CONVEX_SITE_URL` to `.env.local`. |
| `npm run convex -- env set NAME value` | Set a deployment env var (any other CLI command works the same way). |
| `npm run seed` | Upload `seed/photos/**` to Convex storage and run `seed:run` (needs `ALLOW_SEED=true`). `-- --reset` clears seeded data first; `-- --env-file .env.live` seeds another deployment (deploy key or self-hosted credentials in that file). |
| `npx convex run seed:attachMe` | After your first sign-in: you take over the demo persona Alex (his tools, loans, bio, avatar). |
| `npx convex run admin:grantAdmin '{"email":"you@example.com"}'` | Make an account admin. Roles can only be changed this way. |
| `npm test` | Vitest + convex-test (in-memory Convex), no running backend needed. |

`CONVEX_CACHE_DIR` (optional) moves the downloaded backend binary and temp files to another disk.

Deployment env vars (`npx convex env set`): `CLERK_JWT_ISSUER_DOMAIN`, `LENDLOOP_OUTBOUND_SECRET`, `LENDLOOP_INBOUND_SECRET`, `N8N_REQUEST_WEBHOOK_URL`, `ALLOW_SEED` (dev only), optional `N8N_DELIVERY_TIMEOUT_MS` (default 10000, clamped 1000 to 30000).

## Auth and roles

- Clerk issues a JWT from the template **`convex`**; `convex/auth.config.ts` trusts only `CLERK_JWT_ISSUER_DOMAIN` with application ID `convex`.
- `users.store` (called once after sign-in, see `src/lib/useStoreUser.ts`) creates or refreshes the caller's row from the verified identity: `tokenIdentifier`, first name, e-mail. New rows are always `role: "user"`, `trustedLender: false`. Nothing role-related is read from the client or from token claims.
- Wrappers in `convex/lib/functions.ts` (built on `convex-helpers` custom functions):
  - `publicQuery`: no identity needed. Used only by `tools.listPublic`.
  - `userQuery` / `userMutation`: verified identity **and** a stored row, else `UNAUTHENTICATED`. Handlers get `ctx.user`.
  - `adminQuery` / `adminMutation`: as above plus `role === "admin"`, else `FORBIDDEN`.
- Role changes (`admin.grantAdmin`, `admin.revokeAdmin`), seeding, outbox delivery and n8n write-backs are **internal** functions: not callable from any client.
- Errors are `ConvexError({ code, message })` with `code` in `UNAUTHENTICATED | FORBIDDEN | NOT_FOUND | INVALID | CONFLICT | RATE_LIMITED`. Loans you are not part of answer `NOT_FOUND`, so their existence does not leak.

## Data model

`convex/schema.ts`. Dates of loans are ISO calendar days (`YYYY-MM-DD`, UTC).

| Table | Purpose |
| :--- | :--- |
| `users` | Member profile. `email` is used only for notifications and is never returned to other members. `accent` is one of teal, blue, indigo, green, violet. `area` (optional) is one of six blocks of the neighbourhood, never an address. `onboardedAt` is set by `completeOnboarding`. |
| `tools` | Listings, max 5 photos. Removal is a soft delete (`removedAt`, `removedBy`), photos are deleted from storage. |
| `loans` | A borrow request is a loan in status `pending`; then `approved`, `declined`, `cancelled` or `returned`. Derived phase: `upcoming`, `active` (approved, today in range), `overdue` (approved, end before today). `handover` (optional) `{ note, time? }`: free text on where and how the tool changes hands, set by the owner in `approve`, deleted when the loan ends. |
| `outbox` | Webhook deliveries Convex -> n8n (transactional outbox). |
| `automationEvents` | What the automation did per loan, keyed by a unique `idempotencyKey`. Powers "Reminder sent 2 days ago". |
| `auditLog` | Listing removals, trust changes, role grants, outbox retries, rejected signatures. |
| `files` | Who uploaded an attached file and where it is used (see Files). |
| `rateLimits` | `convex-helpers` rate limiter state. |

## Functions

**users**: `store` (after onboarding the first name is no longer overwritten from Clerk), `me` (own account incl. e-mail, role and `onboardedAt`, or `null`), `completeOnboarding({ area, firstName })` (own row only: block from the enum, first name 1 to 40 characters, sets `onboardedAt`), `profile({ userId })` (first name, avatar, cover, accent, bio, coarse area, trusted badge, listed tools with availability, counts; never e-mail), `updateProfile({ bio?, accent?, area? })` (own row only; `area` is one of six blocks or `null`), `generateUploadUrl`, `setAvatar({ storageId | null })`, `setCover({ storageId | null })`.

**tools**: `listPublic` (only `{ _id, name, category }`, newest first: no owner, no photos, no availability), `list({ category? })` (signed-in browse with availability today: `available`, `requested`, `on_loan` with `backOn`, `overdue` with `daysOverdue`), `get({ toolId })` (item page: photos, owner with their block, bookings as date ranges without names, the caller's own open loans), `create`, `update` (own only; photos dropped from the list are deleted), `remove` (own only; refused while an approved loan exists; open requests are declined and notified), `adminRemove({ toolId, reason? })` (admin; open requests cancelled and notified; audited).

**loans**: `request({ toolId, startDate, endDate, note? })`, `approve({ loanId, handover? })` (`handover`: `{ note, time? }`, free text; the note is trimmed and must be 1 to 140 characters, the time at most 40; the app always sends one), `decline`, `cancel`, `markReturned` (these three delete the handover), `get({ loanId })` (owner, borrower or admin; `handover` only for owner and borrower, admins get `hasHandover`), `myRequests` (with `handover`), `incoming` (pending requests on own tools with `conflict` and `expired` hints), `myListings` (own tools with approved loans incl. `handover`, pending count and latest automation activity per loan), `allLoans({ status? })` (admin; `hasHandover` only).

**admin**: `setTrustedLender({ userId, trusted })` (audited), `members`, `automationHealth` (outbox counts, dead deliveries, delivery failures, workflow errors, reminder stats, rejected signatures), `auditLog`, `retryDelivery({ outboxId })` (dead -> pending, audited), internal `grantAdmin`, `revokeAdmin`.

## Rules

| Rule | Where |
| :--- | :--- |
| Edit or delete only own listings | `tools.update`, `tools.remove` |
| No borrowing own or removed tools | `loans.request` |
| Dates: valid ISO days, start not in the past, end >= start, at most 30 days (inclusive), note <= 300 chars | `loans.request` |
| No request overlapping an approved loan (inclusive days); no duplicate pending request for overlapping days by the same borrower | `loans.request` |
| Approve/decline only on own tools; cancel only own pending requests; mark returned only on own tools | `loans.*` |
| No two approved loans of one tool overlap; approving declines other pending requests for overlapping days; expired requests can't be approved | `loans.approve` |
| Read only loans you own or borrow (admins all) | `loans.get`, `myRequests`, `incoming`, `myListings`, `allLoans` |
| Handover: set only by the owner when approving; read only by owner and borrower; deleted on return, decline, cancel; never sent to n8n | `loans.approve`, `lib/views.ts` `handoverView`, `loans.ts` `setStatus`, `lib/outbox.ts` |
| Onboarding only for your own row; block from the enum | `users.completeOnboarding` |
| Rate limits per user and hour: 10 borrow requests, 20 new listings, 40 uploads | `convex/lib/rateLimits.ts` |
| Field limits: name 2 to 60, description 500, bio 160 | `convex/lib/validators.ts` |

## Files

Upload URLs only for signed-in users. On attach, `claimImage` checks via `ctx.db.system.get` that the file exists, is JPEG, PNG or WebP and at most 5 MB, and records it in `files` with its owner and usage (`avatar`, `cover`, `tool:<id>`). A file that belongs to someone else, or is already used elsewhere, can't be attached, so replacing a photo can never delete another member's file. Replaced and removed files are deleted.

## n8n integration as implemented

HMAC-SHA256 in both directions with separate secrets (`convex/lib/hmac.ts`, Web Crypto):

- Signed input: `${timestamp}.${rawBody}`; for GET `${timestamp}.GET ${path}`.
- Headers: `X-LendLoop-Timestamp` (unix seconds), `X-LendLoop-Signature: v1=<hex>`, `X-LendLoop-Event-Id` (outbound).
- Receiver rejects missing headers, a timestamp more than 5 minutes off (past or future), and a mismatch (constant-time compare). Convex verifies over the exact raw bytes before parsing JSON, and logs each rejection (`signature.rejected`, path and reason only) to the audit log. A missing secret fails closed.

### Convex -> n8n: request notification

Every loan create or status change calls `enqueueLoanEvent` inside the same mutation: one `outbox` row, one `automationEvents` row (`request_notification`, `queued`, key `notify:<eventId>`), and a scheduled `outbox.deliver`. If the mutation fails, nothing is sent.

`outbox.deliver` POSTs to `N8N_REQUEST_WEBHOOK_URL`, signed with `LENDLOOP_OUTBOUND_SECRET`:

```json
{ "eventId": "uuid", "type": "loan.requested | loan.approved | loan.declined | loan.cancelled | loan.returned",
  "loanId": "...", "recipient": { "firstName": "Maya", "email": "maya@..." },
  "counterpart": { "firstName": "Sam" },
  "tool": { "name": "Cordless drill" }, "dates": { "start": "2026-11-28", "end": "2026-11-30" } }
```

`counterpart` is the other person on the loan, by first name only: the borrower in mails to the owner (request, cancellation by the borrower), the owner in mails to the borrower (approved, declined, returned, cancellation by owner or admin). Never their e-mail, photo or anything else.

There is no `handover` field: the note and the time are never sent. The approval mail only says the owner shared the pickup details in the app.

Recipient: `loan.requested` and `loan.cancelled` by the borrower go to the owner; approved, declined, returned and cancellations by owner or admin go to the borrower.

Non-2xx, network error, timeout (10 s) or missing configuration: retry after 1 min, 5 min, 30 min, 2 h (5 attempts). Each failure adds a `delivery_failed` event (`retried`, last one `failed`) and sets the notification event to `retried`. After the fifth failure the row is `dead` and listed in `admin.automationHealth`; `admin.retryDelivery` re-queues it. On success the stored payload drops the e-mail address. The response body is never stored.

### n8n -> Convex (signed with `LENDLOOP_INBOUND_SECRET`, base URL = `NEXT_PUBLIC_CONVEX_SITE_URL`)

| Endpoint | Body | Effect |
| :--- | :--- | :--- |
| `GET /n8n/overdue-loans` | none | `[{ loanId, borrower: { firstName, email }, owner: { firstName }, tool: { name }, endDate, daysOverdue }]` for approved loans with `endDate` before today. The owner's first name is for the reminder text ("A quick note about Tom's ladder"). |
| `POST /n8n/reminder-status` | `{ loanId, reminderDate, status: "sent" \| "failed" }` | Upsert by `reminder:<loanId>:<reminderDate>`. Same day again: no new row (`duplicate: true`); `failed` then `sent` updates the same row. `reminderDate` must be within the last 7 days or tomorrow. |
| `POST /n8n/notification-status` | `{ eventId, loanId, status }` | Upsert by `notify:<eventId>`; the event must exist and belong to that loan. |
| `POST /n8n/workflow-error` | `{ workflow, execution, node, message }` | One `workflow_error` event per `workflow` + `execution`, shown in automation health. |

Responses: `200 { ok, duplicate }`, `400` invalid body, `401` bad signature, `404` unknown loan or event, `413` body over 16 KB.

## Seed

`convex/seed.ts`, refuses unless `ALLOW_SEED=true`. Eight invented neighbours in Palmetto Park, a fictional Florida neighbourhood (Alex, Maya, Jonas, Priya, Tom, Lea, Sam, and Noor who joined two days ago; e-mails on `lendloop.example`, tokens `seed|<name>` that can never match a Clerk issuer), 18 tools with generated photos, listed over the past months (`listedAt`), loans in every state relative to today (3 overdue, 4 active, 1 upcoming, 7 pending, 5 returned, 1 declined, 1 cancelled; approved ones with a handover, two of them at the owner's place) and the automation history n8n would have written. Both demo personas see both sides at once: Sam borrows Alex's wheelbarrow (with a pickup note), came back late once, waits on a request and for a neighbour who is late with Sam's projector; Alex has four requests to decide (one from Sam), three tools out and borrows a drill. `tests/convex/seed.test.ts` checks this and that the history is in order (joined, listed, requested, decided, returned). Seeding sends no webhooks. `seed:attachMe` gives the signed-in account Alex's role (and marks it onboarded); `seed:resetOnboarding({ email })` clears `onboardedAt` of a real account so the welcome shows again (e2e); `seed:reset` removes seeded data and their files. `seed:nightly` (cron `demo reset`, daily 04:20 UTC, `convex/crons.ts`) resets the live demo: it returns at once unless `DEMO_RESET` and `ALLOW_SEED` are both `true`, then clears the board, reseeds it with the photos `npm run seed` stored (table `seedPhotos`, never deleted by a replace or removal) and gives the accounts in `DEMO_ACCOUNTS` their personas back (name, accent, trust, bio, block, photos, tools and loans; the role stays). Photo credits: `docs/CREDITS.md`.

## Tests

`tests/convex/*` run the real functions with `convex-test` (fake clock, mocked `fetch`); `tests/unit/*` cover HMAC (incl. an RFC 4231 known-answer vector), dates and a secret scan over all files git tracks or would track.
