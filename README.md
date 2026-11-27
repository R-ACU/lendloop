# LendLoop

Borrow what you need. Lend what you don't.

A neighbourhood tool-lending board: Next.js (App Router), Clerk, Convex and n8n, in TypeScript.

> Work in progress. The full README (setup, architecture, security and data-minimisation decisions) follows with the UI and n8n phases. Backend details: [docs/BACKEND.md](docs/BACKEND.md).

## Quick start (backend)

```bash
npm install
npm run convex                 # anonymous local Convex backend on :3250 / :3251, no account needed
npm run convex -- env set CLERK_JWT_ISSUER_DOMAIN https://<your-app>.clerk.accounts.dev
npm run convex -- env set ALLOW_SEED true
npm run seed                   # demo neighbourhood with photos
npm test                       # Vitest + convex-test
npm run dev                    # Next.js on :3240 (needs Clerk keys in .env.local, see .env.example)
```

Photo credits: [docs/CREDITS.md](docs/CREDITS.md).
