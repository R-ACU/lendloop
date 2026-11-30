# Security

How LendLoop handles the threats that matter for a lending board with automation: who can do what, what crosses the boundary to n8n, and what happens when something fails. Each threat lists the protection (with the file that implements it), the test that proves it, and what is still open.

The test counts and file names refer to `npm test` (Vitest + `convex-test`). See the README for how to run them.

## Summary

| # | Threat | Protection | Test |
| :--- | :--- | :--- | :--- |
| 1 | IDOR: acting on someone else's tool or loan | Ownership checks in every Convex mutation and query; foreign loans answer "not found" | `tests/convex/authorization.test.ts` |
| 2 | Privilege escalation via a role field | Role only in the Convex `users` row, no public write path | `tests/convex/authorization.test.ts` |
| 3 | Forged or replayed webhooks | HMAC-SHA256 over raw bytes, separate secret per direction, 5 min window, constant-time compare | `tests/convex/http.test.ts`, `tests/unit/hmac.test.ts`, `tests/n8n/workflows.test.ts`, `n8n/ci-smoke.mjs` |
| 4 | Duplicate side effects on retries | Idempotency keys on every write-back; once-per-day dedupe in n8n | `tests/convex/http.test.ts`, `tests/convex/outbox.test.ts` |
| 5 | Secret leakage in workflow exports or the repo | Secrets only in env and n8n's encrypted credentials; scans over all tracked files | `tests/n8n/workflows.test.ts`, `tests/unit/secrets.test.ts` |
| 6 | File upload abuse | Signed-in upload URLs, type and size check on attach, ownership claim, limits | `tests/convex/files.test.ts` |
| 7 | PII leakage to the public page | Public query returns id, name, category only | `tests/convex/authorization.test.ts`, `e2e/public.spec.ts` |
| 8 | PII leakage between members and to n8n | Read models without e-mail; location only as a coarse block (enum), never an address; minimal webhook payload; masked logs; retention | `tests/convex/authorization.test.ts`, `tests/convex/ui-queries.test.ts`, `tests/convex/outbox.test.ts`, `tests/convex/http.test.ts` |
| 9 | Rate abuse | Per-user fixed-window limits | `tests/convex/loans.test.ts` |
| 10 | Silent automation failure | Recorded failures, dead-letter state, error workflow, admin "Automation health" | `tests/convex/outbox.test.ts`, `tests/convex/http.test.ts`, `tests/n8n/workflows.test.ts` |
| 11 | Location leakage through handovers | Handover note on the loan, not the profile; set only by the owner; read only by owner and borrower; deleted when the loan ends; never sent to n8n | `tests/convex/handover.test.ts`, `tests/n8n/workflows.test.ts`, `e2e/handover.spec.ts`, `e2e/flows.spec.ts` |

## 1. IDOR (insecure direct object reference)

**Threat.** A signed-in user calls a Convex function directly with another member's `toolId` or `loanId` to edit a listing, approve a request, read a loan or mark it returned.

**Protection.**
- `convex/lib/functions.ts`: `userQuery` / `userMutation` resolve the caller from the verified Clerk identity and load the stored `users` row before the handler runs. No identity or no row: `UNAUTHENTICATED`.
- `convex/tools.ts` `requireOwnTool`: `update` and `remove` refuse tools the caller does not own (`FORBIDDEN`), and removed tools (`NOT_FOUND`).
- `convex/loans.ts` `involvedLoan`: mutations load the loan only if the caller is owner or borrower. Otherwise `NOT_FOUND`, so the existence of other people's loans does not leak. Then each action checks the specific side: approve, decline and mark returned only by the owner, cancel only by the borrower.
- `loans.get` returns `null` unless the caller is owner, borrower or admin. `myRequests`, `incoming` and `myListings` query by the caller's id through an index, never by a client-supplied user id.
- `src/proxy.ts` redirects signed-out visitors away from app pages. This is navigation only; the backend does not rely on it.

