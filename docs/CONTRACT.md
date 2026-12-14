# Engineering contract (read before coding)

Product scope: `SCOPE.md`. This file = how to build it without stepping on other workstreams.

## Stack facts
- Next.js 16 App Router, React 19, Tailwind v4, TypeScript strict. **This Next version differs from your training data** — check `node_modules/next/dist/docs/` before using an API you are unsure of (e.g. middleware is now `proxy.ts`; `params`/`searchParams` are Promises).
- `cacheComponents` is OFF and the root layout sets `dynamic = "force-dynamic"`: pages render per request; no caching work needed.
- DB: Postgres via Drizzle (async; Supabase in prod, PGlite locally/tests — see docs/PG_MIGRATION.md). `import { db } from "@/lib/db"`, tables from `@/lib/db/schema`.
- Setup in a fresh worktree: `npm install && npm run db:reset` (migrate + seed demo data into `data/pglite`, gitignored).
- Checks: `npm run typecheck`, `npm run lint`, `npm test` (vitest), `npm run build`.
- UI language: Turkish labels (use `*_LABELS` from `@/lib/domain/constants`). Code/identifiers English.

## Hard rules
1. **Do not edit `src/lib/db/schema.ts` or `drizzle/`.** If you truly need a column/table, write it under "Schema requests" in your final report and work around it (e.g. JSON in an existing text field is NOT ok — just skip that feature).
2. **Writes that touch leads/touchpoints go through `@/lib/services/core`**: `recordTouchpoint`, `changeStage`, `snoozeFollowUp`, `refreshLeadDerived`, `logActivity`. Never set `lastContactAt` / `lastReplyAt` / `nextFollowUpAt` directly. Log other mutations with `logActivity`.
3. Shared files are **append-only**: `src/components/ui/primitives.tsx`, `src/lib/format.ts`, `src/lib/domain/constants.ts` (add new exports; don't change existing ones). `src/components/shell/*`, `src/app/layout.tsx`, `src/lib/services/core.ts`, `src/lib/domain/followup.ts` are coordinator-owned: don't edit.
4. Only touch the routes/dirs your workstream owns (table below). Put your queries in `src/lib/queries/<your-area>.ts`, server actions next to your route (`actions.ts`).
5. Avoid new npm dependencies. If one is essential, add it and say so in the report (lockfile conflicts are resolved by the coordinator).
6. Mutations = Server Actions + `revalidatePath`. Validate inputs with `zod`.
7. **Commit early and often** on your branch (small, conventional messages: `feat(leads): ...`). Never push. Never merge other branches.
8. Before finishing: typecheck, lint, test and build must pass. Report any you could not fix.

## Ownership
| Workstream | Owns |
|---|---|
| W1 leads (Codex) | `/leads`, `/leads/[id]`, `/pipeline/[kind]`, `src/lib/queries/leads.ts`, `src/components/leads/**` |
| W2 ops (Codex) | `/` (dashboard), `/sponsorships`, `/tasks`, `/meetings`, `/team`, `/settings`, `src/lib/queries/{dashboard,ops}.ts`, `src/components/{dashboard,ops}/**` |
| W3 followups (Claude) | `/today`, `/followups`, `/templates`, `src/lib/notify/**`, `src/app/api/{telegram,cron}/**`, `scripts/digest.ts`, `src/lib/queries/followups.ts`, `src/components/followups/**` |
| W4 platform (Claude) | auth (`src/proxy.ts`, `/login`, `src/lib/auth/**`), `/import`, `src/app/api/export/**`, `src/lib/import/**`, tests for `src/lib/services`, `README.md`, `.env.example` |

Linking across areas is fine: `/leads/[id]` is the canonical lead page; link to it from anywhere.

## Domain cheat-sheet
- `leads.kind`: sponsor | speaker | partner | media; valid stages via `stagesFor(kind)`.
- Touchpoint `direction` outbound/inbound; outbound `replyStatus` pending → replied (auto on inbound) / no_reply (manual).
- Follow-up due = `leads.nextFollowUpAt` (see `computeNextFollowUpAt`); urgency via `followUpUrgency()`.
- Money: `sponsorships` amounts + currency; convert with settings `fx_rates` (multiplier to `base_currency`).
- Templates: `{{name}} {{company}} {{owner}} {{event}} {{topic}} {{days_since}}` → `fillTemplate()` in `@/lib/format`.
- Env (all optional): `APP_PASSWORD`, `SESSION_SECRET`, `TELEGRAM_BOT_TOKEN`, `TELEGRAM_CHAT_ID`, `TELEGRAM_WEBHOOK_SECRET`, `RESEND_API_KEY`, `DIGEST_EMAIL_TO`, `DIGEST_EMAIL_FROM`, `CRON_SECRET`, `APP_URL`, `DATABASE_URL`. Missing → feature silently disabled (show a hint in UI).

## Final report (worker_done)
What was built (routes/features), checks output summary, commits list, known gaps, schema requests, new deps.

## Round 3 ownership (program, logistics, deliverables)
| Workstream | Owns |
|---|---|
| W5 program (Codex) | `/program`, `/logistics`, speaker logistics + sessions panels on `/leads/[id]` (new components only, mounted with a minimal edit to the page), `src/lib/queries/program.ts`, `src/components/program/**` |
| W6 deliverables (Claude) | `/deliverables`, `/sponsorships/packages`, `src/lib/services/deliverables.ts`, the `won` hook in `changeStage` (minimal edit to `core.ts`), "Demo veriyi temizle" on `/settings` (`src/lib/services/reset.ts`), `src/lib/queries/deliverables.ts`, `src/components/deliverables/**` |
New tables (coordinator-added, don't edit schema): `sessions`, `session_speakers`, `speaker_logistics`, `tier_deliverable_templates`, `deliverables.template_id`. Nav entries are added by the coordinator.
