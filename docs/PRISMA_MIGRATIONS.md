# Prisma Migration Workflow (Production Standard)

This project uses **Prisma 7** with **MySQL** and version-controlled SQL migrations in `prisma/migrations/`.

## Core Rules
- **Never run `npm run db:push` against staging or production.** Always use versioned migrations.
- **Never edit an already-applied `migration.sql` file.** Create a new forward migration instead.
- **Always commit `prisma/schema.prisma` + `prisma/migrations/**` together** in the same PR/commit.
- **Environment precedence**: `prisma.config.ts` matches Next.js — `.env.local` overrides `.env`, while real CI/shell environment variables always win.

---

## Day-to-Day Commands

| Command | Purpose | Environment |
| --- | --- | --- |
| `npm run db:validate` | Validate `prisma/schema.prisma` syntax and relations | Local / CI |
| `npm run db:migrate -- --name <snake_case>` | Generate SQL migration, apply to local DB, and regenerate Prisma Client | Local Dev |
| `npm run db:migrate:create -- --name <snake_case>` | Generate SQL migration **without applying** so you can inspect or add custom data backfill SQL first | Local Dev |
| `npm run db:migrate:status` | Show applied, pending, or failed migrations | Local / Staging / Prod |
| `npm run db:migrate:diff` | Print exact SQL diff between live DB and `prisma/schema.prisma` (read-only) | Local / Staging / Prod |
| `npm run db:migrate:check` | CI drift gate — exits `0` when in sync, `2` if drift exists | CI / Prod |
| `npm run db:deploy` | Full safe production deploy: validate → `migrate deploy` → `migrate status` → zero-drift check | Staging / Prod / CI |
| `npm run db:deploy -- --seed` | Same as above + runs idempotent seed (for fresh environments) | First-time setup |
| `npm run db:migrate:reset` | Drops local DB, replays all migrations from scratch, and seeds | Local Dev ONLY |

---

## Standard Feature Workflow (Local Dev)
1. Update `prisma/schema.prisma`.
2. Run `npm run db:validate` to check syntax.
3. For simple additive changes:
   ```bash
   npm run db:migrate -- --name add_exam_bookmarks
   ```
4. For destructive or data-backfill changes (rename/drop/not-null):
   ```bash
   npm run db:migrate:create -- --name backfill_user_tier
   # Edit prisma/migrations/<timestamp>_backfill_user_tier/migration.sql
   npm run db:migrate
   ```
5. Commit `prisma/schema.prisma` and the new `prisma/migrations/<timestamp>_*/` directory.

---

## Zero-Downtime Pattern (Expand & Contract)
For live production tables with active traffic:
1. **Expand**: Add new nullable column/table in Migration 1 and deploy code that writes to both old & new fields.
2. **Backfill**: Populate existing rows safely in batches.
3. **Contract**: Deploy code reading only the new field, then drop the old column in Migration 2.

---

## Recovering a Failed Production Migration
If a migration fails mid-way, inspect `_prisma_migrations` and fix the SQL cause first, then resolve:
```bash
# If the migration did NOT complete and you fixed the SQL to re-run it:
npx prisma migrate resolve --rolled-back <migration_folder_name>
npm run db:deploy

# If you manually finished applying the migration SQL on the DB:
npx prisma migrate resolve --applied <migration_folder_name>
npm run db:deploy
```

## Shadow Database (Optional for Managed MySQL)
If your MySQL user does not have `CREATE DATABASE` permission for `prisma migrate dev`, set `SHADOW_DATABASE_URL` in `.env.local` — `prisma.config.ts` automatically picks it up.