**Tests.** `tests/convex/authorization.test.ts`: "a user can't edit someone else's tool", "a user can't delete someone else's tool", "the borrower can't approve or decline their own request", "a third user can't approve, decline or return a request on someone else's tool", "only the borrower can cancel, only the owner can mark returned", "a user can't see other people's loans", "an identity without a stored account is refused".

## 2. Privilege escalation via the role field

**Threat.** A user makes themselves admin: by sending a `role` argument, by editing Clerk public metadata, or by a crafted JWT claim.

**Protection.**
- `convex/schema.ts`: `role` is a field on the Convex `users` row.
- `convex/users.ts` `store`: creates the row from the verified identity with `role: "user"` and `trustedLender: false`. It takes no arguments and never reads a role from the token.
- `convex/admin.ts`: `grantAdmin` and `revokeAdmin` are `internalMutation`s. They can only be run with deployment credentials (`npx convex run`), not from any client, and they write `user.role_granted` / `user.role_revoked` to the audit log.
- `adminQuery` / `adminMutation` (`convex/lib/functions.ts`) check `role === "admin"` from the database row, else `FORBIDDEN`.
- `convex/auth.config.ts` trusts only `CLERK_JWT_ISSUER_DOMAIN` with application ID `convex`.

**Tests.** `tests/convex/authorization.test.ts`: "the role can't be set by the client", "a non-admin can't remove listings, set trusted, or read admin views".

## 3. Forged or replayed webhooks

**Threat.** Someone who can reach the n8n webhook or the Convex HTTP endpoints sends fake loan events (spam notifications to neighbours), fake write-backs (mark reminders as sent) or reads the overdue list (names and e-mail addresses). Or they capture a real request and send it again later.

**Protection.**
- `convex/lib/hmac.ts`: HMAC-SHA256, hex, header `X-LendLoop-Signature: v1=<hex>`, over `${timestamp}.${rawBody}` (GET: `${timestamp}.GET ${path}`, so a GET signature is bound to its path). `X-LendLoop-Timestamp` must be within 5 minutes, past or future. Constant-time compare. A missing secret fails closed (`not_configured`).
- `convex/http.ts`: every `/n8n/*` route verifies before doing anything. The body is read as raw bytes and verified before JSON parsing; bodies over 16 KB are refused (413). Signed but invalid bodies get 400 (zod schemas). Each rejection writes `signature.rejected` (path and reason only) to the audit log via `convex/n8n.ts` `logRejection`.
- n8n "Verify signature" node (`n8n/workflows/request-notification.json`): same scheme over the raw request bytes; the HMAC itself is computed by n8n's Crypto node with the secret from its credential store. Then a strict payload check (UUID event id, known type, required fields). Failures answer 401 or 400 and write one line with the reason to `data/n8n-errors.log`; nothing is sent.
- Separate secrets per direction (`LENDLOOP_OUTBOUND_SECRET`, `LENDLOOP_INBOUND_SECRET`): the credential n8n uses to call Convex cannot forge events into n8n's own webhook, and the other way round.
- Replays: the timestamp window limits replays to 5 minutes, and every write-back is idempotent (see 4), so a replayed write-back changes nothing.

**Tests.**
- `tests/convex/http.test.ts` (signature checks): valid signature, wrong secret (and logged), tampered body, stale and future timestamp, missing headers, GET signed for another path, missing secret, signed but invalid body.
- `tests/unit/hmac.test.ts`: RFC 4231 known-answer vector, raw-byte signing input, constant-time compare.
- `tests/n8n/workflows.test.ts` ("Verify signature node"): runs the exported node code against valid, wrong, stale, future, missing-header and malformed requests; a rejection carries no payload data; a pretty-printed body signed as compact JSON fails.
- `n8n/ci-smoke.mjs` (CI job `compose-smoke`): against the real n8n container, unsigned, wrong-secret, stale and tampered calls get 401, a correctly signed one 200.

## 4. Duplicate side effects on retries

**Threat.** Retries are necessary for reliability, but a retried write-back or a second scheduled run must not create a second reminder, a second record or a second notification.

