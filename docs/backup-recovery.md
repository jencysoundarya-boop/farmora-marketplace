# FARMORA – PostgreSQL Backup & Recovery Procedure

## 1. Automated Backups
- Managed PostgreSQL hosting (Render / RDS / Neon) should enable **daily automated snapshots** and **Point-In-Time Recovery (PITR)** where supported.
- Before applying schema migrations to production:
  1. Take a manual snapshot / logical backup:
     `pg_dump "$DATABASE_URL" --format=custom --no-owner --no-privileges -f farmora-pre-deploy.dump`
  2. Apply additive migrations only:
     `npx prisma migrate deploy`

## 2. Logical Backup & Restore Verification Commands
- **Create custom compressed backup:**
  `pg_dump -U postgres -d farmora -Fc -f farmora-backup.dump`
- **Restore into staging / recovery database (non-destructive verification):**
  `createdb -U postgres farmora_restore_verify`
  `pg_restore -U postgres -d farmora_restore_verify --no-owner --no-privileges farmora-backup.dump`
  Verify row counts across `User`, `ProduceItem`, `Order`, `Payment`, and `AdminAuditLog`, then drop only the scratch verification DB (`dropdb farmora_restore_verify`).
