# Decisions

Why LendLoop is built the way it is. Each entry: the decision, the reason, and what it costs.

## Role in Convex, not in Clerk metadata

**Decision.** The role (`admin` or `user`) is a field on the Convex `users` row. It is changed only by the internal mutations `admin:grantAdmin` and `admin:revokeAdmin`, run from the CLI with deployment credentials.

**Why.** Authorization happens in Convex, so the role should live where it is checked, in the same transaction as the data. A role in Clerk metadata would reach Convex as a JWT claim: then a misconfigured JWT template, a stale token after a role change, or someone with Clerk dashboard access (a different system with different people) could grant admin rights. With the role in the database there is exactly one write path and it is audited (`user.role_granted`).

**Cost.** Granting admin is a CLI command, not a dashboard click. Fine for a small neighbourhood board.

## Transactional outbox and scheduled delivery

**Decision.** Every loan change calls `enqueueLoanEvent` (`convex/lib/outbox.ts`) inside the same mutation: it writes an `outbox` row and an `automationEvents` row and schedules `outbox.deliver`. The action does the HTTP call and records the result.

**Why.** Convex mutations cannot make HTTP calls, and calling n8n from the client would be unreliable and insecure. With the outbox, the loan change and "a notification is due" commit together or not at all: no notification for a change that rolled back, no change without a notification. The outbox row also holds the retry state (attempts, next attempt, last error) and the dead-letter state, which the admin screen shows.

**Cost.** One more table and an asynchronous path. Delivery is at least once, not exactly once (see SECURITY.md, known limits).

## Separate secrets per direction

**Decision.** `LENDLOOP_OUTBOUND_SECRET` signs Convex to n8n, `LENDLOOP_INBOUND_SECRET` signs n8n to Convex.

**Why.** Each side then holds one secret for signing and one for verifying, and a leak is contained to one direction. If the inbound credential leaks from n8n, an attacker can talk to Convex's endpoints (which are idempotent and validated) but cannot inject fake loan events into n8n that would send messages to neighbours. It also makes the threat model easy to explain.

**Cost.** Two values to set in three places. The README table lists where each lives.

## Timestamp in the signature, 5 minute window

**Decision.** The signed input is `${timestamp}.${rawBody}` (GET: `${timestamp}.GET ${path}`), and receivers reject timestamps more than 5 minutes off in either direction.

**Why.** Without a timestamp, a captured request stays valid forever. Signing the timestamp together with the body means it cannot be changed. Five minutes tolerates clock drift and n8n's retry delays. For GET the method and path are signed, so a signature for one endpoint cannot be used on another. Signing raw bytes (not re-serialised JSON) avoids mismatches from whitespace or key order.

**Cost.** Replays inside the window are still possible. The write paths are idempotent, so that is harmless for writes; for reads it is a documented limit.

## Idempotency keys on every write-back

**Decision.** Every automation record has a unique key: `notify:<eventId>`, `reminder:<loanId>:<reminderDate>`, `delivery:<eventId>:<attempt>`, `wferr:<workflow>:<execution>`. `upsertEvent` updates or does nothing, it never inserts a second row for the same key.

**Why.** Retries are everywhere (Convex retries delivery, n8n retries HTTP nodes, a person can press "run now" twice). The keys encode what "the same thing" means in the domain: one notification per event, one reminder per loan and day. The receiver answers `duplicate: true`, which makes retries safe and visible in tests.

**Cost.** The keys need to be designed per write path. A new write-back needs a new key scheme.

## Minimal payloads

**Decision.** The webhook payload carries only `eventId, type, loanId, recipient { firstName, email }, tool { name }, dates`. The overdue endpoint returns only what the reminder needs. The outbox copy drops the e-mail after delivery.

**Why.** n8n is a second system with its own storage, logs and execution history. Whatever is sent there should be sent on purpose. A notification needs a name, an address, a tool and dates. It does not need the loan note, the other party's details or a profile. This is the same habit as in healthcare integrations: send the minimum, keep the source of truth in one place, and make the receiver ask again if it needs more.