**Protection.**
- `convex/lib/automation.ts` `upsertEvent`: every automation record has a unique `idempotencyKey` (indexed). An existing key is updated only if the status really changes, never inserted twice.
- Keys: `notify:<eventId>` (notification write-back), `reminder:<loanId>:<reminderDate>` (one reminder record per loan and day), `delivery:<eventId>:<attempt>` (one failure record per attempt), `wferr:<workflow>:<execution>[:<reportId>]` (one workflow error per execution).
- `convex/n8n.ts`: `recordNotificationStatus` also checks that the event exists and belongs to that loan. `recordReminder` accepts only a `reminderDate` between 7 days ago and tomorrow.
- `convex/outbox.ts`: `markDelivered` and `markFailed` only act if the row is still `pending` and the attempt number matches, so a late or duplicate action result is ignored.
- n8n "Overdue reminders": "Once per loan and day" (Remove Duplicates across executions, key `<loanId>:<UTC date>`) drops loans that already got a reminder today before anything is sent.
- n8n "Request notification" answers Convex before the write-back, so a failing write-back does not make Convex redeliver the message (see DECISIONS.md).

**Tests.** `tests/convex/http.test.ts`: "reminder-status twice on the same day creates one record", "a failed reminder retried successfully updates the same record; the next day is a new one", "notification-status twice creates one record", "notification-status for an unknown event or a mismatched loan is refused", "workflow-error is stored once per execution". `tests/convex/outbox.test.ts`: retries and recovery without duplicate rows.

## 5. Secret leakage in workflow exports and the repo

**Threat.** HMAC secrets or API keys end up in exported n8n JSON, in the git history, in n8n's process environment (readable from expressions) or in a temp file.

**Protection.**
- Secrets live in `.env.local` / `.env` (gitignored, `.gitignore` excludes `.env*` except `.env.example`), Convex deployment env, and n8n credentials of type Crypto.
- `n8n/n8n.mjs` `setup`: writes the credentials to a temporary file with mode 600, runs `n8n import:credentials` (n8n encrypts them), deletes the file and fails if it still exists.
- `n8n/n8n.mjs` `n8nEnv`: the local n8n process gets an allowlisted environment (system variables plus n8n settings plus the non-secret `LENDLOOP_CONVEX_SITE_URL`). In Docker, `docker-compose.yml` gives the secrets only to the one-shot `n8n-setup` container; the long-running `n8n` container has none.
- Workflow JSON references credentials by id and name only. HTTP URLs are built from `$env.LENDLOOP_CONVEX_SITE_URL`, not hard-coded.
- `N8N_RESTRICT_FILE_ACCESS_TO` limits n8n file nodes to the `data/` folder.
- `outbox.deliver` never stores the response body from n8n.

**Tests.**
- `tests/n8n/workflows.test.ts`: no hex or base64 blobs, no secret key names, no hosts, IPs, ports or local paths, every Crypto node uses a LendLoop credential reference, workflows are inactive in the file and have no pinned data.
- `tests/unit/secrets.test.ts`: scans every file git tracks or would track for Clerk keys, private keys, tokens, JWTs, assigned secrets and long hex strings; checks `.env` and `.env.local` are ignored and `.env.example` is not.
- CI job `compose-smoke` (`.github/workflows/ci.yml`) checks that the running `n8n` container has no `LENDLOOP_*_SECRET` in its environment.

## 6. File upload abuse

**Threat.** Uploading huge or non-image files, attaching another member's upload to your listing, or making a replace delete someone else's file.

**Protection.**
- `convex/users.ts` `generateUploadUrl`: signed-in users only, rate limited (40 per hour).
- `convex/lib/files.ts` `claimImage`: on attach, reads the stored file metadata (`ctx.db.system.get`): must exist, content type JPEG, PNG or WebP, at most 5 MB. Records the file in `files` with its owner and usage. A file owned by someone else (`FORBIDDEN`) or used elsewhere (`CONFLICT`) cannot be attached.
- `convex/tools.ts` `claimPhotos`: at most 5 photos, no duplicates. `deleteFiles` removes replaced and removed photos and their claims.
- Tool removal (owner or admin) deletes the photos from storage.

