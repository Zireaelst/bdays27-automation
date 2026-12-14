# SQLite → Postgres migration (rules for workers)

Done in the foundation commit (do NOT edit these): `src/lib/db/schema.ts`, `src/lib/db/index.ts`,
`src/lib/db/migrate.ts`, `drizzle/`, `package.json`, `next.config.ts`, `src/lib/services/{core,deliverables,reset}.ts`.
Reference conversions: `src/lib/services/core.ts` and its test `src/lib/services/__tests__/core.test.ts`.

## Conversion rules
- Drizzle is async now. Every function that touches the db becomes `async` and returns a Promise.
  **Assume every exported function in `src/lib/**` that reads/writes the db is async** (even if the file
  you see is not converted yet) and `await` it.
- `q.all()` → `await q`
- `q.get()` → `const [row] = await q.limit(1)` (for select). For insert/update/delete `.returning().get()` → `const [row] = await q.returning()`.
- `q.run()` → `await q`
- `db.transaction(() => { ... })` → `await db.transaction(async (tx) => { ... })` and **use `tx` for every query inside**,
  passing `tx` to helpers (`recordTouchpoint(input, tx)`, `logActivity(e, tx)`...). Using the outer `db` inside a
  transaction deadlocks PGlite and escapes the transaction on Postgres. Return values from the callback as before.
  To abort, `throw` (or `tx.rollback()`); returning an error value keeps the transaction committed.
- Server Components may be `async` and `await` queries. Client components never import db code.
- Booleans are real booleans, `tags`/`details` are jsonb (arrays/objects, no JSON.parse needed). Timestamps stay ISO strings.
- SQLite-only SQL must become Postgres: `glob` → `ilike` (escape `%`/`_`), `x is null` ordering → `asc(nullsLast)`/`sql\`${col} is null\``,
  `strftime` → JS date math. `count(*)`/`sum()` via `sql` return strings in pg: wrap with `Number()` or use drizzle `count()`.
- `like` is case-sensitive in pg: use `ilike` where SQLite relied on case-insensitive `like`.
- Result order without `orderBy` is undefined in Postgres: add `orderBy` wherever the order matters (tests too).

## Tests
- Replace `createDb(":memory:") + migrate(...)` with `db = await createTestDb()` from `@/lib/db/migrate` in `beforeEach`.
- Drop `vi.hoisted(() => process.env.DATABASE_PATH = ":memory:")`. Code that uses the default singleton `db`
  (e.g. server actions) must be tested by mocking the module:
  `vi.mock("@/lib/db", async (orig) => ({ ...(await orig()), db: testDbProxy }))` or by passing the db explicitly — see existing tests.
  The singleton without `DATABASE_URL` opens a PGlite dir at `PGLITE_DIR` (default `data/pglite`); in tests set
  `process.env.PGLITE_DIR` to a fresh temp dir via vi.hoisted if you must use the singleton (each file gets its own dir).
- `expect(() => fn()).toThrow()` → `await expect(fn()).rejects.toThrow()`.
- Keep every existing test (same count or more). `npx vitest run <your files>` must pass.

## Done means
`npm run typecheck` errors only in files owned by the other worker, your tests pass, `npx eslint <your files>` clean,
prettier on your files. Commit often (small commits, author is already configured), do not push.
