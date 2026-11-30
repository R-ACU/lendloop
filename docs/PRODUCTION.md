# What I would change for production

LendLoop runs locally for review. This is what I would change before real neighbours (or, in Fluence's domain, real patients) use it. Ordered roughly by priority.

## Hosting and configuration

- **Convex cloud production deployment.** `npx convex deploy` to a prod deployment, with env set there: `CLERK_JWT_ISSUER_DOMAIN` (production Clerk), both signing secrets, `N8N_REQUEST_WEBHOOK_URL` (HTTPS). `ALLOW_SEED` and `DEMO_RESET` never set on prod, so every `seed:*` function refuses and the nightly demo reset does nothing. (The live demo runs on a self-hosted backend with both set, see DECISIONS.md.) Separate dev and preview deployments, deploy keys only in CI secrets.
- **Clerk production instance** on the real domain, with its own keys and the Convex integration activated there. Decide sign-in methods and require a verified e-mail, since notifications depend on it.
- **Next.js** on a host with HTTPS (Vercel or similar), production env only in the host's secret store.

## Notifications

- **Real e-mail provider** (Postmark, SES or similar) instead of the mock node, with a verified sending domain (SPF, DKIM, DMARC).
- **Templates** per event type, maintained outside the workflow code, with plain-text versions.
- **Unsubscribe and preferences**: a per-member setting for which notifications they get, a one-click unsubscribe link for reminders.
- **Write back real outcomes**: bounces and provider errors as `status: "failed"`, so the app shows "not delivered" instead of "sent".
- **Skip instead of retry** when there is nothing to send (no e-mail address), and do not retry deterministic 4xx answers.

## n8n

- **Queue mode** with Redis and separate workers, so a slow run does not block webhooks.
- **Postgres** instead of SQLite, with backups.
- **`N8N_ENCRYPTION_KEY`** set explicitly, stored in a secrets manager and backed up. Without it the credential store cannot be decrypted after a restore.
- **Secrets manager** (n8n external secrets, or Vault / AWS Secrets Manager) as the source of the two signing secrets, instead of the import script.
- **HTTPS** with a public `WEBHOOK_URL`, editor behind SSO or a VPN, not on the public internet.
- **Execution data**: do not save successful executions (`saveDataSuccessExecution: none`), keep failed ones only as long as needed to debug.

## Secret rotation

- Add a key id to the signature header, for example `X-LendLoop-Signature: v1=<hex>; kid=k2`, so the receiver knows which secret to use.
- Receivers accept the current and the previous key during a rollover window, then the old key is retired.
- Rotate on a schedule and immediately after any suspected leak. Log which key id verified each request.
- Add a nonce or event-id store on the receiving side to close the 5 minute replay window for reads and for the n8n webhook.

## Monitoring and alerting

- **Sentry** (or similar) in Next.js and Convex actions for exceptions.
- **Metrics and logs** to Datadog (or Grafana): outbox pending and dead counts, delivery latency, reminder counts per day, signature rejections per hour.
- **Alerts**: any `dead` outbox row, any `workflow_error`, the daily reminder run not happening by 08:30, a spike in rejected signatures.
- **n8n error workflow to on-call**: besides the Convex write-back, page the on-call channel (PagerDuty, Opsgenie or a Slack channel with an owner).
- Ship `n8n-errors.log` to the log stack instead of a local file.

## Data protection, backups and retention

Treat it like health data even if it is "only" tools: the habits are the same.

- **Backups** of Convex (scheduled exports) and the n8n database, encrypted, with a tested restore.
- **Retention**: delete loan notes after the loan ends plus a short period; delete outbox rows and automation events after a fixed time (for example 90 days); delete audit log entries after the period required for accountability.
- **Account deletion** (GDPR right to erasure): a function that removes the member row, photos and files, anonymises their loans for the other party, and is triggered by Clerk's user-deleted webhook.
- **Data export** for a member on request (GDPR access right).
- **Strip image metadata** (EXIF, GPS) on upload, and check file content, not only the declared type. Clean up uploads that are never attached.
- **Processor agreements** with every service that sees personal data (Clerk, Convex, the e-mail provider, n8n hosting). Data residency in the EU where possible.
- For a real healthcare product: HIPAA-style access logging for reads of sensitive records, not only writes, and a BAA with each vendor.

## Edge protection and headers

- **Rate limits at the edge** (Vercel, Cloudflare) for page requests and the Convex HTTP endpoints, in addition to the per-user limits in Convex.
- Restrict `/n8n/*` to n8n's egress IPs where the hosting allows it.
- **Security headers** in `next.config.ts`: a strict Content Security Policy (allowing Clerk and Convex origins only), HSTS, `X-Content-Type-Options: nosniff`, `Referrer-Policy: strict-origin-when-cross-origin`, `frame-ancestors 'none'`, `Permissions-Policy`.

## Audit log

- **Export** the audit log to append-only storage outside Convex (object storage with object lock, or the SIEM), so an operator with deployment access cannot quietly change history.
- Add reads by admins (who opened which loan) to the log.
- An admin screen filter by actor, action and time range.

## Testing

- **E2E in CI** with a Clerk test instance: a dedicated test user, `CLERK_SECRET_KEY` and `E2E_CLERK_USER_EMAIL` as CI secrets, a fresh Convex preview deployment seeded per run.
- **Full compose round trip in CI**: self-hosted Convex profile, deploy functions, run `npm run n8n -- demo` against it.
- **Load test** (k6): many simultaneous requests on one tool to check the overlap rules under contention, outbox throughput, n8n queue behaviour.
- **Abuse tests**: replay and forgery against deployed endpoints, oversized bodies, rate-limit bypass attempts with many accounts, a dependency and container scan in CI.
- An external penetration test before handling real personal data at scale.