**Tests.** `tests/convex/files.test.ts`: "upload URLs only for signed-in users", "only JPEG, PNG or WebP up to 5 MB can be attached", "at most 5 photos per tool", "someone else's file can't be attached", "replaced and removed photos are deleted from storage".

## 7. PII leakage to the public page

**Threat.** The signed-out page reveals who owns what, where they live, or when they are away.

**Protection.** `convex/tools.ts` `listPublic` is the only `publicQuery`. It returns `{ _id, name, category }` of non-removed tools. No owner, no photos (a photo can show the inside of someone's home or the house number), no availability (an "on loan until" date says when someone's ladder is not at home, and indirectly when people are around).

**Tests.** `tests/convex/authorization.test.ts`: "listPublic returns only id, name and category, no owner or photos", "listPublic hides removed listings", "signed-out callers get nothing beyond the public list". `e2e/public.spec.ts`: the rendered page shows only name and category.

## 8. PII leakage between members and to n8n

**Threat.** Members see each other's e-mail addresses. n8n, its logs or its execution history hold more personal data than a message needs, or keep it forever.

**Protection.**
- `convex/lib/views.ts` `publicMember`: what one member sees of another: first name, avatar, accent, trust badge. Never e-mail. `users.profile` adds bio, cover and counts. `users.me` is the only query that returns an e-mail, and only the caller's own. `admin.members` has no e-mail either.
- `tools.get` shows bookings as date ranges without names.
- Location is only a coarse block of the neighbourhood: `users.area` is an enum of six blocks (`convex/lib/validators.ts` `AREAS`), set by `users.updateProfile` for the caller's own row only (the mutation has no user argument). There is no address, street or coordinate field on a profile. Signed-in members see the lender's block as a text chip on the item page; there is no map. `tools.listPublic` never returns it. `users.completeOnboarding` (first sign-in) sets the block from the same enum, again only for the caller's own row. Where a tool changes hands is part of the loan, see 11.
- `convex/lib/outbox.ts` `enqueueLoanEvent`: the payload is `eventId, type, loanId, recipient { firstName, email }, counterpart { firstName }, tool { name }, dates` and nothing else. Of the other person only the first name; no notes, no address, nothing about the handover.
- `convex/n8n.ts` `overdueLoans`: `loanId, borrower { firstName, email }, owner { firstName }, tool { name }, endDate, daysOverdue`. Of the owner only the first name.
- The e-mail templates (`emails/templates/`) can only use fields derived from that payload: first names, tool name, dates and days overdue. Every value is HTML-escaped; there is no raw insertion. No avatars, ratings, loan counts or notes, because the backend never sends them.
- `convex/outbox.ts` `markDelivered`: the stored outbox copy drops the e-mail once n8n has the message.
- n8n log lines mask the address (`m***@lendloop.example`). The error workflow reduces n8n's error payload to `{ workflow, execution, node, message }` with no item data and no headers. Executions are pruned after 72 hours (`EXECUTIONS_DATA_MAX_AGE`).
- `logRejection` stores only path and reason of a rejected call, never body or headers.
- `automationEvents.detail` holds event types, dates or short error texts, no personal data.

**Tests.** `tests/convex/authorization.test.ts`: "member views never contain an e-mail address", "the public list never carries an area, signed-in views carry only the block", "a member sets only their own area, only from the list of blocks". `tests/convex/ui-queries.test.ts`: activity feed and member history use first names only. `tests/convex/outbox.test.ts`: "the payload carries only what the message needs", "every event names the other person on the loan, by first name only", "the stored copy drops the e-mail". `tests/n8n/emails.test.ts`: every template references only allowed fields, every inserted value is escaped, extra fields in an event never reach the mail. `tests/convex/http.test.ts`: "returns exactly the approved loans whose end date is before today, with minimal fields".

## 9. Rate abuse

**Threat.** One account floods owners with requests, the board with listings, or storage with uploads.