**Cost.** A richer message (for example with the borrower's note) would need a payload change and a conscious decision.

## Public page without photos

**Decision.** The signed-out list shows name and category only.

**Why.** The task asks for "name and category only, no owner details". Photos are owner details in disguise: tool photos are taken at home and can show rooms, a garden, a house number or a car plate. Availability is also left out, because "on loan until Friday" says something about the owner's household to strangers.

**Cost.** The live list on the public page is plainer than the rest of it. Listing photos are shown to signed-in members. The marketing sections around the list use the brand's own generated photos (`src/images/`), never member uploads, and say in the footer that the company, its numbers and reviews are fictional.

## Clerk only where a session exists

**Decision.** `ClerkProvider` and the authenticated Convex client sit in `AuthProviders`, mounted by the sign-in page and the signed-in app layout. The public landing uses a plain Convex client without a token, calls only `tools.listPublic`, and inlines its CSS. Allo is not preloaded.

**Why.** The landing never needs a session, but Clerk's scripts (about 350 KB) and a preloaded 168 KB font competed with the first paint on slow mobile links. Measured locally with 4x CPU throttling and Fast 3G, empty cache: first contentful paint went from about 4.0 s to about 3.0 s, largest contentful paint (the hero photo) from about 5.6 s to about 4.2 s on desktop. Without throttling the first paint is about 0.5 s. Signed-in visitors are still redirected by the proxy, which runs on the server and does not need the provider.

**Cost.** Two Convex clients exist in the bundle graph (only one loads per page). The Playwright sign-in helper starts on `/sign-in`, because the landing has no `window.Clerk`.

## A block as a word, never an address, and no map

**Decision.** Members pick one of six blocks of the neighbourhood (`users.area`, an enum: Canal Side, North Palms, Hibiscus Row, Lake Loop, Old Town, Bayview), first during onboarding. Signed-in members see the lender's block as a small text chip on the item page ("Bayview"). There is no address, street or coordinate anywhere on a profile. An earlier version drew the blocks on a small map of the fictional Palmetto Park; it was removed.

**Why.** Borrowers want to know if a ladder is around the corner or across town; lenders should not have to publish where they live. A coarse block answers the first without the second, and it is a value the server can validate as an enum instead of free text that could hold an address. A map, even of six blocks, invites reading more precision into it than there is and took a large card for one word of information.

**Cost.** No "about 5 minutes away". The area is returned to signed-in members only (`tools.get`, `users.profile`, `users.me`), never by `tools.listPublic`.

## Handover per loan, not per profile

**Decision.** Where a tool changes hands is part of the loan, not of anyone's profile. When the owner approves, the approve sheet asks "Where do you hand it over?" and offers one required free-text field ("Where and how Tom finds you", at most 140 characters, e.g. "Library on Main St, by the bikes" or "Blue gate, 14 Palm St") plus an optional time window. It is stored as `loans.handover = { note, time? }`, set only in `loans.approve`, returned only to the owner and the borrower of that loan, and deleted (patched to `undefined`) when the loan is returned, declined or cancelled. Nothing about it is sent to n8n: the approval mail only says the owner shared the pickup details in the app. There is no chat.

**Why free text, not fixed spots.** An earlier version offered six predefined public spots of Palmetto Park (Library steps, Lake Loop park entrance, ...) plus "At my place". Fixed spots only fit one invented map: real neighbourhoods have their own library, corner shop or gate, and a list never has the one two neighbours would actually pick. One short line covers both cases, a public place ("Library on Main St, by the bike racks") and a gate ("Yellow door behind the hibiscus hedge"). The privacy rules did not change: the place is still asked just in time (only when saying yes), given to one person for one loan, and gone once the tool is back.

**Why on the loan.** People still have to meet. Without a place in the app they swap addresses in a chat, which then sits on a profile or in a message history forever. Keeping it on the loan means the existing "you are part of this loan" check already decides who may read it; nothing new has to be shared with other members, admins or n8n.

**Cost.** Owners write the place, borrowers cannot suggest another one (no chat by design). The note is free text, so the server cannot stop an owner from writing more than needed (a full address, a phone number); it is limited to 140 characters, shown only to the two people, and deleted with the end of the loan. Without the spot list the mail can no longer name a public place, so it always points to the app. Admins see only that a handover exists.

## Onboarding on first sign-in

**Decision.** A member without `onboardedAt` gets a three-step welcome after sign-in: how LendLoop works, pick your block, check your first name and add a photo. `users.completeOnboarding` sets block, first name and `onboardedAt` for the caller's own row (no user argument). Skipping hides it for this browser session; the next session asks again until it is done.

**Why.** The block is what makes the board useful ("is it near?") and it was buried in the profile editor. Asking once, early, with the promise "Neighbours see your block, never your address. We never ask for it." sets the privacy expectation before anyone lists a tool. The first name comes from Clerk and can be corrected here; after onboarding, `users.store` no longer overwrites it from Clerk.

**Cost.** One more field on `users`. Members who skip every session never set a block; they still can on their profile.

## Native `<dialog>` for sheets and confirmations

**Decision.** The approve sheet, the success confirmations ("request sent.", "approved.") and onboarding use one `Sheet` component on a native modal `<dialog>` with CSS transitions, not a dialog library.

**Why.** The browser puts a modal dialog in the top layer and makes the rest of the page inert, so focus cannot leave it, without a script injecting `<style>` tags for scroll locking (which a strict CSP would block, the reason Radix dialogs are avoided in the other demos). Escape, a click on the backdrop, a Tab wrap and focus return are a few lines on top. Reduced motion turns every transition off globally.

**Cost.** The older `Modal` (command palette, delete confirmations) is still a portal-based overlay; two patterns live side by side until it is migrated.

## Soft delete for listing removal

**Decision.** Removing a listing (by owner or admin) sets `removedAt` and `removedBy`, closes open requests with a notification to each borrower, and deletes the photos. The row stays.

**Why.** Loans reference tools. Hard-deleting a tool would break the loan history of both neighbours and the audit trail of an admin removal. The photos are the part that may be sensitive or the reason for moderation, so they go. Owners cannot delete a tool while it is lent out, so nobody loses track of an active loan.

**Cost.** Queries must filter removed tools; every list query does.

## Audit log

**Decision.** `auditLog` records listing removals by admins, trust changes, role grants and revocations, re-queued deliveries and rejected signatures, with actor, target, time and a short detail.

**Why.** Admin powers and security events should leave a trace someone can review later. Rejected signatures in the log turn a probe or a misconfigured secret into something visible on the admin screen instead of a 401 nobody sees.

**Cost.** The log is append-only in practice but not tamper-proof (an operator with deployment access could edit it). See docs/PRODUCTION.md for export.

## n8n responds before the write-back

**Decision.** The notification workflow answers Convex with 200 as soon as the message is sent, then reports the status back in a separate signed call.

**Why.** If the workflow answered only after the write-back, a failing write-back (Convex briefly down) would make Convex see a failed delivery and retry, and the neighbour would get the same message again. Answering first separates "message sent" from "status recorded". A failed write-back goes to the error workflow and shows up as a workflow error, and the notification stays `queued` in the app.

**Cost.** In that failure case the app shows "queued" for a message that was actually sent, until an admin looks at the workflow error.

## Mock notifications

**Decision.** The "Send" node writes a JSON line to `data/notifications.log` with the address masked. No real e-mail.

**Why.** The task allows a logged mock. A real e-mail provider would need an account, a sending domain and keys for every reviewer. The mock is one node: replacing it with Send Email, Slack or Discord uses the same fields and does not change the integration design.

**Cost.** No bounce or delivery status from a real channel. The `failed` status exists in the write-back contract for that case.

## Local Convex without an account

**Decision.** `npm run convex` runs `convex dev` against an anonymous local deployment on ports 3250 and 3251.

**Why.** A reviewer should be able to run everything without signing up for Convex. The local backend runs the same functions as the cloud. `docker-compose.yml` also offers the official self-hosted Convex images behind `--profile convex`.

**Cost.** Local data only. Production would use a Convex cloud deployment (docs/PRODUCTION.md).

## Live demo: one-click demo access, self-hosted Convex

**Decision.** The public demo signs reviewers in with two buttons on the sign-in page. Each runs Clerk's normal email-code sign-in for a Clerk test address (`+clerk_test@`, fixed code on development instances). The box appears only when the host sets `DEMO_LOGIN_ACCOUNTS`, and only for test addresses with a development key (`src/lib/demoLogin.ts`). The demo's Convex backend is the open-source self-hosted backend on a small VPS, next to n8n; a Convex cron (`convex/crons.ts`) resets the data every night when the deployment has `DEMO_RESET=true`.

**Why.** Reviewers should not have to create an account or copy a code, and the app must not get an auth shortcut: the demo session is an ordinary Clerk session and Convex checks its token like any other. Self-hosting keeps the demo free and next to n8n; the functions, CLI commands and tests are the same as for Convex Cloud.

**Cost.** Anyone can sign in as the demo admin and change things until the next reset. The VPS has no backups or redundancy, which is fine for invented data that resets nightly. A real deployment needs a Clerk production instance and Convex Cloud or a hardened self-hosted setup (docs/PRODUCTION.md).

## How the code was written

Fluence allows LLM use for this assignment. The code, tests and documentation were written with AI coding agents (Claude Code) under my direction. I set the architecture, the security rules and the build specification, reviewed the results, and asked for changes where something was wrong or unclear. Every rule in the README's "Roles and rules" table has a test, and the test suite (348 Vitest tests and 22 Playwright browser tests) and the n8n end-to-end demo are how I verified the agents' work, not their own claims.

What the agents were not allowed to do: invent data about real people (all seed data is fictional), put secrets in code or exported workflows, add any bypass of sign-in or authorization, or report numbers that were not measured.