**Protection.** `convex/lib/rateLimits.ts` (`convex-helpers` rate limiter, state in Convex): per user and hour, 10 borrow requests, 20 new listings, 40 upload URLs. Consumed tokens roll back if the mutation fails. Exceeding a limit returns `RATE_LIMITED`. Field limits in `convex/lib/validators.ts` (name 2 to 60, description 500, note 300, bio 160) and the 16 KB body limit in `convex/http.ts` bound the size of each write.

**Tests.** `tests/convex/loans.test.ts`: "at most 10 borrow requests per user and hour". `tests/convex/authorization.test.ts`: "field limits are enforced on create". The listing and upload limits are not tested separately.

## 10. Silent automation failure

**Threat.** n8n is down, a secret is wrong, or a write-back fails, and nobody notices: owners never hear about requests, reminders stop.

**Protection.**
- `convex/outbox.ts`: a non-2xx answer, network error, timeout (10 s) or missing configuration is a failure. Each failure is a `delivery_failed` automation event, and the notification event goes to `retried`. Retries after 1 min, 5 min, 30 min, 2 h. After the fifth failure the row is `dead`.
- `convex/admin.ts` `automationHealth`: outbox counts, dead deliveries, recent delivery failures, workflow errors, reminder stats and rejected signatures for the admin screen. `retryDelivery` re-queues a dead row (audited).
- n8n: every HTTP node has Retry On Fail (3 tries, 2 s apart). Both main workflows set "LendLoop: Error handler" as error workflow. It writes `data/n8n-errors.log` first (so the failure is on record even if Convex is down), then reports to `POST /n8n/workflow-error`.
- Per loan, the UI shows the automation timeline ("Notified", "Delivery failed, retried", "Reminder sent"), from `loanActivity` in `convex/lib/automation.ts`.

**Tests.** `tests/convex/outbox.test.ts`: "non-2xx is retried with exponential backoff, each failure recorded, dead after the last attempt", "a network error is a failure too and recovers on the next attempt", "a hanging webhook times out and is retried", "missing configuration is recorded as a failure, not swallowed", "an admin can put a dead delivery back into the queue", "a failed mutation enqueues nothing". `tests/convex/http.test.ts`: workflow errors stored once and shown in automation health. `tests/n8n/workflows.test.ts`: retries on every HTTP node, error workflow set on both workflows.

## 11. Location leakage through handovers

**Threat.** To hand a tool over, people need a place. If that place lives on a profile, every member (and every admin, and n8n) learns where someone lives. The handover is a free-text note, so it can hold a full address: if anyone but the borrower could read it, or if it reached the automation layer or a mail, it would leak exactly that. If it stays after the loan, it piles up into a list of who lives where.

**Protection.**
- `convex/schema.ts`: `loans.handover = { note, time? }` on the loan (`convex/lib/validators.ts` `vHandover`). Profiles have no place field at all.
- `convex/loans.ts` `approve`: the only write path, and only at the moment the owner says yes. Only the owner of that loan (`FORBIDDEN` for the borrower, `NOT_FOUND` for everyone else). `cleanHandover`: the note is trimmed and must be 1 to 140 characters, the time window at most 40; unknown fields are refused by the validator.
- Read: `convex/lib/views.ts` `handoverView` is called only in views where the caller is owner or borrower: `loans.get` (involved only; admins get `handover: null` and `hasHandover`), `loans.myRequests` (borrower), `loans.myListings` (owner), `tools.get` `myLoans` (borrower). `loans.allLoans` (admin) carries only `hasHandover`. Lists for other members, member pages, activity feeds and `tools.listPublic` never include it.
- Deletion: `setStatus` in `convex/loans.ts` patches `handover` to `undefined` whenever a loan becomes `returned`, `declined` or `cancelled`; `takeDown` in `convex/tools.ts` does the same for requests closed by a listing removal.
- n8n: the outbox payload (`vOutboxPayload`, `enqueueLoanEvent` in `convex/lib/outbox.ts`) has no handover field; the note and the time never leave Convex. The n8n "Verify signature" node also drops a `handover` a sender might add, and the approval mail always says "<Owner> shared the pickup details in the app".
- No chat, so there is no second place where addresses could be swapped and kept.

**Tests.** `tests/convex/handover.test.ts`: "only the owner can set a handover, and only when approving", "the note is required, trimmed and 1 to 140 characters; the time at most 40; no spot field", "a one-character note and a 40-character time are accepted", "only owner and borrower see it; admins see only that there is one; nobody else sees anything", "marking the loan returned deletes the handover", "decline, cancel and listing removal delete it too", "the approval payload carries nothing about the handover", "no other event about that loan carries it either". `tests/n8n/workflows.test.ts`: "passes on nothing about a handover, even if a sender adds one". `tests/n8n/emails.test.ts`: the approval mail never names a place. `e2e/handover.spec.ts`: two signed-in test users, the borrower sees the owner's note, after "mark returned" it is gone for the borrower and from the stored row. `e2e/flows.spec.ts`: the note is required in the sheet and deleted on return.

## Known limits

- **Handover notes are free text.** The server limits length and who can read them, not content. An owner can write their full address there for one borrower; it is deleted when the loan ends, but until then it is in the database (and in Convex backups).

- **Replay window for reads.** A captured signed `GET /n8n/overdue-loans` can be replayed within 5 minutes and returns first names and e-mails of overdue borrowers. There is no nonce store. Over HTTPS this needs a leaked request first.
- **No replay memory in n8n.** The notification webhook does not remember event ids. A captured, correctly signed event replayed within 5 minutes sends the message again (the Convex record stays single).
- **At-least-once delivery.** If n8n sent the message but its 200 arrives after Convex's 10 s timeout, Convex retries and the message goes out twice.
- **Deterministic 4xx are retried.** Convex treats every non-2xx the same, so a payload n8n rejects with 400 is retried five times over about 2.5 hours and then marked `dead`. The one known cause, a recipient without an e-mail address, is caught before enqueueing: `enqueueLoanEvent` records it as a failed notification right away and `overdueLoans` leaves such borrowers out (`tests/convex/outbox.test.ts`, "recipient without an e-mail address").
- **No key rotation.** One secret per direction, no key id in the signature header. Rotation means changing Convex env and n8n credential at the same time.
- **Upload type is the declared content type.** Files are not sniffed or re-encoded, so image metadata (EXIF, including GPS) is kept. Uploads that are never attached are not cleaned up.
- **Member history is visible to members.** Member pages and "Around you" show which neighbour borrowed which tool (first names). That is a product choice for a neighbourhood board, but it is still personal data.
- **Execution data in n8n.** For up to 72 hours n8n stores first names and e-mail addresses in its execution history (SQLite in the local setup, not encrypted at rest beyond credentials).
- **Admin scope.** Admins can read every loan including notes. There is no second admin tier and no four-eyes rule for removals.
- **No Content Security Policy or HSTS yet.** `next.config.ts` sets `X-Content-Type-Options`, `X-Frame-Options: DENY`, `Referrer-Policy` and `Permissions-Policy` and hides `X-Powered-By`. A CSP needs a tuned allowlist for Clerk and Convex (see docs/PRODUCTION.md); HSTS belongs to the hosting edge.
- **E-mail as admin lookup.** `admin:grantAdmin` by e-mail takes the first matching row; e-mails are not unique in the schema. Use `userId` when in doubt.
- **Public demo accounts.** On the live demo anyone can sign in as Alex (admin) or Sam with one click. That is on purpose: the box exists only with `DEMO_LOGIN_ACCOUNTS` and only for Clerk test addresses with a development key (`src/lib/demoLogin.ts`, `tests/unit/demoLogin.test.ts`); a Clerk production instance has no test code, so it can never open a real account. The nightly reset (`seed:nightly`, `tests/convex/seed.test.ts`) puts back what visitors changed.
- **Not run against a live attacker.** No penetration test, no load test.

Production changes for these limits: [docs/PRODUCTION.md](docs/PRODUCTION.md).

## Reporting

This is a take-home project without a production deployment; the live demo holds only invented data. Please report issues through the repository's issue tracker.
